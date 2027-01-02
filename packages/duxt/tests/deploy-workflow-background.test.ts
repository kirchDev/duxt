import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Step {
  id?: string;
  background?: boolean;
  wait?: string;
  [key: string]: unknown;
}

const { jobs } = parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../.github/workflows/duxt-build.yml', import.meta.url)
    ),
    'utf8'
  ),
  { merge: true }
) as { jobs: Record<string, { steps?: Step[] }> };

/** Files and results that require a transfer to have completed. */
const fetched: Record<string, string[]> = {
  'inventory:parsed-content': [
    'parsed-content.sqlite',
    'steps.parsed-content.'
  ],
  'inventory:timings': ['render-history.json', 'steps.timings.'],
  'render:pages': ['duxt-pages', 'steps.pages.'],
  'render:plan': ['inventory.tar.zst', 'RUNNER_TEMP/plan', 'steps.plan.'],
  'render:images': [
    'og-image',
    'steps.og.outputs.path',
    'steps.images.',
    'duxt prerender render'
  ],
  ...assembly('build'),
  ...assembly('overlap')
};

function assembly(job: string) {
  const transfers = {
    pages: ['duxt-pages', 'steps.pages.'],
    plan: ['inventory.tar.zst', 'RUNNER_TEMP/plan', 'steps.plan.'],
    archives: ['RUNNER_TEMP/archives', 'steps.archives.'],
    images: ['og-image', 'steps.og.outputs.path', 'steps.images.'],
    assemble: [
      'steps.assemble.',
      'Validate the site assets',
      'Collect the shard OG caches for assembly',
      'Pack the build'
    ],
    validate: [
      'stage-page-cache.ts',
      'steps.validate.',
      'Attach the www OG witness'
    ],
    // Report the new generation only after its upload has settled.
    'save-pages': [
      'steps.save-pages.',
      'PAGE_CACHE_SEED',
      'RUNNER_TEMP/duxt-pages'
    ]
  };
  return Object.fromEntries(
    Object.entries(transfers).map(([id, marks]) => [`${job}:${id}`, marks])
  );
}

/**
 * A site builds with this workflow as the layer ships it, and a step that
 * fetches beside the others leaves nothing behind when it is read too early:
 * the reader finds a directory that is still filling, and the build carries on.
 */
describe('the background steps of the build workflow', () => {
  const fetches = Object.entries(jobs).flatMap(([job, { steps = [] }]) =>
    steps.flatMap((step, started) =>
      step.background ? [{ job, steps, step, started }] : []
    )
  );

  it('are waited for, once each, before the job reads what they fetch', () => {
    expect(fetches.map(({ job, step }) => `${job}:${step.id}`)).toEqual(
      Object.keys(fetched)
    );
    for (const { job, steps, step, started } of fetches) {
      const name = `${job}:${step.id}`;
      const waits = steps.flatMap((other, index) =>
        other.wait === step.id ? [index] : []
      );
      expect(waits, name).toHaveLength(1);
      expect(waits[0], name).toBeGreaterThan(started);
      const reads = (other: Step) =>
        fetched[name]!.some((mark) => JSON.stringify(other).includes(mark));
      expect(steps.slice(waits[0]).some(reads), name).toBe(true);
      expect(
        steps.slice(started + 1, waits[0]).filter(reads),
        `${name} is read before its wait`
      ).toEqual([]);
    }
  });

  it('are the only steps a wait names', () => {
    for (const [job, { steps = [] }] of Object.entries(jobs))
      for (const [index, step] of steps.entries()) {
        if (step.wait === undefined) continue;
        const started = steps.findIndex((other) => other.id === step.wait);
        expect(steps[started]?.background, `${job}:${step.wait}`).toBe(true);
        expect(started, `${job}:${step.wait}`).toBeLessThan(index);
      }
  });
});
