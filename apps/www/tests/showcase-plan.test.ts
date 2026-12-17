import { expect, it } from 'vitest';
import { parsePlan, replyText } from '../showcase/plan.ts';

const entry = {
  kind: 'website',
  name: 'Example',
  website: 'https://example.dev/docs',
  description: 'An example site.',
  category: 'library',
  official: false,
  packages: [],
  operators: ['octo-cat'],
  verified: { duxt: 'meta-tag', operator: 'meta-tag', at: '2026-12-01' },
  added: '2026-12-01'
};
const proposal = {
  website: entry.website,
  entry,
  capture: true,
  issue: 42,
  note: 'Request from outside the site’s operators.'
};
const plan = (change: Record<string, unknown>) => ({
  proposals: [{ ...proposal, ...change }]
});

it('returns a publication plan whose fields have their expected shape', () => {
  const reply = {
    issue: 7,
    text: 'The Website field appears twice.\n/website must match pattern "^https://" — ✓'
  };
  expect(parsePlan({ proposals: [proposal], reply })).toEqual({
    proposals: [proposal],
    reply
  });
  const removal = {
    website: entry.website,
    old: entry,
    note: 'Two consecutive weekly checks failed. Site operators: @octo-cat.'
  };
  expect(parsePlan({ proposals: [removal] })).toEqual({
    proposals: [removal]
  });
});

it('refuses a reply that is not plain text for a positive issue number', () => {
  for (const text of [
    '',
    'bell\u0007',
    'right-to-left \u202e override',
    'zero\u200bwidth',
    'x'.repeat(65_537),
    7,
    undefined
  ]) {
    expect(() =>
      parsePlan({ proposals: [], reply: { issue: 7, text } })
    ).toThrow('Invalid showcase text.');
  }
  for (const issue of [0, -1, 1.5, 1e21, '7', null, undefined]) {
    expect(() =>
      parsePlan({ proposals: [], reply: { issue, text: 'Fine.' } })
    ).toThrow('Invalid showcase issue.');
  }
});

it('refuses a proposal outside the listing it names', () => {
  expect(() => parsePlan({})).toThrow('Invalid showcase plan.');
  expect(() => parsePlan({ proposals: [null] })).toThrow(
    'Invalid showcase proposal.'
  );
  for (const website of [
    'https://example.dev/docs?x=1',
    'https://example.dev/Docs',
    'https://example.dev/docs\n',
    'http://example.dev/docs',
    7
  ]) {
    expect(() => parsePlan(plan({ website }))).toThrow(
      'Invalid showcase website.'
    );
  }
  expect(() =>
    parsePlan(plan({ website: 'https://example.dev/docs/' }))
  ).toThrow('canonical HTTPS website');
  expect(() => parsePlan(plan({ website: 'https://other.dev' }))).toThrow(
    'Invalid showcase proposal.'
  );
  expect(() => parsePlan(plan({ entry: undefined }))).toThrow(
    'Invalid showcase proposal.'
  );
  expect(() => parsePlan(plan({ capture: 'yes' }))).toThrow(
    'Invalid showcase proposal.'
  );
  expect(() => parsePlan(plan({ issue: '42' }))).toThrow(
    'Invalid showcase issue.'
  );
  expect(() => parsePlan(plan({ note: 'tab\u0000' }))).toThrow(
    'Invalid showcase text.'
  );
  expect(() => parsePlan(plan({ entry: { ...entry, operators: [] } }))).toThrow(
    '/operators'
  );
});

it('replies with an error only when its message is plain text', () => {
  expect(replyText(new Error('Choose a duxt proof.'))).toBe(
    'Choose a duxt proof.'
  );
  expect(replyText(new Error('The \u202e field appears twice.'))).toBe(
    'The submission could not be verified.'
  );
  expect(replyText('no error')).toBe('The submission could not be verified.');
});
