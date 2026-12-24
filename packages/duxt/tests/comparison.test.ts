import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Text, h } from 'vue';
import type { VNode } from 'vue';
import {
  duxtComparisonHeading,
  duxtComparisonHighlight,
  duxtComparisonSameHead,
  duxtComparisonSections,
  duxtComparisonTable
} from '../app/utils/comparison';
import { comparisonTables } from '../build/content/comparison-markdown';
import { interfaceLocales } from '../build/config/interface-locales';
import {
  comparisonMessages,
  comparisonWords
} from '../build/content/comparison-words';
import { duxtSearchSections } from '../build/search/search-records';

type Node = [string, Record<string, unknown>, ...(Node | string)[]];

/** What Content stores for a page: the parser it ships, in its own shape. */
async function parse(markdown: string): Promise<{ value: Node[] }> {
  const require = createRequire(import.meta.url);
  const content = createRequire(require.resolve('@nuxt/content'));
  const { parseMarkdown } = await import(
    pathToFileURL(
      join(dirname(content.resolve('@nuxtjs/mdc')), 'runtime/index.js')
    ).href
  );
  const { fromHast } = await import(
    pathToFileURL(content.resolve('minimark/hast')).href
  );
  return fromHast((await parseMarkdown(markdown)).body);
}

const table = (...rows: string[]) =>
  [
    '::comparison{highlight="acme"}',
    '| Feature | acme | other |',
    '| :-- | :-- | --: |',
    ...rows,
    '::'
  ].join('\n');

const english = () => 'en-GB';

describe('an answer in a table cell', () => {
  /** The cells of the one body row, as tags and text. */
  const cells = async (row: string) => {
    const [block] = (await parse(table(row))).value;
    const body = (block![2] as Node)[3] as Node;
    return (body[2] as Node)
      .slice(2)
      .map((cell) =>
        (cell as Node)
          .slice(2)
          .map((node) =>
            Array.isArray(node) ? [node[0], ...node.slice(2)] : node
          )
      );
  };

  it('parses bare, beside a pipe and before text', async () => {
    expect(await cells('| Offline | :yes | :no |')).toEqual([
      ['Offline'],
      [['yes']],
      [['no']]
    ]);
    expect(await cells('|Offline|:yes|:no|')).toEqual([
      ['Offline'],
      [['yes']],
      [['no']]
    ]);
    expect(await cells('| Offline | :yes, since 2.0 | :no yet |')).toEqual([
      ['Offline'],
      [['yes'], ', since 2.0'],
      [['no'], ' yet']
    ]);
  });

  it('keeps Markdown and an escaped pipe in the explanation', async () => {
    expect(
      await cells('| Updates | :partly[only with `--auto`] | :no[a \\| b] |')
    ).toEqual([
      ['Updates'],
      [['partly', 'only with ', ['code', {}, '--auto']]],
      [['no', 'a | b']]
    ]);
  });

  it('keeps a direct citation beside a mark and a note inside it', async () => {
    expect(
      await cells(
        '| Offline | :yes [Source](/a) | :partly[One visit. [Source](/b)] |'
      )
    ).toEqual([
      ['Offline'],
      [['yes'], ' ', ['a', 'Source']],
      [['partly', 'One visit. ', ['a', { href: '/b' }, 'Source']]]
    ]);
  });

  it('is not found inside a word or a time', async () => {
    expect(await cells('| x:yes | 10:30 | a:no |')).toEqual([
      ['x:yes'],
      ['10:30'],
      ['a:no']
    ]);
  });
});

