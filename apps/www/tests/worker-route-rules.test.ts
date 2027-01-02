import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';
import workerRouteRules, {
  compactRouteRules
} from '../modules/worker-route-rules';

// Use the compiler that produces Nuxt's template, including its data sharing.
const fromNuxt = createRequire(
  createRequire(import.meta.url).resolve('nuxt/package.json')
);
const { addRoute, createRouter } = fromNuxt('rou3');
const { compileRouterToString } = fromNuxt('rou3/compiler');

const flags = {
  '/static': { prerender: true },
  '/dynamic': { prerender: false },
  '/without-payload': { prerender: false, payload: false },
  '/old': { redirect: '/target/0', prerender: false }
};

function fixture(method = '') {
  const lines = [];
  for (const name of ['sensitiveMatcher', 'foldedMatcher']) {
    const router = createRouter();
    const locale = name === 'sensitiveMatcher' ? 'pt-BR' : 'pt-br';
    for (let i = 0; i < 2048; i++) {
      addRoute(router, '', `/${locale}/0.${i % 5}.x/page-${i}`, {
        redirect: `/target/${i % 7}`
      });
    }
    addRoute(router, '', '/guide', { redirect: '/target/0' });
    addRoute(router, '', '/guide/v1', { redirect: '/target/1' });
    addRoute(router, '', '/guide/v1/constructor', { redirect: '/target/2' });
    addRoute(router, '', '/guide/v1/__proto__', { redirect: '/target/3' });
    for (const [offset, region] of ['east', 'west'].entries()) {
      for (const [i, suffix] of ['', '/shared', '/nested/page'].entries()) {
        addRoute(router, '', `/${locale}/${region}${suffix}`, {
          redirect: `/target/${offset * 3 + i}`
        });
      }
    }
    for (const [path, rule] of Object.entries(flags)) {
      addRoute(router, '', path, rule);
    }
    addRoute(router, method, '/end', { redirect: '/target/4' });
    addRoute(router, '', '/**', { redirect: '/target/5' });
    const code = compileRouterToString(router, undefined, {
      matchAll: true,
      serialize: (value: Record<string, string | boolean>) =>
        '{' +
        Object.entries(value)
          .map(([key, v]) => `${key}: ${JSON.stringify(v)}`)
          .join(',') +
        '}'
    });
    lines.push(`const ${name} = ${code}`);
  }
  return lines.join('\n');
}

const source = fixture();
const compile = (code: string) =>
  runInNewContext(
    `${code}\n;[sensitiveMatcher,foldedMatcher]`,
    Object.create(null)
  ) as ((method: string, path: string) => { data: { redirect?: string } }[])[];

it('packs both static tables without changing the route matcher or the shared rules', () => {
  const packed = compactRouteRules(source);
  expect(packed.length).toBeLessThan(source.length);
  const controls = compile(source);
  for (const [index, match] of compile(packed).entries()) {
    const original = controls[index]!;
    const paths = [
      ...Object.keys(flags),
      '/guide',
      '/guide/v1',
      '/guide/v1/__proto__',
      '/guide/v1/constructor',
      '/end',
      '/unknown',
      '/',
      'toString',
      '__proto__'
    ];
    for (let i = 0; i < 2048; i++) {
      const path = `/pt-BR/0.${i % 5}.x/page-${i}`;
      paths.push(path, path.toLowerCase());
    }
    // Test inherited keys in both the path table and its per-method entries.
    for (const method of ['', 'HEAD', 'constructor']) {
      const read = (fn: typeof match) =>
        paths.flatMap((path) => [
          fn(method, path),
          fn(method, path + '/'),
          fn(method, path + '//')
        ]);
      expect(JSON.stringify(read(match))).toBe(JSON.stringify(read(original)));
    }
    const locale = index ? 'pt-br' : 'pt-BR';
    // Sharing a suffix list must never share the rule IDs of the first row.
    for (const [offset, region] of ['east', 'west'].entries()) {
      for (const [i, suffix] of ['', '/shared', '/nested/page'].entries()) {
        const path = `/${locale}/${region}${suffix}`;
        const result = match('', path);
        expect(result).toEqual(original('', path));
        expect(result.map((m) => m.data.redirect)).toContain(
          `/target/${offset * 3 + i}`
        );
      }
    }
    const rule = match('', '/guide').find(
      (m) => m.data.redirect === '/target/0'
    )!.data;
    expect(
      match('', `/${locale}/0.0.x/page-0`).some((m) => m.data === rule)
    ).toBe(true);
    const same = match('', `/${locale}/0.0.x/page-5`);
    expect(same).toHaveLength(2);
    expect(same[0]!.data).toBe(same[1]!.data);
    expect(match('', '/end').some((m) => m.data.redirect === '/target/4')).toBe(
      true
    );
  }
});

it('leaves the entire template alone when either table has a different shape', () => {
  for (const altered of [
    fixture('GET'),
    source.replace('/pt-br/0.0.x/page-0', '/pt-br/0.1.x/page-1'),
    source.replace('"":[$0]', '"GET":[$0]'),
    source.replace('/pt-br/0.0.x/page-0', '/pt-br/1.x/page-x\\u003f'),
    source.replace('"":[$0]', '"":[$999999]'),
    source.replace('"":[$0]', '"":[$00]'),
    source.replace('"":[$0]', '"":[$0,$1]'),
    source.replace('$0={redirect:', '$0={other:'),
    source.replace(/let _n=(\$\d+)\[p\]/, 'Object.keys($1);let _n=$1[p]'),
    source.replace(
      /let _n=(\$\d+).*?\[p\.slice\(0,-1\)\];/,
      '$&\nObject.keys($1);'
    ),
    source.replace('[p];if(_n===', '[String(p)];if(_n==='),
    source.replace('const foldedMatcher', 'const anotherMatcher')
  ]) {
    expect(altered).not.toBe(source);
    expect(compactRouteRules(altered) === altered).toBe(true);
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('reports when Nuxt no longer provides the route template', () => {
  vi.stubEnv('NITRO_PRESET', 'cloudflare-module');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const other = { filename: 'renamed.mjs', getContents: () => source };
  const templates = [other];
  workerRouteRules({}, {
    options: { dev: false },
    hook(_name: string, wrap: (app: { templates: typeof templates }) => void) {
      wrap({ templates });
    }
  } as never);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('route-rules.mjs'));
  expect(templates[0]).toBe(other);
});

it('wraps a copy of the website template only during Worker builds', async () => {
  const original = Object.freeze({
    filename: 'route-rules.mjs',
    getContents: () => source
  });
  const other = { filename: 'other.mjs', getContents: () => source };
  for (const [preset, dev, packed] of [
    ['node-server', false, false],
    ['cloudflare-module', true, false],
    ['cloudflare-module', false, true]
  ] as const) {
    vi.stubEnv('NITRO_PRESET', preset);
    const templates = [other, original];
    workerRouteRules({}, {
      options: { dev },
      hook(name: string, wrap: (app: { templates: typeof templates }) => void) {
        expect(name).toBe('app:templates');
        wrap({ templates });
      }
    } as never);
    expect(templates[0]).toBe(other);
    expect(original.getContents()).toBe(source);
    expect(templates[1] === original).toBe(!packed);
    expect(await templates[1]!.getContents()).toBe(
      packed ? compactRouteRules(source) : source
    );
  }
});
