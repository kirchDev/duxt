/**
 * The package manager the reader picked: the label every `::package-managers`
 * block syncs under (`pm`), kept in the browser — see `useDuxtTabSync`.
 */
export function usePackageManager() {
  return useDuxtTabSync(duxtPackageManagerSyncKey);
}