describe('the Markdown export', () => {
  it('is a normal table with the words and the explanations', () => {
    expect(
      comparisonTables(
        `Before\n\n${table(
          '| Offline | :yes | :no |',
          '|Tight|:yes|:no[]|',
          '| Updates | :yes, since 2 | :partly[only with `--auto`] |',
          '| Links | :no[see [the docs](/x) \\| `]`] | :yes{a="b"}[why] |',
          '| Licence | MIT | GPL |'
        )}\n\nAfter`,
        english
      )
    ).toBe(
      [
        'Before',
        '',
        '| Feature | acme | other |',
        '| :-- | :-- | --: |',
        '| Offline | Yes | No |',
        '|Tight|Yes|No|',
        '| Updates | Yes, since 2 | Partly (only with `--auto`) |',
        '| Links | No (see [the docs](/x) \\| `]`) | Yes (why) |',
        '| Licence | MIT | GPL |',
        '',
        'After'
      ].join('\n')
    );
  });

  it('speaks the language of the page', () => {
    const row = '| Offline | :yes | :partly[nur so] |';
    expect(comparisonTables(table(row), () => 'de-DE')).toContain(
      '| Offline | Ja | Teilweise (nur so) |'
    );
    // A language the layer has no words for.
    expect(comparisonWords('is-IS')).toEqual(comparisonWords('en'));
  });

  it('knows the words of every language the layer ships', () => {
    const whole = interfaceLocales.filter(({ tags }) => tags.length === 1);
    expect(Object.keys(comparisonMessages).sort()).toEqual(
      whole.map(({ tags }) => tags[0]!).sort()
    );
    expect(comparisonWords('ja-JP').yes).toBe('はい');
    expect(comparisonWords('de-CH')).toEqual(comparisonWords('de-DE'));
  });

  it('keeps the two Chinese scripts apart', () => {
    for (const code of ['zh', 'zh-CN', 'zh-Hans', 'zh-SG'])
      expect(comparisonWords(code), code).toEqual(comparisonWords('zh-CN'));
    for (const code of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant'])
      expect(comparisonWords(code), code).toEqual(comparisonWords('zh-TW'));
    expect(comparisonMessages['zh-CN']!.duxt.page.comparison.explain).not.toBe(
      comparisonMessages['zh-TW']!.duxt.page.comparison.explain
    );
  });

  it.each([
    ['en', 'Unknown'],
    ['de-DE', 'Unbekannt'],
    ['es', 'Desconocido'],
    ['fr', 'Inconnu'],
    ['pt-BR', 'Desconhecido'],
    ['ja-JP', '不明'],
    ['is-IS', 'Unknown']
  ])('exports an explicit unknown answer in %s', (locale, word) => {
    expect(
      comparisonTables(
        table(
          '| Offline | :unknown | :unknown[No public data.] |',
          '| Notes | unknown | |'
        ),
        () => locale
      )
    ).toContain(
      `| Offline | ${word} | ${word} (No public data.) |\n| Notes | unknown | |`
    );
  });

  it('drops attributes written as YAML', () => {
    expect(
      comparisonTables(
        '::comparison\n---\nhighlight: acme\n---\n| A | acme |\n| - | - |\n::',
        english
      )
    ).toBe('| A | acme |\n| - | - |');
  });

  it('leaves code, words with a colon and other blocks alone', () => {
    const row = '| `:yes` | x:no | :yes-no \\:no |';
    expect(comparisonTables(table(row), english)).toContain(row);
    for (const markdown of [
      `\`\`\`mdc\n${table('| a | :yes | :no |')}\n\`\`\``,
      'Is it :yes or :no?',
      '::comparison\n| a | :yes |'
    ])
      expect(
        comparisonTables(markdown, () => {
          throw new Error('asked for a locale without a table');
        })
      ).toBe(markdown);
  });
});

it('puts the words and separate cells into the search records', async () => {
  const body = await parse(
    table(
      '| Updates | :yes | :partly[with `--auto`] |',
      '| Offline | :unknown | :unknown[No public data] |',
      '| Licence | MIT | GPL |'
    )
  );
  const content = (locale: string) =>
    duxtSearchSections({ title: 'Compare', body }, locale)[0]!.content;
  expect(content('en')).toBe(
    'Feature acme other Updates Yes Partly with --auto Offline Unknown Unknown No public data Licence MIT GPL'
  );
  expect(content('de')).toContain('Updates Ja Teilweise with --auto');
  expect(content('pt-BR')).toContain(
    'Offline Desconhecido Desconhecido No public data'
  );
  expect(content('is-IS')).toBe(content('en'));
});

