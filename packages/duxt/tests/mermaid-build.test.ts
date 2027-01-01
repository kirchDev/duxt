import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { addTemplate } from 'nuxt/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browserPath } from '../build/browser';
import type { DuxtPrerenderCommand } from '../build/cli/cli';
import { readContentCache } from '../build/content/content-cache';
import { renderMermaidSources } from '../build/mermaid/render';
import { setupMermaid, type MermaidDiagram } from '../build/mermaid/setup';
import { setupSplitPrerender } from '../build/prerender/build';
import { hashBytes, readPlan } from '../build/prerender/plan';

vi.mock('nuxt/kit', () => ({ addTemplate: vi.fn() }));
vi.mock('../build/browser', () => ({ browserPath: vi.fn(() => null) }));
vi.mock('../build/content/content-cache', () => ({
  readContentCache: vi.fn(),
  separateParseCache: () => undefined,
  shareContentCache: () => {}
}));
vi.mock('../build/mermaid/render', () => ({ renderMermaidSources: vi.fn() }));
vi.mock('../build/prerender/inputs', () => ({
  captureClient: async () => 'c'.repeat(64),
  restoreClient: () => {},
  splitBuildId: () => 'b'.repeat(64)
}));
vi.mock('../build/prerender/source-snapshot', () => ({
  writeSourceSnapshotTags: () => {}
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('fails a Mermaid build without a browser in the deployment workflow', async () => {
  const hookOnce = vi.fn<(name: string, render: () => Promise<void>) => void>();
  const nuxt = { hooks: { hookOnce }, options: {} } as unknown as Nuxt;
  setupMermaid(nuxt, { build: true });
  const [name, render] = hookOnce.mock.calls[0]!;
  expect(name).toBe('app:resolve');

  vi.stubEnv('DUXT_MERMAID_REQUIRE_BROWSER', '1');
  await expect(render()).rejects.toThrow('Set DUXT_BROWSER to its executable');

  vi.stubEnv('DUXT_MERMAID_REQUIRE_BROWSER', undefined);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await expect(render()).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('Using client rendering.')
  );
});

describe('a split build', () => {
  const diagrams = ['graph TD; A-->B', 'graph TD; B-->C'];
  const later = ['render', 'assemble'] as const;
  let root: string;
  let plan: string;
  let file: string;
  /** The diagrams on the site's pages. The others are in its options. */
  let onPages: string[];
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'duxt-diagrams-'));
    plan = join(root, 'plan');
    file = join(plan, 'diagrams.json');
    mkdirSync(plan);
    onPages = [diagrams[1]!];
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.mocked(browserPath).mockReturnValue('/chrome');
    vi.mocked(readContentCache).mockImplementation(() => [
      {
        collection: 'docs',
        path: '/',
        file: 'docs/index.md',
        content: {
          body: {
            type: 'minimark',
            value: onPages.map((code) => ['mermaid', { code }])
          }
        }
      }
    ]);
    vi.mocked(renderMermaidSources).mockImplementation(
      async (_browser, sources) =>
        new Map(
          [...sources]
            .filter((source) => source.startsWith('graph'))
            .map((source) => [
              source,
              {
                light: `<svg>${source}</svg>`,
                dark: `<svg class="dark">${source}</svg>`
              }
            ])
        )
    );
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  /** The templates a build registers for its diagrams. */
  async function build(
    operation?: DuxtPrerenderCommand['operation'],
    sources = diagrams.slice(0, 1)
  ) {
    const hooks = new Map<string, (argument?: unknown) => unknown>();
    const hook = (name: string, run: () => unknown) => hooks.set(name, run);
    let beforeHook!: (event: { name: string }) => void;
    let afterRoutes!: (event: { name: string; args: unknown[] }) => void;
    const nuxt = {
      options: {
        rootDir: root,
        _layers: [],
        appConfig: { duxt: { resolvedSources: [{}] } },
        icon: { provider: 'server' },
        nitro: {},
        plugins: [],
        runtimeConfig: { app: {} },
        build: {
          templates: [
            {
              filename: 'content/manifest.ts',
              options: { manifest: { checksum: { docs: 'v1' } } }
            }
          ]
        }
      },
      hook,
      hooks: {
        hookOnce: hook,
        beforeEach: (run: typeof beforeHook) => (beforeHook = run)
      },
      runWithContext: (run: () => void) => run()
    } as unknown as Nuxt;
    vi.mocked(addTemplate).mockClear();
    vi.mocked(renderMermaidSources).mockClear();
    const stopped = new Error('stopped');
    if (operation) {
      setupSplitPrerender(
        nuxt,
        {
          operation,
          plan,
          part: 1,
          parts: 1,
          shards: join(root, 'shards'),
          output: join(root, 'output')
        } as DuxtPrerenderCommand,
        operation === 'inventory'
          ? undefined
          : readPlan(join(plan, 'plan.json')),
        operation === 'inventory' ? plan : join(root, 'result'),
        join(root, 'staging'),
        stopped
      );
      await hooks.get('modules:before')!();
      beforeHook({ name: 'modules:done' });
      hooks.get('modules:done')!();
    }
    setupMermaid(nuxt, { build: true, sources });
    await hooks.get('app:resolve')!();
    if (operation) {
      await hooks.get('nitro:build:before')?.();
      hooks.get('nitro:init')!({
        hooks: {
          hook: () => {},
          beforeEach: () => {},
          afterEach: (run: typeof afterRoutes) => (afterRoutes ??= run)
        },
        options: {
          preset: 'cloudflare-module',
          output: { publicDir: join(root, 'public') },
          prerender: { crawlLinks: false, ignore: [], concurrency: 1 },
          publicAssets: [],
          routeRules: {}
        }
      });
      const resolveRoutes = () =>
        afterRoutes({ name: 'prerender:routes', args: [new Set(['/'])] });
      if (operation === 'inventory') expect(resolveRoutes).toThrow(stopped);
      else resolveRoutes();
    }
    return {
      templates: vi
        .mocked(addTemplate)
        .mock.calls.map(([template]) =>
          (template as { getContents: () => string }).getContents()
        ),
      drew: vi.mocked(renderMermaidSources).mock.calls.length > 0
    };
  }

  /** Changes the plan as if the inventory had written it this way. */
  function rewritePlan(change: { diagrams: string | undefined }) {
    const path = join(plan, 'plan.json');
    writeFileSync(path, JSON.stringify({ ...readPlan(path), ...change }));
  }

  it('draws its diagrams once, in the inventory', async () => {
    const ordinary = await build();
    expect(ordinary.drew).toBe(true);
    expect(ordinary.templates).toHaveLength(1 + diagrams.length);

    expect(await build('inventory')).toEqual(ordinary);
    expect(readPlan(join(plan, 'plan.json')).diagrams).toBe(
      hashBytes(readFileSync(file))
    );

    const taken = { ...ordinary, drew: false };
    expect(await build('render')).toEqual(taken);
    // With nothing left to draw, it does not need a browser either.
    vi.mocked(browserPath).mockReturnValue(null);
    expect(await build('assemble')).toEqual(taken);
  });

  it('hands on that a site has no diagram', async () => {
    onPages = [];
    const none = { drew: false, templates: [expect.any(String)] };
    expect(await build('inventory', [])).toEqual(none);
    expect(readFileSync(file, 'utf8')).toBe('[]');
    for (const operation of later)
      expect(await build(operation, [])).toEqual(none);
  });

  it('leaves a diagram that Mermaid cannot draw to the browser', async () => {
    onPages.push('not a diagram');
    const ordinary = await build();
    expect(ordinary.templates).toHaveLength(1 + diagrams.length);

    expect(await build('inventory')).toEqual(ordinary);
    for (const operation of later)
      expect(await build(operation)).toEqual({ ...ordinary, drew: false });
  });

  describe.each(later)('at the %s step', (operation) => {
    type Drawn = Required<MermaidDiagram>;
    const other = 'graph TD; Z-->W';

    it('draws them itself where the inventory had no browser', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.mocked(browserPath).mockReturnValue(null);
      expect(await build('inventory')).toMatchObject({ drew: false });

      vi.mocked(browserPath).mockReturnValue('/chrome');
      expect(await build(operation)).toEqual(await build());
    });

    it('draws them itself where an older plan has none', async () => {
      await build('inventory');
      rmSync(file);
      rewritePlan({ diagrams: undefined });

      expect(await build(operation)).toEqual(await build());
    });

    it('stops where the plan names a file that is missing', async () => {
      await build('inventory');
      rmSync(file);

      await expect(build(operation)).rejects.toThrow(
        `Cannot use the Mermaid diagrams in ${file}: the plan names this file, but it is missing. Run the inventory again.`
      );
      expect(renderMermaidSources).not.toHaveBeenCalled();
    });

    it.each<[string, (drawn: Drawn[], text: string) => unknown, string]>([
      ['cut off', (_drawn, text) => text.slice(0, -1), 'JSON'],
      ['null', () => null, 'expected array, received null'],
      ['empty', () => [], `"${diagrams[0]}" is on this site, but not listed`],
      [
        'without one diagram',
        ([first]) => [first],
        `"${diagrams[1]}" is on this site, but not listed`
      ],
      [
        'with one diagram twice',
        ([first, second]) => [first, second, first],
        `"${diagrams[0]}" is not on this site or listed twice`
      ],
      [
        'without a dark drawing',
        ([[source, { light }], second]) => [[source, { light }], second],
        'at [0][1].dark'
      ],
      [
        'with an empty drawing',
        ([[source, { dark }], second]) => [
          [source, { light: '', dark }],
          second
        ],
        'at [0][1].light'
      ],
      [
        'with null for the drawings',
        ([[source], second]) => [[source, null], second],
        'at [0][1]'
      ],
      [
        'of another site',
        ([[, drawings]]) => [[other, drawings]],
        `"${other}" is not on this site or listed twice`
      ],
      [
        'with one of another site',
        ([first, second]) => [first, second, [other, first![1]]],
        `"${other}" is not on this site or listed twice`
      ]
    ])('refuses a list that is %s', async (_case, damage, reason) => {
      await build('inventory');
      const text = readFileSync(file, 'utf8');
      const damaged = damage(JSON.parse(text) as Drawn[], text);
      const data =
        typeof damaged === 'string' ? damaged : JSON.stringify(damaged);
      writeFileSync(file, data);

      await expect(build(operation)).rejects.toThrow(
        `${file}: the file is not the one that the plan names. Run the inventory again.`
      );
      // Not even from a plan that was written with it.
      rewritePlan({ diagrams: hashBytes(data) });
      await expect(build(operation)).rejects.toThrow(reason);
      expect(renderMermaidSources).not.toHaveBeenCalled();
    });

    it('refuses swapped drawings, which only the digest tells', async () => {
      const { templates } = await build('inventory');
      const [[first, a], [second, b]] = JSON.parse(
        readFileSync(file, 'utf8')
      ) as [Drawn, Drawn];
      const swapped = JSON.stringify([
        [first, b],
        [second, a]
      ]);
      writeFileSync(file, swapped);

      await expect(build(operation)).rejects.toThrow(
        'the file is not the one that the plan names'
      );
      rewritePlan({ diagrams: hashBytes(swapped) });
      const taken = await build(operation);
      expect(taken.templates).toHaveLength(templates.length);
      expect(taken.templates).not.toEqual(templates);
    });
  });
});
