import { join } from 'node:path';
import { defineCollection, z } from '@nuxt/content';
import { defineSitemapSchema } from '@nuxtjs/sitemap/content';
import type { DuxtSource, DuxtSourcesOptions } from './sources-resolve';
import {
  expandSources,
  refIsTag,
  refName,
  repoUrl,
  resolveSources
} from './sources-resolve';
import { resolveLatestRefs } from './sources-git';
// Re-exported under the name it has always had here: it moved out so a Nuxt
// module could reach it without this file's imports coming with it.
import { repositoryRoot } from './repository-root';
import { refreshMovedBranches } from './source-checkout';
import { snapshotLocalIdentity } from '../prerender/source-snapshot';
import { resolvesInside } from '../sections/section-input';
import {
  documentationMediaDirectory,
  publishDocumentationMedia
} from './documentation-media';
/**
 * What a docs collection reads: the pages, and Content's own `.navigation.yml`
 * per folder (#223), which names the folder's sidebar group — `title`, `icon`
 * — where no index page does. Content keeps such a file as a row of the page
 * collection at `<folder>/.navigation`, so every page reader leaves those rows
 * out (`isNavigationMeta`).
 */
export const PAGES_INCLUDE = '**/{*.md,.navigation.yml}';

export { repositoryRoot };
export type {
  DuxtResolvedSource,
  DuxtSource,
  DuxtSourceFlavor,
  DuxtSourcesOptions
} from './sources-resolve';
export { duxtSourceManifest } from './sources-resolve';
// Named beside the resolver, not here: the app reads it to pick a partial's
// language, and this file imports `@nuxt/content` — which the bundler refuses
// to follow out of client code.
import { PARTIALS_COLLECTION, partialsCollection } from './sources-resolve';
export { PARTIALS_COLLECTION, partialsCollection };

/**
 * Frontmatter the theme reads beyond Content's own fields.
 *
 * Without a schema Content neither stores these nor types them, so `icon:` in a
 * page's frontmatter was silently dropped before the sidebar ever saw it.
 */
