// Prerender-only and scheduled by nobody: the prerenderer DISCOVERS it while
// rendering `/php/scheduled` (`plugins/discover-crawled.ts`), after every
// `prerender:routes` hook has run. It is written, so it keeps its URL
// (#203, round 9). Plain text, so the SEO check holds it to no canonical.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8');
  return 'edition-fixture-crawled';
});
