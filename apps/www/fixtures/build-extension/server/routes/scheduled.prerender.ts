// Prerender-only and scheduled in this layer's `nitro.prerender.routes`: the
// production server serves the file it wrote (#203, round 6). Plain text, so
// the prerenderer writes `scheduled` rather than an HTML page the SEO check
// would hold to a canonical (round 7).
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8');
  return 'edition-fixture-scheduled';
});
