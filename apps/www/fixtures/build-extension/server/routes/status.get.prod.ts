// A method and an environment suffix, both of which Nitro strips: this answers
// `/status` in a production build, over the `/php/status` page (#203).
export default defineEventHandler(() => 'edition-fixture-status');
