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
  for (const path of ['app', 'build', 'modules', 'package.json']) {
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
    editSource(path: string, from: string | RegExp, to: string) {
      const file = join(targetLayer, path);
      const source = readFileSync(file, 'utf8');
      const updated = source.replace(from, to);
      assert.notEqual(updated, source, `Fixture input changed in ${path}`);
      writeFileSync(file, updated);
    }
  };
}

// Model a pre-feature release with its own coherent runtime. Both inputs run
// on the checkout's pinned dependencies, with no tag or network prerequisite.
function removeLaterFeatures(edit: ReturnType<typeof fixture>['editSource']) {
  const codeGroup = 'app/components/content/CodeGroup.vue';
  edit(codeGroup, /const props = defineProps<\{[\s\S]*?\}>\(\);\n/, '');
  edit(
    codeGroup,
    /\/\/ While a label is remembered[\s\S]*?\n\}\);\n/,
    'const active = local;\n'
  );
  edit(codeGroup, '    :data-duxt-sync="sync || undefined"\n', '');

  edit(
    'build/sources/sources.ts',
    '  navigationRank: z.number().optional(),\n',
    ''
  );
  edit('app/composables/useDuxtNavigation.ts', "      'navigationRank',\n", '');
  const sectionRedirects = 'build/content/section-redirects.ts';
  edit(
    sectionRedirects,
    'title, navigationRank, navigationGroup',
    'title, navigationGroup'
  );
  edit(sectionRedirects, /    \.\.\.\(typeof navigationRank[^\n]+\n/, '');
  const ordering = 'app/utils/navigation-order.ts';
  edit(ordering, '  navigationRank?: number;\n', '');
  edit(ordering, /function minimumRank[\s\S]*?\n\}\n\n/, '');
  edit(
    ordering,
    /    const own =[\s\S]*?      children\n    \};\n/,
    '    return { ...item, children };\n'
  );
  edit(
    ordering,
    "typeof item.navigationRank === 'number' || item.navigationGroup",
    'item.navigationGroup'
  );
  edit(ordering, /    \(first\.navigationRank[^\n]+\n/, '');
  edit(ordering, '        navigationRank: minimumRank(children),\n', '');

  edit(
    'app/types/duxt.d.ts',
    '    highlightGroups?: DuxtHighlightGroup[];\n',
    ''
  );
  edit(
    'app/components/DuxtConfiguredLanding.vue',
    '      :groups="landing?.highlightGroups"\n',
    ''
  );
}

test('the installed references reflect both sides of changes in the source release', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  const pkg = JSON.parse(readFileSync(join(layer, 'package.json'), 'utf8')) as {
    version: string;
  };
  await writeReferences(root);
  const names = [
    'pages',
    'components',
    'navigation',
    'site-configuration',
    'landing'
  ];
  const current = names.map(reference);
  const component = reference('components');
  assert.match(reference('navigation'), /the order is Start, Install, More/);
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
  assert.deepEqual(names.map(reference), current);

  editSource(
    'package.json',
    `"version": "${pkg.version}"`,
    '"version": "0.0.0"'
  );
  removeLaterFeatures(editSource);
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
  assert.match(
    reference('navigation'),
    /the order is Install, Start, More \(Advanced\)/
  );
  for (const name of names) {
    assert.match(reference(name), /duxt@v0\.0\.0/);
  }
  assert.deepEqual((await checkReferences(root)).stale, []);
});

test('terminal and showcase references include the inputs needed to author them', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  const component = reference('components');
  assert.match(
    component,
    /\x60steps\x60 \x60DuxtResolved<DuxtTerminalStep>\[\]\x60/
  );
  assert.match(component, /type DuxtResolved<T> =/);
  assert.match(
    component,
    /Use literal strings for text in Markdown terminal steps/
  );
  assert.match(component, /\x60title\x60 — Required with \x60cast\x60/);
  assert.match(component, /type DuxtTerminalStep =.*?multiselect:/s);
  const landing = reference('landing');
  assert.match(
    landing,
    /type DuxtTerminalSession = DuxtTerminalSteps \| DuxtTerminalRecording/
  );
  assert.match(landing, /interface DuxtTerminalRecording[\s\S]*?cast: string;/);
  assert.match(landing, /interface DuxtShowcaseProse[\s\S]*?title: DuxtText;/);
  assert.match(
    landing,
    /interface DuxtShowcase extends DuxtShowcaseProse[\s\S]*?demo: DuxtDemo;/
  );
  assert.match(landing, /type DuxtDemo =.*?DuxtDemoCode/s);
  assert.match(landing, /interface DuxtDemoFile[\s\S]*?code: string;/);

  editSource(
    'app/types/duxt.d.ts',
    '{ command: string }',
    '{ command: string; timeout?: number }'
  );
  assert.deepEqual((await checkReferences(root)).stale, [
    'components.md differs from its sources',
    'landing.md differs from its sources'
  ]);
});

