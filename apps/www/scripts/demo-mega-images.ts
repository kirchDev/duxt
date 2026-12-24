import assert from 'node:assert/strict';
import type { Browser, Locator } from 'playwright-core';
import { hydrated, type Page } from './browser.ts';

const WIDTHS = [1024, 1440, 2560];
const THEMES = ['light', 'dark'] as const;
/** On /docs only Mega panel takes all the width there is. */
const PANELS = [
  { label: 'Mega columns', columns: 4, width: 960 },
  { label: 'Mega grid', columns: 3, width: 720 },
  { label: 'Mega panel', columns: 6, width: Infinity },
  { label: 'Mega images', columns: 4, width: 960 }
];
const GROUPS = [
  {
    name: 'API',
    links: [
      ['OpenAPI', '/openapi'],
      ['Bruno', '/bruno']
    ]
  },
  {
    name: 'Content',
    links: [
      ['Wiki', '/wiki'],
      ['Changelog', '/changelog']
    ]
  },
  {
    name: 'Writing',
    links: [
      ['Images', '/docs/images'],
      ['Diagrams', '/docs/diagrams']
    ]
  },
  {
    name: 'Infra',
    links: [
      ['Terraform/OpenTofu', '/terraform'],
      ['Versions', '/docs/versions']
    ]
  }
];
const STAGES = ['Source', 'Collection', 'Page'];

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const inside = (inner: Box, outer: Box) =>
  inner.left >= outer.left - 0.5 &&
  inner.right <= outer.right + 0.5 &&
  inner.top >= outer.top - 0.5 &&
  inner.bottom <= outer.bottom + 0.5;

/** The header follows the notice's height a frame late; menus hang from it. */
async function settled(page: Page) {
  await page.waitForFunction(
    () => {
      const notice = document.querySelector(
        '[role="status"]:has(> [data-duxt-announcement])'
      );
      const header = document.querySelector('header');
      return (
        notice &&
        header &&
        Math.abs(
          header.getBoundingClientRect().top -
            notice.getBoundingClientRect().bottom
        ) <= 1
      );
    },
    undefined,
    { timeout: 10_000 }
  );
}

/** Opens a menu from the header and waits until its panel stops moving. */
async function open(page: Page, label: string) {
  await page
    .locator('header')
    .first()
    .locator('nav')
    .getByRole('button', { name: label, exact: true })
    .click();
  const panel = page.getByRole('menu');
  await panel.getByRole('group').first().waitFor();
  await panel.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished))
  );
  return panel;
}

async function close(page: Page, panel: Locator) {
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
}

function measurePanel(panel: Locator) {
  return panel.evaluate((element) => {
    const groups = [...element.querySelectorAll('[role="group"]')];
    const { left, right, width } = element.getBoundingClientRect();
    return {
      width,
      centre: (left + right) / 2,
      viewport: document.documentElement.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
      overflow: element.scrollWidth - element.clientWidth,
      columns: getComputedStyle(
        groups[0]!.parentElement!
      ).gridTemplateColumns.split(' ').length,
      rows: new Set(groups.map((group) => group.getBoundingClientRect().top))
        .size
    };
  });
}

/** Where a preview is drawn, how much of it shows, and the scale it has. */
function measurePreview(image: Locator) {
  return image.evaluate(async (element: HTMLImageElement) => {
    element.loading = 'eager';
    await element.decode();
    const { naturalWidth, naturalHeight, clientWidth, clientHeight } = element;
    const style = getComputedStyle(element);
    const ratios = [clientWidth / naturalWidth, clientHeight / naturalHeight];
    const scale =
      style.objectFit === 'contain'
        ? Math.min(...ratios)
        : style.objectFit === 'cover'
          ? Math.max(...ratios)
          : NaN;
    const [x, y] = style.objectPosition
      .split(' ')
      .map((part) => (part.endsWith('%') ? parseFloat(part) / 100 : NaN));
    const box = element.getBoundingClientRect();
    const group = element.closest('[role="group"]')!.getBoundingClientRect();
    const drawn = {
      left: (clientWidth - naturalWidth * scale) * x!,
      top: (clientHeight - naturalHeight * scale) * y!,
      width: naturalWidth * scale,
      height: naturalHeight * scale
    };
    return {
      source: element.src,
      fit: style.objectFit,
      box: { y: box.y - group.y, width: box.width, height: box.height },
      tile: { left: 0, top: 0, right: clientWidth, bottom: clientHeight },
      scale,
      drawn: {
        ...drawn,
        right: drawn.left + drawn.width,
        bottom: drawn.top + drawn.height
      }
    };
  });
}

