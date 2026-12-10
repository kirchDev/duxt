import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duxtPublicOrigin } from '../server/utils/public-origin';

/**
 * The text exports write absolute links. Taken from the request alone, a
 * `Host` header would decide every one of them for whoever reads a cached copy.
 */
describe('duxtPublicOrigin', () => {
  let site: { url?: string };

  beforeEach(() => {
    site = {};
    vi.stubGlobal(
      'getRequestURL',
      () => new URL('https://attacker.test/llms.txt')
    );
    vi.stubGlobal('getSiteConfig', () => site);
    vi.stubGlobal('createError', (input: object) =>
      Object.assign(new Error('static export'), input)
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('uses the configured site URL over the request', () => {
    site.url = 'https://docs.example/';
    expect(duxtPublicOrigin({} as never)).toBe('https://docs.example');
  });

  it('falls back to the request where nothing is configured', () => {
    expect(duxtPublicOrigin({} as never)).toBe('https://attacker.test');
  });

  it('falls back to the request where the configured URL does not parse', () => {
    site.url = 'not a url';
    expect(duxtPublicOrigin({} as never)).toBe('https://attacker.test');
  });

  /**
   * A static export is written once, on the build host: the request's origin
   * there is the prerenderer's own, and a file carrying it is wrong for good.
   */
  describe('in a static export', () => {
    const event = { context: { duxtStaticExport: true } } as never;

    it('uses the configured site URL', () => {
      site.url = 'https://docs.example/';
      expect(duxtPublicOrigin(event)).toBe('https://docs.example');
    });

    it('fails naming the setting where nothing is configured', () => {
      expect(() => duxtPublicOrigin(event)).toThrow(
        expect.objectContaining({
          statusCode: 500,
          statusMessage: expect.stringMatching(
            /i18n\.baseUrl.*site\.url.*NUXT_SITE_URL/
          )
        })
      );
    });

    it('fails where the configured URL does not parse', () => {
      site.url = 'not a url';
      expect(() => duxtPublicOrigin(event)).toThrow(
        expect.objectContaining({ statusCode: 500 })
      );
    });
  });
});