export const pageSchema = z.object({
  type: z.string().optional(),
  /** Shown beside the entry in the sidebar, the section row and page cards. */
  icon: z.string().optional(),
  /** Optional order and non-route grouping, written by authors or source dialects. */
  navigationRank: z.number().optional(),
  navigationGroup: z.string().optional(),
  /** `landing` renders the page without the docs shell. */
  layout: z.string().optional(),
  /** The latest release of a generated changelog overview. */
  release: z.string().optional(),
  /**
   * The version a page, or a folder through its `.navigation.yml`, arrived in:
   * a badge beside its title and its sidebar entry, shown as `:since` shows.
   */
  since: z.string().optional(),
  //
  // `navigation` is NOT declared here, deliberately. Content's own page schema
  // already carries it — `boolean | { title, description, icon }`, defaulting
  // to `true` — and a field declared here REPLACES that declaration rather than
  // adding to it. Redeclaring it as a plain boolean cost two things at once: it
  // dropped the object form, and it turned a TEXT column holding `'true'` into
  // a BOOLEAN one holding NULL, which Content's own navigation query then
  // compares against the string `'false'` and can never match. The page control
  // that hides a page from the sidebar belongs to Content; the layer reads it
  // and does not restate it.
  //
  // THE PAGE CONTROLS — the parts of the docs shell a page gets to refuse.
  // What each one means, and how they compose, is `app/utils/page-controls.ts`;
  // they are declared here because the schema is the gate, and an undeclared
  // `toc: false` is dropped before the page component could ever read it. Flat
  // fields rather than one nested object, which was decided: it is what an
  // author writes in every comparable generator.
  //
  // Site controls must preserve an unanswered field. A plain boolean column
  // casts SQL NULL to false in Content; an anyOf union is decoded as JSON and
  // keeps NULL intact. A literal null avoids Zod's primitive-union shortcut,
  // which would turn this back into a boolean column. Search stays page-only
  // and retains its default below. Database round-trips protect both rules.
  //
  /**
   * `false` drops the contents column; `{ maxDepth }` sets how deep it goes.
   *
   * `@nuxtjs/mdc` reads this same key out of the frontmatter and skips building
   * `body.toc` at all on `false` — the same answer from the other end. The
   * object form is ours alone: MDC's own `depth` is a count from `h2`, and
   * `maxDepth` is the heading level an author actually counts.
   *
   * A union is a JSON
   * column, and Content leaves a JSON NULL alone rather than casting it — so an
   * unanswered `toc` arrives as `null` and the site's own setting still wins.
   */
  toc: z
    .union([z.boolean(), z.object({ maxDepth: z.number().optional() })])
    .optional(),
  /** false hides the trail above the title, whatever `duxt.breadcrumb` says. */
  breadcrumb: z.union([z.boolean(), z.literal(null)]).optional(),
  /** false hides the previous/next pair under the article. */
  prevNext: z.union([z.boolean(), z.literal(null)]).optional(),
  /** false hides the "was this helpful?" row. */
  feedback: z.union([z.boolean(), z.literal(null)]).optional(),
  /** false hides the edit link, the last-updated line and the contributors. */
  pageInfo: z.union([z.boolean(), z.literal(null)]).optional(),
  /** false hides the copy-page and hand-to-a-model control. */
  copyPage: z.union([z.boolean(), z.literal(null)]).optional(),
  /** true removes the reading-width cap, and nothing else. */
  fullWidth: z.union([z.boolean(), z.literal(null)]).optional(),
  /**
   * false removes the page from every duxt-owned discovery surface — the client
   * search, its fuzzy fallback, MCP `search_docs` and the two llms indexes.
   *
   * It changes no URL. The page is still served, still canonical, still in the
   * sitemap, still `noindex`-free, and `read_page` still answers for it: this
   * makes a page un-findable, not unpublished.
   */
  search: z.boolean().default(true),
  /**
   * URLs this page used to be served at. The layer turns them into redirects,
   * because it is the only thing that knows which prefixes exist — the
   * alternative is the same rule written into every consumer's web server.
   */
  redirectFrom: z.array(z.string()).optional(),
  /**
   * This page's counterpart in another edition, by edition slug, as a path
   * inside that edition: `editions: { go: 'models' }`. For a page renamed
   * there; one-way, and a path that is no page fails the build (#194).
   */
  editions: z.record(z.string(), z.string()).optional(),
  /**
   * The Markdown as it was written.
   *
   * Content only stores it when the schema asks for it — the key is what the
   * `collectionKeys.includes('rawbody')` check looks for. Two things need it:
   * the button that hands a page to a model, and `llms-full.txt`.
   */
  rawbody: z.string().optional(),
  /**
   * When this page is dated, for a feed. A changelog entry has one; a
   * reference page does not, and falls back to its last commit.
   */
  date: z.string().optional(),
  /** The changelog's written date when it uses a non-ISO format. */
  releaseDateLabel: z.string().optional(),
  /**
   * The diff this page was cut from — a changelog release links the commits it
   * carries, taken off the heading release-please wrapped the version in.
   *
   * Beside `date` because it answers the other half of the same question, and
   * it is drawn in the same place: the provenance block under the contents,
   * where "Edit this page" already sends a reader at the repository.
   */
  compare: z.string().optional(),
  /** Filled in by `modules/git-meta.ts`; not written by hand. */
  lastUpdated: z.string().optional(),
  /** Filled in by `modules/git-meta.ts`; not written by hand. */
  contributors: z
    .array(
      z.object({
        name: z.string(),
        commits: z.number(),
        username: z.string().optional()
      })
    )
    .optional(),
  /**
   * What puts these pages in the sitemap at all.
   *
   * @nuxtjs/sitemap does not walk Content's collections uninvited — a
   * collection has to declare the field, and without it the sitemap lists the
   * site's routes and not one documentation page. Which versions are listed is
   * a separate decision, taken in `modules/config.ts` from the manifest.
   */
  //
  // `z` is handed in on purpose: @nuxtjs/sitemap bundles a zod of its own, and
  // Content reads a schema by inspecting zod's internals. A field built by the
  // foreign copy is not recognised, silently dropped from the collection, and
  // the sitemap module's own guard — "is `sitemap` among this collection's
  // fields?" — then answers no and nulls the field it just asked for. The
  // symptom is a sitemap with one entry on a site with sixty pages.
  sitemap: defineSitemapSchema({ z })
});

