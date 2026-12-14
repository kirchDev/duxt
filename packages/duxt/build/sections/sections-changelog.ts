/**
 * The `changelog` type: a release log, published as pages.
 *
 * The first type in the registry, and the reason the registry is not
 * generalisation without a user: a scaffold with nothing plugged into it is
 * never touched by the build, which is where this repository's real failures
 * have always shown up.
 *
 * What it reads is the file release-please writes — `## [0.2.0](compare) (date)`
 * for a release, `### [0.2.1](compare) (date)` for a patch — and it is
 * deliberately tolerant beyond that: a heading is a release when it begins with
 * something that looks like a version, so a hand-kept `## 1.4.0` or a
 * Keep-a-Changelog file reads too.
 *
 * TWO GRANULARITIES, and `split` is the default. Split turns each release into
 * a page of its own — a deep link, a search hit, a feed item and an `llms.txt`
 * entry per release — under a generated overview; `flat` renders the file as
 * the one page it was written as, for a project that just wants it shown. The
 * cost of two rendering paths was weighed and accepted, and the difference runs
 * further than the page count: a flat changelog is an ORDINARY docs page and
 * keeps the docs shell, which is why `layout` is answered per declaration.
 *
 * Text in, files out — plus ONE FACT THE FILE DOES NOT HOLD. A release is a
 * range of commits, and who wrote them is in the repository rather than in the
 * changelog; the authors of the changelog FILE are whoever ran the release
 * tool, which is not the same set of people and is the wrong answer given
 * confidently. So where an input names a checkout the build may read
 * (`DuxtSectionInput.root`) the people behind each tag are read out of git;
 * where it does not — a remote clone, a test, a fixture — nothing is read and
 * no release names anybody. What the split history LOOKS like — the timeline,
 * the group badges, the filters — belongs to `layouts/changelog.vue` and the
 * two components this file writes calls to.
 */
import { stringify as stringifyYaml } from 'yaml';
import { frontmatterBlock } from '../content/frontmatter';
import { compileReleaseDateFormat, isoReleaseDate } from './changelog-date';
import { changelogText } from './changelog-text';
import type { DuxtContributor } from '../git/git-contributors';
import {
  compileReleaseTagTemplate,
  releaseContributors
} from '../git/git-contributors';
import type {
  DuxtSectionContext,
  DuxtSectionInput,
  DuxtSectionOptions,
  DuxtSectionPage,
  DuxtSectionType
} from './sections-resolve';
import { slugify } from '../sources/sources-resolve';

/**
 * The names this type binds — PUBLIC SURFACE, so renaming one is a `feat!:`.
 *
 * A layout and two MDC components, because that is the whole of what a
 * consumer can override: dropping a `ChangelogGroup.vue` of their own into
 * `app/components/content/` replaces the layer's, exactly as it does for a
 * callout, and a `layouts/changelog.vue` replaces the shell around it.
 */
export const DUXT_CHANGELOG_LAYOUT = 'changelog';
export const DUXT_CHANGELOG_RELEASES = 'changelog-releases';
export const DUXT_CHANGELOG_GROUP = 'changelog-group';

/** A heading, at any level. */
const HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*$/;

