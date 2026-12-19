import { version as layerVersion } from '../../../packages/duxt/package.json';

/**
 * The released editions `DUXT_DOCS_RELEASES=few` keeps beside `latest`, for a
 * pull request into `dev`. A release never changes, yet every one of them is
 * parsed, indexed and dumped again by each build, in five languages.
 *
 * One recent edition and one from before the monorepo, because a check needs a
 * deprecated version, another page tree and both spellings of a tag. Their
 * English and German collections exercise translations and locale fallback.
 * A pull request into `main` and every deploy build all editions and locales.
 */
export const FEW_RELEASES = ['duxt@v0.15.0', 'v0.5.0'];

/**
 * No source is downloaded: set by `pnpm check:offline` and by nothing else.
 * What stands in for each downloaded source is said where it is declared.
 */
const OFFLINE = process.env.DUXT_OFFLINE === '1';

/** The version a release tag is shown and addressed as: `duxt@v0.15.0` → `v0.15.0`. */
const offlineEditionVersion = (tag: string) => tag.slice(tag.indexOf('@') + 1);

const DUXT_DOCS = {
  path: 'docs',
  // What the search captions call this source. Without it the fallback
  // is `title` above, which says "duxt" — the SITE. These are its
  // documentation pages specifically, and the demo tree below is the
  // other half of the same site. A record rather than a literal, because
  // unlike the wordmark this one is a noun that translates.
  name: {
    'en-GB': 'duxt documentation',
    de: 'duxt-Dokumentation',
    es: 'Documentación de duxt',
    fr: 'Documentation duxt',
    pt: 'Documentação do duxt'
  },
  // Both Portuguese locales use `docs/pt/`. English (UK) is the original
  // tree at `docs/`, also used as the fallback for English (US).
  locales: ['en-GB', 'de', 'es', 'fr', 'pt']
} satisfies DuxtSourceInput;

const DUXT_DOCS_RELEASES = {
  ...DUXT_DOCS,
  repo: 'kirchDev/duxt',
  // Historical tags use bare links to the separately versioned demo.
  rootLinks: ['/demo', '/demo/wiki'],
  statusDefaults: { latest: 'current', tag: 'deprecated' },
  // This repository tags each published package on its own — `duxt@v0.10.0`
  // beside `duxt-typesense@v0.10.0` — so `latest` and the release selection
  // have to say whose tags they mean. The three are one family on a linked
  // version line, and a companion-only release changes the documentation too
  // (its add-on page), so the canonical edition follows whichever of them
  // released last. A version they share is one release, read from the layer's
  // tag. The plain `v0.1.0`…`v0.5.0` tags cut before the monorepo still count.
  tagComponent: ['duxt', 'duxt-typesense', 'duxt-meilisearch'],
  ...(process.env.DUXT_DOCS_RELEASES === 'few'
    ? {
        refs: [
          { tag: 'latest', default: true },
          ...FEW_RELEASES.map((tag) => ({ tag, locales: ['en-GB', 'de'] }))
        ]
      }
    : {
        releases: { select: 'line' as const },
        refs: [{ tag: 'latest', default: true }]
      }),

  // An artefact that is not Markdown, published as pages of the site.
  //
  // The path resolves against the source's own root — this repository's,
  // because the source is read off disk. The public release history reads
  // the package's CHANGELOG.md, maintained by release-please.
  //
  // `label` is a plain string, not a record: it is also the URL segment,
  // and a translated text is not a stable URL — the same pair a version's
  // label makes. The entry appends itself to the section row above.
  generated: [
    // `navigation: 'navigation'` puts the entry in the TOP row rather
    // than in the section row: a release log is not a part of the
    // documentation the way "Guides" is, it is a thing the project has
    // beside its documentation. The entry itself is written by hand up in
    // `navigation`, between Resources and Credits — see there.
    {
      type: 'changelog',
      path: 'CHANGELOG.md',
      label: 'Releases',
      navigation: 'navigation'
    }
  ]
} satisfies DuxtSourceInput;

/**
 * OFFLINE, NO EDITION IS DOWNLOADED.
 *
 * The working tree stands for the two editions that move — the newest release,
 * under the layer's own version, and `main` — because no tag a checkout carries
 * can say what was released since. The released editions of `FEW_RELEASES` are
 * read from this repository's own tags, which `scripts/offline-editions.ts`
 * unpacks before Content looks. A build that reaches for no network still
 * serves a default edition, an unreleased one and two deprecated ones.
 */
