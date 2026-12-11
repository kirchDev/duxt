/**
 * Copying and freezing a config tree, for what the prerender shares between
 * pages (`share.ts`). Only lists and plain objects are walked: a function in
 * app.config — a request sample's `generate` — is kept as it is.
 */
const isPlain = (value: unknown): value is Record<string, unknown> =>
  !!value &&
  typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

/** Lists and plain objects copied all the way down; anything else as it is. */
export function copyTree<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyTree) as T;
  if (!isPlain(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, copyTree(entry)])
  ) as T;
}

const frozen = new WeakSet<object>();

/**
 * Lists and plain objects frozen all the way down, so a page that writes into
 * what it was handed throws rather than changing the next page.
 */
export function deepFreeze<T>(value: T): T {
  if (!(Array.isArray(value) || isPlain(value)) || frozen.has(value))
    return value;
  frozen.add(value);
  for (const entry of Object.values(value)) deepFreeze(entry);
  return Object.freeze(value);
}
