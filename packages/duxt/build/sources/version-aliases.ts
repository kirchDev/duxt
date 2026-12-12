import {
  slugify,
  versionTagName,
  type DuxtResolvedSource,
  type DuxtSource
} from './sources-resolve';
import type { DuxtVersionAlias } from './version-alias-redirect';

/**
 * The URLs a release had before its line took it in (`releases.select`).
 *
 * A line publishes its newest release under the line's name — `/0.17.x` — and
 * the releases before it not at all, yet each of them may have had a URL of
 * its own: `/v0.17.0`, `/v0.17.1`, from a site that published every release
 * or that named the version by its tag. Those are linked from old pages,
 * search results and bookmarks, so they answer with a 301 to the same page in
 * the line rather than with a 404.
 *
 * Computed over data so it can be tested; `modules/redirects.ts` hands it the
 * discovered sources and the manifest, `server/middleware/version-aliases.ts`
 * answers from the result.
 */
export function versionAliases(
  sources: readonly DuxtSource[],
  manifest: readonly Pick<
    DuxtResolvedSource,
    | 'prefix'
    | 'repository'
    | 'ref'
    | 'refKind'
    | 'version'
    | 'isDefault'
    | 'isDefaultLocale'
    | 'generated'
  >[]
): DuxtVersionAlias[] {
  const lines = new Map<string, string[]>();
  for (const source of sources)
    for (const [tag, tags] of Object.entries(source.releaseAliases ?? {}))
      lines.set(`${source.repo ?? ''}|${tag}`, tags);
  if (!lines.size) return [];

  const served = new Set(manifest.map((entry) => entry.prefix));
  const aliases: DuxtVersionAlias[] = [];
  const seen = new Set<string>();

  for (const entry of manifest) {
    // Locale prefixes are the middleware's to add back, and a generated
    // section sits under its version's prefix, which already covers it.
    if (entry.generated || entry.isDefaultLocale === false) continue;
    if (entry.refKind !== 'tag' || !entry.ref) continue;
    const tags = lines.get(`${entry.repository ?? ''}|${entry.ref}`);
    if (!tags) continue;

    // The prefix without its version segment: the default version has none.
    const segment = entry.isDefault ? '' : `/${entry.version ?? ''}`;
    if (segment && !entry.prefix.endsWith(segment)) continue;
    const base = entry.prefix.slice(0, entry.prefix.length - segment.length);

    for (const tag of tags) {
      const from = `${base}/${slugify(versionTagName(tag))}`;
      // Something still serves the prefix — the line itself, or a release
      // a ref publishes on its own — or another line already claimed it.
      if (served.has(from) || seen.has(from)) continue;
      seen.add(from);
      aliases.push({ from, to: entry.prefix });
    }
  }

  return aliases;
}
