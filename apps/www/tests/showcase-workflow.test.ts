import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = {
  id?: string;
  background?: boolean;
  wait?: string;
  name?: string;
  uses?: string;
  run?: string;
  with?: Record<string, string>;
  env?: Record<string, string>;
};

const workflow = parse(
  readFileSync(
    new URL('../../../.github/workflows/showcase.yml', import.meta.url),
    'utf8'
  )
) as { jobs: Record<string, { if?: string; steps: Step[] }> };

it.each([
  { job: 'publish', artifact: 'showcase-plan', directory: 'showcase-plan' },
  { job: 'publish-capture', artifact: 'capture', directory: 'showcase-capture' }
])(
  '$job reads its artifact outside the checkout',
  ({ job, artifact, directory }) => {
    const steps = workflow.jobs[job]!.steps;
    const downloads = steps.filter((step) =>
      step.uses?.startsWith('actions/download-artifact@')
    );
    expect(downloads).toHaveLength(1);
    const [download] = downloads;
    expect(download?.with).toMatchObject({
      name: artifact,
      path: '${{ runner.temp }}/' + directory
    });
    const consumer = steps.find((step) =>
      step.run?.startsWith(`node apps/www/showcase/automation.ts ${job}`)
    );
    expect(consumer?.run).toBe(
      `node apps/www/showcase/automation.ts ${job} "$ARTIFACT_DIR"`
    );
    expect(consumer?.env?.ARTIFACT_DIR).toBe(
      '${{ steps.' + download?.id + '.outputs.download-path }}'
    );
  }
);

it('passes the approved website to browser capture without extracting an artifact', () => {
  const capture = workflow.jobs.capture!;
  expect(capture.steps).not.toContainEqual(
    expect.objectContaining({
      uses: expect.stringMatching(/^actions\/download-artifact@/)
    })
  );
  expect(capture.if).toBe("needs.prepare-capture.outputs.website != ''");
  expect(capture.steps).toContainEqual({
    run: 'node apps/www/showcase/automation.ts capture "$CAPTURE_WEBSITE"',
    env: { CAPTURE_WEBSITE: '${{ needs.prepare-capture.outputs.website }}' }
  });
});

it('installs ffmpeg before publish-capture converts the screenshot', () => {
  const steps = workflow.jobs['publish-capture']!.steps;
  const install = steps.findIndex((step) =>
    /apt-get install\b.*\bffmpeg\b/.test(step.run ?? '')
  );
  const convert = steps.findIndex((step) =>
    step.run?.startsWith('node apps/www/showcase/automation.ts publish-capture')
  );
  expect(install).toBeGreaterThan(-1);
  expect(install).toBeLessThan(convert);
  expect(steps[install]?.background).toBe(true);
  const wait = steps.findIndex((step) => step.wait === steps[install]?.id);
  expect(wait).toBeGreaterThan(install);
  expect(wait).toBeLessThan(convert);
});

it('installs only the automation workspace in every Showcase job', () => {
  for (const { steps } of Object.values(workflow.jobs)) {
    const install = steps.filter((step) =>
      step.run?.includes('install --frozen-lockfile')
    );
    expect(install.map((step) => step.run)).toEqual([
      'pnpm --filter duxt-showcase-automation --fail-if-no-match install --frozen-lockfile'
    ]);
  }
});
