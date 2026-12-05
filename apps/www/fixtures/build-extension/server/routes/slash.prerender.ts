// Prerender-only and scheduled as `/slash/`. HTML, so Nitro writes
// `slash/index.html` and its static server answers both `/slash/` and
// `/slash` — a bundle's redirect may take neither (#203, round 10). One
// canonical on the production origin, which the SEO check asks of every
// written page.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/html; charset=utf-8');
  return '<!doctype html><html><head><link rel="canonical" href="https://duxt.app/slash/"></head><body>edition-fixture-slash</body></html>';
});
