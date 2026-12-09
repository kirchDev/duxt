/**
 * What `pnpm check:offline` runs: the tasks of `pnpm check` that need no
 * network, in that script's order.
 *
 * The AI work loops verify a change inside a boundary without network, so
 * `pnpm check` itself cannot be their gate. `pnpm check` stays the gate of
 * every pull request in CI; `apps/www/tests/offline-gate.test.ts` keeps the two
 * lists in step.
 */
export const OFFLINE_STEPS = [
  'lint',
  'format',
  'typecheck',
  'typecheck:app',
  'test',
  'check:policy',
  'check:previews',
  'check:consumer',
  'build:app',
  'check:a11y',
  'check:seo',
  'check:images',
  'check:keyboard',
  'check:overflow',
  'check:interactive',
  'check:extensions',
  'check:wiki',
  'check:wikilinks',
  'check:infobox'
];

/** Tasks of `pnpm check` the offline gate leaves to CI, each with its reason. */
export const OFFLINE_EXCLUSIONS: Record<string, string> = {
  'check:security':
    '`pnpm audit` asks the npm registry for advisories; no local input answers that.'
};

/** What a task is given offline beyond its name. */
export const OFFLINE_ARGUMENTS: Record<string, string[]> = {
  // Vitest's default loader writes the bundled config into `node_modules`,
  // which a verifier mounts read-only.
  test: ['--', '--configLoader', 'runner']
};
