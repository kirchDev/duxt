import { expect, it } from 'vitest';
import { duxtLegalLinks } from '../app/utils/legal-links';

const label = (key: string) => `translated ${key}`;

it('shows nothing until a site names a link', () => {
  expect(duxtLegalLinks(undefined, undefined, label)).toEqual([]);
  expect(duxtLegalLinks({ imprint: '' }, [], label)).toEqual([]);
});

it('lists the named links in a fixed order, then the others', () => {
  const other = { label: 'Accessibility', to: '/accessibility' };
  const links = duxtLegalLinks(
    { terms: '/terms', privacyPolicy: '/privacy', imprint: '/imprint' },
    [other],
    label
  );

  expect(links.map((link) => link.to)).toEqual([
    '/imprint',
    '/privacy',
    '/terms',
    '/accessibility'
  ]);
  expect(links[0]?.label).toBe('translated duxt.footer.legal.imprint');
  expect(links[3]).toBe(other);
});

it('marks only an absolute URL as external', () => {
  const links = duxtLegalLinks(
    { imprint: 'https://example.com/imprint', privacyPolicy: '/privacy' },
    undefined,
    label
  );

  expect(links.map((link) => link.external)).toEqual([true, false]);
});