/** A fence opening or closing a code block, so a `#` inside one is text. */
const FENCE = /^\s*(```|~~~)/;

/** An inline link, reduced to the text it shows. */
const LINK = /\[([^\]]*)\]\([^)]*\)/g;

/**
 * A link the release heading OPENS on — where release-please puts the compare
 * URL of the release against the one before it.
 *
 * Anchored at the front, and only that link: a heading matches `RELEASE` once
 * its links are reduced to their text, so a link standing first IS the version
 * and nothing else can be. A link further along is prose about the release
 * rather than a diff of it.
 *
 * `https?` ONLY. A relative href in a changelog resolves against the site that
 * renders it rather than the repository the file came from, so it points at a
 * page that does not exist — and a `javascript:` one is a script this layer
 * would be putting on the page of a site that only asked for someone else's
 * changelog.
 */
const RELEASE_LINK = /^\[[^\]]*\]\((https?:\/\/[^)\s]+)(?:[ \t]+"[^"]*")?\)/;

/** What is left of a release heading once its link is gone: version, date. */
const RELEASE = /^(v?\d[\w.+-]*)(?:[ \t]+\((.*)\))?$/;
const COMPONENT_PREFIX = /^(@?[\w./-]+)[ \t]+(?=\[?v?\d+\.\d)/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A list item at the top level of a group — one entry of the release. */
const ENTRY = /^(?:[-*+]|\d+[.)])[ \t]+\S/;

/** How the file is turned into pages. */
const GRANULARITIES = ['split', 'flat'] as const;

/**
 * The options this type reads, and the whole of what it answers to.
 *
 * Named rather than ignored, for the same reason an unknown VALUE is: a
 * misspelled `granularty: 'flat'` is one character from the key that works, the
 * site silently gets the default instead of what it configured, and nothing
 * downstream ever mentions it again. `options` is opaque to the scaffold on
 * purpose — `DuxtGeneratedSection.options` carries the bag rather than reading
 * it — so the type that reads a key is the only place left that can say a key
 * is not one it knows.
 */
const OPTIONS = [
  'granularity',
  'dateFormat',
  'tagComponent',
  'tagTemplate'
] as const;

type Granularity = (typeof GRANULARITIES)[number];

interface ReleaseHeading {
  /** The version exactly as the changelog wrote it. */
  version: string;
  component?: string;
  /** The release date, when the heading carried one. */
  date?: string;
  releaseDateLabel?: string;
  /** The diff against the release before it, when the heading linked one. */
  compare?: string;
}

interface Release extends ReleaseHeading {
  /** The lines under the heading, up to the next release. */
  body: string[];
}

/** One `###` block of a release, named by its own heading. */
interface Group {
  /** The heading, VERBATIM — see `groupsOf`. */
  name: string;
  /** How many entries it lists, for the badge on the overview. */
  count: number;
  /** The lines under it. */
  lines: string[];
}

export const changelogSectionType: DuxtSectionType = {
  parse: parseChangelog,
  /**
   * ONE HISTORY, NOT ONE PER VERSION (#220).
   *
   * A changelog is the list OF the versions, and it is append-only: the default
   * version's CHANGELOG.md already holds every release, each with its own page.
   * Publishing a copy per version (`/v2.x/releases` beside `/v2.x/guides`, from
   * 0d0eae8 to #220) gave the release list a version picker of its own — "which
   * version of the releases" — and copies that each stopped at their own
   * release. So it is built once, from the default version, at a URL with no
   * version in it; the picker goes by the one-version rule, and the URLs the
   * per-version copies had answer with a 301 (`retiredSections`). A
   * non-default version without a CHANGELOG.md is no longer an error: only the
   * default's is read.
   */
  versioning: 'global',
  /**
   * REQUIRED where it is read — in the default version, the one copy there
   * is. The retired per-version URLs redirect to this section, so a default
   * without its CHANGELOG.md, remote or not, fails the build rather than
   * sending every old link to an overview nobody built.
   */
  artefact: 'required',
  /**
   * The original, in every language.
   *
   * A release log is written once, by the release tool, in whatever language
   * the project commits in. A localised site therefore serves the original and
   * says so with the translation banner it already draws for an untranslated
   * page — which is the honest answer, and needs no new component.
   */
  localisation: 'original',
  /**
   * A layout of its own for the split history, and none for the flat file.
   *
   * The split history is a timeline: the releases in the sidebar, a page per
   * release, no table of contents over four bullet points. The flat file is a
   * long ordinary page, and the docs shell is exactly what it wants — a
   * contents column listing the releases most of all. Same type, two products,
   * so the question is answered from the declaration's own options.
   */
  layout: (options) =>
    optionsOf(options).granularity === 'split'
      ? DUXT_CHANGELOG_LAYOUT
      : undefined,
  pageType: (options) =>
    optionsOf(options).granularity === 'split' ? 'changelog' : 'docs',
  icon: 'lucide:tag'
};

/**
 * The granularity this declaration asked for, and the declaration checked.
 *
 * Named rather than ignored, for the reason an unknown type is: a misspelled
 * `granularity: 'splitt'` that silently means `split` is a site quietly not
 * getting what it configured, and this build is the last place that can say so.
 * A misspelled KEY is that same failure one character away, and is named in the
 * same words — see `OPTIONS`.
 */
function optionsOf(options: DuxtSectionOptions) {
  // Here rather than beside the caller because this is the ONE place the type
  // reads its options at all: both the layout question and the parser come
  // through it, so a section that is never built still names the typo.
  const unknown = Object.keys(options).find(
    (key) => !OPTIONS.includes(key as (typeof OPTIONS)[number])
  );

  if (unknown) {
    throw new Error(
      `duxt: a changelog section names the option "${unknown}", which is not ` +
        `one of ${OPTIONS.map((name) => `"${name}"`).join(' or ')}.`
    );
  }

  const value = options.granularity ?? 'split';

  if (!GRANULARITIES.includes(value as Granularity)) {
    throw new Error(
      `duxt: a changelog section asks for the granularity ` +
        `"${String(value)}", which is not one of ` +
        `${GRANULARITIES.map((name) => `"${name}"`).join(' or ')}.`
    );
  }

  const { tagComponent } = options;
  if (
    tagComponent !== undefined &&
    (typeof tagComponent !== 'string' ||
      !tagComponent ||
      /\s/.test(tagComponent))
  ) {
    throw new Error(
      'duxt: a changelog section needs a nonempty component name for tagComponent.'
    );
  }

  return {
    granularity: value as Granularity,
    parseDate: compileReleaseDateFormat(options.dateFormat),
    tagComponent,
    readTag: compileReleaseTagTemplate(options.tagTemplate)
  };
}

function parseChangelog(
  input: DuxtSectionInput,
  context: DuxtSectionContext
): DuxtSectionPage[] {
  const text = input.text();
  // Commit subjects, not authored Markdown: a `<name>` in one is text.
  const lines = changelogText(text).split(/\r?\n/);
  const { granularity, parseDate, tagComponent, readTag } = optionsOf(
    context.options
  );
  const headings = headingsOf(text.split(/\r?\n/));
  const starts = headings.flatMap((heading) => {
    const parsed = release(heading);
    return parsed ? [{ ...parsed, line: heading.line }] : [];
  });

  if (granularity === 'flat') {
    return [flat(lines, context, starts[0] && releaseLabel(starts[0]))];
  }

  reportNearMisses(headings, starts, context);
  const displaced = displacedTitles(headings, starts);
  const releases: Release[] = starts.map(({ line, ...parsed }, index) => {
    const end = starts[index + 1]?.line ?? lines.length;

    return {
      ...parsed,
      date:
        parsed.date ??
        (parsed.releaseDateLabel && parseDate?.(parsed.releaseDateLabel)),
      body: lines
        .slice(line + 1, end)
        .filter((_, offset) => !displaced.has(line + 1 + offset))
    };
  });

  // Newest first by semantic version, whatever order the file wrote them in
  // and whether or not a heading carries the `v`. Only when every release IS a
  // version: a history of named releases keeps the order it was written in.
  if (releases.every((entry) => !entry.component && semver(entry.version))) {
    releases.sort((a, b) => compareSemver(b.version, a.version));
  }

  const preamble = lines.slice(0, starts[0]?.line ?? lines.length);

  const segments = segmentsOf(releases);

  // Zero-padded to the number of releases, so ten of them still sort the way
  // they read. Content strips the prefix from the URL, which is what makes an
  // ordering scheme affordable at all — see `DuxtSectionPage.file`.
  const width = String(releases.length).length;

  return [
    // Read once for the whole file, not once per release: the answer is a map
    // over every tag the checkout has, and asking git per release would be one
    // process per release for the same bytes.
    index(
      preamble,
      releases,
      segments,
      context,
      input.root
        ? releaseContributors(
            input.root,
            releases,
            tagComponent ?? context.tagComponent,
            readTag
          )
        : undefined
    ),
    ...releases.map((entry, position) =>
      page(
        entry,
        String(position + 1).padStart(width, '0'),
        segments.get(entry)!
      )
    )
  ];
}

/**
 * The file as it stands, as one page.
 *
 * Nothing is rewritten but the title: the file's own `# Changelog` goes,
 * because the docs page draws its heading from `title` and a second `<h1>` in
 * the body is both a duplicate and an axe finding. Every release heading stays
 * exactly where the release tool put it — which is what "unchanged" has to
 * mean, or the mode is not the escape hatch it exists to be.
 */
function flat(
  lines: string[],
  context: DuxtSectionContext,
  newest?: string
): DuxtSectionPage {
  return {
    file: 'index.md',
    body: [
      frontmatterBlock({ title: context.label, release: newest }),
      '',
      ...trim(withoutTitle(lines)),
      ''
    ].join('\n')
  };
}

/** Every heading outside a fenced code block, with the line it sits on. */
function headingsOf(
  lines: string[]
): { line: number; level: number; text: string }[] {
  const headings: { line: number; level: number; text: string }[] = [];

  scan(lines, (line, number, fenced) => {
    if (fenced) return;

    const match = HEADING.exec(line);
    if (match) {
      headings.push({
        line: number,
        level: match[1]!.length,
        text: match[2]!
      });
    }
  });

  return headings;
}

/**
 * Every line, with whether it sits inside a fenced block.
 *
 * One walk, three readers: the heading list, the entry count and the promotion
 * pass all have to agree about what is code and what is content, and three
 * copies of the fence rule is three places for them to stop agreeing. A fence
 * closes only on its own kind, so a ``` inside a ~~~ block is content rather
 * than the end of it.
 */
function scan(
  lines: string[],
  visit: (line: string, number: number, fenced: boolean) => void
): void {
  let fence: string | undefined;

  lines.forEach((line, number) => {
    const opened = FENCE.exec(line);

    if (opened) {
      if (!fence) fence = opened[1];
      else if (fence === opened[1]) fence = undefined;

      visit(line, number, true);
      return;
    }

    visit(line, number, Boolean(fence));
  });
}

/** Is this heading a release, and which one? */
/**
 * A heading that reads like a release but was not taken for one.
 *
 * The parser is deliberately tolerant, and tolerance has a silent edge: a
 * heading `RELEASE` does not match is not an error, it is PROSE — its lines are
 * folded into the release above it, or into the preamble, and the release it
 * was meant to be never becomes a page. Nothing said so. This says so.
 *
 * The test is a dotted number at the front, so `## 1.4 (Feb 2024)` and the
 * Keep a Changelog form `## [1.2.3] - 2024-01-01` — which carries no link and
 * therefore survives `LINK` with its brackets on — are reported, while a group
 * heading like `### 3 breaking changes` is not. It is a warning rather than a
 * throw for the reason every other content finding is one: the site renders,
 * and a changelog this layer did not write is not the build's to reject.
 */
const NEAR_RELEASE = /^(?:@?[\w./-]+[ \t]+)?\[?v?\d+\.\d/;

function reportNearMisses(
  headings: { line: number; text: string }[],
  starts: { line: number }[],
  context: DuxtSectionContext
): void {
  if (!context.warn) return;

  const taken = new Set(starts.map((heading) => heading.line));

  for (const heading of headings) {
    if (taken.has(heading.line)) continue;

    const text = heading.text.replace(LINK, '$1').trim();
    if (!NEAR_RELEASE.test(text)) continue;

    context.warn(
      `the heading "${heading.text}" on line ${heading.line + 1} reads like a ` +
        'release but does not parse as one, so it became part of the release ' +
        'above it instead of a page of its own. A release heading is a version, ' +
        'optionally followed by a date in parentheses: `## 1.4.0 (2024-02-01)`.'
    );
  }
}

function release(heading: {
  level: number;
  text: string;
}): ReleaseHeading | undefined {
  const trimmed = heading.text.trim();
  const prefix = heading.level === 1 ? COMPONENT_PREFIX.exec(trimmed) : null;
  const versionAndDate = trimmed.slice(prefix?.[0].length ?? 0);
  const match = RELEASE.exec(
    versionAndDate.replace(/^\[([^\]]*)\]\([^)]*\)/, '$1')
  );
  if (!match) return undefined;
  const writtenDate = match[2];
  const iso = writtenDate !== undefined && ISO_DATE.test(writtenDate);
  if (
    writtenDate !== undefined &&
    !iso &&
    (heading.level !== 1 || !writtenDate.trim())
  ) {
    return undefined;
  }

  const date = iso ? isoReleaseDate(writtenDate) : undefined;
  return {
    component: prefix?.[1],
    version: match[1]!,
    date,
    releaseDateLabel: date ? undefined : writtenDate,
    compare: RELEASE_LINK.exec(versionAndDate)?.[1]
  };
}

