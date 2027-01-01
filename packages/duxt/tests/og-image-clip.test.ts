import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { describe, expect, it } from 'vitest';
import * as ogImage from '../app/utils/og-image';
import * as textDirection from '../app/utils/text-direction';

const require = createRequire(import.meta.url);
const vue = require('vue');
const { renderToString } = require('vue/server-renderer');
const { parse, compileScript } = require('vue/compiler-sfc');
const { transpileModule, ModuleKind, ScriptTarget } = require('typescript');

/**
 * Runs a component's module with what it imports, and with Vue's functions,
 * which Nuxt auto-imports. No build flag of `import.meta` is set.
 */
function load(source: string, imports: (name: string) => unknown): object {
  const { outputText } = transpileModule(
    source.replaceAll('import.meta', '({})'),
    {
      compilerOptions: {
        module: ModuleKind.CommonJS,
        target: ScriptTarget.ES2022
      }
    }
  );
  const module: { default?: object } = {};
  new Function('require', 'exports', ...Object.keys(vue), outputText)(
    imports,
    module,
    ...Object.values(vue)
  );

  return module.default!;
}

const filename = fileURLToPath(
  new URL('../app/components/OgImage/Duxt.satori.vue', import.meta.url)
);
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename });
const template = load(
  compileScript(descriptor, { id: 'card', inlineTemplate: true }).content,
  (name) =>
    ({
      vue,
      '@duxt/utils/og-image': ogImage,
      '@duxt/utils/text-direction': textDirection
    })[name]
);

/** Nuxt's own renderer of an island, and the islands it finds by name. */
const islandComponents: Record<string, object> = {};
const IslandRenderer = load(
  readFileSync(
    join(
      dirname(require.resolve('nuxt/package.json')),
      'dist/app/components/island-renderer.js'
    ),
    'utf8'
  ),
  (name) =>
    ({
      vue,
      '#build/components.islands.mjs': { islandComponents },
      '../island-props.js': { findReservedRootIslandPropKey() {} }
    })[name]
);

const fonts = ([400, 700] as const).map((weight) => ({
  name: 'sans-serif',
  weight,
  style: 'normal' as const,
  data: readFileSync(
    require.resolve(
      `@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-latin-${weight}-normal.woff`
    )
  )
}));

type Vnode = {
  type: unknown;
  props: { style?: object } | null;
  children: any;
  component: { subTree: Vnode } | null;
};

type SatoriElement = {
  type: string;
  props: { style: Record<string, unknown>; children: SatoriElement[] };
};

/** What Vue rendered as the elements satori takes, without what it left out. */
function elements({
  type,
  props,
  children,
  component
}: Vnode): SatoriElement[] {
  if (component) return elements(component.subTree);
  if (typeof type !== 'string') return [];

  return [
    {
      type,
      props: {
        ...props,
        style: { ...props?.style },
        children: Array.isArray(children)
          ? children.flatMap(elements)
          : children
      }
    }
  ];
}

/** A template as Nuxt renders it for nuxt-og-image, which is as an island. */
async function island(component: object, props: object) {
  islandComponents.template = vue.defineAsyncComponent(async () => component);
  const root = vue.h(IslandRenderer, { context: { name: 'template', props } });
  await renderToString(root);

  return elements(root)[0]!;
}

const card = (props: object) =>
  island(template, {
    site: 'Acme',
    section: '',
    description: '',
    accent: '',
    ...props
  });

/** The frame nuxt-og-image lays every template into, from its own source. */
const [, frame] = /`(position: relative;[^`]*)`/.exec(
  readFileSync(
    new URL(
      'runtime/server/og-image/core/vnodes.js',
      import.meta.resolve('nuxt-og-image')
    ),
    'utf8'
  )
)!;
const frameStyle = vue.normalizeStyle([
  frame!
    .replace('${ctx.options.width}', '1200')
    .replace('${ctx.options.height}', '600')
]);

/** The SVG of a template in that frame. */
const draw = (root: SatoriElement) =>
  satori(
    {
      type: 'div',
      props: { style: frameStyle, children: [root] }
    } as unknown as Parameters<typeof satori>[0],
    { width: 1200, height: 600, fonts }
  );

const pixels = async (root: SatoriElement) =>
  new Resvg(await draw(root), { font: { loadSystemFonts: false } }).render()
    .pixels;

const colour = (image: Buffer, x: number, y: number) => [
  ...image.subarray((y * 1200 + x) * 4, (y * 1200 + x) * 4 + 3)
];

/** A wordmark wider than the card once it is as high as the card draws it. */
const wideLogo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="44"><circle cx="1000" cy="22" r="20"/></svg>'
)}`;

