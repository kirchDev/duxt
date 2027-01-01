import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import type { Nuxt } from '@nuxt/schema';
import { bundledLanguagesInfo } from 'shiki/langs';
import { enableWriteAheadLog } from '../build/content/content-cache';
import type { DuxtBuildConfig } from '../build/config/duxt-app-config';
import {
  deploymentSources,
  readDuxtAppConfig,
  readDuxtBuildConfig,
  rememberDuxtBuildDirectories
} from '../build/config/duxt-app-config';
import { stripLocalePrefix } from '../app/utils/locale-path';
import { docsOrigin, docsSearchPath } from '../app/utils/deployment-links';
import type { DuxtFallbackLocale } from '../app/utils/locale-script';
import { setupTheme } from '../build/config/theme';
import { setupMermaid } from '../build/mermaid/setup';
import { setupHighlight } from '../build/content/highlight';
import { readOnce } from '../build/content/parse-once';
import { runtimeGrammars } from '../build/content/runtime-grammars';
import {
  readFallbackLocale,
  runFallbackLocale
} from '../build/config/fallback-locale';
import { serveLocales } from '../build/config/serve-locales';
import { strandedLocales } from '../build/config/stranded-locales';
import { setupCardFonts } from '../build/og-image/card-fonts';
import { withSourceAreas } from '../app/utils/section-scope';
import {
  duxtManifest,
  duxtSectionTypes
} from '../build/sections/sections-resolve';
import { readSectionReports } from '../build/sections/section-reports';
import { rememberSourceTags } from '../build/cli/report-tags';
import {
  forgetSourceTags,
  resolveLatestRefs
} from '../build/sources/sources-git';
import { recordEditions, resolveEditions } from '../build/sources/editions';
import {
  assertMovedIntegrationConfig,
  movedIntegrationHint
} from '../build/config/moved-integrations';

/**
 * The build-time half of duxt's config, read from the site's `app.config.ts`.
 *
 * Two jobs, one source of truth.
 *
 * RESOLVED SOURCES. `duxt.sources` in app.config is what a consumer WRITES —
 * folders, repositories, refs. What the theme reads is the resolved manifest:
 * which collection serves which URL prefix. Content settles that in a pass of
 * its own that the app never sees, so it is resolved here and written back into
 * the app config under `resolvedSources`. Separate key on purpose — one name
 * for two shapes is the next trap, not a convenience.
 *
 * LOCALES. i18n's own `locales` array MERGES across layers instead of
 * replacing, so a consumer declaring `['de-DE']` adds nothing and removes
 * nothing — the other six stay routed, indexed and announced in hreflang.
 * Measured, not assumed. `duxt.locales` says both things i18n cannot: which of
 * the default languages to drop and which of the opt-in ones to add. See
 * `serveLocales`; `defaultLocale` merges as you would expect and stays i18n's
 * own key.
 */