/**
 * A release body, split into the groups its own headings name.
 *
 * THE GROUPS ARE THE FILE'S HEADINGS, TAKEN VERBATIM. No fixed taxonomy and no
 * mapping: release-please writes "Features" and "Bug Fixes", changesets and
 * Keep a Changelog write their own, and every one of them writes them in the
 * language the project is kept in. A hard-wired list would fail silently on the
 * first heading it did not know — which is the failure mode this repository
 * least wants, and the reason the filters on the overview are built from
 * whatever came out of the file.
 *
 * The LEVEL comes off the body rather than being assumed: release-please writes
 * a patch release at `###` and its groups at `###` as well, so "the shallowest
 * heading in this release" is the only rule that reads both.
 */
function groupsOf(lines: string[]): { intro: string[]; groups: Group[] } {
  const headings = headingsOf(lines);
  if (!headings.length) return { intro: lines, groups: [] };

  const level = Math.min(...headings.map((heading) => heading.level));
  const starts = headings.filter((heading) => heading.level === level);

  return {
    intro: trim(lines.slice(0, starts[0]!.line)),
    groups: starts.map((heading, index) => {
      const end = starts[index + 1]?.line ?? lines.length;
      const body = trim(lines.slice(heading.line + 1, end));

      return {
        name: heading.text.trim(),
        count: entries(body),
        lines: body
      };
    })
  };
}

