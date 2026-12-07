// A route group, which Nitro drops from the URL: this answers `/health`, and
// the main edition's `/php/health` page must not redirect over it (#203).
export default defineEventHandler(() => 'edition-fixture-health');
