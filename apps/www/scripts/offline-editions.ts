/**
 * The released editions of an offline build, unpacked from this repository's
 * own tags.
 *
 * A build normally downloads each released edition from GitHub. Under
 * `DUXT_OFFLINE=1` nothing is downloaded: `app/site-sources.ts` declares those
 * editions as folders, and `pnpm check:offline` puts each tag's `docs/` there
 * before its first task. The tags are the ones `.tituskirch-skills.json` names
 * in `verifyRefs`, which is what carries them into a verifier's snapshot.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';

const TAG_REF = 'refs/tags/';

/** Where the editions are unpacked, from the repository root — `app/site-sources.ts` reads the same folder. */
export const OFFLINE_EDITIONS = 'apps/www/.data/offline-editions';

/** The folder of a tag's edition: the tag without its component, `duxt@v0.15.0` → `v0.15.0`. */
const editionFolder = (tag: string) => tag.slice(tag.indexOf('@') + 1);

/** The tags among the refs `.tituskirch-skills.json` has the gate carry. */
export function verifyRefTags(repository: string): string[] {
  const { verifyRefs } = JSON.parse(
    readFileSync(join(repository, '.tituskirch-skills.json'), 'utf8')
  ) as { verifyRefs?: string[] };

  return (verifyRefs ?? [])
    .filter((ref) => ref.startsWith(TAG_REF))
    .map((ref) => ref.slice(TAG_REF.length));
}

/** The commit a local tag names, or why git could not say. */
function tagCommit(repository: string, tag: string): string {
  try {
    return execFileSync(
      'git',
      ['rev-parse', '--verify', '--quiet', `${TAG_REF}${tag}^{commit}`],
      { cwd: repository, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
  } catch {
    throw new Error(
      `check:offline is unavailable: the tag ${tag} is not in this repository. ` +
        'An offline build reads its released editions from local tags; ' +
        '`verifyRefs` in .tituskirch-skills.json names them, so fetch the tag ' +
        'or run the gate with those refs.'
    );
  }
}

/**
 * Write `docs/` of each tag to `<into>/<version>/docs`, where `<version>` is
 * the tag without its component: `duxt@v0.15.0` → `v0.15.0`.
 *
 * Without `_partials`: partials are shared across versions and read from the
 * default edition, so a second copy would be a second block under one name.
 * A folder already unpacked from the same commit is left alone.
 */
export function unpackOfflineEditions(options: {
  repository: string;
  tags: string[];
  into: string;
}) {
  const { repository, tags, into } = options;
  // Every tag before any file: a missing one stops the build with nothing half-written.
  const editions = tags.map((tag) => ({
    tag,
    commit: tagCommit(repository, tag),
    directory: join(into, editionFolder(tag))
  }));

  for (const { commit, directory } of editions) {
    const stamp = join(directory, '.commit');
    try {
      if (readFileSync(stamp, 'utf8') === commit) continue;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }

    rmSync(directory, { recursive: true, force: true });
    mkdirSync(directory, { recursive: true });
    const archive = execFileSync('git', ['archive', commit, '--', 'docs'], {
      cwd: repository,
      maxBuffer: 1024 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    execFileSync('tar', ['-xf', '-', '--exclude=_partials', '-C', directory], {
      input: archive,
      stdio: ['pipe', 'ignore', 'pipe']
    });
    writeFileSync(stamp, commit, { flag: 'wx' });
  }
}

/**
 * The tags whose edition is not unpacked under `into`.
 *
 * An offline build without them would publish empty editions and pass, so the
 * site refuses to build (`modules/offline-editions.ts`).
 */
export function missingOfflineEditions(options: {
  tags: string[];
  into: string;
}): string[] {
  return options.tags.filter(
    (tag) => !existsSync(join(options.into, editionFolder(tag), '.commit'))
  );
}
