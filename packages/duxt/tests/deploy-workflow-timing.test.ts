import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { parse } from 'yaml';

const { jobs, env } = parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../.github/workflows/duxt-build.yml', import.meta.url)
    ),
    'utf8'
  ),
  { merge: true }
) as {
  env: { NODE_OPTIONS: string };
  jobs: Record<string, { steps?: { id?: string; run?: string }[] }>;
};

const roots: string[] = [];
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);

/** A command of that name, ahead of the system's on the step's PATH. */
function standIn(root: string, name: string, script: string) {
  writeFileSync(join(root, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(root, name), 0o755);
}

it.each([
  ['true', '--max-old-space-size-percentage=70'],
  ['false', '--max-old-space-size=8192']
])('sets the assembly heap for DUXT_WWW=%s', (www, expected) => {
  const assemble = jobs.build!.steps!.find(({ id }) => id === 'assemble')!;
  const root = mkdtempSync(join(tmpdir(), 'duxt-assembly-'));
  roots.push(root);
  standIn(root, 'pnpm', 'echo "$NODE_OPTIONS"');
  const options = execFileSync('bash', ['-ec', assemble.run!], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${root}${delimiter}${process.env.PATH}`,
      GITHUB_OUTPUT: join(root, 'output'),
      RUNNER_TEMP: root,
      INVENTORY_STARTED: '0',
      DUXT_WWW: www,
      NODE_OPTIONS: env.NODE_OPTIONS
    }
  });
  expect(options.trim()).toBe(expected);
});

it('times the site checks on a clock that cannot be set back', () => {
  const validate = Object.values(jobs)
    .flatMap(({ steps = [] }) => steps)
    .find(({ id }) => id === 'validate')!;
  const root = mkdtempSync(join(tmpdir(), 'duxt-workflow-timing-'));
  roots.push(root);
  standIn(root, 'pnpm', 'sleep 0.2');
  // A wall clock that is set back all the time: each reading is earlier than
  // the one before it.
  standIn(
    root,
    'date',
    `awk '{ printf "%d\\n", 2000000000000 - $1 * 2000 }' /proc/uptime`
  );
  const output = join(root, 'output');
  writeFileSync(output, '');
  writeFileSync(join(root, 'step.sh'), validate.run!);
  execFileSync('bash', ['-e', join(root, 'step.sh')], {
    env: {
      ...process.env,
      PATH: `${root}${delimiter}${process.env.PATH}`,
      GITHUB_OUTPUT: output
    }
  });

  const timings = Object.fromEntries(
    readFileSync(output, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split('='))
  );
  expect(Object.keys(timings).sort()).toEqual([
    'links-ms',
    'routes-ms',
    'seo-ms'
  ]);
  for (const [check, ms] of Object.entries(timings)) {
    expect(ms, check).toMatch(/^\d+$/);
    expect(Number(ms), check).toBeGreaterThanOrEqual(150);
  }
});
