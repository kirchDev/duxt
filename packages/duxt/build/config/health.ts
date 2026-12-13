import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nitro } from 'nitropack/types';
import { routeMatches } from '../sources/editions';
import { staticPathKey } from '../../modules/runtime/content-bundles/static-path';

type HealthRoutes = ReadonlyMap<string, 'live' | 'ready'>;
type Page = { path: string; file: string };

export function healthRoutes(
  setting: string | false | undefined,
  isLiteralPath: (path: string) => boolean
): HealthRoutes {
  if (setting === false) return new Map();
  const path = setting ?? '/health';
  if (
    typeof path !== 'string' ||
    !isLiteralPath(path) ||
    /[?#%\s]/.test(path)
  ) {
    throw new Error(
      'duxt.health must be a literal root-relative path or false.'
    );
  }
  const base = staticPathKey(path);
  return new Map([
    [base, 'live'],
    [`${base === '/' ? '' : base}/ready`, 'ready']
  ]);
}

export function registerHealthRoutes(
  nitro: Nitro,
  health: HealthRoutes,
  existingHandlers: readonly { route?: string; handler?: string }[]
): string[] {
  if (!health.size) return [];
  const { options } = nitro;
  const paths: string[] = [];
  for (const [path, name] of health) {
    const existing = existingHandlers.find(
      (handler) => handler.route && staticPathKey(handler.route) === path
    );
    if (existing) {
      console.info(
        `[duxt] Existing server handler ${existing?.handler ?? path} owns ${path}; set duxt.health to move the probe.`
      );
      continue;
    }
    paths.push(path);
    if (!options.static) {
      const handler = fileURLToPath(
        new URL(`../../server/health/${name}.ts`, import.meta.url)
      );
      options.handlers.push(
        { route: path, method: 'get', handler, lazy: true },
        { route: path, method: 'head', handler, lazy: true }
      );
    }
    options.routeRules[path] = {
      ...options.routeRules[path],
      prerender: false,
      cache: false
    };
  }
  return paths;
}

export function healthPageConflicts(
  health: HealthRoutes,
  pages: readonly Page[],
  locales: readonly string[]
): Map<string, Page> {
  const found = new Map<string, Page>();
  const prefixes = ['', ...locales.map((locale) => `/${locale}`)];
  for (const [path] of health) {
    const page = pages.find((page) =>
      prefixes.some((prefix) => staticPathKey(prefix + page.path) === path)
    );
    if (page) found.set(path, page);
  }
  return found;
}

export function validateHealthRoutes(
  nitro: Nitro,
  paths: readonly string[],
  pages: ReadonlyMap<string, Page>,
  frontmatter: Record<string, unknown>
) {
  function conflict(path: string, owner: string): never {
    throw new Error(
      `[duxt] Health route ${path} conflicts with ${owner}. Set duxt.health to another path or false.`
    );
  }

  for (const path of paths) {
    const page = pages.get(path);
    if (page) conflict(path, `documentation page ${page.file} (${page.path})`);
    for (const source of Object.keys(frontmatter)) {
      if (staticPathKey(source) === path)
        conflict(path, `redirectFrom ${source}`);
    }
    for (const [source, rule] of Object.entries(nitro.options.routeRules)) {
      if ((rule.redirect || rule.proxy) && routeMatches(source, path)) {
        conflict(path, `route rule ${source}`);
      }
    }
    for (const asset of nitro.options.publicAssets) {
      if (asset.fallthrough !== false) continue;
      const base = staticPathKey(asset.baseURL ?? '/');
      if (base === '/' || path === base || path.startsWith(`${base}/`)) {
        conflict(path, `public asset mount ${base}`);
      }
    }
  }

  function checkAssets(assets: readonly { dir: string; baseURL?: string }[]) {
    for (const path of paths) {
      for (const { dir, baseURL } of assets) {
        const base = staticPathKey(baseURL ?? '/');
        if (base !== '/' && path !== base && !path.startsWith(`${base}/`))
          continue;
        const rel = base === '/' ? path.slice(1) : path.slice(base.length + 1);
        for (const name of [rel, `${rel}.html`, join(rel, 'index.html')]) {
          const file = join(dir, name);
          if (statSync(file, { throwIfNoEntry: false })?.isFile()) {
            conflict(path, `public asset ${file}`);
          }
        }
      }
    }
  }

  if (nitro.options.dev) checkAssets(nitro.options.publicAssets);
  // Check the emitted files so ignored sources do not count as served assets.
  const checkOutput = () =>
    checkAssets([{ dir: nitro.options.output.publicDir }]);
  const healthSet = new Set(paths);
  nitro.hooks.hook('prerender:routes', (routes) => {
    for (const route of routes) {
      if (healthSet.has(staticPathKey(route))) routes.delete(route);
    }
  });
  nitro.hooks.hook('prerender:done', checkOutput);
  nitro.hooks.hook('compiled', checkOutput);
}
