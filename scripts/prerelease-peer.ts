import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * The `@kirchdev/duxt` peer range a companion layer's `dev-main` prerelease
 * declares (#129, review rounds 1 and 2).
 *
 * A layer's stable floor names the core release that ships what it needs,
 * which on `main` is usually not released yet, so a prerelease declaring only
 * that floor rejects every core it could be installed with. The prerelease
 * additionally accepts the core a `dev-main` install can actually find:
 *
 *   - the core prerelease packed in the SAME run, when this push changed the
 *     core too — it is the only one built from the code the layer was;
 *   - otherwise the core currently under the `dev-main` dist-tag, published by
 *     an earlier push. An adapter-only push publishes no core, so a floor taken
 *     from this run would name a version that never exists;
 *   - neither: the stable range alone, as written.
 *
 * Stable artifacts are never rewritten; this runs in `pack-prerelease` only.
 */
export function prereleasePeerRange(
  range: string,
  core: { inRun: boolean; runVersion: string; published?: string }
): string {
  const floor = core.inRun ? core.runVersion : core.published?.trim();
  return floor ? `${range} || >=${floor} <1` : range;
}

/** Rewrites `./package.json` from the environment `release.yml` sets. */
function main(): void {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as {
    peerDependencies?: Record<string, string>;
  };
  const range = manifest.peerDependencies?.['@kirchdev/duxt'];
  if (!range) return;
  const prerelease = JSON.parse(process.env.PRERELEASE ?? '[]') as {
    dir: string;
  }[];
  manifest.peerDependencies!['@kirchdev/duxt'] = prereleasePeerRange(range, {
    inRun: prerelease.some((pkg) => pkg.dir === 'packages/duxt'),
    runVersion: process.env.CORE_RUN_VERSION ?? '',
    published: process.env.CORE_PUBLISHED
  });
  writeFileSync('package.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log(manifest.peerDependencies!['@kirchdev/duxt']);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