/** The stages and arrows of the API diagram, in its own pixels. */
async function readDiagram(page: Page, source: string) {
  const response = await page.goto(source);
  assert.equal(response?.status(), 200, source);
  return page.evaluate(() => {
    const box = (element: Element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    return {
      stages: [...document.querySelectorAll('text')].map((text) => ({
        name: text.textContent!.trim(),
        size: parseFloat(getComputedStyle(text).fontSize),
        ...box(text)
      })),
      arrows: [...document.querySelectorAll('path')].map(box)
    };
  });
}

/** Each label drawn in full, with its contrast against the panel. */
function readLabels(panel: Locator) {
  return panel.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const luminance = (...layers: string[]) => {
      for (const layer of layers) {
        context.fillStyle = layer;
        context.fillRect(0, 0, 1, 1);
      }
      const [red, green, blue] = [...context.getImageData(0, 0, 1, 1).data].map(
        (channel) => {
          const value = channel / 255;
          return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
        }
      );
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const surface = getComputedStyle(element).backgroundColor;
    const behind = luminance('#fff', surface);
    const bounds = element.getBoundingClientRect();
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const labels = [];
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      if (!text.nodeValue!.trim()) continue;
      const parent = text.parentElement!;
      const range = document.createRange();
      range.selectNodeContents(text);
      const drawn = range.getBoundingClientRect();
      const cell = parent.closest('[role="group"]')!.getBoundingClientRect();
      const ink = luminance(surface, getComputedStyle(parent).color);
      labels.push({
        name: text.nodeValue!.trim(),
        fits:
          drawn.width > 0 &&
          drawn.left >= cell.left &&
          drawn.right <= cell.right &&
          drawn.top >= bounds.top &&
          drawn.bottom <= bounds.bottom &&
          parent.scrollWidth <= parent.clientWidth + 1,
        contrast:
          (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05)
      });
    }
    return labels;
  });
}

async function checkPreviews(page: Page, panel: Locator, where: string) {
  const groups = panel.getByRole('group');
  assert.equal(await groups.count(), GROUPS.length, `${where}: groups`);
  const previews = [];
  for (const [index, { name, links }] of GROUPS.entries()) {
    const group = groups.nth(index);
    assert.equal(
      (
        await group.locator('[data-slot="dropdown-menu-label"]').innerText()
      ).trim(),
      name,
      `${where}: group ${index + 1}`
    );
    assert.deepEqual(
      await group
        .getByRole('menuitem')
        .evaluateAll((items) =>
          items.map((item) => [
            item.textContent!.trim(),
            item.getAttribute('href')
          ])
        ),
      links,
      `${where}: ${name} links`
    );
    const preview = await measurePreview(group.locator('img'));
    const at = `${where}: ${name} preview ${JSON.stringify(preview)}`;
    assert.ok(preview.scale > 0, `${at} keeps its proportions`);
    assert.ok(
      preview.drawn.width >= preview.tile.right - 1 &&
        preview.drawn.height >= preview.tile.bottom - 1,
      `${at} fills its tile`
    );
    // The ornament is a pattern: it loses its sides, never its height.
    assert.ok(
      name === 'Writing'
        ? preview.drawn.height <= preview.tile.bottom + 1
        : inside(preview.drawn, preview.tile),
      `${at} is cropped`
    );
    previews.push(preview);
  }
  for (const { source, box } of previews.slice(1))
    assert.deepEqual(
      [box.y, box.width, box.height].map(Math.round),
      [previews[0]!.box.y, previews[0]!.box.width, previews[0]!.box.height].map(
        Math.round
      ),
      `${where}: ${source} lines up with the other previews`
    );
  assert.equal(
    new Set(previews.map(({ source }) => source)).size,
    GROUPS.length,
    `${where}: every group has its own preview`
  );

  const labels = await readLabels(panel);
  assert.equal(labels.length, 12, `${where}: ${JSON.stringify(labels)}`);
  for (const label of labels) {
    const at = `${where}: ${JSON.stringify(label)}`;
    assert.ok(label.fits, `${at} is clipped`);
    assert.ok(label.contrast >= 4.5, `${at} is hard to read`);
  }
  return previews[0]!;
}

