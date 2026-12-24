import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const localesDir = join(root, 'i18n/locales');

/** Every message of a language, by its dotted key. */
function messages(lang: string): Map<string, string> {
  const found = new Map<string, string>();
  const walk = (node: unknown, path: string) => {
    if (typeof node === 'string') return found.set(path, node);
    for (const [key, value] of Object.entries(node as object))
      walk(value, path ? `${path}.${key}` : key);
  };
  walk(
    JSON.parse(
      readFileSync(join(localesDir, lang, 'duxt/gallery.json'), 'utf8')
    ),
    ''
  );
  return found;
}

const code = readdirSync(join(root, 'app'), {
  recursive: true,
  withFileTypes: true
})
  .filter((entry) => /\.(?:vue|ts)$/.test(entry.name))
  .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
  .join('\n');

// The translations are compared in `packages/duxt/tests/i18n-parity.test.ts`,
// for every package at once.
it('ships the keys the code names, and no other', () => {
  // `KEYS` names the ones a site can override, without their prefix.
  const listed = /const KEYS = \[([^\]]*)\]/.exec(code)?.[1] ?? '';
  const used = new Set([
    ...(code.match(/(?<=')duxt\.gallery\.[a-zA-Z.]+(?=')/g) ?? []),
    ...(listed.match(/\w+/g) ?? []).map((key) => `duxt.gallery.${key}`)
  ]);
  expect([...used].sort()).toEqual([...messages('en').keys()].sort());
});
