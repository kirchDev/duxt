#!/usr/bin/env node

import { appendFileSync, readFileSync } from 'node:fs';
import {
  durationMs,
  parsePrerenderLog,
  stripBuildLogAnsi
} from './prerender-bench.ts';

export interface Publication {
  sha: string;
  worker: string;
  trigger: string;
  /** Committer date of the built commit, which can differ from the event's SHA. */
  committedAt: string;
  publishedAt: string;
  buildStartedAt?: number;
  renderingAt?: number;
  buildMs?: number;
  routesMs?: number;
  seoMs?: number;
  packMs?: number;
  packedAt?: number;
  shippedAt?: number;
  publishStartedAt?: number;
  downloadStartedAt?: number;
  unpackStartedAt?: number;
  unpackMs?: number;
  publishMs?: number;
  warmupMs?: number;
}

const targetMs = 600_000;

function elapsedMs(from: string, to: string): number | undefined {
  const ms = Date.parse(to) - Date.parse(from);
  return ms >= 0 ? ms : undefined;
}

function duration(ms: number | undefined): string | undefined {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return undefined;
  const total = Math.floor(ms / 1000);
  const seconds = total % 60;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);

  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function elapsed(fromIso: string, toIso: string): string | undefined {
  return duration(elapsedMs(fromIso, toIso));
}

function target(publication: Publication): string {
  if (!['push', 'release'].includes(publication.trigger))
    return 'Outside target';
  const wait = elapsedMs(publication.committedAt, publication.publishedAt);
  if (wait === undefined) return 'Unknown';
  return wait <= targetMs ? 'Met' : 'Missed';
}

export function deploymentSummary(publication: Publication): string {
  const wait = elapsed(publication.committedAt, publication.publishedAt);
  const difference = (later?: number, earlier?: number) =>
    duration((later ?? NaN) - (earlier ?? NaN)) ?? 'unknown';

  return [
    '## 🚀 www deployed',
    '',
    '| Property | Value |',
    '|----------|-------|',
    `| Commit | \`${publication.sha.slice(0, 7)}\` |`,
    `| Worker | \`${publication.worker}\` |`,
    `| Trigger | \`${publication.trigger}\` |`,
    `| Time to publish | ${wait ?? 'unknown'} |`,
    `| Time to publish target | ${target(publication)} |`,
    `| Trigger and build queue | ${difference(publication.buildStartedAt, Date.parse(publication.committedAt))} |`,
    `| Build setup and cache restore | ${difference(publication.renderingAt, publication.buildStartedAt)} |`,
    `| Workers build | ${duration(publication.buildMs) ?? 'unknown'} |`,
    `| Route validation | ${duration(publication.routesMs) ?? 'unknown'} |`,
    `| Static SEO validation | ${duration(publication.seoMs) ?? 'unknown'} |`,
    `| Pack artifact | ${duration(publication.packMs) ?? 'unknown'} |`,
    `| Upload artifact | ${difference(publication.shippedAt, publication.packedAt)} |`,
    `| Build finalization and publication queue | ${difference(publication.publishStartedAt, publication.shippedAt)} |`,
    `| Publication setup | ${difference(publication.downloadStartedAt, publication.publishStartedAt)} |`,
    `| Download artifact | ${difference(publication.unpackStartedAt, publication.downloadStartedAt)} |`,
    `| Unpack artifact | ${duration(publication.unpackMs) ?? 'unknown'} |`,
    `| Cloudflare upload | ${duration(publication.publishMs) ?? 'unknown'} |`,
    `| Content warm-up | ${duration(publication.warmupMs) ?? 'unknown'} |`,
    '',
    '<sub>Time to publish is measured from the committer date of the published',
    'commit to the moment the upload to Cloudflare finished. The 10-minute target',
    'applies to automatic deploys and is reported as a warning.</sub>',
    ''
  ].join('\n');
}

