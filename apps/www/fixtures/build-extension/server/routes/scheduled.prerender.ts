// Prerender-only and scheduled in this layer's `nitro.prerender.routes`: the
// production server serves the file it wrote (#203, round 6).
export default defineEventHandler(() => 'edition-fixture-scheduled');
