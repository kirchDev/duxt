import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { ELSEWHERE, SURFACES } from '../scripts/locale-surfaces.ts';

/**
 * Every file that reads content, against the table of the surfaces.
 *
 * The rule for a missing translation was broken in one reader after another,
 * each time in one no check had asked. A new reader therefore has to be entered
 * in `SURFACES`, which `check:locales` requests on a build, or in `ELSEWHERE`
 * with the check that covers it.
 *
 * It finds direct calls by name. A query under another name, or a new caller of
 * a composable that reads for it (`useDuxtNavigation`, `useWikiPages`), gets
 * past it.
 */
const packages = fileURLToPath(new URL('../../../packages', import.meta.url));
const READS =
  /\b(?:queryCollection\w*|readContentCache(?:At)?|useSearchCollection|duxtPublicPages|llmsPages|duxtScopedPage|duxtDocPage|duxtFeedItems|sourcesForRoute|localeChain)(?:<[^(]*>)?\(/;

const readers = globSync('*/**/*.{ts,vue}', {
  cwd: packages,
  exclude: (path) =>
    /(?:^|\/)(?:node_modules|tests|scripts|dist|\.nuxt|\.output|\.data)$/.test(
      String(path)
    )
})
  .map((file) => file.replaceAll('\\', '/'))
  // Comments name these functions too.
  .filter((file) =>
    READS.test(
      readFileSync(`${packages}/${file}`, 'utf8').replace(
        /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm,
        ''
      )
    )
  )
  .sort();

const listed = new Set(
  [...Object.values(SURFACES), ...Object.values(ELSEWHERE)].flatMap(
    ({ files }) => files as string[]
  )
);

it('finds the readers it is looking for', () => {
  expect(readers).toContain('duxt/server/utils/mcp-docs.ts');
  expect(readers).toContain('duxt/app/components/DuxtContentPage.vue');
});

it('has every file that calls a reader by name in the table', () => {
  expect(readers.filter((file) => !listed.has(file))).toEqual([]);
});

it('names no file that is gone', () => {
  expect(
    [...listed].filter((file) => !globSync(file, { cwd: packages }).length)
  ).toEqual([]);
});
