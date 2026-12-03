// Prerender-only and scheduled by a `prerender:routes` hook alone: the
// prerenderer writes it, so it keeps its URL (#203, round 8). Plain text,
// like `scheduled`, so the SEO check holds it to no canonical.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8');
  return 'edition-fixture-hooked';
});
