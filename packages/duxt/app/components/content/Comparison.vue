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

const alignment = { center: 'text-center', end: 'text-end' };

// In view while the products scroll under it, so it needs a surface.
const feature =
  'sticky start-0 z-10 border-e bg-background text-start font-medium';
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
        class="typeset-scroll scroll-ps-32 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:scroll-ps-60"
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
                  column === highlighted && 'rounded-t-md bg-muted',
                  cell.align && alignment[cell.align]
                ]"
              >
                <Nodes :nodes="cell.nodes" />
              </component>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in table.rows" :key="index">
              <component
                :is="column === 0 ? 'th' : 'td'"
                v-for="(cell, column) in row"
                :key="column"
                :scope="column === 0 ? 'row' : undefined"
                :data-highlighted="column === highlighted || undefined"
                :class="[
                  column === 0 && feature,
                  column === highlighted && 'bg-muted',
                  cell.align && alignment[cell.align]
                ]"
              >
                <div
                  :class="
                    column === 0
                      ? 'max-w-28 wrap-anywhere hyphens-auto sm:max-w-56'
                      : 'max-w-64'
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
