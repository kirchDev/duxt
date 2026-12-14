import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

type Workflow = { jobs: Record<string, { steps?: { run?: string }[] }> };

const directory = new URL('../../../.github/workflows/', import.meta.url);

// A step that runs `node -e '…'` hands bash one single-quoted string. An
// apostrophe in that script, even in a comment, ends the string early, and
// bash then runs the rest: backticks as commands, parentheses as syntax errors.
const inlineScripts = readdirSync(directory)
  .filter((file) => file.endsWith('.yml'))
  .flatMap((file) => {
    const workflow = parse(
      readFileSync(new URL(file, directory), 'utf8')
    ) as Workflow;
    return Object.values(workflow.jobs).flatMap((job) =>
      (job.steps ?? []).flatMap((step) => {
        const match = step.run?.match(/node[^\n]* -e '\n([\s\S]*?)\n\s*'\s*$/m);
        return match ? [{ file, script: match[1] ?? '' }] : [];
      })
    );
  });

it('finds the inline node scripts it guards', () => {
  expect(inlineScripts.map(({ file }) => file)).toContain('release.yml');
});

it.each(inlineScripts)(
  'keeps every inline node script in $file inside its single quotes',
  ({ script }) => {
    expect(script).not.toContain("'");
  }
);
