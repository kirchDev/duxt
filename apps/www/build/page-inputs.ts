import { execFileSync } from 'node:child_process';
import type { Nuxt } from 'nuxt/schema';
import { readContentCache } from '../../../packages/duxt/build/content/content-cache';
import type {
  PageInputs,
  ResolvedManifest
} from '../../../packages/duxt/build/prerender/inputs';
import { pageInputPolicy } from '../../../packages/duxt/build/prerender/page-cache';
import { hashBytes } from '../../../packages/duxt/build/prerender/plan';

const mainDocs = /^docs(?:_[a-z]{2}(?:_[a-z]{2})?)?_main$/i;
const pageFile = (file: string) =>
  /^docs\/(?:[^/_][^/]*\/)*[^/_][^/]*\.md$/i.test(file);

function sharedMarkup(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  // Links, headings, component props, and anything beyond plain paragraph
  // text can be inputs to other pages or to generated assets.
  if (
    value[0] === 'p' &&
    value[1] &&
    typeof value[1] === 'object' &&
    Object.keys(value[1]).length === 0 &&
    value.length > 2 &&
    value.slice(2).every((child) => typeof child === 'string')
  )
    return ['p', {}, null];
  return value.map(sharedMarkup);
}

function sharedDocument(page: Record<string, unknown>) {
  const body = page.body as { type?: string; value?: unknown } | undefined;
  if (body?.type !== 'minimark' || !Array.isArray(body.value)) return page;
  const { rawbody, lastUpdated, contributors, ...rest } = page;
  if (typeof rawbody !== 'string') return page;
  const { duxtHistory } = (page.__metadata ?? {}) as {
    duxtHistory?: { lastUpdated?: boolean; contributors?: boolean };
  };
  return {
    ...rest,
    body: { ...body, value: sharedMarkup(body.value) },
    lastUpdated: duxtHistory?.lastUpdated ? undefined : lastUpdated,
    contributors: duxtHistory?.contributors ? undefined : contributors
  };
}

export function wwwPageInputs(
  nuxt: Nuxt,
  manifest: ResolvedManifest
): PageInputs {
  const mainCollections = Object.keys(manifest.dump).filter((name) =>
    mainDocs.test(name)
  );
  const pages = readContentCache(nuxt, mainCollections, true, { shared: true });
  if (!pages) return { content: null, byPath: new Map() };

  const editable = new Set(mainCollections);
  const byPath = new Map<string, string[]>();
  const sourceTrees = new Map<string, string>();
  const dump = Object.fromEntries(
    Object.entries(manifest.dump).map(([name, rows]) => [
      name,
      editable.has(name)
        ? rows.filter((row) => row.endsWith(' -- structure'))
        : rows
    ])
  );
  const content = pages
    .sort((a, b) => a.file.localeCompare(b.file))
    .map(({ collection, path, file, content }) => {
      const shared = path.includes('/_') ? content : sharedDocument(content);
      const rows = byPath.get(path) ?? [];
      rows.push(hashBytes(JSON.stringify([collection, file, content])));
      byPath.set(path, rows);
      return [collection, path, file, shared];
    });
  return {
    dump,
    content,
    byPath,
    groupTranslations: process.env.W3_GROUP === 'true',
    ignoreWorkspaceFile: pageFile,
    remoteIdentity(collection, cwd) {
      if (!editable.has(collection)) return;
      const known = sourceTrees.get(cwd);
      if (known) return known;
      const tree = execFileSync('git', ['ls-tree', '-r', '-z', 'HEAD'], {
        cwd,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024
      });
      const signature = hashBytes(
        tree
          .split('\0')
          .filter((row) => {
            const path = row.slice(row.indexOf('\t') + 1);
            return !row.startsWith('100644 blob ') || !pageFile(path);
          })
          .join('\0')
      );
      sourceTrees.set(cwd, signature);
      return signature;
    }
  };
}

export function enableWwwPageReuse(nuxt: Nuxt) {
  Object.assign(nuxt, { [pageInputPolicy]: wwwPageInputs });
}
