import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  issueFields,
  recaptureOption,
  recaptureRequested,
  submissionEntry
} from '../showcase/forms.ts';

it('rejects duplicate form headings even when the first value is empty', () => {
  const submitted =
    '### Website\n\n_No response_\n\n### Website\n\nhttps://example.com';
  expect(() => issueFields(submitted)).toThrow('Website field appears twice');
});

it('requires a repository when the submitter chooses repository proof', () => {
  const fields = new Map([
    ['Site name', 'Example'],
    ['Website', 'https://example.com'],
    ['Description', 'Project documentation'],
    ['Category', 'library'],
    ['Site type', 'Official'],
    ['Duxt proof', 'Public repository'],
    [
      'Capture and recheck consent',
      '- [x] I consent to a screenshot of this page and weekly checks.'
    ]
  ]);
  expect(() => submissionEntry(fields, 'example', '2026-12-13')).toThrow(
    'Repository proof requires a repository.'
  );
  fields.set('Public GitHub repository', 'example/project');
  expect(submissionEntry(fields, 'example', '2026-12-13').repository).toEqual({
    name: 'example/project'
  });
});

it('keeps form declarations separate from resolved showcase packages', () => {
  const fields = new Map([
    ['Site name', 'Example'],
    ['Website', 'https://example.com'],
    ['Description', 'Project documentation'],
    ['Category', 'library'],
    ['Site type', 'Official'],
    ['Public GitHub repository', 'example/project'],
    ['Duxt proof', 'Public repository'],
    ['Companion packages', '@kirchdev/duxt-wiki, @kirchdev/duxt-api-reference'],
    [
      'Capture and recheck consent',
      '- [x] I consent to a screenshot of this page and weekly checks.'
    ]
  ]);
  expect(submissionEntry(fields, 'example', '2026-12-13')).toMatchObject({
    declaredPackages: ['@kirchdev/duxt-api-reference', '@kirchdev/duxt-wiki'],
    packages: []
  });
});

it('reads a new preview request only when its box is ticked', () => {
  const body = (mark: string) =>
    `### Current website\n\nhttps://example.com\n\n### New preview\n\n- [${mark}] ${recaptureOption}`;
  expect(recaptureRequested(issueFields(body('x')))).toBe(true);
  expect(recaptureRequested(issueFields(body(' ')))).toBe(false);
  expect(
    recaptureRequested(
      issueFields('### Current website\n\nhttps://example.com')
    )
  ).toBe(false);
});

it('offers the new preview option the parser reads', () => {
  const form = readFileSync(
    new URL(
      '../../../.github/ISSUE_TEMPLATE/showcase-update.yml',
      import.meta.url
    ),
    'utf8'
  );
  expect(form).toContain('label: New preview');
  expect(form).toContain(`- label: ${recaptureOption}`);
});
