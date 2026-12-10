const reads = new WeakMap<object, Map<string, Promise<unknown>>>();

/**
 * One read per request and key, shared by everyone who asks during it.
 *
 * On the server `useAsyncData` runs its handler once for every component that
 * uses a key, and every run is its own round trip to the database. `request`
 * is an object that ends with the request — the Nuxt app of a server render —
 * so nothing is kept for the next one.
 */
export function oncePerRequest<T>(
  request: object,
  key: string,
  read: () => Promise<T>
): Promise<T> {
  let asked = reads.get(request);
  if (!asked) reads.set(request, (asked = new Map()));

  let answer = asked.get(key) as Promise<T> | undefined;
  if (!answer) asked.set(key, (answer = read()));

  return answer;
}
