import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { prepareAssembly } from '../scripts/prepare-assembly';
import {
  completedShards,
  downloadBatches,
  pollSchedule,
  renderMatrix,
  waitForRender
} from '../scripts/wait-for-render';

const job = (part: number) => ({
  name: `Build www / Render shard ${part}`,
  run_id: 123,
  run_attempt: 2,
  status: 'completed',
  conclusion: 'success'
});

it('waits for exactly the planned jobs of the current attempt to finish', () => {
  const unrelated = { ...job(2), name: 'Another site / Render shard 2' };
  const last = { ...job(2), status: 'in_progress', conclusion: null };
  expect(completedShards([job(1), unrelated], [1, 2], 123, 2)).toEqual([1]);
  expect(completedShards([job(1), last], [1, 2], 123, 2)).toEqual([1]);
  expect(completedShards([job(2), job(1)], [1, 2], 123, 2)).toEqual([1, 2]);
});

it.each(['failure', 'cancelled', 'skipped', 'timed_out'])(
  'refuses a completed job that reports %s',
  (conclusion) => {
    expect(() =>
      completedShards([{ ...job(1), conclusion }], [1], 123, 2)
    ).toThrow(conclusion);
  }
);

it('refuses another run, another attempt, unexpected parts and duplicates', () => {
  for (const jobs of [
    [{ ...job(1), run_id: 124 }],
    [{ ...job(1), run_attempt: 1 }],
    [job(2)],
    [job(1), job(1)]
  ])
    expect(() => completedShards(jobs, [1], 123, 2)).toThrow(
      'Unexpected render job'
    );
});

it('derives two disjoint download patterns only from validated part numbers', () => {
  const parts = renderMatrix('[1,2,3,4,5,6]');
  expect(downloadBatches([3, 5], parts)).toBeUndefined();
  expect(downloadBatches([1, 3, 6], parts)).toEqual({
    first: '@(1|3|6)',
    rest: '!(1|3|6)'
  });
  expect(downloadBatches(parts, parts)).toEqual({ first: '', rest: '*' });
  expect(downloadBatches([1], [1])).toEqual({ first: '', rest: '*' });
  for (const invalid of [
    'null',
    '[]',
    '[0]',
    '[1,1]',
    '[1,3]',
    '["1"]',
    '["*"]'
  ])
    expect(() => renderMatrix(invalid)).toThrow('render matrix');
});

it('matches each shard exactly once across single and double digit numbers', () => {
  const parts = Array.from({ length: 12 }, (_, i) => i + 1);
  const done = [1, 3, 5, 6, 9, 12];
  const { first, rest } = downloadBatches(done, parts)!;
  for (const part of parts) {
    const name = `duxt-shard-42-1-${part}`;
    expect(matchesGlob(name, 'duxt-shard-42-1-' + first)).toBe(
      done.includes(part)
    );
    expect(matchesGlob(name, 'duxt-shard-42-1-' + rest)).toBe(
      !done.includes(part)
    );
  }
});

it('backs off after progress stops, even for the final shard', () => {
  const schedule = pollSchedule();
  const first = schedule(1);
  let queries = 1;
  for (let ms = first; ms < 3600_000; ms += schedule(1)) queries++;
  expect(first).toBeLessThanOrEqual(5000);
  expect(queries).toBeLessThan(400);
  const resumed = pollSchedule();
  resumed(2);
  resumed(2);
  expect(resumed(1)).toBe(first);
});

it('hands a slow matrix back without accepting a late result', async () => {
  let now = 0;
  let calls = 0;
  const result = await waitForRender({
    parts: [1, 2],
    run: 123,
    attempt: 2,
    first: false,
    list: () => {
      calls++;
      if (calls === 2) {
        now += 60_000;
        return [job(1), job(2)];
      }
      return [job(1)];
    },
    remaining: () => 30_000 - now,
    sleep: async (ms) => {
      now += ms;
    }
  });
  expect(calls).toBe(2);
  expect(result).toBeUndefined();
});

it('retries temporary API errors but hands off on a sustained outage', async () => {
  let now = 0;
  let attempts = 0;
  const settings = {
    parts: [1, 2],
    run: 123,
    attempt: 2,
    first: true,
    remaining: () => 600_000 - now,
    sleep: async (ms: number) => {
      now += ms;
    }
  };
  const batch = await waitForRender({
    ...settings,
    list() {
      if (++attempts < 3) throw new Error('API unavailable');
      return [job(1)];
    }
  });
  expect(batch).toEqual({ first: '@(1)', rest: '!(1)' });
  expect(now).toBeGreaterThanOrEqual(15_000);
  attempts = 0;
  now = 0;
  const unavailable = await waitForRender({
    ...settings,
    list() {
      attempts++;
      throw new Error('API unavailable');
    }
  });
  expect(unavailable).toBeUndefined();
  expect(attempts).toBe(6);
  expect(now).toBe(155_000);
  await expect(
    waitForRender({
      ...settings,
      remaining: () => 30_000,
      list: () => [{ ...job(1), conclusion: 'failure' }]
    })
  ).rejects.toThrow('failure');
});

it('stops only speculative work when the matrix takes over', async () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-prepare-'));
  const deploy = (code: string) =>
    prepareAssembly(root, process.execPath, ['-e', code]);
  const marker = join(root, 'duxt-defer-assembly');
  try {
    await expect(deploy('process.exit(1)')).rejects.toThrow('stopped');
    await expect(deploy('process.exit(0)')).rejects.toThrow('stopped');
    writeFileSync(marker, '');
    await deploy('setTimeout(()=>process.exit(1),5000)');
    mkdirSync(join(root, 'shards'));
    await expect(deploy('process.exit(0)')).rejects.toThrow('stopped');
    rmSync(marker);
    await deploy('process.exit(0)');
    await expect(deploy('process.exit(1)')).rejects.toThrow('stopped');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('reaps a preparation that ignores termination before returning the matrix', async () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-unresponsive-'));
  try {
    await prepareAssembly(root, process.execPath, [
      '-e',
      `
      process.on('SIGTERM', () => {});
      require('node:fs').writeFileSync(process.argv[1], '');
      setTimeout(() => process.exit(1), 3000);
    `,
      join(root, 'duxt-defer-assembly')
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('does not turn a cancellation during handback into success', () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-cancel-'));
  try {
    const wrapper = fileURLToPath(
      new URL('../scripts/prepare-assembly.ts', import.meta.url)
    );
    const result = spawnSync(
      process.execPath,
      [
        wrapper,
        process.execPath,
        '-e',
        `
      process.once('SIGTERM', () => {
        process.kill(process.ppid, 'SIGINT');
        setTimeout(() => process.kill(process.pid, 'SIGTERM'), 150);
      });
      require('node:fs').writeFileSync(process.argv[1], '');
      setTimeout(() => process.exit(1), 3000);
    `,
        join(root, 'duxt-defer-assembly')
      ],
      {
        env: { ...process.env, RUNNER_TEMP: root },
        encoding: 'utf8',
        timeout: 4500
      }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Worker assembly stopped');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
