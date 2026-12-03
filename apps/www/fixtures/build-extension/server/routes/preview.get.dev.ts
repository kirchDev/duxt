// Development only: a production build has no `/preview` handler, so the
// main edition's `/php/preview` page still owns the redirect (#203, round 4).
export default defineEventHandler(() => 'edition-fixture-preview');
