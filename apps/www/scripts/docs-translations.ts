/**
 * Which translations of `docs/` no longer match their English original.
 *
 * `docs-translations.json` holds, for each translated file, the Git blob ID of
 * the original it was last translated from. `pnpm docs:translations` lists the
 * batch before a release and records it
 * (docs/11.contributing/1.releases.md).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Each file's text by its path in `docs/`. */
export type Docs = Record<string, string>;
/** Each translated file's original, by the translation's path in `docs/`. */
export type Recorded = Record<string, string>;

export const TRANSLATED = ['de', 'es', 'fr', 'pt'];

/** The ID Git gives the text, so `git diff <ID> <file>` shows what changed. */
export const originalHash = (text: string) =>
  createHash('sha1')
    .update(`blob ${Buffer.byteLength(text)}\0${text}`)
    .digest('hex');

const isTranslation = (path: string) =>
  TRANSLATED.some((locale) => path.startsWith(`${locale}/`));
const originalOf = (path: string) => path.slice(path.indexOf('/') + 1);

/** Contributors read English; the group's name in the sidebar is translated. */
export const isEnglishOnly = (original: string) =>
  /^(11\.contributing|99\.adr)\//.test(original) &&
  !original.endsWith('/.navigation.yml');

/** Why a translation may not exist, or nothing. */
function strayReason(files: Docs, path: string) {
  const original = originalOf(path);
  if (isEnglishOnly(original)) return 'this section is English only';
  if (!(original in files)) return `no English original docs/${original}`;
}

/** The translations a release still needs. */
export function pendingTranslations(files: Docs, recorded: Recorded) {
  const originals = Object.keys(files).filter(
    (path) => !isTranslation(path) && !isEnglishOnly(path)
  );
  return TRANSLATED.flatMap((locale) =>
    originals.flatMap((original) => {
      const path = `${locale}/${original}`;
      if (!(path in files)) return [{ locale, path, state: 'missing' }];
      return recorded[path] === originalHash(files[original]!)
        ? []
        : [{ locale, path, state: 'outdated' }];
    })
  );
}

/** What fails a pull request, by file. */
export function translationProblems(
  files: Docs,
  recorded: Recorded,
  intoMain: boolean
): string[] {
  const strays = Object.keys(files)
    .filter(isTranslation)
    .flatMap((path) => {
      const reason = strayReason(files, path);
      return reason ? [`docs/${path}: ${reason}`] : [];
    });
  const pending = intoMain ? pendingTranslations(files, recorded) : [];
  return [
    ...strays,
    ...pending.map(({ path, state }) => `docs/${path}: ${state}`)
  ];
}

/** `recorded` with the named files of `docs/` current, and without lost ones. */
export function recordCurrent(
  files: Docs,
  recorded: Recorded,
  names: string[]
): Recorded {
  const next = { ...recorded };
  for (const name of names) {
    const path = name.replace(/^docs\//, '');
    const reason =
      path in files && isTranslation(path)
        ? strayReason(files, path)
        : 'this is no translation in docs/';
    if (reason) throw new Error(`${name}: ${reason}`);
    next[path] = originalHash(files[originalOf(path)]!);
  }
  return Object.fromEntries(
    Object.entries(next)
      .filter(([path]) => path in files)
      .sort(([a], [b]) => (a < b ? -1 : 1))
  );
}

const root = join(import.meta.dirname, '..', '..', '..');
const STATE = join(import.meta.dirname, '..', 'docs-translations.json');

/** Everything in `docs/` that is translated: pages, partials, group names. */
export function readDocs(directory = join(root, 'docs')): Docs {
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((file) => [relative(directory, file).replaceAll('\\', '/'), file])
    .filter(([path]) => /(\.md|(^|\/)\.navigation\.yml)$/.test(path!))
    .map(([path, file]) => [path!, readFileSync(file!, 'utf8')] as const)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(files);
}

export const readRecorded = () =>
  JSON.parse(readFileSync(STATE, 'utf8')) as Recorded;

if (import.meta.main) {
  const names = process.argv.slice(2);
  const files = readDocs();
  const recorded = readRecorded();
  if (names.length) {
    const next = recordCurrent(files, recorded, names);
    writeFileSync(STATE, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`Recorded as current: ${names.length} translations.`);
  } else {
    const pending = pendingTranslations(files, recorded);
    for (const locale of TRANSLATED) {
      const batch = pending.filter((file) => file.locale === locale);
      if (batch.length) console.log(`\n${locale}: ${batch.length} files`);
      for (const { path, state } of batch) {
        const from = state === 'outdated' && recorded[path];
        console.log(
          `  ${state.padEnd(8)}  docs/${path}${from ? `  (git diff ${from.slice(0, 10)} docs/${originalOf(path)})` : ''}`
        );
      }
    }
    if (!pending.length) console.log('Every translation of docs/ is current.');
  }
}
