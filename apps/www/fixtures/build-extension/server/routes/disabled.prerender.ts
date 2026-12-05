// Prerender-only and scheduled, but its exact rule says `prerender: false`:
// nothing is written, so `/php/disabled` owns the redirect, which joins
// that rule (#203, round 8).
export default defineEventHandler(() => 'edition-fixture-disabled');