/** How many entries a group lists — its top-level list items. */
function entries(lines: string[]): number {
  let count = 0;

  scan(lines, (line, _number, fenced) => {
    if (!fenced && ENTRY.test(line)) count += 1;
  });

  return count;
}

/**
 * The section's own page: the preamble, then the releases as a timeline.
 *
 * The release LIST travels as props rather than as a Markdown list, the way
 * `sections-openapi.ts` hands its tags over: what the component needs is the
 * date and the groups beside each version, and a bullet list carrying that
 * would be a data structure spelled as prose. The entries themselves stay on
 * the release pages — repeating them here would put the whole changelog twice
 * into the search index, `llms-full.txt` and the feed.
 */
function index(
  preamble: string[],
  releases: Release[],
  segments: Map<Release, string>,
  context: DuxtSectionContext,
  contributors?: Map<Release, DuxtContributor[]>
): DuxtSectionPage {
  const body = trim(withoutTitle(preamble));

  const props = {
    releases: releases.map((entry) => {
      const people = contributors?.get(entry);

      return {
        version: releaseLabel(entry),
        date: entry.date,
        releaseDateLabel: entry.releaseDateLabel,
        to: `${context.prefix}/${segments.get(entry)!}`,
        groups: groupsOf(trim(entry.body)).groups.map((group) => ({
          name: group.name,
          count: group.count
        })),
        // A NAME AND, WHERE GIT CARRIES ONE, A HANDLE. Not the address the
        // identity was computed from: these props are written into a page that
        // is prerendered, crawled, indexed, put into `llms-full.txt` and handed
        // to a model on request, and an email that reaches all of that is a
        // different object from the same email inside a commit. Not the commit
        // COUNT either — the order already carries it, and a per-release tally
        // is a number nobody asked this page for.
        ...(people?.length
          ? {
              contributors: people.map((person) => ({
                name: person.name,
                ...(person.username ? { username: person.username } : {})
              }))
            }
          : {})
      };
    })
  };

  return {
    file: 'index.md',
    body: [
      // The header stays outside this component, so it cannot read the MDC
      // props below. Keep the newest release beside the page title instead:
      // Content exposes frontmatter on the page query that `DuxtVersion` uses,
      // and parsing the file again there would make the two answers drift.
      frontmatterBlock({
        title: context.label,
        release: releases[0] && releaseLabel(releases[0])
      }),
      '',
      // NO `<h1>` OF ITS OWN. The page draws the docs header — breadcrumb,
      // title, description, the copy control beside it — for exactly the
      // generated pages whose body opens on no heading, and a release history
      // is one: its pages have a title and a trail like any other page, and the
      // only reason they ever drew their own was that the layout drew none.
      ...(body.length ? [...body, ''] : []),
      ...(releases.length
        ? [component(DUXT_CHANGELOG_RELEASES, props), '']
        : [])
    ].join('\n')
  };
}

