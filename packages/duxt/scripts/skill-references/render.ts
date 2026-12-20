import { join } from 'node:path';
import { createJiti } from 'jiti';
import {
  code,
  declarations,
  landingRuntime,
  mdcComponents,
  stringConstant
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

function shapes(source: ReturnType<typeof declarations>, names: string[]) {
  return '```ts\n' + source.shapes(names) + '\n```';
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
      'An unset layout control inherits the corresponding site default. For `toc`, a boolean sets visibility and `maxDepth` sets the deepest heading level. `search: false` removes the page from Duxt discovery surfaces while keeping its URL served.',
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
      'Numeric prefixes set the default file order. Folder metadata is written in `.navigation.yml`. A page’s `redirectFrom` entries are former root-relative paths within its source. Duxt applies the source, version and locale prefixes to those redirects. An `editions` entry maps an edition slug to an existing path in that edition.',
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
      `The configured headline falls back to ${code(home.headlineFallback)}. A tabbed \`demo\` takes precedence over a single \`preview\`. For Markdown landings, \`title\` and \`description\` provide metadata and \`seo.title\` or \`seo.description\` override them.`,
      'Configured landing text can resolve i18n keys and locale records. The corresponding props in Markdown consume resolved values. For example, use the actual text for `landing-hero`’s `headline`.',
      shapes(source, [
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
      ]),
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
