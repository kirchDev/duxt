import { execFileSync } from 'node:child_process';

const [revision, version] = process.argv.slice(2);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const manifests = git(
  'ls-tree',
  '-r',
  '--name-only',
  '-z',
  revision,
  '--',
  'starters/'
)
  .split('\0')
  .filter((path) => /^starters\/[^/]+\/package\.json$/u.test(path));

const stale = manifests.filter((path) => {
  const manifest = JSON.parse(git('show', `${revision}:${path}`));
  return manifest.dependencies?.['@kirchdev/duxt'] !== `>=${version}`;
});

console.log(JSON.stringify(stale));
