import { parseVersionTag } from '../../build/sources/sources-resolve';
import { sinceVersion, showSince, type DuxtSinceVersion } from '../utils/since';
import { sameArtefact } from '../utils/version-choices';

/** Whether a `since` badge shows on this page. */
export function useDuxtSince() {
  const duxt = useDuxtConfig();
  const { current, sources } = useDuxtVersion();
  const upcoming = computed(() => current.value?.status === 'upcoming');

  const reading = computed<DuxtSinceVersion | undefined>(() => {
    const own = current.value;
    if (!own) return undefined;

    if (!upcoming.value) {
      if (own.refKind === 'tag') return sinceVersion(own.ref);
      const named = sinceVersion(own.version);
      if (named || own.refKind !== 'branch') return named;
    }

    return sources.value
      .filter(
        (source) => source.repo === own.repo && source.edition === own.edition
      )
      .map((source) => {
        if (!upcoming.value)
          return source.refKind === 'tag'
            ? sinceVersion(source.ref)
            : undefined;

        if (source.status === 'upcoming' || !sameArtefact(source, own))
          return undefined;

        const fileVersion = source.generated?.fileVersion;
        // An unversioned local source may carry an edit-link origin ref.
        if (
          fileVersion === undefined &&
          (source.refKind === 'branch' ||
            (source.refKind !== 'tag' && source.version === undefined))
        )
          return undefined;

        const version = fileVersion ?? source.ref;
        const release = version && parseVersionTag(version);
        return release && !release.pre ? release.numbers : undefined;
      })
      .filter((version): version is DuxtSinceVersion => Boolean(version))
      .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
  });

  return (since: string | undefined) =>
    Boolean(since) &&
    showSince(
      since,
      reading.value,
      duxt.since?.hideOlder !== false,
      upcoming.value ? 'release' : 'line'
    );
}