test('freshness detects a change to the configured demo precedence', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  const original = reference('landing');
  assert.match(
    original,
    /nonempty \x60demo.tabs\x60 takes precedence over a single \x60preview\x60/
  );
  editSource(
    'app/composables/useDuxtConfiguredLanding.ts',
    'if (tabs?.length) return tabs;',
    'if (tabs?.length && !landing.value?.preview) return tabs;'
  );
  await assert.rejects(
    () => checkReferences(root),
    /useDuxtConfiguredLanding\.ts:.*demoTabs/
  );
  assert.equal(reference('landing'), original);
});

test('freshness detects changes to page controls and redirect rules', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  assert.match(reference('pages'), /default TOC is visible through \x60h3\x60/);
  assert.match(reference('pages'), /\x60duxt.toc.enabled: false\x60/);
  assert.match(
    reference('navigation'),
    /\x60\/fr\/sdk\/v2\/setup\x60 → \x60\/fr\/sdk\/v2\/install\x60 \(301\)/
  );
  assert.match(
    reference('navigation'),
    /editions: \{ go: \/setup \}.*resolves to \x60\/go\/setup\x60/
  );
  editSource(
    'app/utils/page-controls.ts',
    'export const DUXT_TOC_MAX_DEPTH = 3;',
    'export const DUXT_TOC_MAX_DEPTH = 4;'
  );
  editSource(
    'modules/redirects.ts',
    "for (const locale of ['', ...locales])",
    "for (const locale of [''])"
  );
  assert.deepEqual((await checkReferences(root)).stale, [
    'pages.md differs from its sources',
    'navigation.md differs from its sources'
  ]);
});

test('freshness rejects a page that ignores the site breadcrumb setting', async (t) => {
  const { root, reference, editSource } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  const pages = reference('pages');
  editSource(
    'app/components/DuxtDocsPage.vue',
    'breadcrumb: duxt.breadcrumb',
    'breadcrumb: true'
  );
  await assert.rejects(
    () => checkReferences(root),
    /DuxtDocsPage\.vue:.*changed breadcrumb binding/
  );
  assert.equal(reference('pages'), pages);
});

test('source freshness accepts an equivalent page outline initializer', async (t) => {
  const { root, editSource } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  editSource(
    'app/components/DuxtDocsPage.vue',
    /const outline = computed\([\s\S]*?\n\);/,
    'const outline = computed(() => {\n' +
      '  const { toc, tocMaxDepth } = controls.value;\n' +
      '  if (!toc) return [];\n' +
      '  return authoredToc(page.value?.body, tocMaxDepth);\n' +
      '});'
  );
  assert.deepEqual((await checkReferences(root)).stale, []);
});

test('freshness reports every affected file and preserves maintained guidance', async (t) => {
  const { root, output, reference } = fixture((fn) => t.after(fn));
  await writeReferences(root);
  const addedGuidance =
    '\n## Working example\n\nChoose a heading that names the task.\n';
  const pages = reference('pages');
  const pagesPath = join(output, 'pages.md');
  writeFileSync(pagesPath, pages + addedGuidance);
  assert.deepEqual((await checkReferences(root)).stale, []);
  const stale = pages.replace('Stored row', 'Outdated row') + addedGuidance;
  writeFileSync(pagesPath, stale);
  rmSync(join(output, 'landing.md'));
  writeFileSync(join(output, 'obsolete.md'), pages);
  assert.deepEqual((await checkReferences(root)).stale, [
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
  assert.deepEqual((await checkReferences(root)).stale, []);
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
