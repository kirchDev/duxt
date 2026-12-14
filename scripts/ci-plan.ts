import assert from 'node:assert/strict';
import manifest from '../package.json' with { type: 'json' };
import { changedCiPaths, ciGatePlan } from './offline-gate.ts';

const [target, base = '', head = ''] = process.argv.slice(2);
const paths =
  target === 'dev' ? changedCiPaths(process.cwd(), base, head) : undefined;
const plan = ciGatePlan(paths);
const tasks = manifest.scripts.check
  .split('&&')
  .map((part) => part.trim().replace(/^pnpm /, ''));
assert.deepEqual(
  Object.keys(plan).sort(),
  tasks.sort(),
  'CI plan must cover every task in pnpm check'
);
console.log(JSON.stringify(plan));
