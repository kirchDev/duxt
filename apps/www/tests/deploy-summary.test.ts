import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildSummary,
  deploymentSummary,
  elapsed
} from '../scripts/deploy-summary';
import { deferredPreparationMs } from '../scripts/split-deploy-report';

it('counts the discarded runner only when it has finished preparation', () => {
  const job = {
    name: 'Build www / Prepare and assemble www',
    started_at: '2027-01-02T02:33:01Z',
    completed_at: '2027-01-02T02:33:16Z',
    conclusion: 'success'
  };
  const sibling = { ...job, name: 'Build www / Render shard 1' };
  expect(deferredPreparationMs([job, sibling])).toBe(15_000);
  expect(deferredPreparationMs([{ ...job, conclusion: null }])).toBe(0);
  expect(deferredPreparationMs([{ ...job, conclusion: 'skipped' }])).toBe(0);
  expect(deferredPreparationMs([sibling])).toBe(0);
});

describe('elapsed', () => {
  it('reports a sub-minute wait in seconds', () => {
    expect(elapsed('2026-09-11T10:00:00Z', '2026-09-11T10:00:45Z')).toBe('45s');
  });

  it('reports minutes and seconds once it passes a minute', () => {
    // 4 minutes 12 seconds — a fast deploy of this site.
    expect(elapsed('2026-09-11T10:00:00Z', '2026-09-11T10:04:12Z')).toBe(
      '4m 12s'
    );
  });

  it('reports hours once it passes one', () => {
    // 1 hour 3 minutes 7 seconds — what a queue behind several pushes used to
    // look like, and the number this row exists to make visible.
    expect(elapsed('2026-09-11T10:00:00Z', '2026-09-11T11:03:07Z')).toBe(
      '1h 3m 7s'
    );
  });

  it('measures nothing it cannot measure', () => {
    // An amended commit date or a skewed clock puts the source AFTER the
    // publication. Reporting a negative age would read as a measurement; it
    // is the absence of one.
    expect(
      elapsed('2026-09-11T11:00:00Z', '2026-09-11T10:00:00Z')
    ).toBeUndefined();
    expect(elapsed('', '2026-09-11T10:00:00Z')).toBeUndefined();
    expect(elapsed('not a date', '2026-09-11T10:00:00Z')).toBeUndefined();
  });
});

describe('deploymentSummary', () => {
  const publication = {
    sha: '0123456789abcdef0123456789abcdef01234567',
    worker: 'duxt-www',
    trigger: 'push',
    committedAt: '2026-09-11T10:00:00Z',
    publishedAt: '2026-09-11T10:04:12Z'
  };

  it('carries the freshness of what it just published', () => {
    const summary = deploymentSummary(publication);

    expect(summary).toContain('| Time to publish | 4m 12s |');
    expect(summary).toContain('| Commit | `0123456` |');
    expect(summary).toContain('| Worker | `duxt-www` |');
    expect(summary).toContain('| Trigger | `push` |');
  });

  it('reports the transfer and upload phases with the publication time', () => {
    const summary = deploymentSummary({
      ...publication,
      buildMs: 125_500,
      routesMs: 13_456,
      seoMs: 15_950,
      packMs: 6_100,
      unpackMs: 4_000,
      publishMs: 65_125
    });

    expect(summary).toContain('| Workers build | 2m 5s |');
    expect(summary).toContain('| Route validation | 13s |');
    expect(summary).toContain('| Static SEO validation | 15s |');
    expect(summary).toContain('| Pack artifact | 6s |');
    expect(summary).toContain('| Unpack artifact | 4s |');
    expect(summary).toContain('| Cloudflare upload | 1m 5s |');
  });

  it('uses publication time and warns when an automatic deploy misses ten minutes', () => {
    const root = mkdtempSync(join(tmpdir(), 'deploy-summary-'));
    try {
      const path = join(root, 'summary.md');
      const result = spawnSync(
        process.execPath,
        [
          fileURLToPath(
            new URL('../scripts/deploy-summary.ts', import.meta.url)
          )
        ],
        {
          encoding: 'utf8',
          env: {
            GITHUB_STEP_SUMMARY: path,
            DEPLOY_SHA: publication.sha,
            DEPLOY_WORKER: publication.worker,
            DEPLOY_TRIGGER: publication.trigger,
            DEPLOY_COMMITTED_AT: publication.committedAt,
            DEPLOY_PUBLISHED_AT: '2026-09-11T10:10:01Z',
            DEPLOY_WARMUP_MS: '150000'
          }
        }
      );
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('::warning::');
      const summary = readFileSync(path, 'utf8');
      expect(summary).toContain('| Time to publish | 10m 1s |');
      expect(summary).toContain('| Time to publish target | Missed |');
      expect(summary).toContain('| Content warm-up | 2m 30s |');
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });

  it('still reports a deploy whose freshness cannot be measured', () => {
    // Reported, not gated: there is no threshold here and nothing about this
    // row can fail a deploy that has already reached Cloudflare.
    const summary = deploymentSummary({ ...publication, committedAt: '' });

    expect(summary).toContain('| Time to publish | unknown |');
    expect(summary).toContain('| Worker | `duxt-www` |');
  });
});

it('distinguishes build wall time from summed locale and edition request times', () => {
  const summary = buildSummary(`
[@nuxt/content] ✔ Processed 2 collections and 9 files in 3200ms (7 cached, 2 parsed)
Remote Content source preparation: 1200ms
◆ Client (vite) built in 8.91s · 12.15 MB (4.24 MB gzip)
  Server (vite) built in 950ms · 4.59 MB
  Prerendered 3 routes in 900ms
  /de-DE/0.15.x/discovery/ai                 700ms
  /de-DE/0.15.x/discovery/ai/_payload.json   400ms
  /en-US/main/getting-started                1.80s
`);
  expect(summary).toContain('| Remote Content source preparation | 1200 ms |');
  expect(summary).toContain('| Remaining Content processing | 2000 ms |');
  expect(summary).toContain('| Prerender wall time | 900 ms |');
  expect(summary).toContain('| de-DE | 0.15.x | 2 | 1100 ms |');
  expect(summary).toContain('| en-US | main | 1 | 1800 ms |');
  expect(summary).toContain('| Vite client bundle | 8910 ms |');
  expect(summary).toContain('| Vite server bundle | 950 ms |');
});
