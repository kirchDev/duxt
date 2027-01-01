const answers = new WeakMap<object, Map<string, unknown>>();

/**
 * One answer per request and key, shared by everyone who asks during it.
 *
 * On the server `useAsyncData` runs its handler once for every component that
 * uses a key, and every run is its own round trip to the database. `request`
 * is an object that ends with the request — the Nuxt app of a server render —
 * so nothing is kept for the next one.
 */
export function oncePerRequest<T>(
  request: object,
  key: string,
  read: () => T
): T {
  let asked = answers.get(request);
  if (!asked) answers.set(request, (asked = new Map()));

  if (!asked.has(key)) asked.set(key, read());

  return asked.get(key) as T;
}

/**
 * State that all components of a server render share.
 *
 * A docs page asks for its path, its config and its version from dozens of
 * components. They follow one route in one language, so they all get the same
 * answers, and a server render evaluates every copy again after each reactive
 * write. In the browser each component keeps its own: for a moment a page that
 * is left and the layout around it follow different routes.
 *
 * `owner` is what the state follows, the route or the path made from it. It
 * belongs to one request. `loaded` is the data the state waits for:
 * `useAsyncData` holds back only the component that made the state, and every
 * other one would render before the data is there.
 */
export function sharedOnServer<T>(
  owner: object,
  key: string,
  create: () => T,
  loaded?: (state: T) => PromiseLike<unknown>
): T {
  if (!import.meta.server) return create();

  const state = oncePerRequest(owner, key, create);
  if (loaded) onServerPrefetch(() => loaded(state));

  return state;
}
