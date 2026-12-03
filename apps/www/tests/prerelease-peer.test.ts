import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { prereleasePeerRange } from '../../../scripts/prerelease-peer.ts';

const STABLE = '>=0.15.0 <1';

it("accepts this run's core when the push changed the core too", () => {
  expect(
    prereleasePeerRange(STABLE, {
      inRun: true,
      runVersion: '0.14.3-dev-main.102-abcdef0',
      published: '0.14.3-dev-main.101-1234567'
    })
  ).toBe(`${STABLE} || >=0.14.3-dev-main.102-abcdef0 <1`);
});

// The run publishes no core, so its own version would name one that never
// exists (#129, review round 2).
it('accepts the published dev-main core on a companion-only push', () => {
  expect(
    prereleasePeerRange(STABLE, {
      inRun: false,
      runVersion: '0.14.3-dev-main.102-abcdef0',
      published: '0.14.3-dev-main.101-1234567\n'
    })
  ).toBe(`${STABLE} || >=0.14.3-dev-main.101-1234567 <1`);
});

it('keeps the stable range when no core prerelease exists', () => {
  expect(
    prereleasePeerRange(STABLE, {
      inRun: false,
      runVersion: '0.14.3-dev-main.102-abcdef0',
      published: ''
    })
  ).toBe(STABLE);
});

it('runs from the prerelease pack with the planned packages and npm’s dev-main core', () => {
  const workflow = parse(
    readFileSync(
      new URL('../../../.github/workflows/release.yml', import.meta.url),
      'utf8'
    )
  ) as {
    jobs: Record<
      string,
      { steps: { name?: string; env?: Record<string, string>; run?: string }[] }
    >;
  };
  const step = workflow.jobs['pack-prerelease']!.steps.find((candidate) =>
    candidate.run?.includes('scripts/prerelease-peer.ts')
  );
  expect(step?.env?.PRERELEASE).toBe('${{ needs.plan.outputs.prerelease }}');
  expect(step?.run).toContain('npm view @kirchdev/duxt@dev-main version');
  expect(
    workflow.jobs['pack-release']!.steps.some((candidate) =>
      candidate.run?.includes('prerelease-peer')
    )
  ).toBe(false);
});