/**
 * One release, as a page: its groups, and in the frontmatter what the release
 * IS.
 *
 * `date` and `compare` are FRONTMATTER rather than a row the body opens on, and
 * that is the difference between a release page and a dashboard: a release note
 * is Markdown and should read as the rest of the site's Markdown does. Both
 * are about the release rather than in it, so `DuxtGeneratedPage` draws them
 * below the title.
 */
function page(entry: Release, order: string, segment: string): DuxtSectionPage {
  const { intro, groups } = groupsOf(trim(entry.body));

  return {
    file: `${order}.${segment}.md`,
    body: [
      frontmatterBlock({
        title: releaseLabel(entry),
        date: entry.date,
        releaseDateLabel: entry.releaseDateLabel,
        compare: entry.compare
      }),
      '',
      // The version is the page's title, and the page draws it — see `index`.
      ...(intro.length ? [...promote(intro), ''] : []),
      ...groups.flatMap((group) => [
        // The entries stay MARKDOWN, in the component's slot: they are the
        // release, and what a reader searches for, what `llms-full.txt` carries
        // and what the copy button hands a model is prose either way. Only the
        // name and the count — which the badge and the filters need as data —
        // travel as props.
        component(
          DUXT_CHANGELOG_GROUP,
          { name: group.name, count: group.count },
          promote(group.lines).join('\n')
        ),
        ''
      ])
    ].join('\n')
  };
}

