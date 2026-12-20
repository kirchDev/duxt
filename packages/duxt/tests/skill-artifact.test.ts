import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readSkillArtifact } from '../scripts/skill-artifact.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-skill-test-'));
  mkdirSync(join(root, 'references'));
  writeFileSync(
    join(root, 'SKILL.md'),
    '---\nname: duxt\ndescription: A Duxt skill\n---\n[Guide][guide]\n\n[guide]: references/guide.md\n'
  );
});

afterEach(() => rmSync(root, { force: true, recursive: true }));

it('validates transitive bundled links and ignores code examples and external links', () => {
  writeFileSync(
    join(root, 'references/guide.md'),
    '`docs/guide.md`\n\n[Hosted docs](https://duxt.app/)\n\n[Details](details.md#details)\n'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'references/guide.md: missing bundled link details.md#details'
  );
  writeFileSync(join(root, 'references/details.md'), '# Renamed details\n');
  expect(() => readSkillArtifact(root)).toThrow(
    'references/guide.md: missing bundled anchor details.md#details'
  );
  writeFileSync(join(root, 'references/details.md'), '# Details\n');
  expect(readSkillArtifact(root).get('references/details.md')).toBe(
    '# Details\n'
  );
});

it('rejects links that escape the exported skill', () => {
  writeFileSync(
    join(root, 'references/guide.md'),
    '[Private](../../AGENTS.md)'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'references/guide.md: bundled link leaves the skill: ../../AGENTS.md'
  );
});

it('rejects contributor tooling required by the skill instructions', () => {
  writeFileSync(
    join(root, 'SKILL.md'),
    '---\nname: duxt\ndescription: A Duxt skill\n---\nBefore authoring, **install the TitusKirch suite** and run `hc run duxt`.\n'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'SKILL.md: requires contributor tooling: TitusKirch suite'
  );
});

it('rejects a launcher command in a bundled reference', () => {
  writeFileSync(
    join(root, 'references/guide.md'),
    'Start the authoring session.\n\n```sh\nhc run duxt\n```\n'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'references/guide.md: requires contributor tooling: hc run duxt'
  );
});

it('allows explanatory mentions of contributor tooling', () => {
  writeFileSync(
    join(root, 'references/guide.md'),
    'The TitusKirch suite uses the `hc run` launcher in contributors’ projects. You do not need the suite or launcher to author a Duxt site.\n'
  );
  expect(readSkillArtifact(root).has('references/guide.md')).toBe(true);
});
