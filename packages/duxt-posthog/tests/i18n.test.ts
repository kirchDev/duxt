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
      readFileSync(join(localesDir, lang, 'duxt/posthog.json'), 'utf8')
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

it.each(['de', 'es', 'fr', 'pt'])('%s has exactly the English keys', (lang) =>
  expect([...messages(lang).keys()].sort()).toEqual(
    [...messages('en').keys()].sort()
  )
);

it('pt-BR only overrides', () => {
  const base = messages('pt');
  for (const [key, value] of messages('pt-BR')) {
    expect(base.has(key), key).toBe(true);
    expect(base.get(key), key).not.toBe(value);
  }
});

it('ships the keys the code names, and no other', () => {
  const used = new Set(code.match(/(?<=')duxt\.posthog\.[a-zA-Z.]+(?=')/g));
  expect([...used].sort()).toEqual([...messages('en').keys()].sort());
});
