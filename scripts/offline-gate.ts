import { execFileSync } from 'node:child_process';

export const OFFLINE_BASE = 'refs/remotes/origin/dev';

const toolchain =
  /^(?:package\.json$|pnpm-(?:lock\.yaml|workspace\.yaml)$|\.nvmrc$|patches\/|turbo\.json$)/;
const code = /\.(?:[cm]?[jt]sx?|vue|astro|svelte)$/;
const workspaceSource = /^(?:apps\/|packages\/|scripts\/|docs\/|examples\/)/;

const skillArtifact = [
  toolchain,
  /^skills\/duxt\//,
  /^packages\/duxt\/(?:package\.json|scripts\/(?:check-skill|skill-artifact)\.ts)$/
];

const inputs = {
  lint: [toolchain, code, /(?:^|\/)\.oxlintrc\.jsonc?$/],
  format: [
    toolchain,
    code,
    // Oxfmt's file detection includes aliases and special basenames.
    /\.(?:_js|bones|es6?|gs|jake|javascript|jsb|jscad|jsfl|jslib|jsm|jspre|jss|njs|pac|sjs|ssjs|xsjs(?:lib)?|(?:start|end)\.frag)$/i,
    /\.(?:json[5c]?|4DForm|4DProject|avsc|geojson|gltf|har|ice|JSON-tmLanguage|mcmeta|sarif|tact|tfstate(?:\.backup)?|topojson|webapp|webmanifest|yy|yyp|importmap|code-(?:snippets|workspace)|sublime[-_][^/]+)$/i,
    /\.(?:ya?ml|mir|reek|rviz|syntax|yaml-tmlanguage|toml|(?:json|toml)\.example)$/i,
    /\.(?:css|wxss|pcss|postcss|scss|less|graphqls?|gql|html?|xht(?:ml)?|hta|inc|mjml|mdx|hbs|handlebars)$/i,
    /\.(?:livemd|markdown|mdown|mdwn|mkd|mkdn|mkdown|ronn|scd|workbook)$/i,
    /^(?!docs\/|skills\/duxt\/|(?:README|AGENTS|CHANGELOG)\.md$).*\.md$/i,
    /(?:^|\/)(?:Jakefile|(?:start|end)\.frag|Pipfile|Cargo\.toml\.orig|contents\.lr|CITATION\.cff|(?:glide|pixi)\.lock)$/,
    /(?:^|\/)\.(?:all-contributorsrc|arcconfig|auto-changelog|babelrc|c8rc|clang-format|clang-tidy|clangd|gemrc|htmlhintrc|imgbotconfig|jscsrc|jshintrc|jslintrc|lintstagedrc|nycrc|prettierrc|stylelintrc|swcrc|tern-config|tern-project|watchmanconfig)$/,
    /(?:^|\/)\.(?:editorconfig|gitignore|prettierignore)$/
  ],
  typecheck: [
    toolchain,
    /^(?:scripts\/|apps\/(?:www|demo)\/|packages\/).*\.[cm]?[jt]sx?$/,
    /^(?:[\w-]+\.config\.[cm]?[jt]s|tsconfig.*\.json)$/
  ],
  'typecheck:app': [
    toolchain,
    /^(?:apps\/(?:www|demo|fixtures)\/|packages\/|docs\/|tsconfig\.json$|CHANGELOG\.md$)/,
    /^scripts\/git-dir-guard\.ts$/
  ],
  test: [
    toolchain,
    workspaceSource,
    /^skills\/(?:duxt|upgrade-duxt)\/SKILL\.md$/,
    /^(?:skills\/upgrade-duxt\/upgrades\/|\.changeset\/|bumpthis\.toml$)/,
    /^(?:\.github\/(?:workflows|actions)\/|\.tituskirch-skills\.json$|tsconfig\.json$|CHANGELOG\.md$|\.git(?:ignore|attributes)$)/
  ],
  'check:policy': [
    /^\.claude\/settings\.json$/,
    /^\.codex\/rules\/default\.rules$/,
    /^scripts\/check-policy-parity\.ts$/,
    /^package\.json$/
  ],
  'check:previews': [toolchain, /^packages\/duxt\//],
  'check:skill-references': [
    toolchain,
    /^packages\/duxt\//,
    /^skills\/duxt\/references\//,
    /^apps\/www\/scripts\/browser\.ts$/,
    /^scripts\/ci-manifest\.ts$/,
    /^bumpthis\.toml$/
  ],
  'check:skill': skillArtifact
} satisfies Record<string, RegExp[]>;

export const OFFLINE_STEPS = Object.keys(inputs) as (keyof typeof inputs)[];

/** Every full-gate task that runs only in CI, with the reason it is deferred. */
export const OFFLINE_EXCLUSIONS: Record<string, string> = {
  'check:security': 'pnpm audit needs the npm registry.',
  'check:consumer':
    'Packing and building a second consumer site exceeds the loop budget.',
  'check:deploy-determinism':
    'Needs two independent Workers builds and their public source repositories.',
  'check:split-redirects':
    'Needs split inventory, render and assembly on the Workers preset.',
  'check:locales':
    'Builds a site with every companion layer and reads it in a browser.',
  'check:static-export':
    'Generating and serving the packed consumer fixture exceeds the loop budget.',
  'build:app':
    'The full Node site build exceeds the loop budget with its dependent checks.',
  'check:a11y': 'Needs the full Node site to exercise the built pages.',
  'check:seo': 'Needs the full Node site and its prerendered output.',
  'check:images': 'Needs the full Node site to serve and zoom its images.',
  'check:keyboard': 'Needs the full Node site to exercise keyboard navigation.',
  'check:overflow': 'Needs the full Node site to measure rendered pages.',
  'check:interactive':
    'Needs the full Node site to exercise the demo interactions.',
  'check:extensions':
    'Needs the full Node site and an additional content pack.',
  'check:wiki': 'Needs the full Node site and multiple content packs.',
  'check:wikilinks': 'Needs the full Node site and multiple content packs.',
  'check:infobox': 'Needs the full Node site and multiple content packs.'
};

const ciControl =
  /^\.github\/workflows\/ci\.yml$|^scripts\/(?:ci-tasks\.sh|ci-content-key\.sh|ci-draft\.ts|ci-manifest\.ts|ci-plan\.ts|offline-gate\.ts)$/;
const ciToolchain = [toolchain, /^(?:\.npmrc|tsconfig\.json)$/];
const packedLayer = [
  /^packages\/duxt\/(?:app|bin|build|i18n|modules|public|server)\//,
  /^packages\/duxt\/(?:components\.json|package\.json|(?:content\.config|duxt\.build|mdc\.config|nuxt\.config)\.ts)$/
];
const sharedSiteInputs = [
  ...ciToolchain,
  ...packedLayer,
  /^apps\/fixtures\//,
  /^apps\/(?:www|demo)\/(?:app|content|fixtures|i18n|layers|modules|public|server|showcase|site-layers)\//,
  /^apps\/(?:www|demo)\/(?:package\.json|tsconfig\.json|(?:app\.config|content\.config|duxt\.build|mdc\.config|nuxt\.config)\.ts)$/,
  /^packages\/duxt-(?:api-reference|consent|gallery|posthog|tfplugindocs|wiki)\/(?!tests\/|vitest\.config\.ts$)/,
  /^apps\/(?:www|demo)\/scripts\/(?:nuxt-process-guard|prerender-bench)\.ts$/,
  /^scripts\/git-dir-guard\.ts$/
];
const siteBuild = [...sharedSiteInputs, /^(?:docs\/|CHANGELOG\.md$)/];
const siteScript = (...names: string[]) =>
  new RegExp(`^apps/www/scripts/(?:${names.join('|')})\\.ts$`);
const workerDeterminism = [
  ...sharedSiteInputs,
  /^apps\/www\/(?:build\/|wrangler\.jsonc$)/,
  /^\.github\/(?:workflows\/(?:deploy|duxt-build)\.yml$|actions\/save-deploy-og-cache\/)/,
  siteScript(
    'check-deploy-determinism',
    'compare-deploy-output',
    'split-deploy-report',
    'stage-page-cache',
    'worker-build-id'
  )
];
const splitRedirects = [
  ...ciToolchain,
  ...packedLayer,
  /^apps\/fixtures\/unreleased-pages\//,
  /^apps\/www\/(?:modules\/unreleased-pages\.ts|package\.json)$/,
  siteScript('check-split-redirects')
];
const interfaceLocales = [
  ...ciToolchain,
  ...packedLayer,
  /^apps\/fixtures\/(?:interface-locales|chinese-original|chinese-translated)\//,
  /^apps\/demo\/(?:content\/(?:wiki\/|collection\/|v3\.yaml$|CHANGELOG\.md$)|fixtures\/offline-terraform\/|showcase\/)/,
  /^apps\/www\/package\.json$/,
  /^packages\/duxt-(?:api-reference|consent|gallery|posthog|tfplugindocs|wiki)\/(?!tests\/|vitest\.config\.ts$)/,
  siteScript('browser', 'check-locales', 'locale-surfaces')
];
const builtServer = siteScript('built-server');
const browser = siteScript('browser');
const wikiFixture = siteScript('wiki-fixture');
const infoboxFixture = siteScript('infobox-fixture');
const wikiDemo = siteScript('wiki-demo');
const comparison = siteScript('comparison-fixture');
const terminals = siteScript('terminal-fixture');
const fullHistory = siteScript('full-history');
const stagedPack = siteScript(
  'staged-content-pack',
  'content-pack-fixtures',
  'ci-content-pack'
);
const siteChecks = {
  'check:a11y': [
    siteScript('check-a11y'),
    browser,
    wikiFixture,
    infoboxFixture,
    wikiDemo,
    comparison,
    terminals
  ],
  'check:seo': [siteScript('check-seo', 'static-seo'), wikiFixture],
  'check:images': [
    siteScript('check-images', 'media-viewer'),
    browser,
    wikiFixture,
    infoboxFixture
  ],
  'check:keyboard': [siteScript('check-keyboard'), browser, wikiFixture],
  'check:overflow': [
    siteScript('check-overflow', 'demo-sidebar', 'math-fixture'),
    browser,
    wikiFixture,
    infoboxFixture,
    wikiDemo,
    comparison,
    terminals
  ],
  'check:interactive': [
    siteScript(
      'check-interactive',
      'attribution-top',
      'comparison-layout',
      'consent',
      'context-limit',
      'copy-page',
      'create-page',
      'decision-log',
      'demo-focus',
      'demo-header',
      'demo-mega-images',
      'demo-menu',
      'demo-theme',
      'demo-tree',
      'docs-page-info',
      'docs-structure',
      'header-version',
      'icon-bundle',
      'pinned-notice',
      'release-pages',
      'since-badges',
      'posthog',
      'media-viewer',
      'mermaid-widths'
    ),
    browser,
    wikiFixture,
    wikiDemo,
    /^apps\/www\/tests\/fixtures\/docs-paths\.json$/
  ],
  'check:extensions': [
    siteScript('check-extensions', 'install-choice-check', 'tab-icons-check'),
    browser,
    wikiFixture,
    comparison,
    terminals,
    fullHistory,
    stagedPack
  ],
  'check:wiki': [
    siteScript('check-wiki', 'wiki-assertions'),
    fullHistory,
    stagedPack
  ],
  'check:wikilinks': [
    siteScript('check-wikilinks'),
    browser,
    fullHistory,
    stagedPack
  ],
  'check:infobox': [
    siteScript('check-infobox'),
    browser,
    infoboxFixture,
    fullHistory,
    stagedPack
  ]
};
const consumerPack = [
  ...ciToolchain,
  ...packedLayer,
  browser,
  /^(?:README\.md|LICENSE)$/,
  /^packages\/duxt\/scripts\/consumer-site\.ts$/
];
const consumerChecks = {
  'check:consumer': [
    ...consumerPack,
    /^apps\/demo\/fixtures\/landing\//,
    /^packages\/duxt\/scripts\/(?:check-consumer\.ts|consumer-prerender\.ts|consumer-dev\.ts|consumer-theme\.ts|consumer-showcase\.vue)$/
  ],
  'check:static-export': [
    ...consumerPack,
    /^packages\/duxt-wiki\/(?!tests\/|vitest\.config\.ts$)/,
    /^packages\/duxt\/scripts\/(?:(?:check-static-export|static-export-icons|reader-language)\.ts$|static-export-fixture\/)/
  ]
};

export function ciGatePlan(
  paths: string[] | undefined
): Record<string, boolean> {
  const all = !paths?.length || paths.some((path) => ciControl.test(path));
  const affected = (patterns: RegExp[]) =>
    all ||
    (paths?.some((path) => patterns.some((pattern) => pattern.test(path))) ??
      false);
  const allSiteChecks = affected(siteBuild) || affected([builtServer]);
  const site = Object.entries(siteChecks).map(
    ([task, patterns]) => [task, allSiteChecks || affected(patterns)] as const
  );
  return {
    ...Object.fromEntries(
      OFFLINE_STEPS.map((task) => [task, affected(inputs[task])])
    ),
    'check:skill': affected([
      ...skillArtifact,
      ...consumerPack,
      /^packages\/duxt\/scripts\/skill-fixture\//
    ]),
    ...Object.fromEntries(
      Object.entries(consumerChecks).map(([task, patterns]) => [
        task,
        affected(patterns)
      ])
    ),
    ...Object.fromEntries(site),
    'build:app': site.some(([, run]) => run),
    'check:deploy-determinism': affected(workerDeterminism),
    'check:split-redirects': affected(splitRedirects),
    'check:locales': affected(interfaceLocales),
    'check:security': true
  };
}

const gitIn =
  (repository: string) =>
  (...args: string[]) =>
    execFileSync('git', args, {
      cwd: repository,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });

const changedPaths = (git: ReturnType<typeof gitIn>, ...revisions: string[]) =>
  git('diff', '--name-only', '--no-renames', '-z', ...revisions, '--');

/** Use the event's immutable revisions, even if the base branch moves. */
export function changedCiPaths(
  repository: string,
  base: string,
  head: string
): string[] | undefined {
  const git = gitIn(repository);
  const sha = /^[a-f0-9]{40}$/;
  if (!sha.test(base) || !sha.test(head)) return undefined;
  try {
    if (git('rev-parse', '--is-shallow-repository').trim() !== 'false')
      return undefined;
    const mergeBase = git('merge-base', '--all', base, head).trim();
    if (!sha.test(mergeBase)) return undefined;
    const paths = changedPaths(git, mergeBase, head);
    if (!paths.endsWith('\0') || paths.includes('\ufffd')) return undefined;
    return paths.slice(0, -1).split('\0');
  } catch {
    return undefined;
  }
}

/** Compare the candidate snapshot with the branch point, including local edits. */
export function changedOfflinePaths(repository: string): string[] | undefined {
  const git = gitIn(repository);
  try {
    const base = git('merge-base', 'HEAD', OFFLINE_BASE).trim();
    const tracked = changedPaths(git, base);
    const untracked = git('ls-files', '--others', '--exclude-standard', '-z');
    const paths = [
      ...new Set((tracked + untracked).split('\0').filter(Boolean))
    ];
    return paths.length ? paths : undefined;
  } catch {
    // With no usable comparison, each retained task is relevant.
    return undefined;
  }
}

export function offlineGatePlan(paths: string[] | undefined) {
  const run = OFFLINE_STEPS.filter(
    (task) =>
      !paths ||
      paths.some((path) => inputs[task].some((pattern) => pattern.test(path)))
  );
  const skipped = { ...OFFLINE_EXCLUSIONS };
  for (const task of OFFLINE_STEPS) {
    if (!run.includes(task)) skipped[task] = 'None of its inputs changed.';
  }
  return { run, skipped };
}
