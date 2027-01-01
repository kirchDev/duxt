import { expect, it } from 'vitest';
import { withClipboard } from '../scripts/browser.ts';

/** What every context of one browser reads and writes. */
let clipboard = '';

/** A check copies, waits for its button to say so and reads the text back. */
const copies = (text: string) => async () => {
  clipboard = text;
  await new Promise((resolve) => setTimeout(resolve, 20));
  return clipboard;
};

it('gives each check the text it copied', async () => {
  const texts = ['gitignore-sync init', 'sh install.sh', 'npx acme init'];
  const last = texts.at(-1);

  // Side by side, each of them reads what the last one copied.
  expect(await Promise.all(texts.map((text) => copies(text)()))).toEqual([
    last,
    last,
    last
  ]);
  expect(
    await Promise.all(texts.map((text) => withClipboard(copies(text))))
  ).toEqual(texts);
});

it('passes the clipboard on after a failure, which its own check reports', async () => {
  const fails = withClipboard(async () => {
    clipboard = 'half a copy';
    throw new Error('The button never said “Copied”');
  });
  const next = withClipboard(copies('npx acme init'));

  await expect(fails).rejects.toThrow('The button never said “Copied”');
  await expect(next).resolves.toBe('npx acme init');
});
