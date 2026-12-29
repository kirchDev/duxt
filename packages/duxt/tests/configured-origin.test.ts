import { describe, expect, it } from 'vitest';
import { duxtConfiguredOrigin } from '../app/utils/configured-origin';

const prerenderer = new URL('http://localhost/');
/** What the i18n plugin adds while prerendering a site without a `baseUrl`. */
const guessed = { _priority: -2, url: () => 'http://localhost' };

describe('duxtConfiguredOrigin', () => {
  it('names no origin where only the request supplied one', () => {
    expect(duxtConfiguredOrigin([guessed], prerenderer)).toBe('');
    expect(duxtConfiguredOrigin([], prerenderer)).toBe('');
    expect(duxtConfiguredOrigin(undefined, prerenderer)).toBe('');
  });

  it('reads NUXT_SITE_URL as the only setting', () => {
    const env = { _priority: 0, url: 'https://env.example/' };
    expect(duxtConfiguredOrigin([env, guessed], prerenderer)).toBe(
      'https://env.example'
    );
  });

  it('finds a site.url the request outranks', () => {
    const config = { _priority: -3, url: 'https://site.example' };
    expect(duxtConfiguredOrigin([config, guessed], prerenderer)).toBe(
      'https://site.example'
    );
  });

  it('prefers the highest priority, and the later of two equals', () => {
    const entries = [
      { url: 'https://env.example' },
      { _priority: -3, url: 'https://site.example' },
      { _priority: -2, url: 'https://first.example' },
      { _priority: -2, url: 'https://second.example' }
    ];
    expect(duxtConfiguredOrigin(entries, prerenderer)).toBe(
      'https://env.example'
    );
    expect(duxtConfiguredOrigin(entries.slice(1), prerenderer)).toBe(
      'https://second.example'
    );
  });

  it('accepts a host without a protocol and skips what does not parse', () => {
    expect(
      duxtConfiguredOrigin(
        [
          { _priority: -3, url: 'docs.example' },
          { _priority: 0, url: 'not a url' }
        ],
        prerenderer
      )
    ).toBe('https://docs.example');
  });
});
