import type { MaybeRefOrGetter, WritableComputedRef } from 'vue';

/**
 * Every remembered tab label, one store for the whole app — see
 * `app/utils/tab-sync.ts`.
 *
 * Module state, and safe as such: it is filled and written ONLY in the browser.
 * On the server it stays empty, so every request renders each group's first tab,
 * which is the markup the boot script then moves before hydration.
 */
const remembered = reactive<Record<string, string>>({});
let loaded = false;

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function load() {
  if (loaded || !import.meta.client) return;
  loaded = true;

  Object.assign(
    remembered,
    readDuxtTabSync(storage()?.getItem(duxtTabSyncStorageKey))
  );

  // A choice made in another window of the same site reaches this one too.
  window.addEventListener('storage', (event) => {
    if (event.key !== duxtTabSyncStorageKey) return;
    const next = readDuxtTabSync(event.newValue);
    for (const key of Object.keys(remembered))
      if (!(key in next)) delete remembered[key];
    Object.assign(remembered, next);
  });
}

/**
 * The label remembered under `key`, shared by every tab group synced on that
 * key — on this page, on the next one and after a reload.
 *
 * Reading it while hydrating is safe: the boot script has already moved the
 * markup to the same label. Writing it stores the label in the browser and
 * nowhere else. Without a key it is always `undefined` and ignores writes, so a
 * group without `sync` behaves exactly as an unsynced group.
 */
export function useDuxtTabSync(
  key: MaybeRefOrGetter<string | undefined>
): WritableComputedRef<string | undefined> {
  load();

  return computed({
    get: () => {
      const name = toValue(key);
      return name ? remembered[name] : undefined;
    },
    set: (label) => {
      const name = toValue(key);
      if (!name || label === undefined || !import.meta.client) return;
      remembered[name] = label;
      try {
        storage()?.setItem(duxtTabSyncStorageKey, JSON.stringify(remembered));
      } catch {
        // Storage full or refused: the choice still holds on this page.
      }
    }
  });
}