export function buildSummary(log: string): string {
  const plain = stripBuildLogAnsi(log);
  const prerender = parsePrerenderLog(plain);
  const bundle = (name: string) =>
    durationMs(
      new RegExp(`${name} \\(vite\\) built in (.+?)(?: · |$)`, 'm').exec(
        plain
      )?.[1] ?? ''
    );
  const sources = plain.match(/Remote Content source preparation: (\d+)ms/);
  const content = plain.match(
    /Processed \d+ collections and \d+ files in ([\d.]+)ms \((\d+) cached, (\d+) parsed\)/
  );
  const format = (ms: number) =>
    Number.isFinite(ms) && ms >= 0 ? `${Math.round(ms)} ms` : 'unknown';
  const phases = [
    ['Remote Content source preparation', Number(sources?.[1])],
    [
      'Remaining Content processing',
      Number(content?.[1]) - Number(sources?.[1])
    ],
    ['Vite client bundle', bundle('Client')],
    ['Vite server bundle', bundle('Server')],
    ['Prerender wall time', prerender.prerenderMs ?? NaN],
    [
      'Staged Worker transforms',
      Number(
        plain.match(/Staged Worker transforms: \d+ modules in (\d+)ms/)?.[1]
      )
    ],
    [
      'Final Worker compilation',
      Number(plain.match(/Final Worker compilation: (\d+)ms/)?.[1])
    ]
  ] as const;
  const routes = new Map<string, { count: number; ms: number }>();
  for (const { route, ms } of prerender.rendered) {
    const segments = route.split('/').filter(Boolean);
    const locale = /^[a-z]{2}-[A-Z]{2}$/.test(segments[0] ?? '')
      ? segments.shift()
      : 'default';
    const site = segments[0] === 'demo' ? segments.shift() : undefined;
    const edition = /^(?:main|v?\d+\.\d+(?:\.(?:\d+|x))?)$/.test(
      segments[0] ?? ''
    )
      ? segments[0]
      : 'default';
    const key = `${locale} | ${site ? `${site}/` : ''}${edition}`;
    const group = routes.get(key) ?? { count: 0, ms: 0 };
    group.count++;
    group.ms += ms;
    routes.set(key, group);
  }
  return [
    '## Workers build phases',
    '',
    '| Phase | Duration |',
    '| --- | ---: |',
    ...phases.map(([phase, ms]) => `| ${phase} | ${format(ms)} |`),
    '',
    ...(content
      ? [`Content files reused: ${content[2]}. Parsed: ${content[3]}.`, '']
      : []),
    'Prerender request times are summed. Concurrent requests overlap in wall time.',
    '',
    '| Locale | Edition | Routes | Request time |',
    '| --- | --- | ---: | ---: |',
    ...[...routes]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, { count, ms }]) => `| ${key} | ${count} | ${format(ms)} |`),
    ''
  ].join('\n');
}

if (import.meta.main && process.argv[2] === '--build-log') {
  process.stdout.write(buildSummary(readFileSync(process.argv[3]!, 'utf8')));
} else if (process.env.DEPLOY_WORKER) {
  const publication: Publication = {
    sha: process.env.DEPLOY_SHA ?? '',
    worker: process.env.DEPLOY_WORKER,
    trigger: process.env.DEPLOY_TRIGGER ?? 'unknown',
    committedAt: process.env.DEPLOY_COMMITTED_AT ?? '',
    publishedAt: process.env.DEPLOY_PUBLISHED_AT ?? '',
    buildStartedAt: Number.parseInt(
      process.env.DEPLOY_BUILD_STARTED_AT ?? '',
      10
    ),
    renderingAt: Number.parseInt(process.env.DEPLOY_RENDERING_AT ?? '', 10),
    buildMs: Number.parseInt(process.env.DEPLOY_BUILD_MS ?? '', 10),
    routesMs: Number.parseInt(process.env.DEPLOY_ROUTES_MS ?? '', 10),
    seoMs: Number.parseInt(process.env.DEPLOY_SEO_MS ?? '', 10),
    packMs: Number.parseInt(process.env.DEPLOY_PACK_MS ?? '', 10),
    packedAt: Number.parseInt(process.env.DEPLOY_PACKED_AT ?? '', 10),
    shippedAt: Number.parseInt(process.env.DEPLOY_SHIPPED_AT ?? '', 10),
    publishStartedAt: Number.parseInt(
      process.env.DEPLOY_PUBLISH_STARTED_AT ?? '',
      10
    ),
    downloadStartedAt: Number.parseInt(
      process.env.DEPLOY_DOWNLOAD_STARTED_AT ?? '',
      10
    ),
    unpackStartedAt: Number.parseInt(
      process.env.DEPLOY_UNPACK_STARTED_AT ?? '',
      10
    ),
    unpackMs: Number.parseInt(process.env.DEPLOY_UNPACK_MS ?? '', 10),
    publishMs: Number.parseInt(process.env.DEPLOY_PUBLISH_MS ?? '', 10),
    warmupMs: Number.parseInt(process.env.DEPLOY_WARMUP_MS ?? '', 10)
  };
  const summary = deploymentSummary(publication);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    if (target(publication) === 'Missed') {
      console.log('::warning::Time to publish exceeded the 10-minute target');
    }
  } else process.stdout.write(summary);
}