export default async function duxtConfig(_options: unknown, nuxt: Nuxt) {
  // FIRST, and before anything else touches the file: this is the earliest of
  // duxt's modules, so it is the only one that runs while Content's cache
  // database is still closed — and the journal mode can only be changed then.
  // See `enableWriteAheadLog`.
  enableWriteAheadLog(nuxt);

  // Also first: every later module and `content.config.ts` share the answers
  // this run reads from here on.
  forgetSourceTags();

  const layerDir = fileURLToPath(new URL('..', import.meta.url));

  const dirs = [
    ...nuxt.options._layers.flatMap((entry) => [
      entry.config.rootDir,
      entry.config.srcDir
    ]),
    layerDir
  ].filter(Boolean) as string[];

  rememberDuxtBuildDirectories(nuxt.options.rootDir, dirs);
  const config = readDuxtBuildConfig(dirs);
  writeGeneratorMeta(nuxt, config?.generator);
  await setupTheme(nuxt, layerDir, config?.theme);
  setupMermaid(nuxt, config?.mermaid);
  readOnce(nuxt);
  setupHighlight(nuxt);
  if (config?.math) {
    const { setupMarkdownMath } = await import('../build/math/setup-math');
    setupMarkdownMath(nuxt);
  }

  const sectionTypes = duxtSectionTypes(config?.sectionTypes);

  // Read here, and the reports travel with the manifest into `appConfig` — the
  // only route by which what an artefact said reaches the running server, and
  // therefore the Checks panel. See `readSectionReports`.
  const declared = deploymentSources(config);
  const sources = resolveLatestRefs(declared);
  // `nuxt prepare` parses nothing, so the receipt of the last parse stands.
  if (!nuxt.options._prepare) rememberSourceTags(nuxt, declared, sources);
  const deployment = config?.deployment;
  const landingOnly = deployment === 'landing';
  const searchPage = join(layerDir, 'app/components/DuxtSearchEntry.vue');
  if (landingOnly) {
    nuxt.hook('nitro:init', (nitro) => {
      if (nitro.options.static)
        docsOrigin(
          process.env.NUXT_PUBLIC_DUXT_DOCS_ORIGIN ??
            nuxt.options.runtimeConfig.public.duxtDocsOrigin
        );
    });
  }
  if (deployment) {
    nuxt.hook('pages:extend', (pages) => {
      if (landingOnly) {
        const fallback = join(layerDir, 'app/pages/[...slug].vue');
        const index = pages.findIndex((page) => page.file === fallback);
        if (index >= 0) pages.splice(index, 1);
      } else {
        const root = pages.find((page) => page.path === '/');
        if (root) root.file = join(layerDir, 'app/pages/[...slug].vue');
        pages.push({
          name: 'duxt-search-entry',
          path: docsSearchPath,
          file: searchPage
        });
      }
    });
  }
  const resolvedSources = recordEditions(
    readSectionReports(
      duxtManifest(sources, config?.sourceOptions ?? {}, sectionTypes),
      sectionTypes
    ),
    // Validated here, before anything is written: an edition naming no source
    // fails the build rather than going missing from the switcher.
    landingOnly ? [] : resolveEditions(sources, config?.editions)
  ).filter((source) => !landingOnly || (!source.prefix && !source.generated));

  // Written into `appConfig`, which the generated template merges LAST — behind
  // every app.config.ts file. That is the right way round: a value the build
  // computes must not overwrite one a human wrote.
  // Cast because the appConfig type is GENERATED FROM THIS ASSIGNMENT: Nuxt
  // infers it from whatever was written last time, so the module cannot satisfy
  // a type it is itself the only source of.
  const pageTypes = Object.fromEntries(
    Object.entries(config?.pageTypes ?? {}).map(([name, descriptor]) => {
      if (
        !descriptor ||
        typeof descriptor.layout !== 'string' ||
        !descriptor.layout ||
        typeof descriptor.template !== 'string' ||
        !/^[A-Z][A-Za-z0-9]*$/.test(descriptor.template)
      )
        throw new Error(
          `duxt: page type "${name}" needs a layout and a PascalCase template component.`
        );
      return [
        name,
        { layout: descriptor.layout, template: descriptor.template }
      ];
    })
  );
  // Existing third-party section types may still name only a layout. Preserve
  // their renderer while routing all runtime selection through page types.
  for (const source of resolvedSources) {
    if (!source.pageType && source.generated?.layout) {
      const name = `section-layout:${source.generated.layout}`;
      source.pageType = name;
      pageTypes[name] ??= {
        layout: source.generated.layout,
        template: 'DuxtGeneratedPage'
      };
    }
    if (source.pageType && !Object.hasOwn(pageTypes, source.pageType))
      throw new Error(`duxt: unknown source page type "${source.pageType}".`);
    // Checked here, before anything is parsed: the flavor itself runs per page
    // (`git-meta.ts`), and a site upgrading past the extraction should learn
    // which package to add before the first page, not on it.
    if (source.flavor && !config?.sourceFlavors?.[source.flavor])
      throw new Error(
        `duxt: unknown source flavor "${source.flavor}". Register it in duxt.build.ts.` +
          movedIntegrationHint('sourceFlavor', source.flavor)
      );
  }
  // Both inputs Nuxt reads app config from: the app.config files the build
  // config is read out of, and `appConfig` in nuxt.config (#129, review round
  // 2). The registry decides for both.
  for (const input of [config, nuxt.options.appConfig.duxt])
    assertMovedIntegrationConfig({
      ...(input as object),
      sectionTypes: config?.sectionTypes
    } as Parameters<typeof assertMovedIntegrationConfig>[0]);
  nuxt.options.appConfig.duxt = {
    ...nuxt.options.appConfig.duxt,
    ...layerIdentity(layerDir),
    // Each source's area, answered here once rather than by the browser on
    // every navigation — see `withSourceAreas`.
    resolvedSources: withSourceAreas(resolvedSources),
    resolvedPageTypes: pageTypes
  } as typeof nuxt.options.appConfig.duxt;

  nuxt.options.build.templates.push({
    filename: 'duxt-page-templates.ts',
    write: true,
    getContents: () => {
      const names = [
        ...new Set(Object.values(pageTypes).map((type) => type.template))
      ].sort();
      return `import { ${names.map((name, index) => `${name} as Template${index}`).join(', ')} } from '#components';\nexport default {${names.map((name, index) => `${JSON.stringify(name)}: Template${index}`).join(', ')}};\n`;
    }
  });

  writeShowcaseComponents(nuxt);
  writeGrammars(nuxt, config);
  checkSourceLocales(nuxt, resolvedSources);
  serveLocales(nuxt, config?.locales);
  nuxt.hook('modules:done', async () => {
    // Only now are the locales known that modules registered.
    setupCardFonts(nuxt);
    const fallbackLocale = await readFallbackLocale(nuxt);
    // Nitro needs the build-time i18n strategy to reproduce the app's public paths,
    // and the fallback to find the version of a page the app shows there.
    const runtime = nuxt.options.runtimeConfig as {
      duxt?: Record<string, unknown>;
    };
    runtime.duxt = {
      ...runtime.duxt,
      i18nStrategy: nuxt.options.i18n?.strategy,
      ...(fallbackLocale === undefined ? {} : { fallbackLocale })
    };
    await warnStrandedLocales(
      nuxt,
      config?.locales,
      resolvedSources,
      fallbackLocale
    );
  });
  shareSiteUrl(nuxt);
  nameMcpServer(nuxt, config?.title);
  excludeOldVersionsFromSitemap(nuxt, resolvedSources);
  nuxt.hook('nitro:config', (nitro) => {
    (nitro.plugins ??= []).push(
      join(layerDir, 'modules/runtime/sitemap-alternates.ts')
    );
  });
  if (deployment === 'docs') {
    nuxt.hook('nitro:config', (nitro) => {
      (nitro.plugins ??= []).push(
        join(layerDir, 'modules/runtime/docs-root-sitemap.ts')
      );
    });
    nuxt.hook('nitro:init', (nitro) => {
      if (!nitro.options.static) return;
      nitro.hooks.hook('prerender:routes', (routes) => {
        for (const page of nuxt.apps.default?.pages ?? []) {
          if (page.file === searchPage) routes.add(page.path);
        }
      });
      const locales = nuxt.options.i18n?.locales ?? [];
      const codes = locales.map((locale) =>
        typeof locale === 'string' ? locale : locale.code
      );
      nitro.hooks.hook('prerender:generate', (route) => {
        if (
          route.error?.statusCode !== 404 ||
          stripLocalePrefix(route.route, codes) !== '/'
        )
          return;
        delete route.error;
        route.skip = true;
      });
    });
  }
}

