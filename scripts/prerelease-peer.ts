import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The `@kirchdev/duxt` peer range a companion layer's `dev-main` prerelease
 * declares, and the proof that a core it names can serve it (#129, review
 * rounds 1 to 3).
 *
 * A layer's stable floor names the core release that ships what it needs,
 * which on `main` is usually not released yet, so a prerelease declaring only
 * that floor rejects every core it could be installed with. The prerelease
 * additionally accepts the core a `dev-main` install can actually find:
 *
 *   - the core prerelease packed in the SAME run, when this push changed the
 *     core too — the only one built from the code the layer was;
 *   - otherwise the core currently under the `dev-main` dist-tag, published by
 *     an earlier push. An adapter-only push publishes no core, so a floor
 *     taken from this run would name a version that never exists.
 *
 * Either way the core is checked first: it must export every
 * `@kirchdev/duxt/<entry>` the layer imports, or the step fails and nothing of
 * this run is published — a core from before an entry existed satisfies a
 * semver range and still fails at the first import. A registry lookup that
 * fails fails the step too, rather than passing for "no core".
 *
 * Stable artifacts are never rewritten; this runs in `pack-prerelease` only.
 */
export interface PrereleaseCore {
  /** The version the peer floor names. */
  version: string;
  /** Its `exports` map, as its manifest declares it. */
  exports: unknown;
}

export function prereleasePeerRange(
  range: string,
  core: PrereleaseCore | undefined,
  required: readonly string[]
): string {
  if (!core)
    throw new Error(
      'prerelease-peer: no core prerelease is in this run or under the ' +
        '`dev-main` dist-tag, so no install could satisfy this layer.'
    );
  const exported = Object.keys(
    core.exports && typeof core.exports === 'object' ? core.exports : {}
  );
  const missing = required.filter((entry) => !exported.includes(entry));
  if (missing.length)
    throw new Error(
      `prerelease-peer: @kirchdev/duxt@${core.version} does not export ` +
        `${missing.join(', ')}, which this layer imports. Publish the core ` +
        'first (a push that changes it), then this layer.'
    );
  return `${range} || >=${core.version} <1`;
}

/**
 * Every `@kirchdev/duxt/<entry>` a layer's own files import, as the export
 * keys (`./integration`) the core must declare. Tests, fixtures and
 * dependencies are not shipped and do not count.
 */
export function requiredCoreExports(dir: string): string[] {
  const found = new Set<string>();
  const visit = (at: string) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      if (
        entry.name.startsWith('.') ||
        ['node_modules', 'tests', 'dist'].includes(entry.name)
      )
        continue;
      const path = join(at, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (/\.(?:[cm]?[jt]s|vue)$/.test(entry.name))
        for (const match of readFileSync(path, 'utf8').matchAll(
          /['"]@kirchdev\/duxt\/([\w./-]+)['"]/g
        ))
          found.add(`./${match[1]}`);
    }
  };
  visit(dir);
  return [...found].sort();
}

/**
 * The core this run's companion prerelease names: this run's, from the
 * checkout, when the core is in the run; otherwise the one under `dev-main`,
 * read from the registry by `view` — which throws when the lookup fails.
 */
export function prereleaseCore(options: {
  inRun: boolean;
  runVersion: string;
  runExports: unknown;
  view: (spec: string, field: string) => string;
}): PrereleaseCore | undefined {
  if (options.inRun)
    return { version: options.runVersion, exports: options.runExports };
  const version = options.view('@kirchdev/duxt@dev-main', 'version').trim();
  if (!version) return undefined;
  const raw = options.view(`@kirchdev/duxt@${version}`, 'exports').trim();
  return { version, exports: raw ? JSON.parse(raw) : {} };
}

/** Rewrites `./package.json` from the environment `release.yml` sets. */
function main(): void {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as {
    peerDependencies?: Record<string, string>;
  };
  const range = manifest.peerDependencies?.['@kirchdev/duxt'];
  if (!range) return;
  const workspace = process.env.GITHUB_WORKSPACE ?? '../..';
  const prerelease = JSON.parse(process.env.PRERELEASE ?? '[]') as {
    dir: string;
  }[];
  const core = prereleaseCore({
    inRun: prerelease.some((pkg) => pkg.dir === 'packages/duxt'),
    runVersion: process.env.CORE_RUN_VERSION ?? '',
    runExports: (
      JSON.parse(
        readFileSync(join(workspace, 'packages/duxt/package.json'), 'utf8')
      ) as { exports?: unknown }
    ).exports,
    view: (spec, field) =>
      execFileSync('npm', ['view', spec, field, '--json'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit']
      }).replace(/^"(.*)"\s*$/s, '$1')
  });
  manifest.peerDependencies!['@kirchdev/duxt'] = prereleasePeerRange(
    range,
    core,
    requiredCoreExports('.')
  );
  writeFileSync('package.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log(manifest.peerDependencies!['@kirchdev/duxt']);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
