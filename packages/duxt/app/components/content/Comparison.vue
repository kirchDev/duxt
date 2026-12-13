<script setup lang="ts">
import type { FunctionalComponent, VNode } from 'vue';
import { useEventListener } from '@vueuse/core';
import type {
  DuxtComparisonHeading,
  DuxtComparisonSection,
  DuxtComparisonTable
} from '@duxt/utils/comparison';

/**
 * `::comparison` around a Markdown table: products across, features down.
 *
 * The table is read off the slot and drawn again, because Markdown cannot say
 * what a comparison needs: that the first cell of a row is its header, and
 * which column is the site's own.
 */
const props = defineProps<{
  /** The product to highlight, by its name in the header row. */
  highlight?: string;
}>();

const slots = useSlots();

provide(duxtLogoImagesKey, true);

/** The slot's blocks, its tables taken apart and the rest as it is. */
const blocks = () =>
  (slots.default?.() ?? []).map((node) => {
    const table = duxtComparisonTable(node);
    const highlighted = duxtComparisonHighlight(
      table?.head ?? [],
      props.highlight
    );
    if (import.meta.dev && table && props.highlight && highlighted < 0)
      console.warn(
        `[duxt] ::comparison highlights "${props.highlight}", which is no product in its header row.`
      );
    return { node, table, highlighted };
  });

const Nodes: FunctionalComponent<{ nodes: VNode[] }> = ({ nodes }) => nodes;
Nodes.props = ['nodes'];

// Centred under its product, because most cells are a single mark.
const alignment = (column: number, align?: 'end') =>
  column === 0 ? undefined : align === 'end' ? 'text-end' : 'text-center';

// In view while the products scroll under it, so it needs the surface the table
// stands on: the page, or the card of a `::preview`. Inset from the edge, so
// that a section's band reaches past the words in it.
const feature =
  'sticky start-0 z-10 border-e bg-(--duxt-surface,var(--background)) ps-3 text-start sm:border-e-0';

// The highlighted column is a CARD standing in the table: a surface of its own,
// a fine edge in the primary colour. Square, like every line of the table:
// rounded ends broke off the rules the rows run along. A bare
// tint read as grey beside the section bands, and a full frame boxed every
// section in. Each cell draws its part of the edge; the sides are shadows, so
// that they take no width from the column, and its foot takes the colour of the
// table's last line rather than a second line above it.
const frame =
  'bg-primary/5 shadow-[inset_1px_0_0_color-mix(in_oklab,var(--color-primary)_35%,transparent),inset_-1px_0_0_color-mix(in_oklab,var(--color-primary)_35%,transparent)] dark:bg-primary/12 [tbody:last-child>tr:last-child>&]:border-b-[color-mix(in_oklab,var(--color-primary)_35%,transparent)]';

// Its top, under the product's name.
const frameHead =
  'bg-primary/5 font-semibold text-primary shadow-[inset_1px_0_0_color-mix(in_oklab,var(--color-primary)_35%,transparent),inset_-1px_0_0_color-mix(in_oklab,var(--color-primary)_35%,transparent),inset_0_1px_0_color-mix(in_oklab,var(--color-primary)_35%,transparent)] dark:bg-primary/12';

// Across a section's band the card keeps its edge and takes the band's fill.
const frameBand =
  'shadow-[inset_1px_0_0_color-mix(in_oklab,var(--color-primary)_35%,transparent),inset_-1px_0_0_color-mix(in_oklab,var(--color-primary)_35%,transparent)]';

interface Part {
  heading?: DuxtComparisonHeading;
  sections: DuxtComparisonSection[];
}
/** A table of one or more parts, or a block that is no table. */
interface Group {
  node?: VNode;
  table?: DuxtComparisonTable;
  highlighted: number;
  parts: Part[];
}

/**
 * ONE TABLE FOR A PAGE OF SECTIONS. A heading followed by a table, and tables
 * that name the same products, are drawn as one table: the heading becomes a
 * band across it, and the products are named once, in a header that stays in
 * view. Drawn as a table per section, the names took a row of every section
 * and the highlighted column broke at every heading.
 */
