// Prerender-only and scheduled, but `prerender.ignore` skips it: nothing is
// written, so the main edition's `/php/skipped` page owns the redirect
// (#203, round 8).
export default defineEventHandler(() => 'edition-fixture-skipped');