describe('the table read off the slot', () => {
  const text = (nodes: (VNode | string)[]) =>
    nodes.map((node) => (typeof node === 'string' ? h(Text, node) : node));
  /** A component as MDC renders one: the tag noted on it, children in a slot. */
  const mdc = (tag: string, props: object, ...nodes: (VNode | string)[]) =>
    h({ tag, render: () => null } as never, props, {
      default: () => text(nodes)
    });
  const read = (element: typeof mdc) =>
    duxtComparisonTable(
      element(
        'table',
        {},
        element(
          'thead',
          {},
          element(
            'tr',
            {},
            element('th', {}),
            element('th', { align: 'left' }, element('a', {}, ' Acme ')),
            element('th', { align: 'right' }, element('img', { alt: 'Other' }))
          )
        ),
        element(
          'tbody',
          {},
          element(
            'tr',
            {},
            element('td', {}, 'Licence'),
            element('td', {}, 'MIT'),
            element('td', { align: 'center' }, 'GPL')
          )
        )
      )
    )!;

  it.each([
    ['components', mdc],
    [
      'plain elements',
      ((tag, props, ...nodes) => h(tag, props, text(nodes))) as typeof mdc
    ]
  ])('reads %s', (_name, element) => {
    const { head, rows } = read(element);
    expect(head.map(({ text, align }) => [text, align])).toEqual([
      ['', undefined],
      ['Acme', undefined],
      ['Other', 'end']
    ]);
    expect(rows.map((row) => row.map(({ text }) => text))).toEqual([
      ['Licence', 'MIT', 'GPL']
    ]);
    expect(rows[0]![2]!.align).toBeUndefined();
  });

  it('groups the rows under a row that names no product', () => {
    const cell = (value: string | VNode = '') => ({
      nodes: text(value ? [value] : []),
      text: typeof value === 'string' ? value : ''
    });
    const mark = h({ render: () => null });
    const sections = duxtComparisonSections([
      [cell('Offline'), cell(mark), cell(mark)],
      [cell('Cost'), cell(), cell(' ')],
      [cell('Price'), cell('Free'), cell()],
      // An answer has no text of its own, and is still an answer.
      [cell('Trial'), cell(mark), cell()]
    ]);

    expect(
      sections.map(({ title, rows }) => [
        title?.text,
        rows.map(([feature]) => feature!.text)
      ])
    ).toEqual([
      [undefined, ['Offline']],
      ['Cost', ['Price', 'Trial']]
    ]);
  });

  it('is nothing for another block', () => {
    expect(duxtComparisonTable(mdc('p', {}, 'Text'))).toBeUndefined();
  });

  it('highlights a product by name, and nothing for an unknown one', () => {
    const { head } = read(mdc);
    expect(duxtComparisonHighlight(head, 'acme')).toBe(1);
    expect(duxtComparisonHighlight(head, 'other')).toBe(2);
    expect(duxtComparisonHighlight(head, 'nobody')).toBe(-1);
    expect(duxtComparisonHighlight(head, '')).toBe(-1);
    expect(duxtComparisonHighlight(head, undefined)).toBe(-1);
    expect(duxtComparisonHighlight([{ text: 'Feature' }], 'feature')).toBe(-1);
  });

  it('reads a heading between the tables as the section it names', () => {
    expect(
      duxtComparisonHeading(mdc('h2', { id: 'cost' }, 'Cost'))
    ).toMatchObject({ id: 'cost', level: 2, text: 'Cost' });
    expect(duxtComparisonHeading(mdc('h4', {}, 'Cost'))).toMatchObject({
      id: undefined,
      level: 4
    });
    // Neither a heading the outline leaves out nor any other block.
    expect(duxtComparisonHeading(mdc('h5', {}, 'Cost'))).toBeUndefined();
    expect(duxtComparisonHeading(mdc('p', {}, 'Cost'))).toBeUndefined();
  });

  it('joins tables that name the same products, whatever their first cell', () => {
    const head = (...names: string[]) => names.map((text) => ({ text }));
    expect(
      duxtComparisonSameHead(
        head('Feature', 'acme', 'other'),
        head('', 'acme', 'other')
      )
    ).toBe(true);
    expect(
      duxtComparisonSameHead(
        head('Feature', 'acme', 'other'),
        head('Feature', 'other', 'acme')
      )
    ).toBe(false);
    expect(
      duxtComparisonSameHead(
        head('Feature', 'acme'),
        head('Feature', 'acme', 'other')
      )
    ).toBe(false);
  });
});

it('uses a square, shadow-free tint for the highlighted column', () => {
  const component = readFileSync(
    fileURLToPath(
      new URL('../app/components/content/Comparison.vue', import.meta.url)
    ),
    'utf8'
  );
  const tint = /const frame\s*=\s*'([^']*)'/.exec(component)?.[1];
  expect(tint).toMatch(/\bbg-primary\/\d+/);
  expect(tint).not.toMatch(/(^|[\s:])(rounded|shadow)/);
});
