import { expect, it } from 'vitest';
import { issueFields, submissionEntry } from '../showcase/forms.ts';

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
