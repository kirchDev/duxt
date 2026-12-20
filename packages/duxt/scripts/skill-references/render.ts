import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { createJiti } from 'jiti';
import type { DuxtGeneratedTocLink } from '../../app/utils/generated-toc.ts';
import {
  code,
  declarations,
  landingRuntime,
  mdcComponents,
  stringConstant,
  verifyPageControlBindings
} from './declarations.ts';
import type { Field } from './declarations.ts';
import { pageShape, readVersion, schemaType } from './schema.ts';

export const topics = {
  'pages.md': 'Pages and frontmatter',
  'components.md': 'Markdown components',
  'navigation.md': 'Navigation, links and translations',
  'site-configuration.md': 'Site configuration',
  'landing.md': 'Landing pages'
} as const;

const generatedPage = new Set([
  'id',
  'stem',
  'extension',
  'meta',
  'path',
  'body',
  'rawbody',
  'lastUpdated',
  'contributors',
  'release',
  'releaseDateLabel',
  'compare'
]);
const generatedConfig = new Set([
  'resolvedSources',
  'resolvedPageTypes',
  'layerVersion',
  'layerHomepage',
  'layerRepository'
]);
const navKeys = new Set([
  'navigation',
  'icon',
  'navigationRank',
  'navigationGroup',
  'redirectFrom',
  'editions'
]);
const actionTypes = ['DuxtText', 'DuxtLink', 'DuxtAction', 'DuxtBadge'];

function tableCell(value: string) {
  return value.replaceAll('|', '\\|');
}

function fieldTable(fields: Field[], mode: 'page' | 'config' | 'prop') {
  const name =
    mode === 'page' ? 'Field' : mode === 'config' ? 'Setting' : 'Prop';
  return [
    `| ${name} | Type | ${mode === 'page' ? 'Stored row' : 'Input'} | Default |`,
    '| --- | --- | --- | --- |',
    ...fields.map(
      (field) =>
        `| ${code(field.name)} | ${tableCell(code(field.type))} | ${field.required ? 'Required' : 'Optional'} | ${field.default === undefined ? '—' : tableCell(code(field.default))} |`
    )
  ].join('\n');
}

function defaultFields(
  fields: Field[],
  defaults: Record<string, unknown>,
  partial = false
) {
  return fields.map((field) => ({
    ...field,
    required: !partial && field.required,
    default: Object.hasOwn(defaults, field.name)
      ? JSON.stringify(defaults[field.name])
      : undefined
  }));
}

function shapes(
  source: ReturnType<typeof declarations>,
  names: string[],
  followDependencies = false
) {
  return '```ts\n' + source.shapes(names, followDependencies) + '\n```';
}

function componentTable(components: ReturnType<typeof mdcComponents>): string {
  const rows = components.map(({ name, props, slots }) => {
    const input = props.map((prop) =>
      [
        code(prop.name),
        prop.required ? '(required)' : '',
        code(prop.type),
        prop.default === undefined ? '' : `= ${code(prop.default)}`
      ]
        .filter(Boolean)
        .join(' ')
    );
    return `| ${code(name)} | ${tableCell(input.join(', ')) || '—'} | ${slots.map(code).join(', ') || '—'} |`;
  });
  const related = components.flatMap(({ name, relatedTypes }) =>
    relatedTypes.map(
      (declaration) => `- ${code(name)} uses ${code(declaration)}.`
    )
  );
  return [
    [
      '| Component | Props (optional unless marked) | Slots |',
      '| --- | --- | --- |',
      ...rows
    ].join('\n'),
    ...related
  ].join('\n\n');
}

