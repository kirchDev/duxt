import { defineNitroPlugin, useRuntimeConfig } from 'nitropack/runtime';

/**
 * Content's internal queries reuse the runtime config the process already has.
 *
 * Content answers every `queryCollection()` on the server through an internal
 * request to `/__nuxt_content/<collection>/query`, and Nitro treats each one as
 * a request of its own. @nuxtjs/i18n initialises its context on every request
 * through `useRuntimeConfig(event)`, and the first such call per request clones
 * the whole runtime config and derives an environment variable name for every
 * key. A docs page on duxt.app made 26 of those queries: 27 copies of about
 * 1,300 keys per rendered page, roughly a third of its render time, in the
 * prerender as at runtime.
 *
 * The internal request reads the same configuration the page around it does.
 * Where the environment is the process's own — a Node server or the prerender
 * — the config Nitro resolved once at startup IS that answer, so the internal
 * request is handed it before any hook clones another.
 *
 * A Worker's bindings arrive with the request, so there the answer is the copy
 * of the request that sent the query, resolved from those bindings — never the
 * process's. A copy cost about 0.15 s on duxt.app, and `/llms.txt` sends one
 * query per collection.
 *
 * Any other request outside a Worker — the page itself, its payload, an OG
 * image — keeps a copy of its own, made from the process's config without
 * Nitro's work: Nitro would derive an environment variable name for every key
 * of `nitro.routeRules` too, one rule per redirect, about 10,000 on duxt.app
 * and three quarters of the deploy prerender's time. That subtree is frozen
 * and nothing writes to it, so the copy shares it.
 *
 * Registered first among the Nitro plugins by `modules/shared-runtime-config`,
 * so it runs before the i18n hook that would make the copy.
 */
type Sender = { nitro?: { runtimeConfig?: unknown } };

/** A request's own copy of the process's config, sharing its `nitro` subtree. */
export function requestRuntimeConfig(
  config: Record<string, unknown>
): Record<string, unknown> {
  const { nitro, ...own } = config;
  return { ...structuredClone(own), nitro };
}

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    const content = event.path.startsWith('/__nuxt_content/');
    if (!content && event.context.cloudflare) return;

    const nitro = (event.context.nitro ??= { errors: [] }) as {
      runtimeConfig?: unknown;
    };
    if (nitro.runtimeConfig) return;

    if (!event.context.cloudflare) {
      nitro.runtimeConfig = content
        ? useRuntimeConfig()
        : requestRuntimeConfig(useRuntimeConfig());
      return;
    }

    // Nitro passes the sending request's context along as `__unenv__` on the
    // Node request it mocks for an internal one. A request from outside has
    // no `nitro` there, and stays Nitro's to resolve.
    const sender = (event.node?.req as { __unenv__?: Sender } | undefined)
      ?.__unenv__;
    if (!sender?.nitro) return;

    // Resolved on the sender when it has not asked yet, so that it and every
    // query it sends share the one copy.
    nitro.runtimeConfig = useRuntimeConfig({
      context: sender
    } as unknown as Parameters<typeof useRuntimeConfig>[0]);
  });
});
