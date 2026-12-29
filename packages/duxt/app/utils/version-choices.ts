/**
 * Which versions the switcher may offer.
 *
 * Lifted out of `DuxtVersion` because two components need the answer and only
 * one of them draws the control: the mobile sheet renders a full-width select
 * where there is something to choose and a plain badge beside the brand where
 * there is not, and it has to know which before it decides where the version
 * goes at all.
 *
 * Pure, and beside the resolver's other path arithmetic for the same reason the
 * rest of it is: every version bug this layer has had came from prefix work
 * done inline in a component, where it could only be checked by clicking.
 */
import {
  compareVersionTags,
  parseVersionTag
} from '../../build/sources/sources-resolve';
import { sourceForPath } from './version-paths';

type VersionSource = Pick<
  DuxtResolvedSource,
  'status' | 'isDefault' | 'version' | 'repo' | 'prefix'
> &
  // The ref a release line was read at orders it (`compareEditions`).
  Partial<Pick<DuxtResolvedSource, 'ref' | 'refKind'>> & {
    generated?: Pick<
      NonNullable<DuxtResolvedSource['generated']>,
      'declaration' | 'versioning'
    >;
  };

export type EditionSource = Pick<
  VersionSource,
  'isDefault' | 'repo' | 'prefix' | 'generated'
> &
  Pick<DuxtResolvedSource, 'edition'>;

/**
 * What a reader needs to see first: work that may change, the edition they
 * normally read, then retired documentation. Version number only breaks ties
 * inside one lifecycle group — a branch such as `main` therefore stays above
 * the default release without pretending to be a semver tag.
 */
function lifecycleOrder(source: VersionSource): number {
  if (source.status === 'upcoming') return 0;
  if (source.isDefault) return 1;
  if (source.status === 'current' || source.status === 'maintained') return 2;
  if (source.status === 'deprecated') return 3;
  return 4;
}

function compareEditions(a: VersionSource, b: VersionSource): number {
  const lifecycle = lifecycleOrder(a) - lifecycleOrder(b);
  if (lifecycle) return lifecycle;

  const aVersion = a.version!;
  const bVersion = b.version!;

  // The shared comparator knows full tags, component-prefixed ones included.
  // A release line is labelled `0.18.x` but published from a tag, so the tag
  // it was read at orders it: by label, `0.9.x` would sort above `0.18.x`.
  const aTag = a.refKind === 'tag' && a.ref ? a.ref : aVersion;
  const bTag = b.refKind === 'tag' && b.ref ? b.ref : bVersion;
  if (parseVersionTag(aTag) && parseVersionTag(bTag))
    return compareVersionTags(aTag, bTag);

  // Demo editions such as `v3.x` are deliberately not tags, but still sort
  // newest-first inside their group, numbers compared as numbers.
  return bVersion.localeCompare(aVersion, undefined, { numeric: true });
}

/**
 * The prefix a choice's `to` stands for: the default version's `/` is the
 * root, which `sourceForPath` reads as the empty prefix. Read as `/`, no page
 * of the default version was inside it, and the switcher fell back to the
 * package's version for its label.
 */
export const choicePrefix = (to: string | undefined) =>
  !to || to === '/' ? '' : to;

/**
 * Are these two collections versions of the SAME thing?
 *
 * A documentation tree and an API reference are both published per version, and
 * neither is a version of the other — so a switcher that compared only the
 * repository offered `v2 → /` and `v2 → /api` side by side, twice each label,
 * and a canonical URL on a reference page pointed at the documentation's root.
 *
 * Compared by DECLARATION, which is the identity `resolveGeneratedSections`
 * records for exactly this question. Two documentation trees answer `undefined`
 * on both sides and are the same artefact, which is what keeps a site without a
 * single generated section reading exactly as it did.
 */
export const sameArtefact = (
  a: { generated?: { declaration: number } } | undefined,
  b: { generated?: { declaration: number } } | undefined
) => a?.generated?.declaration === b?.generated?.declaration;

/**
 * The default version of the same artefact, or nothing where none is served.
 *
 * Never across editions: each edition is its own content, so an older Go page's
 * default is Go's, not PHP's.
 */
export function defaultVersion<T extends EditionSource>(
  sources: readonly T[],
  current: T | undefined
): T | undefined {
  return sources.find(
    (source) =>
      source.isDefault &&
      source.generated?.versioning !== 'global' &&
      source.repo === current?.repo &&
      source.edition === current?.edition &&
      sameArtefact(source, current)
  );
}

function versionedSources(
  sources: readonly VersionSource[],
  current: VersionSource
): VersionSource[] {
  return sources.filter(
    (source) =>
      source.version &&
      source.repo === current.repo &&
      sameArtefact(source, current)
  );
}

export function versionChoices(
  sources: readonly VersionSource[],
  current: VersionSource | undefined,
  configured: readonly DuxtReadonlyLink[] | undefined
): readonly DuxtReadonlyLink[] {
  // A GLOBAL generated section — the changelog (#220) — has no version of its
  // own and serves one URL, so every entry would move the reader off it. A
  // per-version one — the API reference — is scoped below like any other
  // artefact, which is what keeps a reader in it when they change versions.
  if (current?.generated?.versioning === 'global') return [];

  const context = current;

  if (!context) return [];

  // `versions` in the config still wins where a label needs to read differently
  // from the URL segment.
  if (configured?.length) return configured;

  const editions = new Set<string>();

  return versionedSources(sources, context)
    .filter((source) => {
      // Repository and artefact are scoped above; translations share the
      // edition's version and target, while keeping separate collections.
      const edition = JSON.stringify([source.version, source.prefix || '/']);
      if (editions.has(edition)) return false;
      editions.add(edition);
      return true;
    })
    .sort(compareEditions)
    .map((source) => ({
      label: source.version!,
      to: source.prefix || '/',
      // The lifecycle, not just "is this the default": a list where three
      // entries look alike says nothing about which of them is still safe to
      // read. `current` needs no word — it is what the reader assumes.
      description:
        source.status && source.status !== 'current'
          ? `duxt.version.status.${source.status}`
          : source.isDefault
            ? 'default'
            : undefined
    }));
}

/**
 * The choice whose source serves `path`.
 *
 * Asked of the source, not of the choices' prefixes alone: a default version at
 * `/` is a prefix of every page, those of other sources and of a configured
 * entry nothing here serves included.
 */
export function versionServing(
  path: string,
  choices: readonly DuxtReadonlyLink[],
  sources: readonly { prefix: string }[]
): DuxtReadonlyLink | undefined {
  const prefix = sourceForPath(path, sources)?.prefix;

  return choices.find((choice) => choicePrefix(choice.to) === prefix);
}

/**
 * Seed each published version of the current artefact. The site may hide a
 * version from the menu, but its root still needs to seed its own navigation.
 */
export function versionRoots(
  sources: readonly VersionSource[],
  current: VersionSource | undefined
): string[] {
  if (!current || current.generated?.versioning === 'global') return [];

  const roots = new Set(
    versionedSources(sources, current).map((source) => source.prefix || '/')
  );
  return roots.size > 1 ? [...roots] : [];
}
