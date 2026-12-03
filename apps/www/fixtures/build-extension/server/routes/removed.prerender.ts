// Prerender-only and seeded, but a `prerender:routes` listener takes the
// seed back out: nothing is written, so `/php/removed` owns the redirect
// (#203, round 10).
export default defineEventHandler(() => 'edition-fixture-removed');