function writeShowcaseComponents(nuxt: Nuxt): void {
  const names = new Set<string>();
  nuxt.options.build.templates.push({
    filename: 'duxt-showcase-components.ts',
    write: true,
    getContents: () => {
      const entries = [...names].sort();
      const imports = entries.map((name, index) => `${name} as Demo${index}`);
      const members = entries.map(
        (name, index) => `  ${JSON.stringify(name)}: Demo${index}`
      );
      return [
        "import type { Component } from 'vue';",
        ...(imports.length
          ? [`import { ${imports.join(', ')} } from '#components';`]
          : []),
        `const components: Readonly<Record<string, Component | undefined>> = {\n${members.join(',\n')}\n};`,
        'export default components;',
        ''
      ].join('\n');
    }
  });

  nuxt.hook('modules:done', () => {
    nuxt.hook('app:templates', ({ components, configs }) => {
      const registered = new Set(
        components
          .filter((component) => !component.island)
          .map((component) => component.pascalName)
      );
      // Nuxt appends the showcase arrays from its config files and inline options.
      const bands = [
        ...configs.flatMap(
          (file) => readDuxtAppConfig(file)?.landing?.showcase ?? []
        ),
        ...((nuxt.options.appConfig.duxt as DuxtBuildConfig | undefined)
          ?.landing?.showcase ?? [])
      ];
      names.clear();
      for (const [index, band] of bands.entries()) {
        if (band?.demo?.type !== 'component') continue;
        const { name } = band.demo;
        if (typeof name !== 'string' || !name || !registered.has(name)) {
          const value =
            typeof name === 'string'
              ? JSON.stringify(name)
              : name === undefined
                ? '<missing>'
                : inspect(name, { depth: 0, customInspect: false });
          throw new Error(
            `duxt: landing.showcase band ${index + 1} has invalid component name ${value}. Use the exact PascalCase name of a component registered by Nuxt.`
          );
        }
        names.add(name);
      }
    });
  });
}

