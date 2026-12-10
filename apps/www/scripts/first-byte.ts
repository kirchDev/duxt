#!/usr/bin/env node

/**
 * The first byte of what the Worker answers itself, beside a route that reads
 * no Content and a static file: `node apps/www/scripts/first-byte.ts <origin>`.
 *
 * Reported, not gated: a production timing depends on the network it is taken
 * over, so this always exits 0 and no check runs it. Each sample opens its own
 * connection, as a reader arriving cold does, and the rounds are interleaved so
 * that a slow minute shows in every row rather than in one.
 */
import { request as http } from 'node:http';
import { request as https } from 'node:https';

/** The median first byte a targeted route has to stay under, in seconds. */
export const TARGET_SECONDS = 1;
const CONFIRMATION_ROUNDS = 3;

export interface Probe {
  route: string;
  /** The status the route has to answer with for its timing to mean anything. */
  status: number;
  /** Whether the route reads Content, and so has to meet `TARGET_SECONDS`. */
  target: boolean;
  what: string;
}

export const PROBES: readonly Probe[] = [
  {
    route: '/does-not-exist-xyz',
    status: 404,
    target: true,
    what: 'a page that does not exist'
  },
  { route: '/llms.txt', status: 200, target: true, what: 'the index' },
  { route: '/rss.xml', status: 200, target: true, what: 'the feed' },
  {
    route: '/demo/echo',
    status: 200,
    target: false,
    what: 'Worker control, reads no Content'
  },
  {
    route: '/writing/pages',
    status: 200,
    target: false,
    what: 'static control, never reaches the Worker'
  }
];

export interface Sample {
  route: string;
  round: number;
  seconds: number;
  status: number;
  bytes: number;
}

export function median(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;

  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export interface Row {
  route: string;
  statuses: number[];
  seconds: number[];
  bytes: number[];
  median: number | undefined;
  /** Did every sample answer with the probe's status? */
  expected: boolean;
  /** Is the median under the target? `undefined` for a control. */
  met: boolean | undefined;
}

/**
 * Confirmation uses three rounds with the expected statuses and every
 * targeted median under the target. An individual slow sample is reported.
 */
export function report(samples: readonly Sample[]): {
  rows: Row[];
  slow: Sample[];
  confirmed: boolean;
} {
  const rows = PROBES.map((probe): Row => {
    const own = samples
      .filter((sample) => sample.route === probe.route)
      .toSorted((a, b) => a.round - b.round);
    const middle = median(own.map((sample) => sample.seconds));

    return {
      route: probe.route,
      statuses: own.map((sample) => sample.status),
      seconds: own.map((sample) => sample.seconds),
      bytes: own.map((sample) => sample.bytes),
      median: middle,
      expected:
        own.length > 0 && own.every((sample) => sample.status === probe.status),
      met: probe.target
        ? middle !== undefined && middle < TARGET_SECONDS
        : undefined
    };
  });
  const targeted = new Set(
    PROBES.filter((probe) => probe.target).map((probe) => probe.route)
  );

  return {
    rows,
    slow: samples.filter(
      (sample) => targeted.has(sample.route) && sample.seconds >= TARGET_SECONDS
    ),
    confirmed: rows.every(
      (row) =>
        row.seconds.length === CONFIRMATION_ROUNDS &&
        row.expected &&
        row.met !== false
    )
  };
}

function firstByte(
  origin: string,
  route: string
): Promise<Omit<Sample, 'route' | 'round'>> {
  const url = new URL(route, origin);
  const send = url.protocol === 'http:' ? http : https;

  return new Promise((resolve, reject) => {
    const started = performance.now();
    send(
      url,
      { agent: false, headers: { accept: '*/*' }, timeout: 120_000 },
      (response) => {
        const seconds = (performance.now() - started) / 1000;
        let bytes = 0;
        response.on('data', (chunk: Buffer) => (bytes += chunk.length));
        response.on('end', () =>
          resolve({ seconds, status: response.statusCode ?? 0, bytes })
        );
        response.on('error', reject);
      }
    )
      .on('timeout', function (this: { destroy(error: Error): void }) {
        this.destroy(new Error(`no first byte from ${route} in 120 s`));
      })
      .on('error', reject)
      .end();
  });
}

const fixed = (seconds: number | undefined) =>
  seconds === undefined ? '—' : seconds.toFixed(2);

async function main() {
  const origin = process.argv[2];
  const rounds = Number(process.argv[3] ?? CONFIRMATION_ROUNDS);
  if (!origin || !Number.isInteger(rounds) || rounds < 1) {
    console.error('usage: first-byte.ts <origin> [rounds]');
    process.exit(2);
  }

  const samples: Sample[] = [];
  for (let round = 1; round <= rounds; round++) {
    for (const probe of PROBES) {
      samples.push({
        route: probe.route,
        round,
        ...(await firstByte(origin, probe.route))
      });
    }
  }

  const { rows, slow, confirmed } = report(samples);
  const columns = Array.from(
    { length: rounds },
    (_, index) => `Round ${index + 1}`
  );

  console.log(
    `First byte from ${origin} at ${new Date().toISOString()} (round: HTTP status / seconds)`
  );
  console.log('');
  console.log(
    `| Request | Expected status | Bytes | ${columns.join(' | ')} | Median | Under ${TARGET_SECONDS} s |`
  );
  console.log(
    `| :-- | --: | --: | ${columns.map(() => '--:').join(' | ')} | --: | :-- |`
  );
  for (const row of rows) {
    const probe = PROBES.find((entry) => entry.route === row.route)!;
    const measurements = row.seconds.map(
      (seconds, index) => `${row.statuses[index]} / ${fixed(seconds)}`
    );
    console.log(
      `| \`${row.route}\` (${probe.what}) | ${probe.status} | ${[...new Set(row.bytes)].join(', ')} | ${measurements.join(' | ')} | ${fixed(row.median)} | ${row.met === undefined ? 'no target' : row.met ? 'yes' : 'no'} |`
    );
  }
  console.log('');
  for (const sample of slow) {
    console.log(
      `Slow sample: ${sample.route} took ${fixed(sample.seconds)} s in round ${sample.round}.`
    );
  }
  if (rounds !== CONFIRMATION_ROUNDS) {
    console.log(`Confirmation requires ${CONFIRMATION_ROUNDS} rounds.`);
  } else {
    console.log(
      confirmed
        ? `Confirmed: every targeted median is under ${TARGET_SECONDS} s.`
        : `Not confirmed: a targeted median is at or over ${TARGET_SECONDS} s, or a route answered with another status.`
    );
  }
}

if (import.meta.main) await main();