describe('the social card', () => {
  /**
   * satori puts the clip path and the mask of an `overflow: hidden` on every
   * element inside it, and resvg draws each of them as a layer of its own. The
   * grid, the fade and the glow are as large as the image.
   */
  it.each(['ltr', 'rtl'])('clips nothing but its text (%s)', async (dir) => {
    const svg = await draw(
      await card({ title: 'Install the tool', dir, theme: 'dark' })
    );
    const layers = svg.match(/url\(#satori_(?:cp|om)-[^)]*\)/g);

    expect(new Set(layers)).toEqual(
      new Set(['url(#satori_cp-id-0-4)', 'url(#satori_om-id-0-4)'])
    );
  });

  /** resvg cuts a layer inside a layer off at twice the width of the image. */
  it('draws a long word from its start on a right-to-left card', async () => {
    const image = await pixels(
      await card({ site: '', title: 'B'.repeat(60), dir: 'rtl' })
    );
    const start = Array.from(
      { length: 600 },
      (_, y) => colour(image, 1104, y)[0]!
    );

    expect(Math.max(...start)).toBeGreaterThan(200);
  });

  /** A site may put the card into a template of its own, which hands it all. */
  it('ends at the box of a template around it', async () => {
    const box = (style: object, child: object) =>
      vue.h('div', { style: { display: 'flex', ...style } }, [child]);
    const around = {
      render: ({ $attrs }: { $attrs: object }) =>
        box(
          { padding: '100px', background: '#0000ff' },
          box({ width: '1000px', height: '400px' }, vue.h(template, $attrs))
        )
    };
    const image = await pixels(
      await island(around, { title: 'o'.repeat(60), accent: '#fb923c' })
    );
    const outside = new Set<string>();
    for (let y = 0; y < 600; y++)
      for (let x = 0; x < 1200; x++)
        if (x < 100 || x >= 1100 || y < 100 || y >= 500)
          outside.add(colour(image, x, y).join());

    expect(outside).toEqual(new Set(['0,0,255']));
    expect(colour(image, 105, 300)).toEqual([251, 146, 60]);
  });

  it.each([
    ['a title that fits', { title: 'Install the tool' }],
    ['a word past the side', { title: 'o'.repeat(60) }],
    ['a word past the side, mirrored', { title: 'o'.repeat(60), dir: 'rtl' }],
    [
      'lines past the bottom',
      { title: 'baggage '.repeat(30), section: 'Guide' }
    ],
    ['a logo past the side', { title: 'Logo', logo: wideLogo, version: '1.x' }]
  ])('is the image its frame would clip: %s', async (_, props) => {
    const drawn = await card({ accent: '#fb923c', theme: 'dark', ...props });
    const clipped = await card({ accent: '#fb923c', theme: 'dark', ...props });
    clipped.props.style.position = 'relative';
    for (const box of clipped.props.children)
      box.props.style.overflow = 'visible';

    expect((await pixels(drawn)).equals(await pixels(clipped))).toBe(true);
  });

  /** satori draws a background once, as a tile, and fills its box with that. */
  it('draws no more of its background than it needs', async () => {
    const svg = await draw(await card({ title: 'Install the tool' }));
    const tiles = svg.matchAll(
      /<pattern.*?<rect[^>]* width="(\d+)" height="(\d+)"/g
    );

    expect(
      Array.from(tiles, ([, width, height]) => `${width}x${height}`)
    ).toEqual([
      '48x48', // the grid
      '48x48',
      '1200x48', // the fade
      '440x380' // the glow
    ]);
  });

  it.each([
    ['fade', 1, { backgroundSize: '100% 100%' }],
    ['glow', 2, { width: '1200px', height: '600px' }]
  ])('draws the whole %s', async (_, at, style) => {
    const props = { title: 'Install the tool', accent: '#fb923c' };
    const drawn = await card(props);
    const whole = await card(props);
    Object.assign(whole.props.children[at]!.props.style, style);

    expect((await pixels(drawn)).equals(await pixels(whole))).toBe(true);
  });

  it('mirrors the glow on a right-to-left card', async () => {
    const bare = { site: '', title: '', accent: '#fb923c' };
    const ltr = await pixels(await card(bare));
    const rtl = await pixels(await card({ ...bare, dir: 'rtl' }));
    // Through the middle of the glow, from the edge to where it has run out.
    const row = Array.from({ length: 45 }, (_, step) => 10 * step);

    expect(row.map((x) => colour(rtl, 1199 - x, 60))).toEqual(
      row.map((x) => colour(ltr, x, 60))
    );
    expect(colour(ltr, 120, 60)[0]).toBeGreaterThan(colour(ltr, 440, 60)[0]!);
  });
});