/**
 * A draft is a file, not a flag.
 *
 * `draft: true` in frontmatter is the obvious spelling and the one that cannot
 * be honoured: a collection's contents are declared before Content has read a
 * single file, and for a remote source before it has even been downloaded, so
 * nothing at declaration time knows what the frontmatter says. A file NAME is
 * known — and Content already strips `.draft` out of the URL, so
 * `deploying.draft.md` serves `/deploying` in the dev server and is simply
 * absent from the build.
 */
const DRAFTS = '**/*.draft.md';

/**
 * Reusable blocks, shared across every source.
 *
 * Content ships no include directive, and across several repositories that is a
 * gap with no workaround at all: an install note or a support matrix that has
 * to read the same in three projects is copied into three projects and drifts.
 * So `_partials/` in ANY source's docs folder feeds one collection, and
 * `:partial{name="install"}` in any page of any source renders it.
 *
 * Excluded from the page collections themselves, or every partial would also
 * be a page — in the sidebar, in the search, in llms.txt.
 *
 * This is the EXCLUSION glob: the whole subtree, every file in it, whatever
 * the extension. What the partials collection reads is derived from it by
 * `partialsInclude` — the two are not the same glob.
 */
const PARTIALS = '**/_partials/**';

/**
 * The Markdown inside a partials subtree.
 *
 * One configured value answers two questions, and they do not take the same
 * glob. A page collection has to lose the whole subtree — a screenshot beside
 * a partial must not be read as a page either. The partials collection is
 * itself `type: 'page'`, so it can only carry Markdown: handed the exclusion
 * glob it swallows that same screenshot, and Content parses a PNG as a
 * document. Conflating the two is the regression the `*.md` restriction has
 * already been written once to prevent.
 *
 * Nothing is narrowed: every Markdown file the subtree holds, at whatever
 * depth the consumer's own glob reaches, still lands in the collection. A glob
 * that already names files (`**\/_partials/**\/*.mdc`) is left alone — it has
 * made the restriction itself.
 */
function partialsInclude(partials: string) {
  const last = partials.slice(partials.lastIndexOf('/') + 1);
  if (last.includes('.')) return partials;
  if (partials.endsWith('**')) return `${partials}/*.md`;
  if (partials.endsWith('*')) return `${partials}.md`;
  return `${partials}/**/*.md`;
}

/** The dev server shows drafts; a build does not. */
const includeDrafts = () => process.env.NODE_ENV !== 'production';

const excluded = (source: DuxtSource) => {
  const partials = source.exclude?.partials ?? PARTIALS;
  const drafts = source.exclude?.drafts ?? DRAFTS;

  return includeDrafts()
    ? [partials, '**/_assets/**']
    : [partials, '**/_assets/**', drafts];
};

/**
 * Turn a compact source list into Content collections.
 *
 * Three versions across fourteen repositories is 42 collections written by
 * hand; this is the whole reason the shorthand exists. Naming and prefixes come
 * from `resolveSources`, which the app reads too — see `duxtSourceManifest`.
 */
