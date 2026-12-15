import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Floating refs allowed by decision. None at present: release-me, the last one,
// was pinned from v0.5.0 until bumpthis replaced it. An entry here names the exact
// `<workflow>: <reference>` line it excuses.
const FLOATING = new Set<string>();

it('requires immutable Actions and reusable workflows with a readable version', () => {
  const root = fileURLToPath(new URL('../../../.github', import.meta.url));
  const workflows = readdirSync(join(root, 'workflows'))
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => join('workflows', name));
  const actions = readdirSync(join(root, 'actions'), {
    recursive: true,
    encoding: 'utf8'
  })
    .filter((name) => /(?:^|\/)action\.ya?ml$/.test(name))
    .map((name) => join('actions', name));
  const uses = [...workflows, ...actions].flatMap((name) =>
    [
      ...readFileSync(join(root, name), 'utf8').matchAll(
        /^\s*(?:-\s*)?uses:\s*(.+)$/gm
      )
    ].map((match) => ({ name, target: match[1]! }))
  );
  expect(uses.length).toBeGreaterThan(10);
  for (const { name, target } of uses) {
    if (/^\.\/\.github\/actions\/[\w/-]+$/.test(target)) {
      const path = target.slice('./.github/'.length);
      expect(
        actions.includes(join(path, 'action.yml')) ||
          actions.includes(join(path, 'action.yaml'))
      ).toBe(true);
    } else if (/^\.\/\.github\/workflows\/[\w-]+\.ya?ml$/.test(target)) {
      const path = target.slice('./.github/'.length);
      expect(workflows).toContain(path);
      expect(readFileSync(join(root, path), 'utf8')).toMatch(
        /^  workflow_call:/m
      );
    } else if (
      !FLOATING.has(`${name.replace(/^workflows\//, '')}: ${target}`)
    ) {
      expect(target).toMatch(/@[a-f0-9]{40}\s+#\s+v\d+(?:\.\d+)*$/);
    }
  }
});
