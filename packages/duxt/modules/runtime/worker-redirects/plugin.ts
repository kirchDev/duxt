import {
  defineNitroPlugin,
  getRouteRules,
  useRuntimeConfig
} from 'nitropack/runtime';
import {
  locales,
  matchAllRouteRules,
  normalizeRouteRulePath,
  payload,
  redirects
} from '#duxt/worker-redirects';

const payloadSuffix = '/_payload.json';

/** The table's answer for one spelling of a path. */
function lookup(path: string): { to: string; payload: boolean }[] {
  // Without the one trailing slash that Nitro's matcher ignores.
  const key = normalizeRouteRulePath(path).replace(/\/$/, '');
  const to = redirects[key];
  if (to !== undefined) return [{ to, payload: false }];
  if (!payload || !key.endsWith(payloadSuffix)) return [];
  const page = redirects[key.slice(0, -payloadSuffix.length)];
  return page === undefined ? [] : [{ to: page, payload: true }];
}

/**
 * Puts a redirect from the table on the request's route rules, where the
 * runtime config would have had it (`modules/worker-redirects.ts`). Nitro's own
 * handler sends it, with the headers and the query it always had.
 */
export default defineNitroPlugin((nitroApp) => {
  const base = useRuntimeConfig().app.baseURL.replace(/\/$/, '');
  const withoutBase = (path: string) =>
    path === base || path.startsWith(`${base}/`)
      ? path.slice(base.length)
      : path;

  nitroApp.hooks.hook('request', (event) => {
    const path = withoutBase(event.path.split('?')[0]!);
    const found = matchAllRouteRules(lookup, path).at(-1);
    if (!found) return;

    const rules = getRouteRules(event);
    event.context._nitro!.routeRules = {
      ...rules,
      ...(found.payload && { ssr: true }),
      redirect: { ...rules.redirect, to: found.to, statusCode: 301 }
    };
  });

  // A sitemap rendered by the Worker leaves out what a route rule redirects,
  // also where the rule is for the address without its language.
  const prefix = new RegExp(`^/(?:${locales.join('|') || '(?!)'})(?=/|$)`);
  nitroApp.hooks.hook(
    'sitemap:resolved' as never,
    ((context: { urls: { loc: string; _path?: { pathname?: string } }[] }) => {
      context.urls = context.urls.filter((url) => {
        const path = withoutBase(url._path?.pathname || url.loc);
        return ![path, path.replace(prefix, '')].some(
          (candidate) => lookup(candidate).length
        );
      });
    }) as never
  );
});
