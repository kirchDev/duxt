import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Job } from './workflow-run';

const read = (path: string) =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const { adapter } = (
  parse(read('.github/workflows/adapters.yml')) as { jobs: Record<string, Job> }
).jobs;
const report = adapter!.steps.find((step) => step.name === 'Run duxt report')!;

it('reports on the sources the build read', () => {
  const { scripts } = JSON.parse(read('apps/www/package.json')) as {
    scripts: { build: string };
  };
  const sources = Object.fromEntries(
    [...scripts.build.matchAll(/\b(DUXT_DOCS_\w+)=(\S+)/g)].map(
      ([, name, value]) => [name, value]
    )
  );

  expect(Object.keys(sources)).not.toHaveLength(0);
  expect(report.env).toMatchObject(sources);
});

it.each([
  ['a clean report', '# duxt report', 0, 0],
  ['errors in the report', '# duxt report', 1, 1],
  [
    'notes of other pages',
    '- Report notes are stale; build or pack the site again.',
    0,
    1
  ]
])('answers %s', (_name, output, exit, status) => {
  const bin = mkdtempSync(join(tmpdir(), 'duxt-adapters-'));
  try {
    const pnpm = join(bin, 'pnpm');
    writeFileSync(pnpm, `#!/bin/sh\necho '${output}'\nexit ${exit}\n`);
    chmodSync(pnpm, 0o755);
    const run = spawnSync('bash', ['-e', '-c', report.run!], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        RUNNER_TEMP: bin
      },
      encoding: 'utf8'
    });
    expect(run.status).toBe(status);
    expect(run.stdout).toContain(output);
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
});
