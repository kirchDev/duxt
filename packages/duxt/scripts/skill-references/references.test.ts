import assert from 'node:assert/strict';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkReferences, writeReferences } from './references.ts';

const layer = join(import.meta.dirname, '../..');

function fixture(cleanup: (fn: () => void) => void) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-skill-references-'));
  cleanup(() => rmSync(root, { force: true, recursive: true }));
  const targetLayer = join(root, 'packages/duxt');
  for (const path of ['app', 'build', 'package.json']) {
    cpSync(join(layer, path), join(targetLayer, path), { recursive: true });
  }
  symlinkSync(
    join(layer, 'node_modules'),
    join(targetLayer, 'node_modules'),
    'dir'
  );
  const output = join(root, 'skills/duxt/references');
  mkdirSync(output, { recursive: true });

  return {
    root,
    output,
    reference: (name: string) =>
      readFileSync(join(output, name + '.md'), 'utf8'),
    editSource(path: string, from: string, to: string) {
      const file = join(targetLayer, path);
      const source = readFileSync(file, 'utf8');
      assert.ok(source.includes(from), `Fixture input changed in ${path}`);
      writeFileSync(file, source.replace(from, to));
    }
  };
}

test('the installed references reflect both sides of changes in the source release', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  const pkg = JSON.parse(readFileSync(join(layer, 'package.json'), 'utf8')) as {
    version: string;
  };
  await writeReferences(root);
  const component = reference('components');
  assert.match(component, /\x60code-group\x60.*\x60sync\x60.*\x60string\x60/);
  assert.match(reference('pages'), /\x60pageInfo\x60.*boolean.*null/);
  assert.doesNotMatch(reference('pages'), /\x60pageInfo\x60.*unknown/);
  assert.match(reference('pages'), /\x60navigationRank\x60.*\x60number\x60/);
  assert.match(
    reference('landing'),
    /\x60highlightGroups\x60.*DuxtHighlightGroup/
  );
  assert.ok(reference('landing').includes(`duxt@v${pkg.version}`));
  await writeReferences(root);
  assert.equal(reference('components'), component);

  // The earlier fixture omits three additions from the current declarations.
  // It uses today's readers so both inputs can run with the pinned dependencies.
  editSource(
    'package.json',
    `"version": "${pkg.version}"`,
    '"version": "0.12.0"'
  );
  editSource('app/components/content/CodeGroup.vue', 'sync?: string;', '');
  editSource(
    'build/sources/sources.ts',
    '  navigationRank: z.number().optional(),',
    ''
  );
  editSource(
    'app/types/duxt.d.ts',
    '    highlightGroups?: DuxtHighlightGroup[];',
    ''
  );
  await writeReferences(root);
  const codeGroup = reference('components')
    .split('\n')
    .find((line) => line.startsWith('| `code-group` |'));
  assert.ok(codeGroup, 'The older release still has CodeGroup');
  assert.doesNotMatch(codeGroup, /\x60sync\x60/);
  assert.doesNotMatch(
    reference('pages'),
    /\x60navigationRank\x60.*\x60number\x60/
  );
  assert.doesNotMatch(reference('landing'), /\x60highlightGroups\x60/);
  for (const name of [
    'pages',
    'components',
    'navigation',
    'site-configuration',
    'landing'
  ]) {
    assert.match(reference(name), /duxt@v0\.12\.0/);
  }
  assert.deepEqual(await checkReferences(root), []);
});

test('freshness reports every affected file and preserves maintained guidance', async (t) => {
  const { root, output, reference } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  const addedGuidance =
    '\n## Working example\n\nChoose a heading that names the task.\n';
  const pages = reference('pages');
  const pagesPath = join(output, 'pages.md');
  writeFileSync(pagesPath, pages + addedGuidance);
  assert.deepEqual(await checkReferences(root), []);
  const stale = pages.replace('Stored row', 'Outdated row') + addedGuidance;
  writeFileSync(pagesPath, stale);
  rmSync(join(output, 'landing.md'));
  writeFileSync(join(output, 'obsolete.md'), pages);
  assert.deepEqual(await checkReferences(root), [
    'pages.md differs from its sources',
    'landing.md is missing',
    'obsolete.md is obsolete'
  ]);
  assert.equal(
    reference('pages'),
    stale,
    'Checking did not rewrite the stale file'
  );
  await writeReferences(root);
  assert.equal(reference('pages'), pages + addedGuidance);
  assert.deepEqual(await checkReferences(root), []);
});

test('failed regeneration leaves the full prior reference set in place', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  const names = [
    'pages',
    'components',
    'navigation',
    'site-configuration',
    'landing'
  ];
  const before = names.map(reference);
  editSource(
    'app/types/duxt.d.ts',
    'interface DuxtLanding {',
    'interface RemovedLanding {'
  );
  await assert.rejects(
    () => writeReferences(root),
    /duxt\.d\.ts: missing declaration DuxtLanding/
  );
  assert.deepEqual(names.map(reference), before);
});