async function pageControlExample(
  layer: string,
  loader: ReturnType<typeof createJiti>
) {
  verifyPageControlBindings(layer);
  const file = join(layer, 'app/utils/page-controls.ts');
  const { duxtPageControls, duxtPageSearchable } = await loader.import<{
    duxtPageControls(
      page: { toc?: boolean | { maxDepth: number }; breadcrumb?: boolean },
      site?: { toc?: boolean; breadcrumb?: boolean; tocMaxDepth?: number }
    ): { toc: boolean; breadcrumb: boolean; tocMaxDepth: number };
    duxtPageSearchable(page: { path: string; search: boolean }): boolean;
  }>(file);
  const defaults = duxtPageControls({});
  const site = { toc: false, breadcrumb: false, tocMaxDepth: 5 };
  const inherited = duxtPageControls({}, site);
  const enabled = duxtPageControls({ toc: true, breadcrumb: true }, site);
  const deeper = duxtPageControls({ toc: { maxDepth: 6 } }, site);
  const searchable = duxtPageSearchable({ path: '/install', search: false });
  const headingLevels = [1, 2, 3, 4, 5, 6].filter((maxDepth) =>
    [2, 3].every(
      (tocMaxDepth) =>
        duxtPageControls({ toc: { maxDepth } }, { tocMaxDepth }).tocMaxDepth ===
        maxDepth
    )
  );
  const outlineFile = join(layer, 'app/utils/generated-toc.ts');
  const { authoredToc } = await loader.import<{
    authoredToc(body: unknown, maximumDepth: number): DuxtGeneratedTocLink[];
  }>(outlineFile);
  const headings = [2, 3, 4, 5, 6].map((depth) => ({
    id: 'h' + depth,
    text: 'Heading ' + depth,
    depth
  }));
  // Model the stored h3 TOC so higher limits exercise recovery from the AST.
  const body = {
    toc: { depth: 2, searchDepth: 2, links: headings.slice(0, 2) },
    value: headings.map(({ id, text }) => [id, { id }, text])
  };
  const ids = (links: DuxtGeneratedTocLink[]): string[] =>
    links.flatMap(({ id, children }) => [id, ...ids(children ?? [])]);
  for (const maximumDepth of headingLevels) {
    const actual = ids(authoredToc(body, maximumDepth));
    const expected = headings
      .filter(({ depth }) => depth <= maximumDepth)
      .map(({ id }) => id);
    if (!isDeepStrictEqual(actual, expected)) {
      throw new Error(
        `${outlineFile}: toc.maxDepth ${maximumDepth} produces [${actual}] instead of [${expected}]`
      );
    }
  }
  return [
    `The default TOC is ${defaults.toc ? 'visible' : 'hidden'} through ${code('h' + defaults.tocMaxDepth)}. With ${code('duxt.toc.enabled: false')} and ${code('duxt.breadcrumb: false')}, omitting both fields gives ${code('toc: ' + inherited.toc)} and ${code('breadcrumb: ' + inherited.breadcrumb)}. Setting both fields to ${code('true')} gives ${code('toc: ' + enabled.toc)} and ${code('breadcrumb: ' + enabled.breadcrumb)}.`,
    `Accepted ${code('toc.maxDepth')} values: ${headingLevels.map((level) => code(String(level))).join(', ') || 'none'}. In the same example, ${code('toc: { maxDepth: 6 }')} gives ${code('toc: ' + deeper.toc)} and a depth of ${code('h' + deeper.tocMaxDepth)}. ${code('search: false')} on ${code('/install')} ${searchable ? 'includes the page in' : 'excludes the page from'} Duxt discovery.`
  ].join(' ');
}

async function redirectExample(
  layer: string,
  loader: ReturnType<typeof createJiti>
) {
  const pages = [
    {
      path: '/sdk/v2/install',
      collection: 'sdk',
      content: { redirectFrom: ['/setup'] }
    }
  ];
  const sources = [{ collection: 'sdk', prefix: '/sdk/v2' }];
  const { pageRedirectRuleSets } = await loader.import<{
    pageRedirectRuleSets(
      rows: typeof pages,
      manifest: typeof sources,
      editions: string[],
      locales: string[]
    ): {
      frontmatter: Record<
        string,
        { redirect: { to: string; statusCode: number } }
      >;
    };
  }>(join(layer, 'modules/redirects.ts'));
  const { frontmatter } = pageRedirectRuleSets(pages, sources, [], ['fr']);
  const rules = Object.entries(frontmatter).map(
    ([from, { redirect }]) =>
      `${code(from)} → ${code(redirect.to)} (${redirect.statusCode})`
  );
  return `For a page at ${code('/sdk/v2/install')} in a source with prefix ${code('/sdk/v2')} and locale ${code('fr')}, ${code("redirectFrom: ['/setup']")} produces ${rules.join(', ') || 'no redirects'}.`;
}

async function editionExample(
  layer: string,
  loader: ReturnType<typeof createJiti>
) {
  const pages = [
    {
      path: '/js/install',
      collection: 'js',
      content: { editions: { go: '/setup' } }
    },
    { path: '/go/setup', collection: 'go', content: {} }
  ];
  const sources = [
    { collection: 'js', prefix: '/js', edition: 'js', isDefault: true },
    { collection: 'go', prefix: '/go', edition: 'go', isDefault: true }
  ];
  type EditionPage = {
    targets: Record<string, Record<string, { to: string }>>;
  };
  const { editionCounterparts } = await loader.import<{
    editionCounterparts(
      rows: typeof pages,
      manifest: typeof sources,
      editions: string[]
    ): Record<string, Record<string, EditionPage>>;
  }>(join(layer, 'build/sources/edition-counterparts.ts'));
  const table = editionCounterparts(pages, sources, ['js', 'go']);
  const target = table['/js/install']?.['']?.targets.go?.['']?.to;
  return `With a page at ${code('/go/setup')} in the Go edition, ${code('editions: { go: /setup }')} on ${code('/js/install')} resolves to ${target ? code(target) : 'no counterpart'}.`;
}

