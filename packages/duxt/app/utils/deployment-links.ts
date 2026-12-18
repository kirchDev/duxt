import { splitLocalePath } from './locale-path';

export const docsSearchPath = '/_duxt/search';

export const docsOriginHint =
  'Set NUXT_PUBLIC_DUXT_DOCS_ORIGIN or runtimeConfig.public.duxtDocsOrigin to an HTTP(S) origin. Restart the server or regenerate the static site.';

export function docsOrigin(value: string) {
  const url = URL.parse(value);
  if (
    url &&
    /^https?:\/\/[^/\\?#]+\/?$/i.test(value) &&
    !url.username &&
    !url.password &&
    !value.includes('@')
  )
    return url.origin;
  throw new Error(docsOriginHint);
}

export function remoteDocsLink(
  origin: string,
  to: string,
  localeRoot: string,
  codes: readonly string[]
) {
  if (!to.startsWith('/') || to.startsWith('//')) return to;

  const path = to.split(/[?#]/, 1)[0]!;
  const suffix = to.slice(path.length);
  const prefix = splitLocalePath(path, codes).locale ? '' : localeRoot;
  return origin + prefix + (prefix && path === '/' ? '' : path) + suffix;
}