/**
 * The way a translated source can be configured into silence.
 *
 * Nothing else catches it. `content.config.ts` has no access to the
 * Nuxt config — it is loaded by c12 in Content's own pass — so it resolves the
 * default locale from `sourceOptions.defaultLocale` alone, and if that
 * disagrees with `i18n.defaultLocale` the collections are named for one
 * language while the theme queries for another. The result is not an error but
 * an empty page, which is the failure mode this layer exists to stop.
 *
 * So the value is NOT injected from i18n here — injecting it would fix the
 * manifest and leave `content.config.ts` computing the other answer, which is
 * the same bug one layer deeper. It is checked instead.
 */
function checkSourceLocales(
  nuxt: Nuxt,
  resolved: ReturnType<typeof duxtManifest>
) {
  if (!resolved.some((source) => source.locale)) return;

  const defaultLocale = nuxt.options.i18n?.defaultLocale;
  const assumed = resolved.find((source) => source.isDefaultLocale)?.locale;

  if (defaultLocale && assumed && assumed !== defaultLocale) {
    throw new Error(
      `duxt: sources treat "${assumed}" as the untranslated original, but ` +
        `i18n.defaultLocale is "${defaultLocale}". Content declares the ` +
        'collections without access to the Nuxt config, so the two must agree: ' +
        `set duxt.sourceOptions.defaultLocale to "${defaultLocale}".`
    );
  }
}

/**
 * A translation nobody can reach is a folder parsed, stored and served to no
 * one — worth a message rather than a silently larger build.
 *
 * A site without Chinese has no `fallbackLocale` here. It is read only where
 * the warning would name a language without it, for the warning alone, and
 * never stops the build.
 */
async function warnStrandedLocales(
  nuxt: Nuxt,
  served: string[] | undefined,
  resolved: ReturnType<typeof duxtManifest>,
  fallbackLocale: DuxtFallbackLocale | undefined
) {
  if (!served?.length) return;

  let stranded = strandedLocales(resolved, served, fallbackLocale);
  let unread = '';
  if (stranded.length && fallbackLocale === undefined) {
    try {
      stranded = strandedLocales(
        resolved,
        served,
        await runFallbackLocale(nuxt)
      );
    } catch {
      unread =
        ' fallbackLocale was not considered, because the i18n config that ' +
        'sets it cannot be run at build time.';
    }
  }
  if (!stranded.length) return;

  console.warn(
    `[duxt] sources translated into ${stranded.join(', ')} are built and ` +
      `never read: no locale in duxt.locales (${served.join(', ')}) reads them.` +
      unread
  );
}

/**
 * The layer's own version and repository, for the footer line.
 *
 * Read out of the layer's `package.json` rather than written anywhere: the
 * version is bumped by release-please, and a second copy of it is a copy that
 * goes stale on the first release. Both are absent rather than guessed if the
 * file cannot be read — the footer then draws nothing.
 */
