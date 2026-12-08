import { expect, it, vi } from 'vitest';
import { resolveSources } from '../build/sources/sources-resolve';
import { duxtPageMarkdown } from '../server/utils/page-markdown';

it('keeps authored text by default and permits one request-bound output formatter without mutating rawbody', async () => {
  const source = resolveSources([{ path: 'docs' }])[0]!;
  const input = {
    rawbody: '---\ntitle: Authored\n---\n\n[[Target]]',
    path: '/guide',
    source,
    locale: 'en'
  };
  expect(await duxtPageMarkdown({ context: {} } as never, input)).toBe(
    '[[Target]]'
  );
  const event = {
    context: {
      duxtMarkdown: async (page: { markdown: string; path: string }) =>
        page.path === '/guide' && page.markdown === '[[Target]]'
          ? '[Target](/target)'
          : 'Wrong page'
    }
  };
  expect(await duxtPageMarkdown(event as never, input)).toBe(
    '[Target](/target)'
  );
  expect(input.rawbody).toBe('---\ntitle: Authored\n---\n\n[[Target]]');
});

it('writes a comparison in the language of its source', async () => {
  const rawbody = '::comparison\n| A | b |\n| - | - |\n| c | :yes |\n::';
  const [source] = resolveSources([{ path: 'docs' }]);
  const markdown = (over: object, locale?: string) =>
    duxtPageMarkdown({ context: {} } as never, {
      rawbody,
      path: '/compare',
      source: { ...source!, ...over },
      locale
    });
  // A translation missing under /fr-FR is served from the German source.
  expect(await markdown({ locale: 'de' }, 'fr-FR')).toContain('| c | Ja |');
  expect(await markdown({}, 'fr-FR')).toContain('| c | Oui |');

  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { i18n: { defaultLocale: 'es-ES' } }
  }));
  expect(await markdown({})).toContain('| c | Sí |');
  vi.unstubAllGlobals();
});
