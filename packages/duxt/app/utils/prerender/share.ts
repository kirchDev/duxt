/**
 * What the PRERENDER shares between the pages it renders, and nothing else.
 *
 * Every page of a docs site resolves the same config and links the same
 * navigation, and the prerender renders tens of thousands of them in one
 * process. Answering those once per process instead of once per page took a
 * quarter of the prerender's time away. The same sharing in a live server is
 * wrong in ways a prerender cannot be:
 *
 *  - a Worker serves several hosts, and nuxt-i18n fits its routes to each;
 *  - a plugin may give one request a config or a catalogue of its own;
 *  - with `stripMessagesPayload`, nuxt-i18n ships only the keys a request
 *    asked for, so an answer taken from a cache is missing from the browser's
 *    messages. nuxt-i18n does not strip while prerendering.
 *
 * So the flag is `import.meta.prerender`, which Nitro sets for the prerender's
 * own bundle only: the Worker and the browser never share anything here.
 *
 * Inside the prerender, what is shared is immutable: the merged config is a
 * private, deeply frozen copy, every answer handed out is frozen, and every
 * key carries what the answer depends on — the serialised config and
 * catalogue with their functions told apart, the host and the routing locale.
 *
 * In a folder of its own so none of this becomes an auto-import of the sites
 * that extend the layer.
 */
import { mergeDuxtConfig, duxtDefaults } from '../duxt-config';
import { createDuxtConfigCache } from '../duxt-config-cache';
import { copyTree, deepFreeze } from './freeze';

/** Whether this render may reuse what an earlier page of the prerender resolved. */
export function prerenderShares(): boolean {
  return Boolean(import.meta.server && import.meta.prerender);
}

const functionIds = new WeakMap<object, number>();
let lastFunctionId = 0;

/**
 * A value as a string that differs whenever the value could answer
 * differently: JSON, except that a function is named by its identity rather
 * than dropped. `JSON.stringify` writes two configs that differ only in a
 * `generate` function, or two catalogues that differ only in a message
 * function, as the same string.
 */
export function duxtFingerprint(value: unknown): string {
  return (
    JSON.stringify(value, (_key, entry: unknown) => {
      if (typeof entry !== 'function') return entry;
      let id = functionIds.get(entry);
      if (id === undefined) functionIds.set(entry, (id = ++lastFunctionId));
      return `\u0000function ${id}`;
    }) ?? 'undefined'
  );
}

/**
 * The merged config and the resolution cache the prerender's pages share.
 *
 * The merge is made from the page's config but owns none of it: a page that
 * changes its own app.config after reading it cannot reach the copy the next
 * page is handed. A page whose config differs gets a merge of its own, and
 * the cache starts over for it.
 */
export function createDuxtConfigShare() {
  const cache = createDuxtConfigCache({ immutable: true });
  let written: string | undefined;
  let merged: DuxtConfig | undefined;

  return {
    cache,
    merged(config: unknown): DuxtConfig {
      const key = duxtFingerprint(config);
      if (!merged || written !== key) {
        written = key;
        merged = deepFreeze(copyTree(mergeDuxtConfig(config, duxtDefaults)));
      }
      return merged;
    }
  };
}

/** The bound only keeps a long prerender flat; a site's links are far fewer. */
const LINKS_LIMIT = 50_000;

/**
 * Links already localised, by host, routing locale and path: the three things
 * the answer depends on. The routing locale is the one `localePath` uses — a
 * component with an `<i18n>` block of its own has another.
 */
export function createDuxtLinkShare() {
  const links = new Map<string, string>();

  return (
    host: string,
    locale: string,
    path: string,
    resolve: () => string
  ): string => {
    const key = `${host}\u0000${locale}\u0000${path}`;
    let answer = links.get(key);
    if (answer === undefined) {
      answer = resolve();
      if (links.size >= LINKS_LIMIT) links.clear();
      links.set(key, answer);
    }
    return answer;
  };
}
