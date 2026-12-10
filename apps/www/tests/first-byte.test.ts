import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { PROBES, median, report, type Sample } from '../scripts/first-byte';

const sample = (
  route: string,
  round: number,
  seconds: number,
  status = PROBES.find((probe) => probe.route === route)!.status
): Sample => ({ route, round, seconds, status, bytes: 1 });

/** Three rounds of every probe, each at the same first byte. */
const rounds = (seconds: Record<string, [number, number, number]>) =>
  PROBES.flatMap((probe) =>
    (seconds[probe.route] ?? [0.1, 0.1, 0.1]).map((value, index) =>
      sample(probe.route, index + 1, value)
    )
  );

describe('median', () => {
  it('is the middle sample, or the mean of the middle two', () => {
    expect(median([7.1, 6.4, 6.5])).toBe(6.5);
    expect(median([0.2, 0.4, 0.8, 17])).toBeCloseTo(0.6);
  });

  it('has nothing to say about no samples', () => {
    expect(median([])).toBeUndefined();
  });
});

describe('the probes', () => {
  it('puts a target on the three routes that read Content, and on neither control', () => {
    expect(
      PROBES.filter((probe) => probe.target).map((probe) => probe.route)
    ).toEqual(['/does-not-exist-xyz', '/llms.txt', '/rss.xml']);
    expect(
      PROBES.filter((probe) => !probe.target).map((probe) => probe.route)
    ).toEqual(['/demo/echo', '/writing/pages']);
  });
});

describe('report', () => {
  it('confirms when every targeted median is under a second', () => {
    const result = report(
      rounds({
        '/does-not-exist-xyz': [0.6, 0.7, 0.5],
        '/llms.txt': [0.9, 0.4, 0.5],
        '/rss.xml': [0.4, 0.4, 0.4]
      })
    );

    expect(result.confirmed).toBe(true);
    expect(result.rows.map((row) => row.median)).toEqual([
      0.6, 0.5, 0.4, 0.1, 0.1
    ]);
  });

  it.each([1, 2, 4])(
    'does not confirm a diagnostic run of %i rounds',
    (count) => {
      const samples = PROBES.flatMap((probe) =>
        Array.from({ length: count }, (_, index) =>
          sample(probe.route, index + 1, 0.1)
        )
      );

      const result = report(samples);

      expect(result.confirmed).toBe(false);
      expect(result.rows.map((row) => row.median)).toEqual([
        0.1, 0.1, 0.1, 0.1, 0.1
      ]);
    }
  );

  it('does not confirm at the times the issue was filed with', () => {
    const result = report(
      rounds({
        '/does-not-exist-xyz': [6.4, 7.1, 6.5],
        '/llms.txt': [6.7, 7.9, 12.8],
        '/rss.xml': [4.9, 4.8, 17]
      })
    );

    expect(result.confirmed).toBe(false);
    expect(
      result.rows.filter((row) => row.met === false).map((row) => row.route)
    ).toEqual(['/does-not-exist-xyz', '/llms.txt', '/rss.xml']);
  });

  it('names a single slow sample without failing on it', () => {
    const result = report(rounds({ '/rss.xml': [0.9, 0.9, 17] }));

    expect(result.confirmed).toBe(true);
    expect(result.slow).toEqual([sample('/rss.xml', 3, 17)]);
  });

  it('gives the Worker control no target, however slow it is', () => {
    const result = report(rounds({ '/demo/echo': [2.2, 2.1, 2.3] }));
    const echo = result.rows.find((row) => row.route === '/demo/echo')!;

    expect(echo.met).toBeUndefined();
    expect(result.confirmed).toBe(true);
    expect(result.slow).toEqual([]);
  });

  it('does not confirm a route that answers with another status', () => {
    const result = report([
      ...rounds({}).filter((entry) => entry.route !== '/does-not-exist-xyz'),
      sample('/does-not-exist-xyz', 1, 0.1, 200),
      sample('/does-not-exist-xyz', 2, 0.1),
      sample('/does-not-exist-xyz', 3, 0.1)
    ]);

    expect(result.confirmed).toBe(false);
    expect(result.rows[0]).toMatchObject({
      route: '/does-not-exist-xyz',
      statuses: [200, 404, 404],
      expected: false
    });
  });

  it('does not confirm a route it has no sample of', () => {
    const result = report(
      rounds({}).filter((entry) => entry.route !== '/llms.txt')
    );

    expect(result.confirmed).toBe(false);
  });
});

it('prints the HTTP status with the timing for each probe round', async () => {
  let feedRequests = 0;
  await using server = createServer((request, response) => {
    if (request.url === '/does-not-exist-xyz') response.statusCode = 404;
    if (request.url === '/rss.xml' && ++feedRequests === 2)
      response.statusCode = 503;
    response.end('fixture');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No test port');

  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      fileURLToPath(new URL('../scripts/first-byte.ts', import.meta.url)),
      `http://127.0.0.1:${address.port}`
    ],
    { timeout: 4000 }
  );

  expect(stdout).toMatch(
    /`\/rss\.xml`[^\n]*\| 200 \/ \d+\.\d{2} \| 503 \/ \d+\.\d{2} \| 200 \/ \d+\.\d{2} \|/
  );
  expect(stdout).toMatch(/\| Round 1 \| Round 2 \| Round 3 \|/);
});
