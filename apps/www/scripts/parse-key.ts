import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/**
 * What the parsed pages of this site depend on besides their own text, one line
 * per file. `duxt-build.yml` hands the rows of one build to the next as long as
 * these lines stay the same.
 *
 * Content compares a page's text, its collection and the Markdown options before
 * it takes such a row. It cannot see the code behind them. For any other site
 * everything in its folder and in `packages` counts. This repository holds the
 * layer too, so a release, a test or a component had 18,000 pages parsed again
 * that nobody had touched.
 *
 * EVERYTHING COUNTS THAT IS NOT NAMED HERE. Naming the parsers instead would
 * miss what a hook imports or another module sets up, and a wrong row stays
 * without a word. `tests/parse-key.test.ts` fails when a file named here turns
 * out to run before the pages are parsed.
 */
export const roots = [
  'apps/www',
  'packages',
  'patches',
  // `nuxt.config.ts` imports it.
  'scripts/git-dir-guard.ts',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.nvmrc'
];

const ignored = [
  // Content compares the text of every page, wherever it lies.
  /\.md$/,
  /(^|\/)tests\//,
  // Used to render a page, once it is parsed.
  /^(packages\/[^/]+|apps\/www)\/(i18n|app\/(components|layouts))\//,
  // Checks of the finished site, and what they record.
  /^apps\/www\/(scripts\/|docs-translations\.json$|link-baseline\.jsonl$)/
];

/** Named above, yet imported by a configuration or a module. */
const imported = [
  /^apps\/www\/scripts\/(nuxt-process-guard|offline-editions|prerender-bench|worker-build-id)\.ts$/,
  /^packages\/duxt\/i18n\/locales\/[^/]+\/duxt\/comparison\.json$/
];

export const counts = (path: string) =>
  imported.some((rule) => rule.test(path)) ||
  !ignored.some((rule) => rule.test(path));

/** A release raises the version of a package. The site prints it, no more. */
function withoutVersion(manifest: string) {
  const { version: _version, ...rest } = JSON.parse(manifest) as {
    version?: string;
  };
  return createHash('sha256').update(JSON.stringify(rest)).digest('hex');
}

/** `tree` is what `git ls-tree -r -z` prints, `read` returns a file of it. */
export function parseInputs(tree: string, read: (path: string) => string) {
  const lines = tree.split('\0').flatMap((line) => {
    const path = line.slice(line.indexOf('\t') + 1);
    if (!line || !counts(path)) return [];
    return /^packages\/[^/]+\/package\.json$/.test(path)
      ? [`${withoutVersion(read(path))}\t${path}`]
      : [line];
  });
  // Without a single file, every state of the repository would look the same.
  if (!lines.length) throw new Error('No file that parses the pages was found');
  return lines;
}

if (import.meta.main) {
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: fileURLToPath(new URL('../../..', import.meta.url)),
      encoding: 'utf8',
      maxBuffer: Number.POSITIVE_INFINITY
    });
  const tree = git('ls-tree', '-r', '-z', 'HEAD', '--', ...roots);
  console.log(
    parseInputs(tree, (path) => git('show', `HEAD:${path}`)).join('\n')
  );
}
