import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  browserPath,
  hydrated,
  launchBrowser,
  missingBrowser,
  type Page
} from '../../../apps/www/scripts/browser.ts';
import type { ConsumerSite } from './consumer-site.ts';
import { checkConsumerTheme, CONSUMER_CSS } from './consumer-theme.ts';

async function checkShowcase(page: Page) {
  const sections = page.getByRole('region', { name: / showcase$/ });
  const location = (title: string) => {
    const section = sections.filter({
      has: page.getByRole('heading', { name: title, exact: true })
    });
    return section.evaluate((element) => {
      const heading = element.querySelector('h2')!.getBoundingClientRect();
      const demo = element
        .querySelector('[data-fixture-showcase-demo]')!
        .getBoundingClientRect();
      return {
        headingX: heading.x,
        headingY: heading.y,
        demoX: demo.x,
        demoY: demo.y
      };
    });
  };

  const narrow = await location('Second showcase');
  assert.ok(narrow.headingY < narrow.demoY, 'Narrow bands put prose first');
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [title, left] of [
    ['First showcase', false],
    ['Second showcase', true],
    ['Reversed showcase', true],
    ['Right showcase', false]
  ] as const) {
    const { headingX, headingY, demoX, demoY } = await location(title);
    assert.equal(demoX < headingX, left, title);
    assert.equal(demoY, headingY, `${title} top-aligns prose and demo`);
  }
  const full = await location('Full showcase');
  assert.equal(
    full.headingX,
    full.demoX,
    'The full band starts at the prose edge'
  );
  assert.ok(
    full.headingY < full.demoY,
    'The full band puts prose above the demo'
  );

  const first = page.getByRole('button', {
    name: 'First demo: 0',
    exact: true
  });
  await first.click();
  await page
    .getByRole('button', { name: 'First demo: 1', exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'Second demo: 0', exact: true })
      .count(),
    1
  );
  assert.equal(
    await page
      .getByRole('button', { name: 'Default demo: 0', exact: true })
      .count(),
    3
  );
  const grown = await location('First showcase');
  assert.equal(
    grown.demoY,
    grown.headingY,
    'Growing a demo keeps the prose top-aligned'
  );
}

export async function checkConsumerDev({ site, layer }: ConsumerSite) {
  const executable = browserPath();
  if (!executable) throw new Error(missingBrowser('check:consumer'));

  const config = join(site, 'nuxt.config.ts');
  const extendsLayer = `extends: [${JSON.stringify(layer)}]`;
  // Keep the optimized barrel present even when Vite's dependency scan would
  // only discover it after the first page load. Nuxt imports provider SFCs
  // directly, just as it does in a downstream site with an optimized cache.
  writeFileSync(
    config,
    `export default defineNuxtConfig({
      ${extendsLayer},
      css: ['${CONSUMER_CSS}'],
      appConfig: { duxt: { landing: { preview: { live: false }, features: [{ title: 'Example feature' }] } } },
      vite: { optimizeDeps: { include: ['@duxt/components/ui/sidebar'] } }
    });\n`
  );
  const server = spawn(
    process.execPath,
    [
      join(site, 'node_modules/nuxt/bin/nuxt.mjs'),
      'dev',
      '--no-fork',
      '--host',
      '127.0.0.1',
      '--port',
      '0'
    ],
    {
      cwd: site,
      env: { ...process.env, NODE_ENV: 'development', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );
  const ready = Promise.withResolvers<string>();
  const stopped = new Promise<void>((resolve) => server.once('close', resolve));
  const startup = setTimeout(
    () => ready.reject(new Error('Nuxt dev did not start within 60s')),
    60_000
  );
  let output = '';
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding('utf8').on('data', (text: string) => {
      output = (output + text).slice(-12_000);
      const origin = output.match(/Local:\s+(http:\/\/127\.0\.0\.1:\d+)/)?.[1];
      if (origin && /Nuxt Nitro server built/.test(output))
        ready.resolve(origin);
    });
  }
  server.once('error', ready.reject);
  server.once('exit', (code) =>
    ready.reject(new Error(`Nuxt dev exited with status ${code}`))
  );

  try {
    const origin = await ready.promise;
    const browser = await launchBrowser(executable);
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 }
      });
      const errors = new Set<string>();
      const record = (message: string) => {
        if (message.includes('Symbol(SidebarContext)')) errors.add(message);
      };
      page.on('console', (message) => record(message.text()));
      page.on('pageerror', (error) => record(error.message));
      const response = await page.goto(origin, {
        waitUntil: 'domcontentloaded',
        timeout: 60_000
      });
      assert.equal(
        response?.status(),
        200,
        'The consumer homepage answers in dev'
      );
      const html = await response!.text();
      assert.ok(
        /<button[^>]*>First demo: 0<\/button>/.test(html),
        'A configured component renders in the server HTML'
      );
      await hydrated(page);
      assert.equal(errors.size, 0, [...errors].join('\n'));
      const features = page.getByRole('heading', {
        name: 'Features',
        exact: true
      });
      assert.ok(
        (await features.evaluate(
          (heading) => heading.getBoundingClientRect().height
        )) <= 1,
        'The default features heading is available only to screen readers'
      );
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.getByRole('dialog').waitFor({ state: 'visible' });
      assert.equal(errors.size, 0, [...errors].join('\n'));
      await page.keyboard.press('Escape');
      await checkShowcase(page);
      await checkConsumerTheme(browser, origin);
    } finally {
      await browser.close();
    }
  } catch (error) {
    throw new Error(`check:consumer: dev homepage failed.\n${output}`, {
      cause: error
    });
  } finally {
    clearTimeout(startup);
    server.kill('SIGTERM');
    await stopped;
    writeFileSync(
      config,
      `export default defineNuxtConfig({ ${extendsLayer} });\n`
    );
  }
}
