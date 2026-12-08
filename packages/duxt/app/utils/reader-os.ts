/** The attribute on `<html>` that asks the boot script to look at the system. */
export const duxtDetectOsAttribute = 'data-duxt-detect-os';

/**
 * The reader's desktop system, from the browser's user agent. A phone or tablet
 * is none of the three: Android calls itself Linux, and an install command for
 * Linux does not run there.
 *
 * SELF-CONTAINED: serialised into the boot script (`duxtTabSyncScript`).
 */
export function duxtReaderOs(agent: string): DuxtOs | undefined {
  if (/android|iphone|ipad|ipod|cros/i.test(agent)) return undefined;
  if (/windows/i.test(agent)) return 'windows';
  if (/macintosh|mac os x/i.test(agent)) return 'macos';
  return /linux/i.test(agent) ? 'linux' : undefined;
}

/** For each system, the label of the first choice that is meant for it. */
export function duxtCommandsByOs(
  choices: readonly { label: string; os?: readonly DuxtOs[] }[]
): Partial<Record<DuxtOs, string>> {
  const found: Partial<Record<DuxtOs, string>> = {};
  for (const { label, os } of choices)
    for (const name of os ?? []) found[name] ??= label;
  return found;
}

/** The same as attributes on the group, where the boot script reads them. */
export function duxtOsAttributes(
  labels: Partial<Record<DuxtOs, string>>
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(labels).map(([os, label]) => [`data-duxt-os-${os}`, label])
  );
}