export function duxtSources(
  input: DuxtSource[],
  options: DuxtSourcesOptions = {},
  schema: typeof pageSchema = pageSchema,
  landingOnly = false
) {
  const include = landingOnly
    ? '**/{index,index.draft,[0-9]*.index,[0-9]*.index.draft}.md'
    : PAGES_INCLUDE;
  // `latest` is a shorthand for a tag git has to be asked about, and both the
  // collections here and the manifest the module resolves must land on the
  // same one — so it is settled before either reads the list.
  const sources = resolveLatestRefs(input);
  const resolved = resolveSources(sources, options);
  const collections: Record<string, ReturnType<typeof defineCollection>> = {};

  // The SAME expansion the manifest is built from, so entry `n` here and entry
  // `n` there are the same source, ref and language. See `expandSources`.
  const expanded = expandSources(sources, options);

  resolved.forEach((entry, index) => {
    const { source, ref, effective } = expanded[index]!;
    if (source.content === false || (landingOnly && entry.prefix)) return;

    // A locale entry may carry a ref of its own — a translation repository
    // that tags on its own schedule.
    const usedRef = effective.ref ?? ref;

    /**
     * The translations living INSIDE this source's own folder.
     *
     * The default locale reads `docs/` with `**\/*.md`, and that glob happily
     * swallows `docs/de-DE/` — the original collection would carry every
     * translated page a second time, under a path beginning with the locale,
     * and the sidebar would show both. So each folder a sibling language
     * occupies is excluded from the language that contains it.
     *
     * Once, however many versions have it. Content parses a collection again
     * when its definition changes, and a list that grows with every release
     * had the original language of every older version parsed again.
     */
    const nested = [
      ...new Set(
        expanded
          .filter(
            (other) =>
              other.source === source &&
              other.effective.repo === effective.repo &&
              other.effective.path !== effective.path &&
              other.effective.path.startsWith(`${effective.path}/`)
          )
          .map(
            (other) =>
              `${other.effective.path.slice(effective.path.length + 1)}/**`
          )
      )
    ];

    if (landingOnly) nested.push('*/*');

    const collection = defineCollection({
      type: 'page',
      schema,
      source: effective.repo
        ? {
            exclude: [
              ...excluded(source),
              ...nested.map((glob) => `${effective.path}/${glob}`)
            ],
            // A tag lives outside refs/heads, so it has to be passed as a tag —
            // asking git for a branch by that name fails the build outright.
            repository: usedRef
              ? refIsTag(usedRef)
                ? { url: repoUrl(effective.repo), tag: refName(usedRef) }
                : { url: repoUrl(effective.repo), branch: refName(usedRef) }
              : repoUrl(effective.repo),
            include: `${effective.path}/${include}`,
            prefix: entry.prefix
          }
        : {
            exclude: [...excluded(source), ...nested],
            include,
            cwd: join(repositoryRoot(), effective.path),
            prefix: entry.prefix
          }
    });

    refreshMovedBranches(collection);
    containedKeys(collection);

    const base = source.path ?? 'docs';
    const mediaPath =
      effective.path === base || effective.path.startsWith(`${base}/`)
        ? base
        : effective.path;
    const identity = JSON.stringify([
      effective.repo ?? snapshotLocalIdentity(repositoryRoot()),
      mediaPath,
      usedRef ? [refIsTag(usedRef) ? 'tag' : 'branch', refName(usedRef)] : null
    ]);
    for (const contentSource of collection.source ?? []) {
      prepareMedia(contentSource, effective.repo, mediaPath, identity);
    }

    collections[entry.collection] = collection;
  });

  // One partials collection per LANGUAGE, named the way the page collections
  // are — see `partialsCollection`.
  for (const [locale, entries] of partialFolders(resolved, expanded)) {
    collections[partialsCollection(locale)] = definePartials(entries, schema);
  }

  return collections;
}

/** Prepare media for a source, including partial sources sharing a collection. */
function prepareMedia(
  contentSource: NonNullable<
    ReturnType<typeof defineCollection>['source']
  >[number],
  repo: string | undefined,
  mediaPath: string,
  identity: string
) {
  const output = documentationMediaDirectory();
  const keys = contentSource.getKeys!;
  const prepared = contentSource as typeof contentSource & {
    duxtMediaIdentity?: string;
    duxtMedia?: import('./documentation-media').DocumentationMedia;
  };
  // Include source ownership in Content's checksum, even when Markdown is unchanged.
  prepared.duxtMediaIdentity = identity;
  contentSource.getKeys = async () => {
    const root = repo
      ? join(contentSource.cwd, mediaPath)
      : join(repositoryRoot(), mediaPath);
    prepared.duxtMedia = publishDocumentationMedia(
      root,
      output,
      identity,
      repo ? contentSource.cwd : undefined
    );
    return keys();
  };
}

/**
 * Keep a downloaded repository's keys to files that are inside its checkout.
 *
 * Content globs a repository source with symlinks followed and reads every key
 * it finds, so a repository that commits `docs/env.md` as a link to
 * `/proc/self/environ` would have the build read that file and publish it as a
 * page. A repository controls the bytes of its own checkout, not the machine
 * that downloads it: a key that resolves outside the checkout is dropped. A
 * link to another file inside the checkout is still a page. Local sources are
 * left alone — their paths are the operator's own.
 *
 * A key is resolved the way Content's `getItem` resolves it: against the part
 * of the include before its first `*`.
 */
