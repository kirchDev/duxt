// Prerender-only, scheduled at `/catalog/one` alone: that file is served, and
// `/catalog/two` — never written — keeps its edition redirect (#203, round 7).
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8');
  return `edition-fixture-catalog-${getRouterParam(event, 'id')}`;
});
