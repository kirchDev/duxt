import assert from 'node:assert/strict';
import type { Browser } from 'playwright-core';
import { hydrated } from './browser.ts';

export interface Sent {
  event: string;
  properties: Record<string, unknown>;
}

/** The events in a request body: one, a list, or a batch, as JSON or as a form. */
export function eventsIn(body: string | null): Sent[] {
  if (!body) return [];
  const text = body.startsWith('data=')
    ? (new URLSearchParams(body).get('data') ?? '')
    : body;
  const json = text.startsWith('{') || text.startsWith('[');
  const parsed = JSON.parse(
    json ? text : Buffer.from(text, 'base64').toString('utf8')
  );
  return Array.isArray(parsed) ? parsed : (parsed.batch ?? [parsed]);
}

/** A cookie or a storage key PostHog's client would set. */
export const isPostHogKey = (key: string) =>
  key.startsWith('ph_') || key.startsWith('__ph_') || key.includes('posthog');

/**
 * `@kirchdev/duxt-posthog` (#250) with the real client against a path this
 * check answers: nothing without a key, then page views and duxt's events,
 * without a cookie, a query string or a search term.
 */
export async function checkPostHog(browser: Browser, origin: string) {
  const visit = async (query: string, status = 200) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const sent: Sent[] = [];
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (request.url().includes('posthog') && !request.isNavigationRequest())
        requests.push(request.url());
    });
    await context.route(
      ({ hostname }) => hostname.endsWith('.posthog.com'),
      (route) => route.abort()
    );
    await context.route('**/posthog-fixture/**', async (route) => {
      sent.push(...eventsIn(route.request().postData()));
      await route.fulfill({ status, json: { status: 1 } });
    });
    await page.goto(`${origin}/php/install${query}`);
    await hydrated(page);
    return { context, page, sent, requests, errors };
  };
  const until = async (what: string, met: () => boolean) => {
    const deadline = Date.now() + 15_000;
    while (!met() && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(met(), what);
  };
  const named = (sent: Sent[], name: string) =>
    sent.filter(({ event }) => event === name);
  const search = async (page: Awaited<ReturnType<typeof visit>>['page']) => {
    await page.locator('button:visible', { hasText: 'Search' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input').first().fill('install');
    await dialog.getByRole('option').first().waitFor();
  };

  const off = await visit('');
  await search(off.page);
  await off.page.waitForTimeout(4000);
  assert.deepEqual(off.requests, [], 'Without a key nothing loads or is sent');
  await off.context.close();

  const on = await visit('?fixture-posthog=cookieless&token=secret#part');
  await until('The first page is counted', () =>
    Boolean(named(on.sent, '$pageview').length)
  );
  const first = named(on.sent, '$pageview')[0]!.properties;
  assert.equal(first.$current_url, `${origin}/php/install`);
  assert.equal(first.docs_path, '/php/install');
  assert.equal(first.docs_locale, 'en-GB');

  await search(on.page);
  await until('A search is reported', () =>
    Boolean(named(on.sent, 'duxt_search').length)
  );
  const found = named(on.sent, 'duxt_search')[0]!.properties;
  assert.ok(Number(found.results) > 0, 'The number of results is sent');
  assert.ok(!('query' in found), 'The search term is not sent');
  // Not the first hit: that is the page the reader is already on.
  await on.page
    .getByRole('dialog')
    .getByRole('option')
    .filter({ hasText: '/getting-started/installation' })
    .first()
    .click();
  await until('A client navigation is a page view', () =>
    Boolean(
      named(on.sent, '$pageview').length === 2 &&
      named(on.sent, 'duxt_search_result').length
    )
  );
  assert.ok(
    (
      await on.page.evaluate(
        () =>
          (window as unknown as { fixtureTracked?: string[] }).fixtureTracked ??
          []
      )
    ).includes('search-result'),
    "The site's own callback keeps running"
  );
  assert.doesNotMatch(JSON.stringify(on.sent), /token=secret/);
  assert.deepEqual(
    [...new Set(on.sent.map(({ event }) => event))].sort(),
    ['$pageview', 'duxt_search', 'duxt_search_result'],
    'PostHog collects nothing by itself'
  );
  assert.ok(
    on.requests.every((url) => url.startsWith(`${origin}/`)),
    'Nothing is loaded from PostHog'
  );
  assert.deepEqual(
    (await on.context.cookies()).filter(({ name }) => isPostHogKey(name)),
    [],
    'The cookieless mode sets no cookie'
  );
  assert.deepEqual(
    (
      await on.page.evaluate(() => [
        ...Object.keys(localStorage),
        ...Object.keys(sessionStorage)
      ])
    ).filter(isPostHogKey),
    [],
    'The cookieless mode stores nothing'
  );
  assert.deepEqual(on.errors, []);
  await on.context.close();

  const terms = await visit('?fixture-posthog=always&terms');
  await search(terms.page);
  await until('The term is sent once the site asks for it', () =>
    named(terms.sent, 'duxt_search').some(
      ({ properties }) => properties.query === 'install'
    )
  );
  assert.ok(
    (await terms.context.cookies()).some(({ name }) => name.startsWith('ph_')),
    'The always mode remembers the reader'
  );
  await terms.context.close();

  const down = await visit('?fixture-posthog=cookieless', 500);
  await search(down.page);
  await until('An event meets the failing server', () => down.sent.length > 0);
  assert.deepEqual(down.errors, [], 'A failing PostHog never reaches the page');
  await down.context.close();

  console.log(
    'PostHog: off without a key, page views and events, no cookie, no query, no search term, failures dropped.'
  );
}
