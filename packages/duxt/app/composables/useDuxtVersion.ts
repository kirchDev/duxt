/**
 * What the reader needs to be told about the version they are in.
 *
 * Three questions, one answer, because they are the same question asked by
 * different parts of the page: the banner needs to know whether this version is
 * still the one to read, the head needs to know whether a crawler should index
 * it, and the switcher needs a badge per entry. All three follow from the
 * resolved source manifest — which version serves this path, which one serves
 * it without a prefix, and what the config says each is worth.
 */
export function useDuxtVersion() {
  const duxt = useDuxtConfig();
  const path = useDuxtPath();
  const routerPath = useDuxtRouterPath();

  const sources = computed(() => duxt.resolvedSources ?? []);

  /** The source serving this route. */
  const current = computed(() => sourceForPath(path.value, sources.value));

  /**
   * The version to send the reader to instead — the default of the SAME
   * repository. Another project's default says nothing about this one.
   *
   * A VERSION-NEUTRAL GENERATED SECTION is its own answer. A changelog is one
   * global history served at a URL with no version in it, so there is no other
   * version of it to prefer: left to the search below it would have matched the
   * documentation's default instead, and the page would then have carried
   * `noindex` and a canonical pointing at a URL that does not exist.
   */
  const preferred = computed(() =>
    current.value?.generated?.versioning === 'global'
      ? current.value
      : sources.value.find(
          (source) =>
            source.isDefault &&
            source.generated?.versioning !== 'global' &&
            source.repo === current.value?.repo &&
            // Never across editions (#198): each edition is its own content,
            // so an older Go page's canonical is Go's default, not PHP's.
            source.edition === current.value?.edition &&
            // The default of the same ARTEFACT — see `sameArtefact`. Without
            // it a reference page's canonical pointed at the documentation's
            // default, which is a different document at a different URL.
            sameArtefact(source, current.value)
        )
  );

  /** Is this the version a first-time reader should be on? */
  const isPreferred = computed(
    () => !current.value || current.value === preferred.value
  );

  const status = computed(() => current.value?.status ?? 'current');

  /**
   * The versions the switcher may offer — see `versionChoices`.
   *
   * Here rather than in `DuxtVersion` because the mobile sheet asks the same
   * question to decide WHERE the version goes: a full-width select in its own
   * strip when there is a choice, a badge beside the brand when there is not.
   */
  const choices = computed(() =>
    versionChoices(sources.value, current.value, duxt.versions)
  );

  /** Is there anything to switch to? */
  const switchable = computed(() => choices.value.length > 1);

  /**
   * WHICH KIND of "not the current version" this is.
   *
   * `isDefault` says only "not the one served by default", and that covers two
   * readers who need opposite things told: someone on a release from two years
   * ago should be told to upgrade, and someone on the branch documenting next
   * month's should be told that what they are reading may still change. Telling
   * the second one to upgrade is exactly backwards, which is what the banner
   * did before this.
   *
   * The config wins where it speaks — `status: 'upcoming'` on a branch called
   * `next` is a fact only the maintainer has. Where it does not, semver decides,
   * and where semver cannot (a branch beside a tag) the version is treated as
   * old: a tag next to a default branch is almost always a past release, and
   * the maintainer can say otherwise in one word.
   */
  const kind = computed<'current' | 'upcoming' | 'old' | 'deprecated' | 'eol'>(
    () => {
      if (status.value === 'eol') return 'eol';
      if (status.value === 'deprecated') return 'deprecated';
      if (status.value === 'upcoming') return 'upcoming';
      if (isPreferred.value) return 'current';

      return versionRelation(
        current.value?.version,
        preferred.value?.version
      ) === 'newer'
        ? 'upcoming'
        : 'old';
    }
  );

  /**
   * A crawler is as likely to serve v0.7.0 as the current docs, and nothing on
   * the page says which it is. So an older or dead version points at the
   * current one and asks not to be indexed itself — `follow`, because the links
   * out of it are still worth crawling.
   */
  const shouldIndex = computed(
    () => isPreferred.value && status.value !== 'eol'
  );

  /**
   * Whether the same page is MISSING from the preferred version.
   *
   * Any edition may rename or remove a page, including an API endpoint. Resolve
   * existence before rendering the banner and canonical, rather than creating
   * a link to a guessed target that the preferred version never published.
   *
   * `useAsyncData`, so the server waits for it and the canonical in the
   * prerendered HTML is already right. Keyed per path, so the banner and the
   * page share one lookup. Nothing after the `await` touches a composable.
   */
  const { data: preferredMissing } = useAsyncData(
    () => `duxt-preferred-missing-${path.value}`,
    async () => {
      // The page being left, asked for by a layout a tick late — see
      // `useDuxtRouterPath`. Not a question anybody reads the answer to.
      if (import.meta.client && path.value !== routerPath.value) return false;

      const own = current.value;
      const target = preferred.value;
      if (
        !own ||
        !target ||
        own === target ||
        // The unprefixed source's root is `/`, not its empty prefix — see
        // `DuxtVersion`. A root exists in every version by definition.
        path.value === (own.prefix || '/')
      ) {
        return false;
      }

      const candidate = versionPath(
        path.value,
        own.prefix,
        target.prefix || '/'
      );
      const hit = await queryCollection(target.collection as DuxtCollectionArg)
        .path(candidate)
        .select('path')
        .first();

      return !hit;
    },
    // The key follows the path; a watcher would refetch past the payload.
    { default: () => false }
  );

  /**
   * The same page in the preferred version, for the banner and the canonical —
   * or that version's own root where it never published the page. The same rule
   * the switcher follows, see `versionSwitchPath`.
   */
  const preferredPath = computed(() => {
    const to = preferred.value?.prefix || '/';
    const candidate = versionPath(path.value, current.value?.prefix, to);

    return versionSwitchPath(
      path.value,
      current.value?.prefix,
      to,
      new Set(preferredMissing.value ? [candidate] : [])
    );
  });

  const shouldWarn = computed(
    () =>
      Boolean(current.value?.version) &&
      (!isPreferred.value ||
        status.value === 'deprecated' ||
        status.value === 'eol')
  );

  return {
    sources,
    choices,
    switchable,
    current,
    preferred,
    isPreferred,
    status,
    kind,
    shouldIndex,
    shouldWarn,
    preferredPath
  };
}
