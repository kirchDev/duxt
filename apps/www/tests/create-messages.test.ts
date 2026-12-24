import { expect, it } from 'vitest';
import { createLabels } from '../app/create/labels';
import { createMessages, fillMessage } from '../app/create/messages';

const languages = ['en-GB', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT'];

it('has a text of its own in every language', () => {
  expect(Object.keys(createLabels)).toEqual(languages);
  for (const key of ['title', 'intro', 'reset', 'contrast', 'failed'] as const)
    expect(
      new Set(languages.map((locale) => createMessages(locale)[key])).size,
      key
    ).toBe(languages.length);
});

it('gives the other English and Portuguese their language', () => {
  expect(createMessages('en-US')).toBe(createMessages('en-GB'));
  expect(createMessages('pt-BR')).toBe(createMessages('pt-PT'));
});

it('keeps the places a text fills in', () => {
  const places = (text: string) =>
    [...text.matchAll(/\{\w+\}/g)].map(([place]) => place).sort();
  const english = createMessages('en-GB');
  for (const locale of languages)
    for (const [key, text] of Object.entries(createMessages(locale)))
      expect(places(text), `${locale} ${key}`).toEqual(
        places(english[key as keyof typeof english])
      );
  expect(fillMessage('{a} {b}', { a: '1' })).toBe('1 {b}');
});
