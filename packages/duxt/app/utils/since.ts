/**
 * Whether a `since` badge says anything to the reader of one version.
 *
 * A badge marks what arrived WITHIN the line being read. On `12.x`, a feature
 * since `12.2.0` is news; one since `11.21.1`, or since `12.0.0` itself, was
 * there for the whole line, and a badge on it only adds noise to every page
 * of the version. A version newer than the one being read — documented ahead
 * on `main` — is news by definition and keeps its badge.
 *
 * Upcoming sources use the latest stable release itself as the cutoff.
 */

/** A release as numbers. */
export type DuxtSinceVersion = [major: number, minor: number, patch: number];

/**
 * `v2.1.0`, `2.1`, `duxt@v2.1.0` or a line label such as `0.17.x` as numbers;
 * a missing or `x` part is `0`. Anything else is `undefined`: a badge whose
 * version cannot be read is always shown.
 */
export function sinceVersion(
  value: string | undefined
): DuxtSinceVersion | undefined {
  if (!value) return undefined;
  const match =
    /^(?:[^@\s]+@)?v?(\d+)(?:\.(\d+|x))?(?:\.(\d+|x))?(?:-[0-9a-z.+-]+)?$/i.exec(
      value.trim()
    );
  if (!match) return undefined;
  const part = (text: string | undefined) =>
    text && text !== 'x' && text !== 'X' ? Number(text) : 0;
  return [Number(match[1]), part(match[2]), part(match[3])];
}

/**
 * The first release of the line `reading` belongs to: SemVer's own promise,
 * a major from 1.0 on, a minor before it — the grouping `releases.select:
 * 'line'` publishes.
 */
export function lineStart(reading: DuxtSinceVersion): DuxtSinceVersion {
  return reading[0] > 0 ? [reading[0], 0, 0] : [0, reading[1], 0];
}

const compare = (one: DuxtSinceVersion, other: DuxtSinceVersion) =>
  one[0] - other[0] || one[1] - other[1] || one[2] - other[2];

/**
 * Whether the badge for `since` shows above the start of the release line or
 * above the release itself. With no baseline or `hideOlder` off, every badge shows.
 */
export function showSince(
  since: string | undefined,
  reading: DuxtSinceVersion | undefined,
  hideOlder = true,
  cutoff: 'line' | 'release' = 'line'
): boolean {
  if (!hideOlder || !reading) return true;
  const arrived = sinceVersion(since);
  if (!arrived) return true;
  return (
    compare(arrived, cutoff === 'release' ? reading : lineStart(reading)) > 0
  );
}
