import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = {
  id?: string;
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
) as { jobs: Record<string, { steps: Step[] }> };

it.each([
  { job: 'publish', artifact: 'showcase-plan', directory: 'showcase-plan' },
  {
    job: 'capture',
    artifact: 'capture-target',
    directory: 'showcase-capture-target'
  },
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
