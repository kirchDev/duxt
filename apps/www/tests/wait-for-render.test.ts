import { expect, it } from 'vitest';
import { pendingShards } from '../scripts/wait-for-render';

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
  expect(pendingShards([job(1), unrelated], [1, 2], 123, 2)).toBe(1);
  expect(pendingShards([job(1), last], [1, 2], 123, 2)).toBe(1);
  expect(pendingShards([job(2), job(1)], [1, 2], 123, 2)).toBe(0);
});

it.each(['failure', 'cancelled', 'skipped', 'timed_out'])(
  'refuses a completed job that reports %s',
  (conclusion) => {
    expect(() =>
      pendingShards([{ ...job(1), conclusion }], [1], 123, 2)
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
    expect(() => pendingShards(jobs, [1], 123, 2)).toThrow(
      'Unexpected render job'
    );
});
