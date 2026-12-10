import { expect, it } from 'vitest';
import module, { STATIC_EXPORT_ROUTES } from '../modules/static-export';

type Hook = (value: never) => void;

/** Run the module against one build and collect what it registered on Nitro. */
function build(options: { dev: boolean; static: boolean }) {
  const nuxtHooks: Record<string, Hook> = {};
  const nitroHooks: Record<string, Hook> = {};
  module(undefined, {
    options: { dev: options.dev },
    hook: (name: string, callback: Hook) => {
      nuxtHooks[name] = callback;
    }
  } as never);
  nuxtHooks['nitro:init']?.({
    options: { static: options.static },
    hooks: {
      hook: (name: string, callback: Hook) => {
        nitroHooks[name] = callback;
      }
    }
  } as never);
  return nitroHooks;
}

it.each([
  ['a Node or Workers build', { dev: false, static: false }],
  ['the dev server', { dev: true, static: false }],
  ['a dev server on a static preset', { dev: true, static: true }]
])('leaves %s alone', (_name, options) => {
  expect(Object.keys(build(options))).toEqual([]);
});

it('schedules the three root files of a static export', () => {
  const routes = new Set(['/']);

  build({ dev: false, static: true })['prerender:routes']!(routes as never);

  expect([...routes]).toEqual(['/', ...STATIC_EXPORT_ROUTES]);
  expect(STATIC_EXPORT_ROUTES).toEqual([
    '/llms.txt',
    '/llms-full.txt',
    '/rss.xml'
  ]);
});

it("adds its plugin to the prerenderer only, after the site's own", () => {
  const config = { plugins: ['/site/plugin.ts'] };

  build({ dev: false, static: true })['prerender:config']!(config as never);

  expect(config.plugins).toHaveLength(2);
  expect(config.plugins[0]).toBe('/site/plugin.ts');
  expect(config.plugins[1]).toMatch(/runtime\/static-export\/plugin\.ts$/);
});
