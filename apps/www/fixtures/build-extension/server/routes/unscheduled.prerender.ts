// Prerender-only and never scheduled: nothing is written, so the main
// edition's `/php/unscheduled` page owns the redirect (#203, round 6).
export default defineEventHandler(() => 'edition-fixture-unscheduled');
