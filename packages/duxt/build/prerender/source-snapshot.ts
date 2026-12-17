import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync
} from 'node:fs';
import { join, relative } from 'node:path';

type Tags = { tags: string[]; failure?: string };
type Repository = string | { url: string; tag?: string; branch?: string };
type Source = { repository?: Repository; cwd: string };
type SourceSnapshot = {
  directory: string;
  capture: boolean;
  tags: Record<string, Tags>;
};

const key = Symbol.for('duxt.prerender.sourceSnapshot');
const context = globalThis as typeof globalThis & { [key]?: SourceSnapshot };

const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');

export function beginSourceSnapshot(directory: string, capture: boolean) {
  const file = join(directory, 'source-tags.json');
  const tags = capture
    ? {}
    : (JSON.parse(readFileSync(file, 'utf8')) as Record<string, Tags>);
  context[key] = { directory, capture, tags };
  return () => {
    delete context[key];
  };
}

export function hasSourceSnapshot() {
  return Boolean(context[key]);
}

export function writeSourceSnapshotTags() {
  const snapshot = context[key]!;
  writeFileSync(
    join(snapshot.directory, 'source-tags.json'),
    JSON.stringify(snapshot.tags),
    { flag: 'wx' }
  );
}

export function useSnapshotTags(repo: string | undefined, read: () => Tags) {
  const snapshot = context[key];
  if (!snapshot) return read();
  const ref = digest(repo ?? '');
  if (Object.hasOwn(snapshot.tags, ref)) return snapshot.tags[ref]!;
  if (!snapshot.capture)
    throw new Error('The inventory is missing a source tag lookup.');
  return (snapshot.tags[ref] = read());
}

export function snapshotLocalIdentity(root: string) {
  return context[key] ? relative(process.cwd(), root) || '.' : root;
}

/** Use Content's checkout once and keep its worktree and shallow history for all jobs. */
export async function prepareSnapshotSource(
  source: Source,
  prepare: () => Promise<void>
) {
  const snapshot = context[key];
  const repository = source.repository;
  if (!snapshot || !repository) return prepare();

  const identity =
    typeof repository === 'string'
      ? repository
      : JSON.stringify([repository.url, repository.tag, repository.branch]);
  const checkout = join(snapshot.directory, 'sources', digest(identity));
  if (!existsSync(checkout)) {
    if (!snapshot.capture)
      throw new Error('The inventory is missing a prepared Content source.');
    await prepare();
    mkdirSync(join(snapshot.directory, 'sources'), { recursive: true });
    cpSync(source.cwd, checkout, {
      recursive: true,
      verbatimSymlinks: true,
      filter: (path) => {
        const name = relative(source.cwd, path).replaceAll('\\', '/');
        // The native checkout's remote config can contain credentials.
        return (
          name !== '.content.cache.json' &&
          (!name.startsWith('.git/') ||
            /^\.git\/(?:HEAD|shallow|packed-refs|(?:objects|refs)(?:\/|$))/.test(
              name
            )) &&
          !name.startsWith('.git/objects/info/alternates')
        );
      }
    });
  }
  source.cwd = checkout;
}
