import { describe, expect, it } from 'vitest';
import { mirroredIcon } from '../app/utils/direction';
import { foreignDirection } from '../app/utils/text-direction';

/**
 * Which way a text a site delivers runs, where the interface runs the other.
 *
 * A right-to-left interface shows English wherever a translation is missing. An
 * English sentence laid out right-to-left ends with its full stop on the left.
 */
describe('foreignDirection', () => {
  it('turns an English text round in a right-to-left layout', () => {
    expect(foreignDirection('Only in English (for now).', 'rtl')).toBe('ltr');
  });

  it('leaves a text in the direction of the layout alone', () => {
    expect(foreignDirection('ابدأ هنا', 'rtl')).toBeUndefined();
    expect(foreignDirection('Start here.', 'ltr')).toBeUndefined();
  });

  it('keeps an Arabic or Hebrew text that starts with a product name', () => {
    expect(foreignDirection('Nuxt للمبتدئين', 'rtl')).toBeUndefined();
    expect(foreignDirection('Nuxt למתחילים', 'rtl')).toBeUndefined();
  });

  it('turns an Arabic text round in a left-to-right layout', () => {
    expect(foreignDirection('ابدأ هنا', 'ltr')).toBe('rtl');
  });

  it('keeps an English text that mentions an Arabic word', () => {
    expect(foreignDirection('The word سلام means peace', 'ltr')).toBe(undefined);
  });

  it('says nothing about a text without letters', () => {
    expect(foreignDirection('404', 'rtl')).toBeUndefined();
    expect(foreignDirection('', 'rtl')).toBeUndefined();
    expect(foreignDirection(undefined, 'rtl')).toBeUndefined();
  });
});

describe('mirroredIcon', () => {
  it.each([
    'lucide:arrow-right',
    'lucide:arrow-up-right',
    'lucide:chevron-left',
    'lucide:chevrons-right',
    'lucide:move-right'
  ])('mirrors %s', (name) => {
    expect(mirroredIcon(name)).toBe('rtl:-scale-x-100');
  });

  it.each([
    'lucide:arrow-down',
    'lucide:arrow-left-right',
    'lucide:rocket',
    'simple-icons:github',
    undefined
  ])('leaves %s as it is', (name) => {
    expect(mirroredIcon(name)).toBeUndefined();
  });
});