const groups = (): Group[] => {
  const out: Group[] = [];
  const add = (
    table: DuxtComparisonTable,
    highlighted: number,
    heading?: DuxtComparisonHeading
  ) => {
    const part = { heading, sections: duxtComparisonSections(table.rows) };
    const last = out.at(-1);
    if (last?.table && duxtComparisonSameHead(last.table.head, table.head))
      last.parts.push(part);
    else out.push({ table, highlighted, parts: [part] });
  };
  const list = blocks();
  for (let at = 0; at < list.length; at++) {
    const { node, table, highlighted } = list[at]!;
    if (table) {
      add(table, highlighted);
      continue;
    }
    const heading = duxtComparisonHeading(node);
    const next = heading && list[at + 1];
    if (heading && next?.table) {
      add(next.table, next.highlighted, heading);
      at++;
    } else out.push({ node, highlighted: -1, parts: [] });
  }
  return out;
};

/** How many products the first table names, held to the widths CSS knows. */
const products = () => {
  const first = groups().find((group) => group.table)?.table;
  return first ? Math.min(Math.max(first.head.length - 1, 3), 11) : undefined;
};

/** Every row group of a table, the band of its part on the first. */
const bodies = (parts: Part[]) =>
  parts.flatMap(({ heading, sections }) =>
    sections.map((section, index) => ({
      ...section,
      heading: index === 0 ? heading : undefined
    }))
  );

// THE HEADER THAT STAYS. The table scrolls sideways in its own box, and a
// sticky element sticks only inside the box it scrolls in — so the table's own
// header cannot stick to the page. A copy of it stands in its place instead,
// in the page's flow and sticky there: rendered on the server and held by CSS,
// so that it neither waits for a script nor jumps on a reload half-way down.
// The table keeps its real header, for a screen reader only.
//
// Script does two small things: the copy follows the table sideways — scrolled
// rather than moved, so that its feature cell stays put as the table's does —
// and the band under it names the section that has gone under it.
const root = useTemplateRef<HTMLElement>('root');
const sections = ref<string[]>([]);
const measure = () => {
  const element = root.value;
  if (!element) return;
  const next = [
    ...element.querySelectorAll<HTMLElement>('[data-duxt-comparison-group]')
  ].map((group) => {
    const bar = group.querySelector('[data-duxt-comparison-bar]');
    const table = group.querySelector('[role=group] table');
    if (!bar || !table) return '';
    const bottom = bar.getBoundingClientRect().bottom;
    // Not over the last rows, where the bar stops with the table.
    if (table.getBoundingClientRect().bottom < bottom + 48) return '';
    let section = '';
    for (const band of group.querySelectorAll<HTMLElement>(
      '[data-duxt-comparison-band]'
    ))
      if (band.getBoundingClientRect().top < bottom - 0.5)
        section = band.dataset.duxtComparisonBand ?? '';
    return section;
  });
  if (next.join('\n') !== sections.value.join('\n')) sections.value = next;
};
let pending = 0;
const schedule = () => {
  pending ||= requestAnimationFrame(() => {
    pending = 0;
    measure();
  });
};
const follow = (scroller: HTMLElement) => {
  scroller
    .closest('[data-duxt-comparison-group]')
    ?.querySelectorAll<HTMLElement>('[data-duxt-comparison-copy]')
    .forEach((copy) => (copy.scrollLeft = scroller.scrollLeft));
};
useEventListener('scroll', schedule, { passive: true });
useEventListener('resize', schedule, { passive: true });
onMounted(() => {
  root.value
    ?.querySelectorAll<HTMLElement>('[data-duxt-comparison-group] [role=group]')
    .forEach(follow);
  measure();
});
onBeforeUnmount(() => cancelAnimationFrame(pending));
</script>

