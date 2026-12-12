import { sinceVersion, showSince, type DuxtSinceVersion } from '../utils/since';

/**
 * Whether a `since` badge shows on this page — see `app/utils/since.ts`.
 *
 * The version being read is the tag the page was built from, else the
 * version a source names itself (`version: 'v2.x'`). A branch such as `main`
 * names no release of its own, so it reads as the newest release of its
 * repository: it continues that line until the next one is cut.
 */
export function useDuxtSince() {
  const duxt = useDuxtConfig();
  const { current, sources } = useDuxtVersion();

  const reading = computed<DuxtSinceVersion | undefined>(() => {
    const own = current.value;
    if (!own) return undefined;
    if (own.refKind === 'tag') return sinceVersion(own.ref);
    const named = sinceVersion(own.version);
    if (named) return named;
    if (own.refKind === 'branch') {
      const released = sources.value
        .filter(
          (source) =>
            source.repo === own.repo &&
            source.edition === own.edition &&
            source.refKind === 'tag'
        )
        .map((source) => sinceVersion(source.ref))
        .filter((version): version is DuxtSinceVersion => Boolean(version))
        .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
      return released[0];
    }
    return undefined;
  });

  return (since: string | undefined) =>
    Boolean(since) &&
    showSince(since, reading.value, duxt.since?.hideOlder !== false);
}