/**
 * How a release is labelled wherever the layer draws it: `vX.Y.Z`, whether
 * the changelog wrote the `v` or not. release-please wrote `## 0.9.0` before a
 * config change and `## [v0.10.0]` after, and one history showed both (#184).
 * `CHANGELOG.md` itself stays as written, and so does a label that is no
 * semantic version (`1.2`, a calendar version).
 */
export function label(version: string): string {
  return /^\d/.test(version) && semver(version) ? `v${version}` : version;
}

function releaseLabel({ component, version }: ReleaseHeading): string {
  return component ? `${component} ${label(version)}` : label(version);
}

/**
 * The URL segment one release is served at.
 *
 * A `v` is added to a bare number, and that is not decoration: Content reads a
 * file name made only of digits and dots as a version and stops refining it —
 * which would leave the `NN.` ordering prefix in the URL, so `01.0.2.0.md`
 * would serve `/releases/01.0.2.0`. With the `v` the prefix is stripped as it
 * is everywhere else in this repository, and the segment matches the tag the
 * release was cut as (`include-v-in-tag`).
 */
function segment(version: string): string {
  return slugify(/^\d/.test(version) ? `v${version}` : version);
}

function releaseSegment(
  entry: { component?: string; version: string },
  version = entry.version
): string {
  const value = segment(version);
  return entry.component
    ? slugify(`${entry.component}-${value}`).toLowerCase()
    : value;
}

/**
 * Every release's segment, none shared.
 *
 * `segment` folds `+` and `-` alike, so `1.0.0+build.7` and `1.0.0-build.7`
 * — two releases — would both be served at `v1.0.0-build.7`, and one of them
 * could never be reached (#184). Where segments collide, a release written
 * without build metadata keeps the plain one, so established URLs stay put; a
 * release with build metadata spells its `+` as `-build-`, and anything still
 * colliding after that is numbered in the order the history lists it. A
 * segment only one release has is never handed to another as a fallback.
 */