const DUXT_DOCS_OFFLINE: DuxtSourceInput[] = [
  {
    ...DUXT_DOCS,
    generated: DUXT_DOCS_RELEASES.generated,
    tagComponent: DUXT_DOCS_RELEASES.tagComponent,
    version: `v${layerVersion}`,
    default: true,
    origin: { repo: 'kirchDev/duxt', ref: 'main' }
  },
  {
    ...DUXT_DOCS,
    version: 'main',
    status: 'upcoming',
    origin: { repo: 'kirchDev/duxt', ref: 'main' }
  },
  ...FEW_RELEASES.map((tag) => ({
    ...DUXT_DOCS,
    // Where `scripts/offline-editions.ts` unpacks the tag.
    path: `apps/www/.data/offline-editions/${offlineEditionVersion(tag)}/docs`,
    rootLinks: DUXT_DOCS_RELEASES.rootLinks,
    version: offlineEditionVersion(tag),
    status: 'deprecated' as const,
    // Unpacked files have no commits of their own to read.
    history: false,
    origin: { repo: 'kirchDev/duxt', ref: tag, path: DUXT_DOCS.path }
  }))
];

/**
 * IN `nuxt dev`, THE `main` EDITION IS THIS CHECKOUT.
 *
 * In production every edition is downloaded — released editions from their
 * tags, `main` from the branch on GitHub — so an edit to `docs/` changed nothing
 * a dev server showed: the page was the pushed branch, and the working tree was
 * read by no collection at all.
 *
 * So on a dev server the branch is swapped for a source that reads the
 * checkout and NAMES the same version. Everything downstream keys off that
 * name — the `/main` prefix, the `docs_main` collections, the switcher entry,
 * the release pages — so the edition sits exactly where the downloaded one
 * did, and the released editions stay the real tags beside it.
 *
 * WITHOUT `generated`. Generated sections are identified per declaration, so
 * the changelog repeated here would be a SECOND artefact: a second "Releases"
 * entry in the navbar, and release pages no longer versions of the ones beside
 * them. The checkout's edition therefore has no release pages on a dev server;
 * the released editions keep theirs.
 *
 * `NODE_ENV` is what tells the two apart: `nuxi dev` sets `development` before
 * this file is read, and a build sets `production`. A deploy therefore still
 * serves the pushed `main`, never somebody's working tree.
 */
const DUXT_DOCS_EDITIONS: DuxtSourceInput[] = OFFLINE
  ? DUXT_DOCS_OFFLINE
  : [
      DUXT_DOCS_RELEASES,
      process.env.NODE_ENV === 'development'
        ? {
            ...DUXT_DOCS,
            version: 'main',
            status: 'upcoming',
            origin: { repo: DUXT_DOCS_RELEASES.repo, ref: 'main' }
          }
        : {
            ...DUXT_DOCS,
            repo: DUXT_DOCS_RELEASES.repo,
            refs: [{ branch: 'main', status: 'upcoming' }]
          }
    ];

/**
 * THE CHECKOUT, AS AN EDITION OF ITS OWN — in the build the checks read, never
 * in a deploy.
 *
 * Every edition above is downloaded, so a build serves the documentation of
 * the last release and of the pushed `main`, and a change to `docs/` reaches no
 * built page until it is merged and released. The checks then judge pages the
 * change has not touched (#223, review round 1). `DUXT_DOCS_CHECKOUT` — set by
 * the node `build` script, which is the gate's and the adapter matrix's, by
 * the checks that pack content against that build (their sources must match
 * its compatibility hash), and by neither Workers build — adds the working
 * tree as `/checkout`, in every
 * language, beside the downloaded editions rather than in place of one: the
 * edition names, the release pages and the redirects of the real ones stay
 * exactly as a deploy has them.
 */
const DUXT_DOCS_CHECKOUT: DuxtSourceInput[] =
  process.env.DUXT_DOCS_CHECKOUT === '1' &&
  process.env.NODE_ENV !== 'development'
    ? [
        {
          ...DUXT_DOCS,
          version: 'checkout',
          status: 'upcoming',
          origin: { repo: 'kirchDev/duxt', ref: 'main' }
        }
      ]
    : [];

export const siteSources = [
  ...DUXT_DOCS_EDITIONS,
  ...DUXT_DOCS_CHECKOUT
] satisfies DuxtSourceInput[];
