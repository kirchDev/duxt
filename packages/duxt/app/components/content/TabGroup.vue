<script setup lang="ts">
import { TabsRoot } from 'reka-ui';
import type { PropType, Ref, VNode } from 'vue';

/**
 * `::tab-group` with `:::tab{label="…"}` children.
 *
 * NOT `::tabs`. The theme's own UI kit already registers a `Tabs` — shadcn's —
 * and two components of one name is not an override a build resolves in your
 * favour: Nuxt warns and keeps one of them, and the one it kept was shadcn's,
 * so `::tabs` in a page rendered a primitive with no triggers and no state.
 * A content component may not take a name the UI kit owns. `::code-group` next
 * to it reads the same way, which is the consolation.
 *
 * The root is reka-ui's own, because the labels arrive as slot content, not as
 * a prop. They are read from the slot's VNodes — the way `::code-group` reads
 * its fences — so the SERVER renders the strip and the first panel: a list
 * built only from children registering themselves is still empty when the
 * strip renders, and the page arrived with no tabs and every panel hidden until
 * the app hydrated. Registration stays, through a provide/inject pair, for a
 * `:::tab` nested deeper than the block's own children. The strip is the UI
 * kit's, in its `underline` look.
 *
 * Keyboard navigation, roving focus and the ARIA roles come from reka-ui — the
 * reason not to hand-roll this out of divs.
 */
export interface DuxtTabGroupContext {
  register: (label: string) => string;
  /** The value of the panel showing — read by each `:::tab` for its marker. */
  active?: Readonly<Ref<string | undefined>>;
}

const props = defineProps<{
  /**
   * Groups with the same key switch together, on this page and the next, and
   * the browser remembers the label — see `app/utils/tab-sync.ts`.
   */
  sync?: string;
}>();

const slots = useSlots();

/**
 * The `Tab` this app resolves — the layer's, or the consumer's shadowing it.
 * Content components are registered lazily, so a child's type is this async
 * wrapper (or, once loaded, what it resolved to), never the SFC by identity.
 */
const tabType = resolveComponent('Tab');

function isTab(type: unknown): boolean {
  if (!type || typeof type !== 'object') return false;
  if (type === tabType) return true;
  const resolved = (type as { __asyncResolved?: unknown }).__asyncResolved;
  return resolved !== undefined && isTab(resolved);
}

/**
 * The block's own children, with fragments opened and text and comments
 * dropped. Every one of them is read: a `:::tab` without a `label` still
 * renders and still registers, so skipping it put every later trigger one
 * panel off (review of #202, round 2).
 */
function children(): VNode[] {
  return (slots.default?.() ?? [])
    .flatMap((node) =>
      Array.isArray(node.children) && typeof node.type === 'symbol'
        ? (node.children as VNode[])
        : [node]
    )
    .filter((node) => typeof node.type !== 'symbol');
}

/**
 * The tabs, read off the slot — ONLY when every child is a `:::tab`. Then the
 * server renders the strip and each trigger shares its panel's identity by
 * construction. Anything else among the children — a native wrapper, or a
 * component that renders tabs of its own — can hold tabs this list cannot
 * see, and reading the direct ones alone dropped the tab under a `div` and
 * gave two tabs inside one component one panel id (review of #202, round 3).
 * Such a group renders its slot as it is and every tab registers itself, in
 * document order, as on `dev`.
 */
const declared = computed(() => {
  const nodes = children();
  if (!nodes.length || !nodes.every((node) => isTab(node.type))) return [];
  return nodes.map((node, index) => ({
    value: `tab-${index}`,
    label: String((node.props as { label?: unknown } | null)?.label ?? '')
  }));
});

/**
 * Each child rendered with its value handed down, so a trigger and its panel
 * share one identity by construction rather than by counting registrations.
 * Renders nothing of its own.
 */
const TabValue = defineComponent({
  props: {
    value: { type: String, required: true },
    node: { type: Object as PropType<VNode>, required: true }
  },
  setup(props) {
    provide(duxtTabValueKey, props.value);
    return () => props.node;
  }
});

// A group nested inside another group's tab must not inherit the value the
// outer group handed that tab: its own tabs answer to this group alone.
provide(duxtTabValueKey, undefined);

const registered = ref<{ value: string; label: string }[]>([]);
const tabs = computed(() =>
  declared.value.length ? declared.value : registered.value
);
const local = ref<string>();
const remembered = useDuxtTabSync(() => props.sync);

// While a label is remembered under this group's key: that label, or the first
// tab where the group lacks it (`duxtTabActive`). Otherwise the group's own
// selection, which starts on the first tab to register. Without `sync` nothing
// is stored.
const active = computed({
  get: () => duxtTabActive(tabs.value, remembered.value, local.value),
  set: (value: string | undefined) => {
    local.value = value;
    const tab = tabs.value.find((candidate) => candidate.value === value);
    if (tab) remembered.value = tab.label;
  }
});

provide<DuxtTabGroupContext>('duxt-tabs', {
  register(label: string) {
    const value = `tab-${registered.value.length}`;
    registered.value.push({ value, label });
    local.value ??= value;
    return value;
  },
  active
});
</script>

<template>
  <!-- A synced group renders EVERY panel's content, hidden but present: the
       boot script can only move the selection to a panel that exists, and
       hydration expects the remembered panel's content. An unsynced group
       mounts only the panel showing, as before. -->
  <TabsRoot
    v-model="active"
    data-duxt-tabs
    :data-duxt-sync="sync || undefined"
    :unmount-on-hide="!sync"
    class="my-6"
  >
    <UiTabsList
      variant="bare"
      class="border-b"
      :aria-label="$t('duxt.page.tabs') as string"
    >
      <UiTabsTrigger
        v-for="tab in tabs"
        :key="tab.value"
        :value="tab.value"
        :data-duxt-tab-choice="tab.label"
        :data-duxt-selected="tab.value === active ? '' : undefined"
        variant="underline"
      >
        {{ tab.label }}
      </UiTabsTrigger>
    </UiTabsList>

    <template v-if="declared.length">
      <TabValue
        v-for="(node, index) in children()"
        :key="index"
        :value="`tab-${index}`"
        :node="node"
      />
    </template>
    <!-- Not all children are tabs: every tab, direct or nested, registers. -->
    <slot v-else />
  </TabsRoot>
</template>