export function segmentsOf<T extends { component?: string; version: string }>(
  releases: T[]
): Map<T, string> {
  const plain = releases.map((entry) => releaseSegment(entry));
  const count = new Map<string, number>();
  for (const value of plain) count.set(value, (count.get(value) ?? 0) + 1);

  // Every segment exactly one release has is that release's, reserved before
  // any fallback is chosen: a fallback walks past it rather than taking an
  // unrelated release's established URL (#184, review round 3).
  const taken = new Set(plain.filter((value) => count.get(value) === 1));
  const result = new Map<T, string>();
  // Releases without build metadata first: they keep their segment.
  const ordered = releases
    .map((entry, position) => ({ entry, position }))
    .sort(
      (a, b) =>
        Number(a.entry.version.includes('+')) -
          Number(b.entry.version.includes('+')) || a.position - b.position
    );

  for (const { entry, position } of ordered) {
    let value = plain[position]!;
    if (count.get(value) === 1) {
      result.set(entry, value);
      continue;
    }
    if (entry.version.includes('+')) {
      value = releaseSegment(entry, entry.version.replace('+', '-build-'));
    }
    let candidate = value;
    for (let n = 2; taken.has(candidate); n++) candidate = `${value}-${n}`;
    taken.add(candidate);
    result.set(entry, candidate);
  }

  return result;
}

/**
 * Every heading below the second level, one level up.
 *
 * A release body starts at `###` — release-please puts "Features" and "Bug
 * Fixes" there, under the `##` the release itself occupies. On a page of its
 * own that release is the `<h1>`, and the groups it was split into are the
 * `<h2>`s their component draws — so what was written under a group has to come
 * up one level too, or it skips one: a broken outline for a screen reader, and
 * an axe `heading-order` failure on the built page.
 */
function promote(lines: string[]): string[] {
  const promoted: string[] = [];

  scan(lines, (line, _number, fenced) => {
    const match = fenced ? undefined : HEADING.exec(line);

    promoted.push(
      match && match[1]!.length >= 3
        ? `${'#'.repeat(match[1]!.length - 1)} ${match[2]}`
        : line
    );
  });

  return promoted;
}

/**
 * The lines without the file's own title.
 *
 * A page draws its `<h1>` from `title`, so the `# Changelog` at the top of the
 * file is a second one — in the docs shell and in a layout of its own alike.
 *
 * THE FIRST ONE ONLY, and only ahead of the first release. Dropping every `#`
 * reads correctly on the file release-please writes, where there is exactly
 * one — and is silent content loss on a hand-kept changelog that puts its
 * releases at the top level: every release heading would go, and `flat`, the
 * mode that exists to render the file untouched, would print one unbroken run
 * of bullets with no release boundaries in it. `split` reads that same file
 * release by release, which is what makes the general rule an asymmetry rather
 * than a policy.
 */
function withoutTitle(lines: string[]): string[] {
  const title = titleOf(lines);
  if (title === undefined) return lines;

  return [...lines.slice(0, title), ...lines.slice(title + 1)];
}

/**
 * The file's own title, pushed below the releases a tool prepended above it.
 *
 * A tool that prepends its sections to the file as it found it — bumpthis
 * does — leaves the old `# Changelog` between its newest release and the
 * first one the previous tool wrote. Read in place, that title is the last
 * line of the newest release, and its page draws a second `<h1>`. It is the
 * title rather than content when it is a level-1 heading that is no release,
 * comes after a release, and is followed by a release with nothing but blank
 * lines between: a release's own text never ends on a bare `#` heading.
 */
function displacedTitles(
  headings: { line: number; level: number; text: string }[],
  starts: { line: number }[]
): Set<number> {
  const first = starts[0]?.line;
  const releaseLines = new Set(starts.map((start) => start.line));
  const lines = new Set<number>();
  if (first === undefined) return lines;

  headings.forEach((heading, position) => {
    const next = headings[position + 1];
    if (
      heading.level === 1 &&
      heading.line > first &&
      !releaseLines.has(heading.line) &&
      next !== undefined &&
      releaseLines.has(next.line)
    )
      lines.add(heading.line);
  });

  return lines;
}

/**
 * The line the file's own title sits on, where it has one.
 *
 * A heading is the title when it is the first `#` in the file and no release
 * came before it — a file that opens on a release has no title to take, and
 * `index()` reads the same rule scoped to the preamble it is handed, where
 * "before the first release" is the whole of what it holds. A heading inside a
 * fenced block is text, which `headingsOf` already settles.
 */
