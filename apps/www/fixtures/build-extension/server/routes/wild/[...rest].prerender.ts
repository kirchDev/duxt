// Prerender-only under a `/wild/**` prerender rule, which schedules nothing
// itself: no file is written, so `/wild/lost` keeps its redirect (#203,
// round 7).
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8');
  return 'edition-fixture-wild';
});
