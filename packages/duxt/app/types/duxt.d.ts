import type { DeepReadonly } from 'vue';
import type { DuxtTheme } from '../lib/theme-presets';
import type { MermaidOptions } from '../utils/mermaid-svg';

declare global {
  /**
   * A configured string: a literal, an i18n key, or a per-locale record.
   *
   * Which one it is, is decided by whether a key is registered — see
   * `resolveDuxtText`. Every text field below accepts all three, so a
   * single-language site never sees the other two.
   */
  type DuxtText = string | Record<string, string>;

  /**
   * The package managers a command block can speak for.
   *
   * Declared here rather than in `app/utils/package-command.ts` because this is
   * the file that owns the public config surface, and one definition cannot
   * drift from the other. The translation table is checked against it: `dlx`
   * maps every member, so a fifth name added here fails to compile until it has
   * a spelling.
   */
  type DuxtPackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';

  /**
   * The name of a page collection, as Content generated it for THIS site.
   *
   * Was the literal `'docs'` while the layer always shipped a collection by
   * that name. It no longer does — the collections are generated from the
   * site's own `duxt.sources`, so a site with two repositories has
   * `docs_duxt` and `docs_workflows` and no `docs` at all.
   *
   * A plain string, because the name is DATA: it comes from the resolved
   * manifest, which the build computed from a list only the consumer knows.
   * Content's own key union cannot be named here — it is generated per site —
   * so the few calls that need it derive it from Content's own signature
   * instead, with `DuxtCollectionArg`.
   */
  type DuxtCollectionName = string;

  /** The exact key type a Content query wants, taken from its own signature. */
  type DuxtCollectionArg = Parameters<typeof queryCollection>[0];

  /**
   * The readonly config snapshot after `useDuxtConfig()` resolves every
   * `DuxtText` to a string.
   *
   * Two types rather than one because they are genuinely two things — what a
   * consumer WRITES may be a key or a record, what a component READS is always
   * a word. Without the split every template would have to narrow a union it
   * can never actually receive.
   */
  type DuxtResolved<T> = unknown extends T
    ? T
    : // Match both directions to distinguish DuxtText from strings and records.
      [NonNullable<T>, DuxtText] extends [DuxtText, NonNullable<T>]
      ? undefined extends T
        ? string | undefined
        : string
      : // Preserve callable config values such as DuxtRequestSample.generate.
        T extends (...args: never[]) => unknown
        ? T
        : T extends object
          ? { readonly [K in keyof T]: DuxtResolved<T[K]> }
          : T;

  type DuxtConfigResolved = DuxtResolved<DuxtConfig>;

  /** A navbar, footer or landing link. `children` turns a navbar entry into a dropdown. */
  /**
   * Where a version sits in its life — see `DuxtSourceStatus` in
   * `sources-resolve.ts` for what each one costs the page.
   */
  type DuxtSourceStatusInput =
    | 'upcoming'
    | 'current'
    | 'maintained'
    | 'deprecated'
    | 'eol';

  /** Lifecycle defaults a source may opt into for its different ref kinds. */
  type DuxtSourceStatusDefaultsInput = {
    /** The moving `latest` shorthand. */
    latest?: DuxtSourceStatusInput;
    /** An explicitly listed tag. */
    tag?: DuxtSourceStatusInput;
    /** A named branch, such as `main`. */
    branch?: DuxtSourceStatusInput;
  };

  /**
   * A branch by name, or a tag stated as one.
   *
   * `'latest'` is reserved: it resolves at build time to the newest semver tag
   * of that repository. A branch genuinely called latest needs `{ branch }`.
   */
  type DuxtRefInput =
    | string
    | {
        branch: string;
        label?: string;
        /** Serve this ref without a version prefix. */
        default?: boolean;
        status?: DuxtSourceStatusInput;
        locales?: DuxtSourceLocaleInput[];
      }
    | {
        tag: string;
        label?: string;
        /** Serve this ref without a version prefix. */
        default?: boolean;
        status?: DuxtSourceStatusInput;
        locales?: DuxtSourceLocaleInput[];
      };

  /**
   * One language of a source: the folder it lives in, or where else it lives.
   *
   * A string is a folder inside the source's `path`. The object form moves the
   * language wholesale — its own folder, repository or ref — which is how a
   * translation kept by other people at their own pace becomes a source rather
   * than a second website.
   */
  type DuxtSourceLocaleInput =
    | string
    | { locale: string; path?: string; repo?: string; ref?: DuxtRefInput };

  /**
   * A documentation source, as a consumer declares it in `app.config.ts`.
   *
   * Read at BUILD time — this is what the collections are generated from — so
   * a change here needs a rebuild, unlike the rest of this config.
   */
  interface DuxtSourceInput {
    /** Default registered page type; frontmatter `type` takes precedence. */
    pageType?: string;
    /** Folder holding the Markdown, relative to the repository root. */
    path?: string;
    /** Legacy Markdown link paths to resolve from the website root. */
    rootLinks?: readonly string[];
    /**
     * Whether this source's Markdown is published as documentation pages.
     *
     * Set `false` for a source that only provides generated sections. It can
     * then share the default URL prefix of a versioned documentation source.
     */
    content?: boolean;
    /** Per-source conventions for files that are not documentation pages. */
    exclude?: { drafts?: string; partials?: string };
    /** A layer-owned Markdown dialect, such as tfplugindocs. */
    flavor?: string;
    /** `owner/name` or a full git URL. Omitted means this repository. */
    repo?: string;
    /** Refs to publish as versions. Omitted means the current checkout. */
    refs?: DuxtRefInput[];
    /**
     * Languages this source is available in, beyond the one in `path`.
     *
     * The default locale is the tree in `path` itself, so listing it changes
     * nothing and a site that adds this key does not move the pages it already
     * serves. A ref may override the list, because a translation is usually
     * kept for the current version and not for the two behind it.
     */
    locales?: DuxtSourceLocaleInput[];
    /**
     * The version THIS source is, where no ref names one.
     *
     * A version is normally a checkout — list `refs` and each becomes one. An API
     * is usually not versioned that way: `openapi/v1.yaml` sits beside
     * `openapi/v2.yaml` in one repository, and without this key the two are two
     * unrelated sections rather than two versions of one document.
     *
     * Named here, everything else follows the ref path exactly: the URL segment,
     * the switcher entry (scoped to the same artefact), the banner and the
     * canonical. A ref may name itself as the default; otherwise
     * `sourceOptions.defaultRef` names which is served without a prefix.
     *
     * Never beside `refs` — a source with both would have to be served at two
     * prefixes at once, and the resolver says so rather than picking one.
     */
    version?: string;
    /**
     * Serve this `version` without a version prefix, as a ref's `default`
     * does — for a source on its own version axis, such as an edition.
     */
    default?: boolean;
    /** Shown in the version switcher and used in the URL; defaults to the ref. */
    label?: DuxtText;
    /**
     * What to CALL this source where the site names it to a reader — today the
     * search dialog's result captions.
     *
     * DISPLAY ONLY. It reaches no collection name, no URL prefix, no version
     * and no ranking, which is what separates it from `label` and `slug`: those
     * two are addresses that happen to be readable, and a translated address is
     * not a stable URL. This is a name and nothing else, so it may be prose and
     * it may be translated.
     *
     * Unset, the name falls back to the source's own segment and then to
     * `duxt.title` — itself the localized "Documentation" label on a site that
     * sets no title. Worth setting where the segment is an abbreviation (`tf`,
     * `sdk`, `api`): a result captioned with one tells a reader which URL they
     * are in rather than which project they are about to open.
     */
    name?: DuxtText;
    /**
     * Segment used in the URL for this source; defaults to the repository name.
     *
     * A claim on a segment, not a spelling: a source that names one is served
     * under it whether or not the site has a second repository, which is what
     * lets one prefixed source sit beside documentation that stays at the root.
     */
    slug?: string;
    /** Lifecycle of every version this entry publishes, unless a ref says otherwise. */
    status?: DuxtSourceStatusInput;
    /** Lifecycle defaults by ref kind; an explicit ref status wins. */
    statusDefaults?: DuxtSourceStatusDefaultsInput;
    /**
     * Discover release tags to publish as versions, beside or instead of
     * `refs`: every release, or the newest one per minor or major line, or per
     * SemVer `line` — a major from 1.0 on, a minor before it. An explicit ref
     * still overrides a discovered tag's label, lifecycle, default and locales.
     * Pre-releases are left out unless asked for.
     */
    releases?: {
      select: 'all' | 'minor' | 'major' | 'line';
      prereleases?: boolean;
      /** Earliest version to discover, inclusive (for example `v0.10.0`). */
      min?: string;
      /**
       * The label, and so the URL segment, of each line, with `{line}` for
       * `2` or `0.6`. `'{line}.x'` under `line`; the tag under `minor` and
       * `major`. Not with `all`, which has no lines.
       */
      label?: string;
    };
    /**
     * The one package whose tags this source publishes, in a repository that
     * tags `<component>@vX.Y.Z` or `<component>-vX.Y.Z`. Applies to `latest`
     * and `releases`; plain `vX.Y.Z` tags still count.
     */
    tagComponent?: string | readonly string[];
    /**
     * The repository a source read off disk lives in, for links back to it.
     * Not `repo`, which is what makes Content download a source.
     */
    origin?: { repo: string; ref?: string; path?: string };
    /**
     * Read this source's git history for "Last updated" and the contributors.
     * Off by default for a remote source: Content clones with `--depth 1`, and
     * unshallowing that is a download the consumer should choose.
     */
    history?: boolean;
    /**
     * Artefacts beside this source's Markdown, published as pages of the site.
     *
     * Off until declared. A list, because a monorepo declaring a changelog per
     * package is the normal case rather than the exotic one.
     */
    generated?: DuxtGeneratedSectionInput[];
  }

  /** Where a generated section's navbar entry goes. */
  type DuxtSectionPlacementInput = 'navigation' | 'sections' | false;

  /**
   * One artefact that is not Markdown, published as pages of the site.
   *
   * Not spelled `sections`: `duxt.sections` below is the second navbar row, and
   * two meanings on one public name is a collision the layer pays for later.
   */
  interface DuxtGeneratedSectionInput {
    /** The registry key of the type that parses it, e.g. `changelog`. */
    type: string;
    /**
     * The artefact, relative to the source's own root — the repository root
     * for a source read off disk, the root of the downloaded checkout for one
     * Content clones. A path only, never a URL.
     */
    path: string;
    /**
     * The navbar entry's label, and — slugified — its URL segment.
     *
     * A plain string, not a `DuxtText`: a translated text is not a stable URL,
     * the same rule a version's label follows.
     */
    label: string;
    /** URL segment for this section; defaults to the slugified label. */
    slug?: string;
    /**
     * The versions of THIS ARTEFACT, where the source's own refs do not name
     * them.
     *
     * A version is normally a checkout: list `refs` on the source and every
     * section it carries is published once per ref. An API is usually not kept
     * that way — `openapi/v1.yaml` beside `openapi/v2.yaml` in one repository,
     * versioned by FILE — and without this key the two are two unrelated
     * sections with two entries in the navbar.
     *
     * Declared here rather than as two sources: two sections are offered as
     * versions of one another only when they came from ONE declaration, and a
     * source always publishes a documentation tree, so a source per API version
     * would publish the prose twice.
     *
     * Never beside a source versioned by refs — both want the same segment of
     * the URL, and the build says so.
     *
     * ```ts
     * generated: [
     *   {
     *     type: 'openapi',
     *     label: 'API',
     *     versions: [
     *       { version: 'v2', path: 'openapi/v2.yaml' },
     *       { version: 'v1', path: 'openapi/v1.yaml', status: 'deprecated' }
     *     ]
     *   }
     * ]
     * ```
     */
    versions?: {
      /** Shown in the switcher and used in the URL. */
      version: string;
      /** The artefact this version reads; defaults to the declaration's. */
      path?: string;
      /** Per-locale artefacts for this version. */
      locales?: Record<string, string>;
      /** Lifecycle of this version. */
      status?: DuxtSourceStatusInput;
      /** Served without a version segment. Defaults to the first in the list. */
      default?: boolean;
    }[];
    /**
     * The knobs this TYPE offers, as this site turns them.
     *
     * Opaque to the layer: what a key means is the type's own business — the
     * `changelog` type reads `granularity`, `dateFormat`, `tagComponent` and
     * `tagTemplate` here. An API reference reads its own options. A type
     * names the option it does not recognise rather than ignoring it.
     */
    options?: Record<string, unknown>;
    /**
     * The artefact a LOCALE reads, where that locale ships one of its own.
     *
     * Only a `per-locale` type reads it. Keyed by the locale code the source
     * declares, with the language alone accepted too, so `pt` answers for
     * `pt-BR`. A locale absent from the map builds no collection at all, and
     * the existing fallback chain then serves it the default language's
     * section with the translation banner saying so.
     */
    locales?: Record<string, string>;
    /**
     * Where its navbar entry goes. The second navbar row unless stated, so a
     * declared section is findable without further config.
     */
    navigation?: DuxtSectionPlacementInput;
    /** Icon for that entry; falls back to the type's own. */
    icon?: string;
  }

  /** One page a section type's parser produced. */
  interface DuxtSectionPageInput {
    /** File name inside the section, extension included. */
    file: string;
    /** The whole file — frontmatter block and body. */
    body: string;
  }

  /**
   * A type in the section registry: what turns one artefact into pages.
   *
   * The whole extension surface, and public from day one — a consumer supplying
   * a parser and a layout inherits search, `llms.txt`, the feed, the sitemap and
   * the navigation, because what it produces is an ordinary collection.
   */
  interface DuxtSectionTypeInput {
    pageType?:
      | string
      | ((options: Record<string, unknown>) => string | undefined);
    parse: (
      artefact: string,
      context: {
        label: string;
        prefix: string;
        /** The declaration's own `options`, empty where it named none. */
        options: Record<string, unknown>;
      }
    ) => DuxtSectionPageInput[];
    /** `global` is one history at a version-neutral URL; `per-version` is not. */
    versioning: 'global' | 'per-version';
    /**
     * `original` builds one collection and lets the translation banner say so;
     * `per-locale` builds one per language that declares an artefact of its own.
     */
    localisation: 'original' | 'per-locale';
    /**
     * The layout its pages render in. A name bound here is public surface.
     *
     * A function where the declaration's own options decide it — a changelog
     * split into a page per release draws a layout of its own, the same file
     * rendered whole is an ordinary docs page.
     */
    layout?:
      | string
      | ((options: Record<string, unknown>) => string | undefined);
    /** Icon for the navbar entry, when the declaration names none. */
    icon?: string;
  }

  interface DuxtSourceOptionsInput {
    /** Force a repository segment even with a single repository. */
    showRepo?: boolean;
    /** Force a version segment even with a single version. */
    showVersion?: boolean;
    /** The ref served without a version prefix, by name. Defaults to the first. */
    defaultRef?: string;
    /**
     * The locale whose pages are the tree in `path` itself, without a folder.
     * Defaults to the first locale any source declares.
     */
    defaultLocale?: string;
  }

  /** The site's one group of editions — see `duxt.editions`. */
  interface DuxtEditionsInput {
    /** What the group is called: `Language`, `Platform`. */
    label?: DuxtText;
    /** The editions, in switcher order. The first is the main edition. */
    items: DuxtEditionInput[];
  }

  /** One edition: an existing source, by the `slug` it claims. */
  interface DuxtEditionInput {
    /** The `slug` of the source this edition is. */
    source: string;
    /** What the switcher calls it: `PHP`, `Go`. */
    label: DuxtText;
    /** An icon; a language is part of the stack, so `vscode-icons`. */
    icon?: string;
    /**
     * Where a page with no counterpart in this edition, and no parent that
     * has one, lands: a path inside the edition. Defaults to its start page.
     */
    fallback?: string;
  }

  /** One entry of the resolved source manifest — see `duxtSourceManifest()`. */
  interface DuxtResolvedSource {
    pageType?: string;
    collection: string;
    prefix: string;
    rootLinks?: readonly string[];
    repo?: string;
    version?: string;
    /** The source's display name, as written — see `DuxtSourceInput.name`. */
    name?: DuxtText;
    isDefault: boolean;
    /** Where the pages came from — what "Edit this page" links back to. */
    repository?: string;
    repositoryUrl?: string;
    ref?: string;
    refKind?: 'branch' | 'tag';
    /** Folder inside `repository`, where it is not `path` — see `origin.path`. */
    originPath?: string;
    path: string;
    /** The locale this collection serves; absent on a site with no translations. */
    locale?: string;
    /** True for the locale served from `path` itself, without a folder. */
    isDefaultLocale: boolean;
    status: DuxtSourceStatusInput;
    history: boolean;
    /** The layer-owned Markdown dialect this collection is normalised from. */
    flavor?: string;
    /** The edition this collection belongs to — its source's `slug`. */
    edition?: string;
    /**
     * The documentation area this source belongs to, written by the build so
     * the section row does not recompute it on every navigation. Derived from
     * `prefix`, `repo`, `version` and `generated` alone.
     */
    area?: string;
    /**
     * Present when this collection is a generated section rather than a docs
     * tree. `path` is then the artefact itself rather than a folder.
     */
    generated?: {
      type: string;
      label: string;
      slug: string;
      /**
       * Which declaration produced this entry — the identity, not an address.
       *
       * A section is one collection per version and per locale, so one declared
       * section reaches the manifest as several of these; the navbar puts one
       * link in the row for all of them, and this is how it knows which ones.
       * Compared for equality only, inside one manifest.
       */
      declaration: number;
      /** The version declared for this file, before it is slugified. */
      fileVersion?: string;
      navigation: DuxtSectionPlacementInput;
      icon?: string;
      layout?: string;
      versioning: 'global' | 'per-version';
      localisation: 'original' | 'per-locale';
      remote: boolean;
      /**
       * The URL prefixes this section had per version before changelogs were
       * published once (#220), where only its own declaration knew them —
       * they answer with a 301 to this section.
       */
      retired?: string[];
      /** The declaration's own options, where it named any. */
      options?: Record<string, unknown>;
    };
  }

  interface DuxtLink {
    label: DuxtText;
    /** Resolve this documentation path on the docs deployment. */
    docs?: boolean;
    to?: string;
    icon?: string;
    description?: DuxtText;
    external?: boolean;
    /**
     * Turns a navbar entry into a menu, in either row. An entry with children
     * of its own opens a further menu beside it, as deep as the data goes.
     */
    children?: DuxtLink[];
    /**
     * How a navbar entry's menu is drawn. `mega` lays its children out as a
     * grid of cells. A child with children of its own is a column under its
     * name, with `image` and `description` beneath that name; a child without
     * is a cell of its own.
     */
    menu?: 'dropdown' | 'mega';
    /** How many columns a `mega` menu has. Its cells' spans, up to four, if unset. */
    columns?: number;
    /** How wide a `mega` menu is: `full`, or any CSS length. */
    width?: string;
    /**
     * Rules between columns. On a `mega` menu, between all of them; on a cell,
     * before that cell only, which also overrides the menu's setting.
     */
    divided?: boolean;
    /** How many of the `mega` menu's columns this cell takes. */
    span?: number;
    /**
     * Hides a column's name in the panel. It stays for screen readers, and as
     * the title of the column's level in the mobile sheet.
     */
    hideLabel?: boolean;
    /**
     * How the entry is drawn inside a menu: `row` is the icon, label and
     * description; `feature` puts a larger image or icon beside them; `card`
     * puts the image above them; `callout` is a tinted block with an arrow; and
     * `more` is a "see everything" link. A `card` if it has an image, if unset.
     */
    display?: 'row' | 'feature' | 'card' | 'callout' | 'more';
    /** The image of a `card` or `feature` entry, or of a mega menu's column. */
    image?: string;
    /** A short tag beside the label, such as "New". */
    badge?: DuxtText;
    /**
     * A globally registered component to draw inside the menu entry, in place
     * of its icon and text. It receives the entry as `link`, fills its cell,
     * and stays inside the entry's link, so the keyboard reaches it as it does
     * any other row.
     */
    component?: string;
  }

  interface DuxtSection extends DuxtLink {
    /**
     * The icon for pages in this section that carry none of their own.
     *
     * A page states its icon in frontmatter, and most do — the sidebar then
     * shows ten pages with ten symbols that actually distinguish them. Some
     * pages cannot: an ADR's frontmatter is fixed at `title`, `description`,
     * `status` and `date`, so a decision log renders eight rows with nothing
     * beside them while every other section has a column of icons.
     *
     * Set here, one symbol stands in for the whole section, which is what a set
     * of like records wants anyway. Falls back to `duxt.pageIcon`, and a page's
     * own icon always wins.
     */
    pageIcon?: string;
  }

  type DuxtReadonlyLink = DeepReadonly<DuxtLink>;
  type DuxtReadonlySection = DeepReadonly<DuxtSection>;

  /** How a folder of architecture decision records is shown. */
  interface DuxtDecisionLog {
    /**
     * The folder holding the records, by name (`adr`, the default) or by its
     * path in the docs (`project/decisions`). Numbers are left out, as in a URL.
     */
    folder?: string;
    /**
     * The folder, or the page, whose section lists the log: `contributing`.
     * Unset, the log is a section of its own.
     */
    section?: string;
  }

  /**
   * Where an announcement is drawn.
   *
   * Three, because they answer three different questions about how loud a
   * notice is. `above-header` stays pinned at the browser edge over
   * everything, which is what a release or an outage wants; `below-header`
   * scrolls away under the navbar and puts the notice over the sidebars and
   * the page; `above-content` is quietest — it sits in the document column
   * with the version and translation banners, and scrolls with the page.
   */
  type DuxtAnnouncementPlacement =
    | 'above-header'
    | 'below-header'
    | 'above-content';

  type DuxtAnnouncementVariant =
    | 'info'
    | 'success'
    | 'warning'
    | 'neutral'
    | 'brand';

  /**
   * How many announcements a placement may draw at once.
   *
   * Three shapes for three answers: a number caps EVERY placement at that many
   * — one release notice above the header and one outage below it, not one
   * between them — an object caps each placement on its own, and `null` (or no
   * value at all) means unlimited. A placement the object says nothing about is
   * unlimited too.
   *
   * The cap is on what is DRAWN, not on what is due: dismissing the notice at
   * the top of a capped placement lets the next one take its slot, so a queue
   * of announcements is read rather than silently dropped.
   */
  type DuxtAnnouncementMaxVisible =
    | number
    | null
    | Partial<Record<DuxtAnnouncementPlacement, number | null>>;

  /**
   * One site-wide notice, drawn around the page rather than in it.
   *
   * Deliberately NOT the version and translation banners beside it: those
   * describe the page a reader is on and are the layer's to decide. This is the
   * site's own sentence — a release, a migration window, a maintenance
   * notice — and duxt knows nothing about it until a consumer writes one.
   */
  interface DuxtAnnouncement {
    /**
     * The dismissal identity, and the only reason to set one.
     *
     * Locale-independent, so a reader who dismissed the notice in English does
     * not meet it again in German. Omit it and duxt derives the identity from
     * the announcement's own content — see `duxtAnnouncementKey` — which is the
     * right default: rewriting the sentence IS a new announcement. Set it where
     * a typo may be corrected without the notice counting as new, and change it
     * to make an otherwise unchanged announcement visible again.
     */
    id?: string;
    text: DuxtText;
    /** One call to action. More than one belongs on the page it links to. */
    link?: DuxtLink;
    /** Where the notice is drawn. Defaults to `above-header`. */
    placement?: DuxtAnnouncementPlacement;
    /** The notice's appearance. Defaults to `neutral`. */
    variant?: DuxtAnnouncementVariant;
    /**
     * When the notice starts and stops showing, as anything `Date` parses —
     * `2026-03-01`, or a full ISO timestamp with an offset.
     *
     * Read in the BROWSER, against the reader's own clock, so an announcement
     * opens and closes on time without a rebuild and without the page being
     * reloaded. A date with no time zone is local to the reader, which is
     * usually what a maintenance window means; write an offset where it is not.
     */
    startsAt?: string;
    endsAt?: string;
  }

  interface DuxtAction extends DuxtLink {
    variant?:
      | 'default'
      | 'secondary'
      | 'outline'
      | 'ghost'
      | 'link'
      | 'destructive';
  }

  interface DuxtFeature {
    title: DuxtText;
    description?: DuxtText;
    icon?: string;
    /** Makes the whole card a link — to the page that explains this feature. */
    to?: string;
    external?: boolean;
  }

  /**
   * The pill above the headline. A plain text is the short form; the object
   * adds an icon, a colour and a destination — "Latest release" pointing at the
   * releases page is the case it was built for.
   */
  interface DuxtBadge {
    label: DuxtText;
    icon?: string;
    variant?: 'default' | 'secondary' | 'outline' | 'success' | 'destructive';
    to?: string;
    external?: boolean;
  }

  /** A desktop system an install command can be meant for. */
  type DuxtOs = 'macos' | 'linux' | 'windows';

  /** Several ways to install, offered as one select on the landing page. */
  interface DuxtLandingCommand {
    /**
     * The name the reader's pick is remembered under, `install` by default. A
     * `::code-group` or `::tab-group` with the same `sync` switches along,
     * matched by label.
     */
    sync?: string;
    /** In the order they are listed; the first is shown where none matches. */
    choices: DuxtLandingCommandChoice[];
  }

  interface DuxtLandingCommandChoice {
    /** What the reader picks: a system, a tool, a way to install. Unique. */
    label: DuxtText;
    /** One line or several; all of them are shown and copied. */
    command: string;
    /** An Iconify name; without one the label decides, as on a tab. */
    icon?: string;
    /** The systems this choice is selected on in advance. */
    os?: DuxtOs[];
  }

  interface DuxtLanding {
    badge?: DuxtText | DuxtBadge;
    headline?: DuxtText;
    description?: DuxtText;
    actions?: DuxtAction[];
    /**
     * The command under the hero buttons — how a reader installs the thing this
     * site documents, e.g. `pnpm add -D @acme/sdk`.
     *
     * Not a `DuxtText`: a shell command is the same in every language, and one
     * translated by mistake is one that does not run. The layer ships none, for
     * the same reason it ships no repository link — it does not know what your
     * project is called.
     *
     * Several commands, and the reader picks one from a select in front.
     */
    command?: string | DuxtLandingCommand;
    /** A picture of the site itself, framed as a browser window. */
    preview?: DuxtPreview;
    /**
     * Let the landing page span the window. Off by default (#222): a hero and
     * a live preview frame stretched across a 2,560 px window read as broken
     * rather than spacious, so the landing page stops at `90rem` while the
     * docs go wide. `true` spans the window whatever width the docs use.
     */
    wide?: boolean;
    /**
     * The claims the hero makes in numbers — "7 locales", "1 line of config".
     *
     * A row rather than a sentence, because a number read in a paragraph is a
     * number nobody remembers. Drawn under the hero's buttons; absent, the row
     * is not drawn at all.
     */
    stats?: DuxtStat[];
    /**
     * The window under the hero, in the shape a reader can drive: several pages
     * of this same site behind a tab bar, one frame, one page loaded at a time.
     *
     * `preview` is the single-page form of the same idea and stays what a site
     * with one thing to show writes. Where both are set the tabbed one wins,
     * because it is strictly the larger statement.
     */
    demo?: DuxtLandingDemo;
    /**
     * The bands above or below the feature grid: one feature at a time,
     * its prose on one side and something running on the other.
     *
     * This is where a site shows rather than tells — a live page of its own API
     * reference, the config that produced it, a screenshot. The sides alternate
     * on their own, so a list written top to bottom needs no layout decisions.
     */
    showcase?: DuxtShowcase[];
    features?: DuxtFeature[];
    /** Visible heading over the feature cards. Defaults to a screen-reader label. */
    featuresTitle?: DuxtText;
    /**
     * The closing list: everything that is real but does not earn a band of its
     * own. An icon, a line, no link — a reader who wants one of these will find
     * it in the navigation.
     */
    highlights?: DuxtFeature[];
    /** Named lists of highlights with links to their documentation. */
    highlightGroups?: DuxtHighlightGroup[];
    /** Visible heading over the highlights, which have no heading by default. */
    highlightsTitle?: DuxtText;
    /** End the page with an action and the same install command as the hero. */
    closing?: {
      title: DuxtText;
      action: DuxtAction;
    };
  }

  interface DuxtHighlightGroup {
    title: DuxtText;
    items: (DuxtFeature & { to: string })[];
  }

  /** One number in the hero's row, with the words that give it a meaning. */
  interface DuxtStat {
    /**
     * The number as it is printed — `'7'`, `'1 line'`, `'~0 KB'`. A string, not
     * a number: half of these are not quantities, and a site that has to format
     * `0` into `'zero config'` in the config is a site that will not.
     */
    value: string;
    label: DuxtText;
    icon?: string;
  }

  /**
   * The tabbed window: pages of this site in one live frame, and terminal
   * sessions beside them.
   *
   * A page tab is a page of THIS site, for the reason `DuxtPreview.to` gives —
   * a window framing somebody else's site is an advert.
   */
  interface DuxtLandingDemo {
    tabs: DuxtDemoTab[];
    /** Pane height override for all tabs. Defaults to the active tab's height. */
    height?: string;
  }

  type DuxtDemoTab = DuxtDemoPageTab | DuxtDemoTerminalTab;

  interface DuxtDemoPageTab {
    label: DuxtText;
    to: string;
    icon?: string;
    /** The poster drawn while this page loads. Defaults to `docs`. */
    skeleton?: DuxtSkeletonVariant;
  }

  type DuxtDemoTerminalTab = DuxtTerminalSession & {
    label: DuxtText;
    icon?: string;
  };

  /** A terminal session played back: written steps, or a recording. */
  type DuxtTerminalSession = DuxtTerminalSteps | DuxtTerminalRecording;

  interface DuxtTerminalOptions {
    /** In the window's bar. Defaults to the tab's label or the band's title. */
    title?: DuxtText;
    /** Start over after the end. Off by default. */
    loop?: boolean;
  }

  interface DuxtTerminalSteps extends DuxtTerminalOptions {
    terminal: DuxtTerminalStep[];
  }

  interface DuxtTerminalRecording extends DuxtTerminalOptions {
    /** An asciinema recording: a file in `public/`, or a URL. */
    cast: string;
    /** How many times faster than recorded. Defaults to `1`. */
    speed?: number;
    /** The longest pause to keep, in seconds. */
    maxPause?: number;
  }

  /**
   * One step of a written session. `delay` is the pause after it in
   * milliseconds; for `frames`, `select` and `multiselect` it is the time each
   * change stays.
   *
   * A command and a prompt are the same in every language, so they are plain
   * strings. Output may carry ANSI colour codes.
   */
  type DuxtTerminalStep = { delay?: number } & (
    | { prompt: string }
    | { command: string }
    | { output: DuxtText }
    | { frames: DuxtText[] }
    /** `true` and `false` answer "Yes" and "No"; a text answers with itself. */
    | { confirm: DuxtText; answer?: boolean | DuxtText }
    | { message: DuxtText; select: DuxtText[]; pick: DuxtText }
    | { message: DuxtText; multiselect: DuxtText[]; pick: DuxtText[] }
  );

  /**
   * Which shape the window draws while a page is on its way.
   *
   * Named per target rather than guessed from its path: the layer has no idea
   * that `/api` is an OpenAPI section or that `/llms.txt` is plain text — a
   * consumer may call them anything — and a poster whose layout is not the
   * layout that arrives reads as the frame having loaded the wrong page.
   */
  type DuxtSkeletonVariant = 'docs' | 'api' | 'text';

  /**
   * The words half of a band: eyebrow, heading, paragraph, list, link.
   *
   * A type of its own because a band may need TWO of them — a split client puts
   * its form in one row and its samples in the next, and each row wants its own
   * sentence about what the reader is looking at.
   */
  interface DuxtShowcaseProse {
    /** The eyebrow over the title — a two-word name for the area. */
    badge?: DuxtText;
    icon?: string;
    title: DuxtText;
    description?: DuxtText;
    /** The three things this feature actually does, as a checked list. */
    bullets?: DuxtShowcaseBullet[];
    /** The way into the page that explains it. */
    action?: DuxtAction & {
      /** Translated heading ID without the leading #. Overrides a hash in to. */
      anchor?: DuxtText;
    };
  }

  /** One band: prose on one side, something running on the other. */
  interface DuxtShowcase extends DuxtShowcaseProse {
    /**
     * Put the demo on the LEFT, against the alternation.
     *
     * Unset, the bands alternate by their position in the list, which is what a
     * page of them wants. Set, a band overrides that — and every band after it
     * keeps alternating from wherever the list said, not from the override.
     */
    reverse?: boolean;
    /**
     * Give the demo the WHOLE width, with the prose above it rather than beside
     * it.
     *
     * For a demo that is not a picture of something but the thing itself: a
     * try-it client squeezed into half a band is the same mistake a framed page
     * makes one level down — a control built for a column of its own, put in a
     * column that is not one. `reverse` means nothing here; there are no sides.
     */
    full?: boolean;
    /**
     * Start a group with a heading and optional lead. Set true on each
     * following band in the group. Tab labels use the badge or title.
     */
    tabGroup?: { title: DuxtText; description?: DuxtText } | true;
    /** Place this band after the feature grid. A group follows its first band. */
    afterFeatures?: boolean;
    demo: DuxtDemo;
  }

  interface DuxtShowcaseBullet {
    label: DuxtText;
    icon?: string;
  }

  /**
   * What a band shows. The discriminant is `type` rather than
   * which key happens to be set: a demo missing its one required field should
   * fail to typecheck, not fall through to another kind.
   */
  type DuxtDemo =
    | DuxtDemoFrame
    | DuxtDemoCode
    | DuxtDemoComponent
    | DuxtDemoImage
    | DuxtDemoOperation
    | DuxtDemoTerminal;

  interface DuxtDemoComponent {
    type: 'component';
    /** The exact PascalCase name Nuxt registers at build time. */
    name: string;
    props?: Record<string, unknown>;
  }

  /** A terminal session, in the window the hero uses. */
  type DuxtDemoTerminal = DuxtTerminalSession & {
    type: 'terminal';
    /** Any CSS length. Defaults to the session's own height; `24rem` for a recording. */
    height?: string;
  };

  /**
   * The try-it client of one operation, rendered on its own.
   *
   * `frame` pointed at the same page shows the client inside a whole second
   * copy of the application — and below 80rem the panel sits under the entire
   * description, so a band-sized window opened the page and showed prose. This
   * renders the CONTROL, which is what the band is about: no frame, no poster,
   * no wait, and strictly less to download than the page around it.
   *
   * `to` is the operation page's own path; the operation is read from the page
   * Content already built for it, so nothing here parses OpenAPI a second time.
   */
  interface DuxtDemoOperation {
    type: 'operation';
    to: string;
    /**
     * `split` breaks the client into two rows — the form in one, the request
     * samples in the next — each with its own prose beside it, and the sides
     * alternating the way the bands themselves do. The shape a full-width band
     * wants. `columns` pairs the form and samples in one responsive row.
     * Defaults to the single card an operation page draws.
     */
    layout?: 'panel' | 'split' | 'columns';
    /**
     * The words beside the samples row.
     *
     * Only read when the client is split, because only then is there a second
     * row to write a sentence for. Without it the row draws the samples alone
     * and the space beside them stays empty.
     */
    samples?: DuxtShowcaseProse;
    /**
     * How tall the panel may get before it scrolls itself, any CSS length.
     *
     * A `max-height`, not a height: a GET with two parameters is a short panel
     * and padding it out to the height of a POST would be a box mostly empty.
     * Defaults to the same measure the windows beside it use.
     */
    height?: string;
  }

  /** A live page of this site, framed and operable — mounted on approach. */
  interface DuxtDemoFrame {
    type: 'frame';
    to: string;
    height?: string;
    /** `false` drops the browser chrome, leaving the page in a plain box. */
    chrome?: boolean;
    /** The poster drawn while the page loads. Defaults to `docs`. */
    skeleton?: DuxtSkeletonVariant;
  }

  /**
   * The config or the command behind the feature, highlighted.
   *
   * A list rather than one file, because the interesting answer is often two
   * files — what you write and what comes out. Several become tabs.
   */
  interface DuxtDemoCode {
    type: 'code';
    files: DuxtDemoFile[];
  }

  interface DuxtDemoFile {
    /** The tab's label and the block's header — a file name, or a command. */
    name?: string;
    /**
     * A Shiki language id. Highlighted at runtime: the build adds every
     * language a showcase names to the grammars it ships. A name Shiki has no
     * grammar for (`text`) renders as plain text.
     */
    language?: string;
    code: string;
  }

  /** A picture, for what cannot be framed — a devtools panel, an editor. */
  interface DuxtDemoImage {
    type: 'image';
    src: string;
    srcDark?: string;
    alt?: DuxtText;
  }

  /**
   * The window under the hero: a page of THIS site, embedded and operable —
   * the reader scrolls it, opens its navigation and switches its theme without
   * leaving the landing page.
   *
   * A still image is the POSTER, not the alternative: the frame is a second
   * copy of the application, and the picture covers the box until that copy has
   * booted. Where no picture is given the window draws the shape of a page
   * instead — see `DuxtPreviewSkeleton`, which needs no asset and is right in
   * both themes by construction. `live: false` is how a site says it would
   * rather not load itself twice at all.
   */
  interface DuxtPreview {
    /** The page to embed. Defaults to the first section. */
    to?: string;
    /** Window height, any CSS length. Defaults to a fixed height per breakpoint. */
    height?: string;
    /**
     * A screenshot shown until the live page is up — or instead of it, where
     * `live` is false. `srcDark` serves dark mode; without one, `src` serves
     * both, which on a dark page is a torch.
     */
    src?: string;
    srcDark?: string;
    /**
     * Embed the page at all. `false` shows only `src`, which is what a site
     * picks when a second copy of the application is a cost it will not pay.
     */
    live?: boolean;
    /** The image's alt text, and the frame's accessible name. */
    alt?: DuxtText;
  }

  /**
   * What every analytics event says about WHERE it happened, and nothing else.
   *
   * A closed shape rather than a free record, because this is the privacy
   * surface: a reader of `duxt.analytics.track` has to be able to see, in one
   * place, the whole of what duxt is willing to say about them. Nothing here
   * identifies a browser or a person, and nothing is added per event — the
   * event's own fields carry what it is, this carries where it was.
   *
   * Nested rather than spread into each event on purpose: `api-request` has a
   * `path` of its own — the operation's declared template — and flattening the
   * two would put the page and the endpoint under one name.
   */
  interface DuxtAnalyticsContext {
    /** The documentation path, without the locale prefix, query or fragment. */
    path: string;
    /** The locale the page was read in. */
    locale: string;
    /** Which source the page came out of, where the site has more than one. */
    source?: string;
    /** Which version, where the source has more than one. */
    version?: string;
  }

  /** The class of an HTTP status, which is all an event reports of one. */
  type DuxtAnalyticsStatusClass = '1xx' | '2xx' | '3xx' | '4xx' | '5xx';

  /** Which layer-owned code example was copied. */
  type DuxtAnalyticsCopyKind =
    | 'code'
    | 'code-group'
    | 'package-manager'
    | 'request-sample';

  /**
   * One settled search.
   *
   * Emitted once per debounced, non-empty query that actually settled — a run
   * the reader typed past never arrives, because its results were never shown.
   * A search that found nothing is emitted like any other: "no result" is the
   * finding a documentation site most needs.
   */
  interface DuxtAnalyticsSearchEvent {
    name: 'search';
    /** The term as the reader typed it. */
    query: string;
    /** How many hits were shown. */
    results: number;
    /** True where full-text found nothing and these are near-misses. */
    approximate: boolean;
  }

  /** A hit the reader opened, by position rather than by content. */
  interface DuxtAnalyticsSearchResultEvent {
    name: 'search-result';
    /** The term the hit was found with. */
    query: string;
    /** Where it sat in the ranked list, counting from one. */
    rank: number;
    /** The documentation path it leads to — never its rendered text. */
    to: string;
    /** Which collection it came out of, where a site has more than one. */
    collection?: string;
  }

  /**
   * A copied code example.
   *
   * The copied TEXT is never carried. "Copy page as Markdown" is not in this
   * family at all and emits nothing: it is the page, not an example in it.
   */
  interface DuxtAnalyticsCopyEvent {
    name: 'copy';
    kind: DuxtAnalyticsCopyKind;
    /** The example's language, where the block declares one. */
    language?: string;
    /** Which manager a command block was copied for. */
    manager?: DuxtPackageManager;
    /** Which request sample — its configured id, never its code. */
    sample?: string;
  }

  /**
   * A try-it request, after it settled.
   *
   * Everything here is DECLARED — the operation as the document names it —
   * never what the reader typed: not the server they chose, not the concrete
   * URL, not a header, not a credential, not a body. The client's whole promise
   * is that a token stays in the component, and an event carrying one would
   * break it from the other side.
   */
  interface DuxtAnalyticsApiRequestEvent {
    name: 'api-request';
    /** The document's own `operationId`, where it declares one. */
    operation?: string;
    /** The declared method. */
    method: string;
    /** The declared path template — `/pets/{id}`, not the URL that was called. */
    path: string;
    /** Whether the request came back at all. */
    outcome: 'response' | 'failed';
    /** The class of the status, absent where nothing came back. */
    statusClass?: DuxtAnalyticsStatusClass;
    /** Milliseconds the request itself took, without the button's own floor. */
    duration: number;
  }

  /** The answer to "Was this page helpful?". */
  interface DuxtAnalyticsFeedbackEvent {
    name: 'feedback';
    helpful: boolean;
  }

  /** An event before `useDuxtAnalytics` stamps the context onto it. */
  type DuxtAnalyticsEventInput =
    | DuxtAnalyticsSearchEvent
    | DuxtAnalyticsSearchResultEvent
    | DuxtAnalyticsCopyEvent
    | DuxtAnalyticsApiRequestEvent
    | DuxtAnalyticsFeedbackEvent;

  /** What `duxt.analytics.track` is handed. Discriminated by `name`. */
  type DuxtAnalyticsEvent = DuxtAnalyticsEventInput & {
    context: DuxtAnalyticsContext;
  };

  interface DuxtConfig {
    title: DuxtText;
    /**
     * Presets for the look: base colour, accent, corner radius, fonts and code
     * colours. Read when the site is built or the dev server starts. A CSS
     * token the site writes itself wins over a preset.
     */
    theme?: DuxtTheme;
    /** Opt into a docs root or a standalone landing deployment. */
    deployment?: 'docs' | 'landing';
    /** Base path of the runtime health endpoints. Defaults to /health. */
    health?: string | false;
    /**
     * A wordmark shown in the header and footer instead of the icon-and-title
     * pair. Unset by default, and deliberately so: the layer ships no branding,
     * because a site extending duxt has its own.
     *
     * `srcDark` is swapped in by CSS, not by reading the colour mode — see
     * `DuxtBrand`. The image is drawn at a fixed height with the width left to
     * follow, so any aspect ratio works. `alt` falls back to `title`.
     */
    logo?: {
      src?: string;
      srcDark?: string;
      alt?: DuxtText;
    };
    /**
     * The social card every page gets (`OgImage/Duxt.satori.vue`).
     *
     * satori draws it, not a browser, so it cannot read the theme's CSS
     * variables: the brand colour is given here as a hex value. Unset, the
     * card draws its grid and glow in neutral grey. `theme` picks the card's
     * ground; one image serves every reader, whatever their colour scheme.
     */
    ogImage?: {
      accent?: string;
      theme?: 'dark' | 'light';
    };
    /**
     * Which of the layer's 40 locales this site serves, and no others.
     *
     * Omitted or empty, the site serves the seven it always did (`en-GB`,
     * `en-US`, `de-DE`, `es-ES`, `fr-FR`, `pt-PT`, `pt-BR`) and whatever it
     * declares in `i18n.locales` itself. The rest is opt-in.
     *
     * Read at BUILD time — locales decide routes and hreflang, not just what a
     * component draws — so a change here needs a rebuild, unlike the rest of
     * this config. `i18n.defaultLocale` in nuxt.config picks which one is
     * served without a prefix.
     */
    locales?: string[];
    /**
     * Who publishes the site, for the `Organization` node schema.org readers
     * look for — a knowledge panel, a rich result, an AI summary naming a
     * source.
     *
     * Unset by default and unset in the layer: duxt does not know, and must not
     * guess, whose documentation it is rendering (ADR 0005). Without it the
     * site still describes itself as a `WebSite`; what it loses is the publisher
     * behind it.
     *
     * `logo` wants an ABSOLUTE URL or a path from the site root, and schema.org
     * wants it square-ish and at least 112px; `url` defaults to `site.url`.
     */
    organization?: {
      name?: DuxtText;
      url?: string;
      logo?: string;
    };
    /**
     * The icon for any page that carries none of its own, anywhere in the tree.
     *
     * A section's own `pageIcon` overrides it; a page's frontmatter overrides
     * both. Unset, a page without an icon simply shows none — which is the right
     * default, because an icon repeated down a whole sidebar carries no
     * information.
     */
    pageIcon?: string;
    /** Shown as a badge beside the title. */
    version?: string;
    /** Model hand-off entries, in display order. */
    copy?: { models?: { label: DuxtText; icon: string; url: string }[] };
    /** URL template for contributor avatars; `{username}` is replaced. */
    contributors?: { avatarUrl?: string };
    /**
     * The reading-progress rule: under the header, or along the context bar
     * where one is on screen. `false` drops both.
     */
    progress?: boolean;
    /**
     * `since` badges — `:since`, and a page's or folder's `since`. They mark
     * what arrived within the release line being read; `hideOlder: false`
     * shows the badges of versions that line already started with too.
     */
    since?: { hideOlder?: boolean };
    /** Generated-outline and active-heading controls. */
    toc?: { enabled?: boolean; depth?: number; scrollOffset?: number };
    /** Search behaviour that depends on a site's corpus. */
    search?: {
      fuzzy?: {
        threshold?: number;
        minMatchCharLength?: number;
        limit?: number;
      };
      /** `0` disables the visible recent-pages list. */
      recentPages?: number;
    };
    /**
     * What the site allows duxt to bind globally.
     *
     * Not the bindings themselves: those are the layer's, so the sheet, the
     * handlers and the guards cannot come to disagree about them.
     */
    shortcuts?: {
      /**
       * Whether a bare keystroke — `?`, `[`, `]` — is bound at all.
       *
       * `false` leaves `⌘/Ctrl+K`. Worth turning off where a site's own pages
       * put something under an unmodified character, or where readers arrive
       * through switch access, voice control or dictation — all of which emit
       * bare characters the reader never meant as a command.
       */
      singleCharacter?: boolean;
    };
    /**
     * Site-wide notices, in the order they are drawn.
     *
     * Empty by default: an announcement is the site's own sentence, and a layer
     * that shipped one would put somebody else's words at the top of every page
     * — the same rule `sections` and `links` follow.
     *
     * A list, not a single notice, because a release and a maintenance window
     * are two announcements and one of them ending should not take the other
     * with it. `announcementOptions.maxVisible` is how a site keeps that list
     * from stacking up on screen.
     */
    announcements?: DuxtAnnouncement[];
    /** How the list above is drawn, as opposed to what is in it. */
    announcementOptions?: {
      /** How many a placement may show at once. Unlimited unless set. */
      maxVisible?: DuxtAnnouncementMaxVisible;
    };
    /**
     * Where reader interactions go, if a site wants them anywhere.
     *
     * OFF UNTIL A SITE WRITES `track`, and off is the whole default. duxt ships
     * no provider, no SDK, no script and no adapter; it transmits nothing,
     * buffers nothing, persists nothing, sets no cookie and asks for no
     * consent — because a documentation layer cannot know what a consumer's
     * privacy policy promises, and a theme that phoned home by default is not
     * one to publish (ADR 0005, and the same reason `DuxtPageFeedback` has an
     * event and no backend).
     *
     * So this is one function and nothing else. The site's `track` is the only
     * thing that ever leaves the page, which puts the consent gate, the
     * provider and the decision to send at all on the side that owns them.
     */
    analytics?: {
      /**
       * Called once per reader interaction duxt reports.
       *
       * Runs in the BROWSER only — a build and a prerender emit nothing, so a
       * static render never calls a site's analytics with a page nobody read.
       *
       * Never awaited and never retried: whatever it throws or rejects with is
       * swallowed, because a failed analytics call must not take the search,
       * the copy, the feedback or the request down with it.
       */
      track?: (event: DuxtAnalyticsEvent) => unknown;
    };
    navigation?: DuxtLink[];
    /** The second navbar row: top-level parts of the documentation. */
    sections?: DuxtSection[];
    /**
     * How the sidebar shows `sections`.
     *
     * `groups`, the default, draws every section of the area as a bold group
     * in one long tree; label, icon and order come from `sections`. `picker`
     * keeps one section's tree in the sidebar, with a picker above it that
     * switches between them. Without `sections` the groups are the folders, in
     * either mode.
     *
     * `collapsible` (default `true`) lets a reader fold the groups and opens
     * only the one the page is in. `false` shows every group open, with
     * nothing to fold.
     *
     * `poweredBy` (default `true`) pins "duxt vX" below the tree, and the
     * footer then leaves it out wherever the sidebar is drawn. `false` drops
     * it from the sidebar and the footer keeps its line. Independent of the
     * top-level `poweredBy`, which governs the footer's notice alone.
     *
     * `pageIcons` (default `true`) draws a page's icon beside its entry in
     * the tree. `false` leaves the entries bare; group headings keep theirs.
     */
    sidebar?: {
      sections?: 'groups' | 'picker';
      collapsible?: boolean;
      poweredBy?: boolean;
      pageIcons?: boolean;
    };
    /**
     * A folder named `adr` is a decision log: the navigation lists its
     * `index.md` as one entry, and the records are reached from there, by
     * search and by link. Without an `index.md` every record is listed.
     *
     * `false` lists every record always.
     */
    decisionLog?: false | DuxtDecisionLog;
    /** Fixed links under the table of contents. */
    aside?: {
      title?: DuxtText;
      links?: DuxtLink[];
    };
    links?: DuxtLink[];
    landing?: DuxtLanding;
    /**
     * Package managers offered by a command block, in display order.
     *
     * A closed set, not free text: `packageCommand` translates one written
     * command into each manager's own spelling, and it can only do that for the
     * four it has a table for. A fifth name used to be accepted and then
     * prefixed naively — `deno add -D pkg`, where deno wants `deno add npm:pkg`
     * — which is a configurable list with closed semantics, and an invitation.
     */
    packageManagers?: DuxtPackageManager[];
    /** Layout a consumer can switch off. */
    breadcrumb?: boolean;
    /** Defaults for page controls; explicit frontmatter wins. */
    prevNext?: boolean;
    feedback?: boolean;
    pageInfo?: boolean;
    copyPage?: boolean;
    fullWidth?: boolean;
    /**
     * The section `/rss.xml` publishes — a changelog, a release log, a blog.
     *
     * Off until it is set. A feed is a list of things that happened, and a
     * reference page being edited is not an event.
     */
    feed?: {
      /** Path prefix whose pages are the feed's items, e.g. `/changelog`. */
      path?: string;
      title?: DuxtText;
    };
    /**
     * The documentation sources. The only place they are declared: the
     * collections and the manifest below are both generated from this.
     */
    sources?: DuxtSourceInput[];
    /** Typeset LaTeX formulas in Markdown at build time. Defaults to false. */
    math?: boolean;
    mermaid?: MermaidOptions;
    /** How those sources become URL prefixes. */
    sourceOptions?: DuxtSourceOptionsInput;
    /**
     * Sources that are the SAME documentation in another language or stack —
     * one group per site (ADR-0015). Read at BUILD time, like `sources`: an
     * edition naming no source, a source listed twice, or a source without a
     * `slug` fails the build.
     */
    editions?: DuxtEditionsInput;
    /**
     * Types a source's `generated` sections may name, beyond `changelog`.
     *
     * Read at BUILD time, like `sources` — a map rather than a registration
     * call, because the two loaders that need it cannot see one another's
     * globals. A consumer's entry wins, so a shipped type can be replaced.
     */
    sectionTypes?: Record<string, DuxtSectionTypeInput>;
    /**
     * GENERATED, not written. The duxt module resolves `sources` at build time
     * and writes the manifest here: which collection serves which prefix. It is
     * what the theme and the version switcher actually read.
     */
    resolvedSources?: DuxtResolvedSource[];
    /** Build-resolved page renderers from duxt.build.ts, serializable only. */
    resolvedPageTypes?: Record<string, { layout: string; template: string }>;
    /**
     * GENERATED, not written. The layer's own version, site and repository,
     * read out of its `package.json` by the duxt module — what the "Powered by"
     * line says and links to: the site, or the repository where there is none.
     */
    layerVersion?: string;
    layerHomepage?: string;
    layerRepository?: string;
    /** `false` drops the "Powered by duxt" line from the footer. */
    poweredBy?: boolean;
    /** Build-time HTML metadata. `false` disables both automatic tags. */
    generator?: false | { packages?: boolean };
    /** Overrides the versions derived from `sources`, when they need labels. */
    versions?: { label: DuxtText; to?: string; description?: DuxtText }[];
    /**
     * The legal pages most sites have: a path on the site or an absolute URL.
     * The footer links the ones that are set, labelled in the reader's language.
     */
    legal?: { imprint?: string; privacyPolicy?: string; terms?: string };
    footer?: {
      /** Further legal links, after the ones `legal` names. */
      legal?: DuxtLink[];
      copyright?: DuxtText;
    };
  }

  /** Something a service keeps in the reader's browser. */
  interface DuxtConsentCookie {
    name: string;
    type: 'cookie' | 'storage';
    /** In seconds, until the browser closes, or until somebody deletes it. */
    lifetime: number | 'session' | 'unlimited';
  }

  /** A service that may only load once the reader agreed. */
  interface DuxtConsentService {
    id: string;
    name: string;
    purpose: 'analytics' | 'media';
    /** The company that receives the data. */
    provider: DuxtText;
    description: DuxtText;
    cookies: DuxtConsentCookie[];
    /** It asks in its own place on the page, so no banner opens for it. */
    inPlace?: boolean;
  }

  /** What asks the reader: `@kirchdev/duxt-consent`, or another consent tool. */
  interface DuxtConsentTool {
    /** Show the reader their choice for every service, to change it. */
    open: () => void;
    /** The reader allowed a service in its own place: keep it, then `set`. */
    allow: (id: string) => void;
  }

  // Typing the config is what makes a consumer's override checkable — without
  // this it is inferred structurally from the layer's own literal, and every
  // optional key the layer happens not to use becomes a type error downstream.
}

declare module 'nuxt/schema' {
  interface AppConfigInput {
    duxt?: Partial<DuxtConfig>;
  }

  interface AppConfig {
    duxt: DuxtConfig;
  }
}

export {};