<template>
  <!-- The products of its first table, for the heading above it to take the
       table's width (`duxt.css`). -->
  <div
    ref="root"
    data-duxt-comparison
    :data-duxt-comparison-products="products()"
  >
    <template
      v-for="({ node, table, highlighted, parts }, at) in groups()"
      :key="at"
    >
      <!-- AS WIDE AS ITS PRODUCTS NEED, between the reading measure and the
           whole width the page gives it. Three products in a table as wide as
           the screen stood an arm's length apart; a table never narrower than
           the prose keeps it lined up with the text around it. -->
      <div
        v-if="table"
        data-duxt-comparison-group
        class="relative mx-auto mt-10 w-full max-w-[max(var(--container-3xl),calc(15rem+var(--duxt-comparison-products)*9rem))]"
        :style="{ '--duxt-comparison-products': table.head.length - 1 }"
      >
        <!-- The header the reader sees. Inert, so that its links are not a
             second stop for the keyboard; the padding keeps the rows that
             scroll under it clear of the site header. -->
        <div
          data-duxt-comparison-bar
          aria-hidden="true"
          inert
          class="sticky top-[calc(var(--duxt-header-offset)-0.1875rem)] z-20 bg-(--duxt-surface,var(--background)) pt-3"
        >
          <div data-duxt-comparison-copy class="overflow-hidden border-b">
            <table
              class="mt-0 w-full min-w-[calc(var(--duxt-comparison-feature)+var(--duxt-comparison-products)*7.5rem)] table-fixed border-b-0 [--duxt-comparison-feature:8rem] sm:[--duxt-comparison-feature:15rem]"
              :style="{ '--duxt-comparison-products': table.head.length - 1 }"
            >
              <colgroup>
                <col class="w-(--duxt-comparison-feature)" />
                <col v-for="column in table.head.length - 1" :key="column" />
              </colgroup>
              <thead>
                <tr>
                  <th
                    v-for="(cell, column) in table.head"
                    :key="column"
                    class="pt-3 pb-2.5 text-sm font-medium text-balance wrap-break-word whitespace-normal [&_a]:no-underline [&_a:has(img)]:inline-flex [&_a:has(img)]:items-center"
                    :class="[
                      column === 0 && feature,
                      column === highlighted && frameHead,
                      alignment(column, cell.align)
                    ]"
                  >
                    <Nodes v-if="column > 0" :nodes="cell.nodes" />
                  </th>
                </tr>
              </thead>
            </table>
          </div>
          <!-- The band of the section gone under the header, drawn as the
               table draws it. Hung below the header, so that showing it moves
               nothing. -->
          <div
            data-duxt-comparison-copy
            class="absolute inset-x-0 top-full overflow-hidden shadow-[0_6px_12px_-8px_rgb(0_0_0/0.35)]"
            :class="!sections[at] && 'invisible'"
          >
            <table
              class="mt-0 w-full min-w-[calc(var(--duxt-comparison-feature)+var(--duxt-comparison-products)*7.5rem)] table-fixed border-b-0 [--duxt-comparison-feature:8rem] sm:[--duxt-comparison-feature:15rem]"
              :style="{ '--duxt-comparison-products': table.head.length - 1 }"
            >
              <colgroup>
                <col class="w-(--duxt-comparison-feature)" />
                <col v-for="column in table.head.length - 1" :key="column" />
              </colgroup>
              <tbody>
                <tr class="bg-muted">
                  <th
                    class="py-2.5 text-start text-sm font-semibold"
                    :class="[feature, 'bg-muted']"
                  >
                    <div
                      class="max-w-28 wrap-anywhere hyphens-auto sm:max-w-56"
                    >
                      {{ sections[at] }}
                    </div>
                  </th>
                  <td
                    v-for="column in table.head.length - 1"
                    :key="column"
                    class="py-0"
                    :class="column === highlighted && frameBand"
                  />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <!-- Focusable, so that the arrow keys can scroll it. The scroll padding
           keeps a focused button clear of the sticky column. -->
        <div
          role="group"
          tabindex="0"
          @scroll.passive="follow($event.currentTarget as HTMLElement)"
          :aria-label="$t('duxt.page.comparison.label') as string"
          class="typeset-scroll mt-0 scroll-ps-32 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:scroll-ps-60"
        >
          <!-- The last line belongs to the cells, so that the frame can replace it.
             FIXED COLUMNS: the feature column one width and every product an
             equal share of the rest, so that the tables of one page — a
             section each — line up under each other, their highlighted
             column included. Left to the content, each table sized its
             columns after its own cells and the products jumped from one
             section to the next. The minimum keeps a narrow screen
             scrolling rather than squeezing a product to nothing. -->
          <table
            class="mt-0 w-full min-w-[calc(var(--duxt-comparison-feature)+var(--duxt-comparison-products)*7.5rem)] table-fixed border-b-0 [--duxt-comparison-feature:8rem] sm:[--duxt-comparison-feature:15rem] [&>tbody:last-child>tr:last-child>*]:border-b"
            :style="{ '--duxt-comparison-products': table.head.length - 1 }"
          >
            <colgroup>
              <col class="w-(--duxt-comparison-feature)" />
              <col v-for="column in table.head.length - 1" :key="column" />
            </colgroup>
            <!-- Its own header, for a screen reader: the eye reads the copy
                 above, which stays in view. Each cell positioned, so that its
                 hidden words are placed in the box that scrolls, not past the
                 page's edge. -->
            <thead>
              <tr>
                <component
                  :is="cell.text ? 'th' : 'td'"
                  v-for="(cell, column) in table.head"
                  :key="column"
                  :scope="cell.text ? 'col' : undefined"
                  :data-highlighted="column === highlighted || undefined"
                  class="relative h-0 border-0 p-0"
                >
                  <span class="sr-only"><Nodes :nodes="cell.nodes" /></span>
                </component>
              </tr>
            </thead>
            <tbody
              v-for="({ heading, title, rows }, section) in bodies(parts)"
              :key="section"
            >
              <!-- The section's heading, kept a heading for a screen reader and
                 the anchor the outline links to; a heading element is no
                 content a table cell may hold. -->
              <tr
                v-if="heading"
                :data-duxt-comparison-band="heading.text"
                class="bg-muted"
              >
                <th
                  scope="rowgroup"
                  class="py-2.5 text-start"
                  :class="[feature, 'bg-muted']"
                >
                  <div
                    :id="heading.id"
                    role="heading"
                    :aria-level="heading.level"
                    class="max-w-28 scroll-mt-28 text-sm font-semibold wrap-anywhere hyphens-auto text-foreground sm:max-w-56"
                  >
                    <a
                      v-if="heading.id"
                      :href="`#${heading.id}`"
                      class="font-semibold no-underline hover:underline"
                    >
                      <Nodes :nodes="heading.nodes" />
                    </a>
                    <Nodes v-else :nodes="heading.nodes" />
                  </div>
                </th>
                <td
                  v-for="column in table.head.length - 1"
                  :key="column"
                  :data-highlighted="column === highlighted || undefined"
                  class="py-0"
                  :class="column === highlighted && frameBand"
                />
              </tr>
              <!-- Empty cells rather than one wide one, so that the highlighted
                 column runs through. -->
              <tr v-if="title">
                <th
                  scope="rowgroup"
                  class="pt-6 pb-1 text-sm text-muted-foreground"
                  :class="feature"
                >
                  <div class="max-w-28 wrap-anywhere hyphens-auto sm:max-w-56">
                    <Nodes :nodes="title.nodes" />
                  </div>
                </th>
                <td
                  v-for="column in table.head.length - 1"
                  :key="column"
                  :data-highlighted="column === highlighted || undefined"
                  class="py-0"
                  :class="column === highlighted && frame"
                />
              </tr>
              <tr v-for="(row, index) in rows" :key="index">
                <component
                  :is="column === 0 ? 'th' : 'td'"
                  v-for="(cell, column) in row"
                  :key="column"
                  :scope="column === 0 ? 'row' : undefined"
                  :data-highlighted="column === highlighted || undefined"
                  class="py-2.5 align-middle"
                  :class="[
                    column === 0 && [feature, 'font-normal'],
                    column === highlighted && frame,
                    (title || heading) && index === 0 && 'border-t-0',
                    alignment(column, cell.align)
                  ]"
                >
                  <div
                    :class="
                      column === 0
                        ? 'max-w-28 wrap-anywhere hyphens-auto sm:max-w-56'
                        : [
                            'max-w-64',
                            cell.align === 'end' ? 'ms-auto' : 'mx-auto'
                          ]
                    "
                  >
                    <Nodes :nodes="cell.nodes" />
                  </div>
                </component>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <component :is="node" v-else />
    </template>
  </div>
</template>