/**
 * The grammars the RUNTIME highlighter loads.
 *
 * Code coloured in the browser — the package-manager block, a JSON body, a
 * landing demo, an integration's samples (`addRuntimeGrammars`) — is coloured
 * by grammars a reader downloads: python is 9 KB gzip, php 28 KB. Unlike a
 * Markdown fence, whose grammar is a build-time cost and never a client byte
 * (see `highlight-langs.ts`), every language here IS bytes.
 *
 * WRITTEN, NOT LOOKED UP. Shiki's own `shiki/langs` is a lazy map of all 242,
 * which would let any language load on demand for 3 KB — and make every
 * consumer's build emit 242 grammar chunks. Generating the map from the resolved
 * list instead means a site gets exactly the languages it uses, and the
 * `import()` calls are literal, so Vite can see them.
 *
 * The three base ones are the core's own: the package-manager block, and JSON
 * and TypeScript wherever a component colours them at runtime.
 *
 * THE LANDING DEMOS TOO. A `code` demo in `landing.showcase` goes through the
 * same highlighter, and a file whose language was not in this map rendered as
 * flat text — `openapi.yaml` and `widget.md` beside a coloured `nuxt.config.ts`
 * read as the highlighter being off. So the languages the showcase names are
 * added, and a site pays for them only if its landing page uses them.
 */
function writeGrammars(nuxt: Nuxt, config?: DuxtBuildConfig): void {
  const languages = new Set(['bash', 'json', 'typescript']);

  // Aliases resolve to the grammar's id: `yml` is a name Shiki answers to, not
  // a module under `shiki/langs/`.
  const grammarIds = new Map(
    bundledLanguagesInfo.flatMap((info) =>
      [info.id, ...(info.aliases ?? [])].map((name) => [name, info.id] as const)
    )
  );

  for (const band of config?.landing?.showcase ?? []) {
    for (const file of band?.demo?.files ?? []) {
      // Only names with a module behind them: `text` and anything Shiki does
      // not ship would be an `import()` Vite cannot resolve, and that fails
      // the build rather than degrading one block.
      const id = grammarIds.get(file?.language?.toLowerCase() ?? '');

      if (id) languages.add(id);
    }
  }

  // Read when the template is written, after every module has set up, so an
  // integration's `addRuntimeGrammars` counts whatever order it ran in.
  const loaders = () =>
    [...new Set([...languages, ...runtimeGrammars(nuxt)])]
      .sort()
      .map(
        (language) =>
          `  ${JSON.stringify(language)}: () => import('shiki/langs/${language}.mjs')`
      )
      .join(',\n');

  // `nuxt.options.build.templates` rather than `addTemplate`: `@nuxt/kit` is not
  // a dependency of this layer and none of its five modules imports one, which
  // keeps the layer's install free of a package that has to track `nuxt`'s own
  // version. This is what the helper does anyway.
  nuxt.options.build.templates.push(
    {
      filename: 'duxt-grammars.mjs',
      getContents: () => `export const grammars = {\n${loaders()}\n};\n`
    },
    {
      filename: 'types/duxt-grammars.d.ts',
      write: true,
      getContents: () =>
        [
          "declare module '#build/duxt-grammars.mjs' {",
          '  export const grammars: Record<string, () => Promise<unknown>>;',
          '}',
          ''
        ].join('\n')
    }
  );

  nuxt.hook('prepare:types', ({ references }) => {
    references.push({
      path: join(nuxt.options.buildDir, 'types/duxt-grammars.d.ts')
    });
  });
}

function writeGeneratorMeta(
  nuxt: Nuxt,
  generator: DuxtBuildConfig['generator']
) {
  const meta: Record<string, string> = {};
  if (generator !== false) {
    meta.generator = 'duxt';
    if (generator?.packages !== false) {
      const companions = new Set<string>();
      for (const layer of nuxt.options._layers.slice(1)) {
        const name = readLayerPackage(layer.cwd)?.name;
        if (typeof name === 'string' && /^@kirchdev\/duxt-.+$/.test(name))
          companions.add(name);
      }
      if (companions.size)
        meta['duxt-packages'] = [...companions].sort().join(',');
    }
  }
  nuxt.options.build.templates.push({
    filename: 'duxt-generator-meta.ts',
    write: true,
    getContents: () =>
      `const meta: Record<string, string> = ${JSON.stringify(meta)};\nexport default meta;\n`
  });
}

