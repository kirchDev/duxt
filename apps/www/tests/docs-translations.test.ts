import { expect, it } from 'vitest';
import {
  type Docs,
  originalHash,
  readDocs,
  readRecorded,
  type Recorded,
  recordCurrent,
  translationProblems
} from '../scripts/docs-translations.ts';

const LOCALES = ['de', 'es', 'fr', 'pt'];

/** An English tree with every translation, all of them recorded as current. */
function current(original: Docs) {
  const files: Docs = { ...original };
  const recorded: Recorded = {};
  for (const [path, text] of Object.entries(original))
    for (const locale of LOCALES) {
      files[`${locale}/${path}`] = `${locale}: ${text}`;
      recorded[`${locale}/${path}`] = originalHash(text);
    }
  return { files, recorded };
}

const intro = '02.writing/1.intro.md';
const added = '02.writing/2.added.md';

it('asks for a missing or outdated translation only before a release', () => {
  const { files, recorded } = current({ [intro]: 'Write a page.\n' });
  expect(translationProblems(files, recorded, true)).toEqual([]);

  files[intro] = 'Write one page.\n';
  files[added] = 'A new page.\n';
  expect(translationProblems(files, recorded, false)).toEqual([]);
  expect(translationProblems(files, recorded, true).sort()).toEqual(
    LOCALES.flatMap((locale) => [
      expect.stringMatching(`^docs/${locale}/${intro}: outdated`),
      expect.stringMatching(`^docs/${locale}/${added}: missing`)
    ])
  );
});

it.each([false, true])(
  'refuses a translation that cannot stay, into main: %s',
  (intoMain) => {
    const { files, recorded } = current({
      [intro]: 'Write a page.\n',
      '11.contributing/.navigation.yml': 'title: Contributing\n'
    });
    files['11.contributing/3.checks.md'] = 'Checks.\n';
    files['99.adr/0001-a.md'] = 'A decision.\n';
    // English only: neither page is ever missing in another language.
    expect(translationProblems(files, recorded, intoMain)).toEqual([]);

    files['fr/02.writing/9.gone.md'] = 'Sans original.\n';
    files['de/11.contributing/3.checks.md'] = 'Prüfungen.\n';
    files['pt/99.adr/0001-a.md'] = 'Uma decisão.\n';
    expect(translationProblems(files, recorded, intoMain).sort()).toEqual([
      expect.stringMatching(
        /^docs\/de\/11\.contributing\/3\.checks\.md: .*English only/
      ),
      expect.stringMatching(
        /^docs\/fr\/02\.writing\/9\.gone\.md: .*no English original/
      ),
      expect.stringMatching(/^docs\/pt\/99\.adr\/0001-a\.md: .*English only/)
    ]);
  }
);

it('records only the named translations as current', () => {
  const { files, recorded } = current({ [intro]: 'Write a page.\n' });
  files[intro] = 'Write one page.\n';
  const next = recordCurrent(files, recorded, [
    `docs/de/${intro}`,
    `docs/es/${intro}`
  ]);
  expect(translationProblems(files, next, true)).toEqual([
    `docs/fr/${intro}: outdated`,
    `docs/pt/${intro}: outdated`
  ]);
});

it('forgets a translation that is gone', () => {
  const { files, recorded } = current({ [intro]: 'a\n', [added]: 'b\n' });
  for (const path of [added, ...LOCALES.map((locale) => `${locale}/${added}`)])
    delete files[path];
  const next = recordCurrent(files, recorded, [`docs/de/${intro}`]);
  expect(Object.keys(next)).toEqual(
    LOCALES.map((locale) => `${locale}/${intro}`)
  );
});

it.each([
  ['an English page', `docs/${intro}`],
  ['a page that is not translated yet', `docs/de/${added}`],
  ['a page that is English only', 'docs/de/99.adr/0001-a.md'],
  ['a translation without an original', 'docs/de/9.gone.md']
])('refuses to record %s', (_case, name) => {
  const { files, recorded } = current({ [intro]: 'a\n' });
  files[added] = 'b\n';
  files['99.adr/0001-a.md'] = 'c\n';
  files['de/99.adr/0001-a.md'] = 'c\n';
  files['de/9.gone.md'] = 'd\n';
  expect(() =>
    recordCurrent(files, recorded, [`docs/de/${intro}`, name])
  ).toThrow(name);
});

it('keeps the translations of this repository in order', () => {
  const files = readDocs();
  for (const path of ['index.md', '_partials/install.md'])
    expect(files).toHaveProperty([`de/${path}`]);
  expect(files).toHaveProperty(['de/11.contributing/.navigation.yml']);
  expect(
    translationProblems(
      files,
      readRecorded(),
      // Set by GitHub on a pull request, and empty everywhere else.
      process.env.GITHUB_BASE_REF === 'main'
    )
  ).toEqual([]);
});
