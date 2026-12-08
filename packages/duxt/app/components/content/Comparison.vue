<script setup lang="ts">
import type { FunctionalComponent, VNode } from 'vue';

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
// stands on: the page, or the card of a `::preview`.
const feature =
  'sticky start-0 z-10 border-e bg-(--duxt-surface,var(--background)) text-start';
</script>

<template>
  <div data-duxt-comparison>
    <template v-for="({ node, table, highlighted }, at) in blocks()" :key="at">
      <!-- Focusable, so that the arrow keys can scroll it. The scroll padding
           keeps a focused button clear of the sticky column. -->
      <div
        v-if="table"
        role="group"
        tabindex="0"
        :aria-label="$t('duxt.page.comparison.label') as string"
        class="typeset-scroll scroll-ps-32 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:scroll-ps-60"
      >
        <table class="min-w-full">
          <thead>
            <tr>
              <component
                :is="cell.text ? 'th' : 'td'"
                v-for="(cell, column) in table.head"
                :key="column"
                :scope="cell.text ? 'col' : undefined"
                :data-highlighted="column === highlighted || undefined"
                class="[&_a:has(img)]:inline-flex [&_a:has(img)]:items-center"
                :class="[
                  column === 0 && feature,
                  column === highlighted && 'bg-muted',
                  alignment(column, cell.align)
                ]"
              >
                <Nodes :nodes="cell.nodes" />
              </component>
            </tr>
          </thead>
          <tbody
            v-for="({ title, rows }, section) in duxtComparisonSections(
              table.rows
            )"
            :key="section"
          >
            <!-- Empty cells rather than one wide one, so that the highlighted
                 column runs through. -->
            <tr v-if="title">
              <th scope="rowgroup" class="pt-8 font-semibold" :class="feature">
                <div class="max-w-28 wrap-anywhere hyphens-auto sm:max-w-56">
                  <Nodes :nodes="title.nodes" />
                </div>
              </th>
              <td
                v-for="column in table.head.length - 1"
                :key="column"
                :data-highlighted="column === highlighted || undefined"
                :class="column === highlighted && 'bg-muted'"
              />
            </tr>
            <tr v-for="(row, index) in rows" :key="index">
              <component
                :is="column === 0 ? 'th' : 'td'"
                v-for="(cell, column) in row"
                :key="column"
                :scope="column === 0 ? 'row' : undefined"
                :data-highlighted="column === highlighted || undefined"
                :class="[
                  column === 0 && feature,
                  column === highlighted && 'bg-muted',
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
      <component :is="node" v-else />
    </template>
  </div>
</template>
