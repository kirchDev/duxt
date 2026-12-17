import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const [base = '', head = ''] = process.argv.slice(2);
const sha = /^[a-f0-9]{40}$/;
assert(sha.test(base) && sha.test(head), 'Expected the PR base and head SHAs');

const workflow = '.github/workflows/duxt-build.yml';
const layer = 'packages/duxt/';
const paths = execFileSync(
  'git',
  [
    'diff',
    '--name-only',
    '--no-renames',
    '-z',
    `${base}...${head}`,
    '--',
    workflow,
    layer
  ],
  { encoding: 'utf8' }
).split('\0');

if (paths.includes(workflow) && !paths.some((path) => path.startsWith(layer))) {
  console.error(
    `Changes to ${workflow} need a related change under ${layer} in the same feat: or fix: commit so bumpthis credits the duxt release.`
  );
  process.exitCode = 1;
}