interface LayerPackage {
  name?: string;
  version?: string;
  homepage?: string;
  repository?: { url?: string };
}

function readLayerPackage(layerDir: string): LayerPackage | undefined {
  try {
    return JSON.parse(
      readFileSync(join(layerDir, 'package.json'), 'utf8')
    ) as LayerPackage;
  } catch {
    return undefined;
  }
}

function layerIdentity(layerDir: string) {
  try {
    const pkg = readLayerPackage(layerDir);
    if (!pkg) return {};

    return {
      layerVersion: pkg.version,
      layerHomepage: pkg.homepage,
      layerRepository: pkg.repository?.url
        ?.replace(/^git\+/, '')
        .replace(/\.git$/, '')
    };
  } catch {
    return {};
  }
}

/**
 * One origin, stated once.
 *
 * `i18n.baseUrl` is where a Nuxt site already has to say what domain it is
 * served from — hreflang is not valid relative — and robots, the sitemap and
 * the OG images each want the same answer under a different key. Copying it
 * here means a consumer sets one value; an explicit `site.url` still wins,
 * because a human wrote it.
 */
function shareSiteUrl(nuxt: Nuxt) {
  const baseUrl = (nuxt.options as { i18n?: { baseUrl?: string } }).i18n
    ?.baseUrl;

  if (!baseUrl || typeof baseUrl !== 'string') return;

  const site = (nuxt.options as { site?: { url?: string } }).site ?? {};
  if (site.url) return;

  (nuxt.options as { site?: { url?: string } }).site = {
    ...site,
    url: baseUrl
  };
}

/**
 * The MCP server's name, from the site's own title.
 *
 * `mcp.name` is a nuxt.config key, not an app.config one, so it is the single
 * duxt-facing option a consumer cannot set beside the others. Left as a literal
 * it published duxt's own name from every downstream site. Derived here
 * instead: the title a consumer already writes in `app.config.ts` names the
 * server too, and anyone wanting a different one still writes `mcp: { name }`
 * in `nuxt.config.ts`, which defu keeps ahead of this.
 *
 * A record is resolved against `i18n.defaultLocale`, because the server has one
 * name and no request to read a language from. A consumer who wrote an i18n KEY
 * as their title gets that key — the build has no translator, which is why a
 * literal or a record is the documented form.
 *
 * The module's own default is the empty string, so this must always answer.
 */
function nameMcpServer(
  nuxt: Nuxt,
  title: string | Record<string, string> | undefined
) {
  const options = nuxt.options as {
    mcp?: { name?: string };
    i18n?: { defaultLocale?: string };
  };
  if (!options.mcp || options.mcp.name) return;

  const locale = options.i18n?.defaultLocale;
  const name =
    typeof title === 'string'
      ? title
      : title
        ? ((locale && title[locale]) ?? Object.values(title)[0])
        : undefined;

  options.mcp.name = name ? `${name} documentation` : 'Documentation';
}

/**
 * Keep the versions the page tells a crawler to ignore out of the sitemap.
 *
 * A non-default version carries `noindex` and a canonical pointing at the
 * current one; an `eol` version is gone whether or not it is the default.
 * Listing either in the sitemap asks a crawler to fetch exactly what the page
 * then tells it to drop — the two halves have to agree, so both are derived
 * from the same manifest.
 *
 * Four patterns per prefix because the locale segment sits in front of it:
 * `/workflows/v0.7.0` and `/de-DE/workflows/v0.7.0` are the same page.
 */
function excludeOldVersionsFromSitemap(
  nuxt: Nuxt,
  sources: ReturnType<typeof duxtManifest>
) {
  const hidden = sources.filter(
    (source) => source.prefix && (!source.isDefault || source.status === 'eol')
  );

  if (!hidden.length) return;

  const options = nuxt.options as {
    sitemap?: { exclude?: string[] };
  };

  const exclude = options.sitemap?.exclude ?? [];

  for (const source of hidden) {
    exclude.push(
      source.prefix,
      `${source.prefix}/**`,
      `/*${source.prefix}`,
      `/*${source.prefix}/**`
    );
  }

  options.sitemap = { ...options.sitemap, exclude: [...new Set(exclude)] };
}
