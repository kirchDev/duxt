// `/php/owned` lists `/owned-old` in `redirectFrom`, and the site owns that
// path with a route rule of its own and this route. A `redirectFrom` keeps
// its precedence: any rule on its path wins, so this answers (#203, round 9).
export default defineEventHandler(() => 'edition-fixture-owned-old');
