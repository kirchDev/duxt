import { execFileSync } from 'node:child_process';

export const OFFLINE_BASE = 'refs/remotes/origin/dev';

const toolchain =
  /^(?:package\.json$|pnpm-(?:lock\.yaml|workspace\.yaml)$|\.nvmrc$|patches\/|turbo\.json$)/;
const code = /\.(?:[cm]?[jt]sx?|vue|astro|svelte)$/;
const workspaceSource = /^(?:apps\/|packages\/|scripts\/|docs\/|examples\/)/;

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
    /^(?!docs\/|(?:README|AGENTS|CHANGELOG)\.md$).*\.md$/i,
    /(?:^|\/)(?:Jakefile|(?:start|end)\.frag|Pipfile|Cargo\.toml\.orig|contents\.lr|CITATION\.cff|(?:glide|pixi)\.lock)$/,
    /(?:^|\/)\.(?:all-contributorsrc|arcconfig|auto-changelog|babelrc|c8rc|clang-format|clang-tidy|clangd|gemrc|htmlhintrc|imgbotconfig|jscsrc|jshintrc|jslintrc|lintstagedrc|nycrc|prettierrc|stylelintrc|swcrc|tern-config|tern-project|watchmanconfig)$/,
    /(?:^|\/)\.(?:editorconfig|gitignore|prettierignore)$/
  ],
  typecheck: [
    toolchain,
    /^(?:scripts\/|apps\/www\/|packages\/).*\.[cm]?[jt]sx?$/,
    /^(?:[\w-]+\.config\.[cm]?[jt]s|tsconfig.*\.json)$/
  ],
  'typecheck:app': [
    toolchain,
    /^(?:apps\/www\/|packages\/|docs\/|tsconfig\.json$|CHANGELOG\.md$)/,
    /^scripts\/git-dir-guard\.ts$/
  ],
  test: [
    toolchain,
    workspaceSource,
    /^(?:\.github\/workflows\/|\.tituskirch-skills\.json$|tsconfig\.json$|CHANGELOG\.md$|\.git(?:ignore|attributes)$)/
  ],
  'check:policy': [
    /^\.claude\/settings\.json$/,
    /^\.codex\/rules\/default\.rules$/,
    /^scripts\/check-policy-parity\.ts$/,
    /^package\.json$/
  ],
  'check:previews': [toolchain, /^packages\/duxt\//]
} satisfies Record<string, RegExp[]>;

export const OFFLINE_STEPS = Object.keys(inputs) as (keyof typeof inputs)[];

/** Every full-gate task that runs only in CI, with the reason it is deferred. */
export const OFFLINE_EXCLUSIONS: Record<string, string> = {
  'check:security': 'pnpm audit needs the npm registry.',
  'check:consumer':
    'Packing and building a second consumer site exceeds the loop budget.',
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

/** Compare the candidate snapshot with the branch point, including local edits. */
export function changedOfflinePaths(repository: string): string[] | undefined {
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: repository,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
  try {
    const base = git('merge-base', 'HEAD', OFFLINE_BASE).trim();
    const tracked = git(
      'diff',
      '--name-only',
      '--no-renames',
      '-z',
      base,
      '--'
    );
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