function titleOf(lines: string[]): number | undefined {
  for (const heading of headingsOf(lines)) {
    if (release(heading)) return undefined;
    if (heading.level === 1) return heading.line;
  }

  return undefined;
}

/** The lines with the blank ones at either end dropped. */
function trim(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;

  while (start < end && !lines[start]!.trim()) start += 1;
  while (end > start && !lines[end - 1]!.trim()) end -= 1;

  return lines.slice(start, end);
}

/**
 * An MDC block component with YAML props and Markdown inside it.
 *
 * The fence LENGTH is computed rather than fixed, exactly as in
 * `sections-openapi.ts`: a release note containing a `::callout` would
 * otherwise close the component early and spill its props into the page.
 *
 * EVERY STRING IS QUOTED, and that is the same defence the frontmatter helper
 * below makes for the same reason one level up. A plain `2026-02-01` is a
 * timestamp under the schema the props are read back with, so an unquoted date
 * reaches the component as a `Date` and `<time :datetime>` prints the reader's
 * own timezone rather than the day the release was cut.
 */
function component(
  name: string,
  props: Record<string, unknown>,
  slot?: string
): string {
  const body = slot?.trim() ?? '';

  const longest = Math.max(
    2,
    ...body.split('\n').map((line) => /^\s*(:+)/.exec(line)?.[1]?.length ?? 0)
  );

  const fence = ':'.repeat(Math.max(3, longest + 1));

  return [
    `${fence}${name}`,
    '---',
    stringifyYaml(props, {
      defaultStringType: 'QUOTE_DOUBLE',
      defaultKeyType: 'PLAIN',
      lineWidth: 0
    }).trimEnd(),
    '---',
    ...(body ? [body] : []),
    fence
  ].join('\n');
}

/**
 * A semantic version as SemVer 2.0.0 reads it: `MAJOR.MINOR.PATCH`, an optional
 * pre-release and optional build metadata, with or without a leading `v`.
 *
 * Not the tag parser the sources use: a changelog heading may carry build
 * metadata (`1.0.0+build.7`), and a pre-release has to be ordered by its
 * identifiers — `rc.10` after `rc.2` — not as one string (#184).
 */
export function semver(
  version: string
): { core: [bigint, bigint, bigint]; pre: string[] } | undefined {
  const match =
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(
      version.trim()
    );
  if (!match) return undefined;

  return {
    // BigInt, not Number: SemVer puts no bound on a numeric identifier, and
    // past 2^53 two distinct ones read as the same Number.
    core: [BigInt(match[1]!), BigInt(match[2]!), BigInt(match[3]!)],
    pre: match[4] ? match[4].split('.') : []
  };
}

/**
 * SemVer precedence, ascending: a negative number when `a` is the older.
 *
 * Build metadata does not count, so two releases differing only in it compare
 * equal and keep the order the file wrote them in (the sort is stable).
 */
export function compareSemver(a: string, b: string): number {
  const left = semver(a)!;
  const right = semver(b)!;

  for (let index = 0; index < 3; index++) {
    const difference = order(left.core[index]!, right.core[index]!);
    if (difference) return difference;
  }

  // A release outranks its own pre-releases.
  if (!left.pre.length || !right.pre.length) {
    return right.pre.length - left.pre.length;
  }

  for (
    let index = 0;
    index < Math.max(left.pre.length, right.pre.length);
    index++
  ) {
    const x = left.pre[index];
    const y = right.pre[index];
    // A longer set of identifiers outranks its own prefix.
    if (x === undefined) return -1;
    if (y === undefined) return 1;

    const numeric = (value: string) => /^\d+$/.test(value);
    if (numeric(x) && numeric(y)) {
      const difference = order(BigInt(x), BigInt(y));
      if (difference) return difference;
    } else if (numeric(x) !== numeric(y)) {
      // Numeric identifiers rank below alphanumeric ones.
      return numeric(x) ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }

  return 0;
}

const order = (a: bigint, b: bigint) => (a < b ? -1 : a > b ? 1 : 0);
