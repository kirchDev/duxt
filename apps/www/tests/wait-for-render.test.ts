import { matchesGlob } from 'node:path';
import { expect, it } from 'vitest';
import {
  completedShards,
  downloadBatches,
  renderMatrix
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