async function navigationExample(
  layer: string,
  loader: ReturnType<typeof createJiti>,
  ordering: { rank: boolean; group: boolean }
) {
  const file = join(layer, 'app/utils/navigation-order.ts');
  interface Item {
    path: string;
    title: string;
    navigationRank?: number;
    navigationGroup?: string;
    children?: Item[];
  }
  const { orderedNavigation } = await loader.import<{
    orderedNavigation(items: Item[]): Item[];
  }>(file);
  const siblings: Item[] = [
    { path: '/install', title: 'Install' },
    {
      path: '/advanced',
      title: 'Advanced',
      ...(ordering.group && { navigationGroup: 'More' })
    },
    {
      path: '/start',
      title: 'Start',
      ...(ordering.rank && { navigationRank: 1 })
    }
  ];
  const items = orderedNavigation(siblings);
  const formatted = items
    .map(({ title, children }) =>
      children?.length
        ? `${title} (${children.map((child) => child.title).join(', ')})`
        : title
    )
    .join(', ');

  const { resolveDocumentationPath } = await loader.import<{
    resolveDocumentationPath(path: string, prefix: string): string;
  }>(join(layer, 'app/utils/documentation-link.ts'));
  const group = ordering.group ? ' (group More)' : '';
  const rank = ordering.rank ? ' (rank 1)' : '';
  return `For siblings Install, Advanced${group} and Start${rank}, the order is ${formatted}. In a source with prefix ${code('/sdk')}, ${code('/install#cli')} resolves to ${code(resolveDocumentationPath('/install#cli', '/sdk'))} and ${code('~/help')} resolves to ${code(resolveDocumentationPath('~/help', '/sdk'))} before localization.`;
}

