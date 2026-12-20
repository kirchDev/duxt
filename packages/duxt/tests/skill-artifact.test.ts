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

const header = '---\nname: duxt\ndescription: A Duxt skill\n---\n';
const contributorSection =
  '## For contributors\n\nFor contributors to this repository only, the TitusKirch suite is required.\n';

it.each([
  [
    'Consumers must have the TitusKirch suite installed before authoring a Duxt page.',
    'TitusKirch'
  ],
  ['Authoring sessions start once you have `hc` on your PATH.', 'hc'],
  ['There is no need to install the TitusKirch suite.', 'TitusKirch'],
  ['```sh\nhc run duxt\n```', 'hc']
])(
  'rejects contributor tooling in consumer instructions: %s',
  (instruction, tooling) => {
    writeFileSync(
      join(root, 'SKILL.md'),
      header +
        '## For contributors\n\nRepository notes.\n\n## Apply and verify\n\n' +
        instruction +
        '\n'
    );
    expect(() => readSkillArtifact(root)).toThrow(
      'SKILL.md: contributor tooling outside ## For contributors: ' + tooling
    );
  }
);

it('rejects contributor tooling in the discovery description', () => {
  writeFileSync(
    join(root, 'SKILL.md'),
    header.replace('A Duxt skill', 'Duxt with hc') + contributorSection
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'SKILL.md: contributor tooling outside ## For contributors: hc'
  );
});

it('rejects a launcher command in a bundled reference with its own heading', () => {
  writeFileSync(
    join(root, 'references/guide.md'),
    '## For contributors\n\n```sh\nhc run duxt\n```\n'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'references/guide.md: contributor tooling outside ## For contributors: hc'
  );
});

it('rejects contributor tooling in a bundled script', () => {
  writeFileSync(join(root, 'references/guide.md'), '[Setup](setup.sh)\n');
  writeFileSync(join(root, 'references/setup.sh'), '#!/bin/sh\nhc run duxt\n');
  expect(() => readSkillArtifact(root)).toThrow(
    'references/setup.sh: contributor tooling outside ## For contributors: hc'
  );
});

it('allows contributor-only instructions under the marked heading', () => {
  const skill =
    header +
    '## Apply and verify\n\nUse the site checks.\n\n' +
    contributorSection +
    '\n### Local checks\n\nRun `hc run duxt`.\n';
  writeFileSync(join(root, 'SKILL.md'), skill);
  expect(readSkillArtifact(root).get('SKILL.md')).toBe(skill);
});

it('rejects a second contributor section', () => {
  writeFileSync(
    join(root, 'SKILL.md'),
    header + contributorSection + '\n' + contributorSection
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'SKILL.md: expected at most one ## For contributors section'
  );
});

it.each(['for-contributors', 'local-checks'])(
  'rejects a consumer prerequisite linking to #%s',
  (anchor) => {
    writeFileSync(
      join(root, 'SKILL.md'),
      header +
        '## Apply and verify\n\n[Guide](references/guide.md)\n\n' +
        contributorSection +
        '\n### Local checks\n\nRun `hc run duxt`.\n'
    );
    const link = '../SKILL.md#' + anchor;
    writeFileSync(
      join(root, 'references/guide.md'),
      'First complete [setup](' + link + ').\n'
    );
    expect(() => readSkillArtifact(root)).toThrow(
      'references/guide.md: consumer link enters ## For contributors: ' + link
    );
  }
);

it('rejects the plain-text consumer prerequisite from review', () => {
  writeFileSync(
    join(root, 'SKILL.md'),
    header +
      '## Apply and verify\n\nBefore authoring any page, complete the setup under ‘Local checks’ in the For contributors section below.\n\n' +
      contributorSection +
      '\n### Local checks\n\nRun `hc run duxt`.\n'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'SKILL.md: consumer text refers to ## For contributors'
  );
});

it('rejects a bundled guide that refers to a contributor subheading in prose', () => {
  writeFileSync(
    join(root, 'SKILL.md'),
    header +
      '[Guide](references/guide.md)\n\n' +
      contributorSection +
      '\n### Workstation preparation\n\nRun `hc run duxt`.\n'
  );
  writeFileSync(
    join(root, 'references/guide.md'),
    'Revisit **Workstation\npreparation** whenever you set up a new machine.\n'
  );
  expect(() => readSkillArtifact(root)).toThrow(
    'references/guide.md: consumer text refers to ## For contributors'
  );
});
