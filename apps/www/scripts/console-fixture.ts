import assert from 'node:assert/strict';
import type { Browser, Locator } from 'playwright-core';
import { hydrated, withClipboard } from './browser.ts';

export async function checkConsoleFences(browser: Browser, origin: string) {
  const page = await browser.newPage({
    locale: 'en-GB',
    permissions: ['clipboard-read', 'clipboard-write']
  });
  try {
    const url = `${origin}/page-types/console`;
    assert.equal((await page.goto(url))?.status(), 200);
    await hydrated(page);
    const copy = (block: Locator) =>
      withClipboard(async () => {
        await page.evaluate(() => navigator.clipboard.writeText(''));
        await block.getByRole('button').click();
        await page.waitForFunction(
          async () => (await navigator.clipboard.readText()) !== ''
        );
        return page.evaluate(() => navigator.clipboard.readText());
      });

    const standalone = page.locator('.duxt-code').first();
    assert.equal(await copy(standalone), 'pwd');

    const group = page.locator('.duxt-code[data-duxt-tabs]');
    assert.equal(await copy(group), '$ echo hello\nhello\n');
    await group.getByRole('tab', { name: 'Session' }).click();
    assert.equal(await copy(group), ['echo \\', '  hello', 'pwd'].join('\n'));

    const muted = await standalone
      .locator('.duxt-code-header')
      .evaluate((header) => getComputedStyle(header).color);
    const mutedLines = (block: Locator, language = 'console') =>
      block
        .locator(`pre.language-${language} .line`)
        .evaluateAll(
          (lines, colour) =>
            lines.map(
              (line) =>
                getComputedStyle(line.querySelector('span') ?? line).color ===
                colour
            ),
          muted
        );
    assert.deepEqual(await mutedLines(standalone), [false, true]);
    assert.deepEqual(await mutedLines(group), [
      false,
      false,
      true,
      false,
      true
    ]);

    // MDC lowercases the language for Shiki. Only literal console opts in.
    await group.getByRole('tab', { name: 'Transcript' }).click();
    assert.equal(await copy(group), '$ pwd\n/home/reader\n');
    assert.deepEqual(await mutedLines(group, 'Console'), [false, false]);

    const preview = page
      .getByRole('tablist', { name: 'Example and source' })
      .locator('..');
    await preview.getByRole('tab', { name: 'Example' }).click();
    assert.equal(await copy(preview), 'echo hello');

    const markdown = await (await fetch(`${url}.md`)).text();
    assert.ok(
      markdown.includes('```console\n$ pwd\n/home/reader\n```'),
      markdown
    );
    assert.ok(
      markdown.includes('  hello\nhello\n$ pwd\n/home/reader'),
      markdown
    );
  } finally {
    await page.close();
  }
}