export async function renderReferences(root: string) {
  const layer = join(root, 'packages/duxt');
  const version = readVersion(layer);
  const loader = createJiti(import.meta.url, {
    fsCache: false,
    moduleCache: false
  });
  const { fields, required } = await pageShape(layer);
  const source = declarations(layer);
  const components = mdcComponents(layer);
  const terminal = components.find(({ terminal }) => terminal)?.terminal;
  const home = landingRuntime(layer);
  const sourcesFile = join(layer, 'build/sources/sources.ts');
  const drafts = stringConstant(sourcesFile, 'DRAFTS');
  const partials = stringConstant(sourcesFile, 'PARTIALS');
  const defaultsFile = join(layer, 'app/utils/duxt-config.ts');
  const { duxtDefaults } = await loader.import<{
    duxtDefaults: Record<string, unknown>;
  }>(defaultsFile);
  if (!duxtDefaults || typeof duxtDefaults !== 'object')
    throw new Error(`${defaultsFile}: missing duxtDefaults`);
  const landingDefaults = duxtDefaults.landing ?? {};
  if (typeof landingDefaults !== 'object')
    throw new Error(`${defaultsFile}: invalid landing defaults`);
  const configFields = defaultFields(
    source.fields('DuxtConfig'),
    duxtDefaults,
    true
  );
  const landingFields = defaultFields(
    source.fields('DuxtLanding'),
    landingDefaults as Record<string, unknown>
  );
  const pageFields = Object.entries(fields).map(([name, schema]) => ({
    name,
    type: schemaType(schema),
    required: required.includes(name),
    default:
      schema.default === undefined ? undefined : JSON.stringify(schema.default)
  }));
  const authorFields = pageFields.filter(
    ({ name }) => !generatedPage.has(name)
  );

  const versionLine = `Source version ${code(`duxt@v${version}`)}. <!-- duxt-release -->\n\nThe matching Duxt release tag identifies the published reference set. Copies from development commits are unpublished snapshots.`;
  const result = {
    'pages.md': [
      '## Frontmatter in the core page collection',
      'Write YAML frontmatter on a Markdown page. The table shows the merged page schema and its defaults. The parser can populate required storage fields. Write a title and description explicitly so Duxt has the labels and summaries it needs.',
      'Set `navigation: false` to hide the sidebar entry. Content’s stored navigation schema lists three required object keys. Its navigation renderer merges individual overrides, so an author can supply just the key to change, for example `navigation: { title: Setup }`.',
      fieldTable(authorFields, 'page'),
      `Development includes drafts matching ${code(drafts)}. Production excludes them. The default partial exclusion is ${code(partials)}. Both globs can be overridden on a source.`,
      await pageControlExample(layer, loader),
      '### Build-populated and generated page data',
      fieldTable(
        pageFields.filter(({ name }) => generatedPage.has(name)),
        'page'
      ),
      'Site collections and integrations may add fields. Verify those fields in the target schema.'
    ],
    'components.md': [
      '## Public Markdown components',
      'These core MDC names can be used in Markdown. Use a block such as `::callout` for a component with a body. Use the slot names below when supplying named Markdown content. Ordinary Markdown is rendered by the internal prose components. Duxt’s release-note and devtools pages also use internal renderers.',
      componentTable(
        components.filter(({ name }) => !name.startsWith('landing-'))
      ),
      ...(terminal
        ? [
            '### Terminal input',
            'Use literal strings for text in Markdown terminal steps.',
            ...terminal.notes,
            shapes(source, terminal.inputTypes, true)
          ]
        : []),
      'Use an ordered list inside `steps`, fenced code blocks inside `code-group`, `tab` children inside `tab-group` and `accordion-item` children inside `accordion`. Use a `mermaid` fence or put the diagram in the `mermaid` component. Use `:partial{name="install"}` to include an `install.md` partial, with locale fallback.',
      'Home-page components are listed in [Landing pages](landing.md). A site or companion layer can register additional components.'
    ],
    'navigation.md': [
      '## Page fields and link forms',
      fieldTable(
        authorFields.filter(({ name }) => navKeys.has(name)),
        'page'
      ),
      await navigationExample(layer, loader, {
        rank: Object.hasOwn(fields, 'navigationRank'),
        group: Object.hasOwn(fields, 'navigationGroup')
      }),
      'Numeric prefixes set the default file order. Folder metadata is written in `.navigation.yml`.',
      ...(Object.hasOwn(fields, 'redirectFrom')
        ? [await redirectExample(layer, loader)]
        : []),
      ...(Object.hasOwn(fields, 'editions')
        ? [await editionExample(layer, loader)]
        : []),
      'The site can supply menus in `duxt.navigation` and a documentation section row in `duxt.sections`. Their objects use these shapes.',
      shapes(source, ['DuxtText', 'DuxtLink', 'DuxtSection']),
      'A source can specify separate locale paths, repositories and refs. Work with the target source’s fallback chain when moving translated pages.'
    ],
    'site-configuration.md': [
      '## Core app configuration',
      'Set these options under `duxt` in the consuming site’s `app/app.config.ts`. The table shows the partial input and Duxt’s built-in defaults. Nuxt can concatenate arrays supplied by multiple layers before Duxt merges the result. Duxt replaces its default arrays with configured arrays and merges object keys.',
      fieldTable(
        configFields.filter(({ name }) => !generatedConfig.has(name)),
        'config'
      ),
      'The build populates the following app configuration fields.',
      fieldTable(
        configFields.filter(({ name }) => generatedConfig.has(name)),
        'config'
      ),
      '### Common input shapes',
      shapes(source, [
        'DuxtText',
        'DuxtLink',
        'DuxtSection',
        'DuxtPackageManager',
        'DuxtSourceInput',
        'DuxtSourceOptionsInput',
        'DuxtSourceLocaleInput',
        'DuxtRefInput'
      ]),
      'Source, locale, edition and deployment options affect the build. Nuxt owns i18n’s default locale and base URL. A site or companion layer can add its own configuration.'
    ],
    'landing.md': [
      '## Home route and configuration',
      `A consumer’s \`app/pages/index.vue\` can own the home route. The core route tries Markdown from an unprefixed, non-generated source in locale fallback order. It reads ${code(`layout: ${home.layout}`)} on a root Markdown page in a combined deployment. An app with ${code(`duxt.deployment: "${home.deployment}"`)} also accepts an ordinary Markdown root. A \`docs\` deployment serves the docs at its root. If no eligible page is found, the core home uses \`duxt.landing\`.`,
      fieldTable(landingFields, 'config'),
      `The configured headline falls back to ${code(home.headlineFallback)}. A nonempty \`demo.tabs\` takes precedence over a single \`preview\`. For Markdown landings, \`title\` and \`description\` provide metadata and \`seo.title\` or \`seo.description\` override them.`,
      'Configured landing text can resolve i18n keys and locale records. The corresponding props in Markdown consume resolved values. For example, use the actual text for `landing-hero`’s `headline`.',
      shapes(
        source,
        [
          ...actionTypes,
          'DuxtFeature',
          ...(landingFields.some(({ name }) => name === 'highlightGroups')
            ? ['DuxtHighlightGroup']
            : []),
          'DuxtStat',
          'DuxtLandingCommand',
          'DuxtLandingCommandChoice',
          'DuxtLandingDemo',
          'DuxtDemoTab',
          'DuxtDemoPageTab',
          'DuxtDemoTerminalTab',
          'DuxtPreview',
          'DuxtShowcase'
        ],
        true
      ),
      '## Landing components in Markdown',
      componentTable(
        components.filter(({ name }) => name.startsWith('landing-'))
      ),
      'A site or companion layer can register its own landing components.'
    ]
  };
  return Object.fromEntries(
    Object.entries(result).map(([name, sections]) => [
      name,
      [versionLine, ...sections].join('\n\n')
    ])
  );
}