function containedKeys(collection: ReturnType<typeof defineCollection>) {
  for (const source of collection.source ?? []) {
    if (!source.repository) continue;

    const keys = source.getKeys!;
    const base = source.include.includes('*')
      ? source.include.split('*')[0]!
      : '';

    source.getKeys = async () =>
      (await keys()).filter((key) => {
        try {
          return resolvesInside(join(source.cwd, base, key), source.cwd);
        } catch {
          return false;
        }
      });
  }
}

/** One folder list per language: where that language's `_partials/` live. */
function partialFolders(
  resolved: DuxtResolvedSource[],
  expanded: ReturnType<typeof expandSources>
): Map<
  string | undefined,
  { repo?: string; path: string; partials: string; mediaPath: string }[]
> {
  const byLocale = new Map<
    string | undefined,
    { repo?: string; path: string; partials: string; mediaPath: string }[]
  >();
  const seen = new Set<string>();

  resolved.forEach((entry, index) => {
    const { source, effective } = expanded[index]!;
    if (source.content === false) return;
    const key = entry.isDefaultLocale ? undefined : entry.locale;

    // One entry per REPOSITORY AND FOLDER, not per version: a partial is a
    // block of prose, and reading three versions of it into one collection
    // would give three blocks under one name.
    const partials = source.exclude?.partials ?? PARTIALS;
    const claim = `${key ?? ''}|${effective.repo ?? ''}:${effective.path}:${partials}`;
    if (seen.has(claim)) return;
    seen.add(claim);

    const list = byLocale.get(key) ?? [];
    const base = source.path ?? 'docs';
    const mediaPath =
      effective.path === base || effective.path.startsWith(`${base}/`)
        ? base
        : effective.path;
    list.push({
      repo: effective.repo,
      path: effective.path,
      partials,
      mediaPath
    });
    byLocale.set(key, list);
  });

  return byLocale;
}

/**
 * One collection over every source's `_partials/` folder.
 *
 * A page collection rather than a data one: partials are Markdown with MDC in
 * them, and `type: 'page'` is what gets them a parsed `body` a
 * `<ContentRenderer>` can draw. They are routable in principle, at
 * `/_partials/…`, and nothing routes there — the catch-all page queries the
 * source collection for its own prefix, so the URL 404s like any other.
 *
 * Given no prefix, so a partial is addressed by NAME and not by which
 * repository happens to hold it — which is the whole point of sharing them.
 * Two sources defining the same name is a collision the build reports rather
 * than resolves; see `modules/validate.ts`.
 */
function definePartials(
  folders: {
    repo?: string;
    path: string;
    partials: string;
    mediaPath: string;
  }[],
  schema: typeof pageSchema
) {
  const entries = folders.map((folder) =>
    folder.repo
      ? {
          repository: repoUrl(folder.repo),
          include: `${folder.path}/${partialsInclude(folder.partials)}`
        }
      : {
          include: partialsInclude(folder.partials),
          cwd: join(repositoryRoot(), folder.path)
        }
  ) as NonNullable<Parameters<typeof defineCollection>[0]['source']>[];

  // The SAME schema as the pages, not a smaller one. Content types a query by
  // the fields every collection has in common, so a partials collection with
  // its own thin schema narrows that union to the standard fields and every
  // `select('rawbody')` in the layer stops compiling. The cost is that partials
  // carry a `sitemap` field too, which is why `/_partials/**` is excluded in
  // `nuxt.config.ts`.
  const collection = defineCollection({
    type: 'page',
    source: entries,
    schema
  });

  refreshMovedBranches(collection);
  containedKeys(collection);
  for (const [index, contentSource] of (collection.source ?? []).entries()) {
    const folder = folders[index]!;
    // Partials stay shared across versions and read the repository's default ref.
    const identity = JSON.stringify([
      folder.repo ?? snapshotLocalIdentity(repositoryRoot()),
      folder.mediaPath,
      null
    ]);
    prepareMedia(contentSource, folder.repo, folder.mediaPath, identity);
  }

  return collection;
}
