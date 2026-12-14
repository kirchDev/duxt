#!/usr/bin/env node

import { appendFileSync } from 'node:fs';

export interface Publication {
  sha: string;
  worker: string;
  trigger: string;
  /** Committer date of the built commit, which can differ from the event's SHA. */
  committedAt: string;
  publishedAt: string;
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
    `| Content warm-up | ${duration(publication.warmupMs) ?? 'unknown'} |`,
    '',
    '<sub>Time to publish is measured from the committer date of the published',
    'commit to the moment the upload to Cloudflare finished. The 10-minute target',
    'applies to automatic deploys and is reported as a warning.</sub>',
    ''
  ].join('\n');
}

if (process.env.DEPLOY_WORKER) {
  const publication: Publication = {
    sha: process.env.DEPLOY_SHA ?? '',
    worker: process.env.DEPLOY_WORKER,
    trigger: process.env.DEPLOY_TRIGGER ?? 'unknown',
    committedAt: process.env.DEPLOY_COMMITTED_AT ?? '',
    publishedAt: process.env.DEPLOY_PUBLISHED_AT ?? '',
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
