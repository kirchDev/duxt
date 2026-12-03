import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const localesDir = join(root, 'i18n/locales');

/** Every leaf key of a message tree, dotted. */
function keys(tree: unknown, prefix = ''): string[] {
  if (typeof tree !== 'object' || tree === null) return [prefix];
  return Object.entries(tree).flatMap(([key, value]) =>
    keys(value, prefix ? `${prefix}.${key}` : key)
  );
}

function messages(lang: string): string[] {
  const dir = join(localesDir, lang, 'duxt');
  return readdirSync(dir)
    .flatMap((file) => keys(JSON.parse(readFileSync(join(dir, file), 'utf8'))))
    .sort();
}

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return /\.(vue|ts)$/.test(entry.name) ? [readFileSync(full, 'utf8')] : [];
  });
}

/**
 * Keys built at runtime, which no literal search can see: each tail is a value
 * the document names. A new entry means a new computed key, and it should cost
 * a line here saying so.
 */
const COMPUTED = [
  // `duxt.openapi.in.${parameter.in}` — where a parameter goes.
  'duxt.openapi.in.',
  // `duxt.openapi.composition.${kind}` — the four JSON Schema combinators.
  'duxt.openapi.composition.',
  // `duxt.openapi.constraints.${key}` — one key per constraint keyword.
  'duxt.openapi.constraints.'
];

describe('the API reference’s own strings', () => {
  const english = messages('en');
  const code = [...sources(join(root, 'app')), ...sources(join(root, 'build'))];
  const used = new Set(
    code.flatMap(
      (file) => file.match(/duxt\.(?:openapi|bruno)\.[a-zA-Z][a-zA-Z.]*/g) ?? []
    )
  );

  it.each(readdirSync(localesDir).filter((lang) => lang !== 'en'))(
    '%s has exactly the English keys',
    (lang) => expect(messages(lang)).toEqual(english)
  );

  it('ships no key nothing reads', () => {
    const unread = english.filter(
      (key) =>
        !used.has(key) && !COMPUTED.some((prefix) => key.startsWith(prefix))
    );
    expect(unread).toEqual([]);
  });

  it('reads no key it does not ship', () => {
    const shipped = new Set(english);
    const missing = [...used].filter(
      (key) =>
        !shipped.has(key) &&
        !COMPUTED.some((prefix) => key.startsWith(prefix)) &&
        !COMPUTED.includes(`${key}.`) &&
        // A namespace read whole (`t('duxt.openapi')`) or a prefix in a comment.
        !english.some((name) => name.startsWith(`${key}.`))
    );
    expect(missing).toEqual([]);
  });
});