type Diagram = Awaited<ReturnType<typeof readDiagram>>;
type Preview = Awaited<ReturnType<typeof measurePreview>>;

/** All three stages and the arrows between them, at a readable size. */
function assertDiagram(diagram: Diagram, preview: Preview, where: string) {
  const place = (box: Box): Box => ({
    left: preview.drawn.left + box.left * preview.scale,
    right: preview.drawn.left + box.right * preview.scale,
    top: preview.drawn.top + box.top * preview.scale,
    bottom: preview.drawn.top + box.bottom * preview.scale
  });
  assert.deepEqual(
    diagram.stages.map(({ name }) => name),
    STAGES,
    `${where}: API stages`
  );
  assert.equal(diagram.arrows.length, STAGES.length - 1, `${where}: arrows`);
  for (const stage of diagram.stages) {
    assert.ok(
      inside(place(stage), preview.tile),
      `${where}: ${stage.name} leaves its tile`
    );
    assert.ok(
      stage.size * preview.scale >= 10,
      `${where}: ${stage.name} is ${stage.size * preview.scale}px tall`
    );
  }
  for (const [index, arrow] of diagram.arrows.entries()) {
    const [from, to] = diagram.stages.slice(index, index + 2);
    assert.ok(
      inside(place(arrow), preview.tile) &&
        arrow.left > from!.right &&
        arrow.right < to!.left,
      `${where}: the arrow from ${from!.name} to ${to!.name}`
    );
  }
}

/**
 * The demo's Mega images menu: four groups in one bounded row, each under a
 * recognizable preview, beside menus that keep their own widths.
 */
export async function checkDemoMegaImages(browser: Browser, origin: string) {
  await Promise.all(
    THEMES.flatMap((theme) =>
      WIDTHS.map(async (width) => {
        const context = await browser.newContext({
          locale: 'en-GB',
          colorScheme: theme,
          viewport: { width, height: 900 }
        });
        try {
          const page = await context.newPage();
          const response = await page.goto(`${origin}/docs`);
          assert.equal(response?.status(), 200, '/docs');
          await hydrated(page);
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
          await settled(page);
          assert.equal(
            await page.evaluate(() =>
              document.documentElement.classList.contains('dark')
            ),
            theme === 'dark',
            `The ${theme} theme is on`
          );

          let api: Preview | undefined;
          for (const expected of PANELS) {
            const where = `${expected.label}, ${theme}, ${width}px`;
            const panel = await open(page, expected.label);
            const drawn = await measurePanel(panel);
            const at = `${where}: ${JSON.stringify(drawn)}`;
            assert.equal(drawn.columns, expected.columns, at);
            assert.ok(
              Math.abs(
                drawn.width - Math.min(drawn.viewport - 32, expected.width)
              ) <= 1,
              `${at} has another width`
            );
            assert.ok(
              Math.abs(drawn.centre - drawn.viewport / 2) <= 1,
              `${at} is off centre`
            );
            assert.ok(
              drawn.overflow === 0 && drawn.pageWidth <= drawn.viewport,
              `${at} overflows`
            );
            if (expected.label === 'Mega panel')
              assert.equal(
                (await panel.locator('img').boundingBox())?.height,
                96,
                `${where}: the intro image keeps its height`
              );
            if (expected.label === 'Mega images') {
              assert.equal(drawn.rows, 1, `${at} breaks its row`);
              api = await checkPreviews(page, panel, where);
            }
            await close(page, panel);
          }

          const [, target] = GROUPS[WIDTHS.indexOf(width)]!.links[0]!;
          const panel = await open(page, 'Mega images');
          await panel.locator(`a[href="${target}"]`).click();
          await page.waitForURL(origin + target);

          assertDiagram(
            await readDiagram(page, api!.source),
            api!,
            `Mega images, ${theme}, ${width}px`
          );
        } finally {
          await context.close();
        }
      })
    )
  );
  console.log(
    'Demo Mega images (#598): one centred row of four recognizable previews at 1024, 1440 and 2560 px in both themes, with every API stage and arrow; the other mega menus keep their widths.'
  );
}
