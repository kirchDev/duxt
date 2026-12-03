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
 * the app hydrated. Every tab also registers through a provide/inject pair,
 * and once the app runs what registered is the list — it alone knows about a
 * `:::tab` inside a component. The strip is the UI kit's, in its `underline`
 * look.
 *
 * Keyboard navigation, roving focus and the ARIA roles come from reka-ui — the
 * reason not to hand-roll this out of divs.
 */
export interface DuxtTabGroupContext {
  /** Record a tab that rendered, under the value it was handed, if any. */
  register: (label: string, handed?: string) => string;
  unregister: (value: string) => void;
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
 * A trigger and its panel share one value BY CONSTRUCTION wherever the group
 * can see the tab: `duxtTabTree` wraps every tab among the block's children —
 * through fragments and native elements like a `:::div` — in `TabValue`,
 * which hands it the value its trigger was built with. Counting
 * registrations instead put every later trigger one panel off as soon as one
 * tab was missing or extra (review of #202, rounds 2, 3 and 5).
 */
const tree = () =>
  duxtTabTree(slots.default?.() ?? [], isTab, (node, index) =>
    h(TabValue, { key: `tab-${index}`, value: `tab-${index}`, node })
  );

/**
 * The tabs the slot shows, read off its VNodes, so the SERVER renders their
 * triggers and a synced group can show its remembered panel before the app
 * hydrates (review of #202, round 4). A tab inside a component is not among
 * them — only the component knows whether it renders its slot (round 5).
 */
const declared = computed(() =>
  tree().tabs.map((node, index) => ({
    value: `tab-${index}`,
    label: String((node.props as { label?: unknown } | null)?.label ?? '')
  }))
);

/**
 * Each wrapped tab rendered with its value handed down. Renders nothing of
 * its own.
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

/** The block's content, its visible tabs wrapped (`tree`). */
const Panels = () => tree().nodes;

// A group nested inside another group's tab must not inherit the value the
// outer group handed that tab: its own tabs answer to this group alone.
provide(duxtTabValueKey, undefined);

/**
 * Every tab that rendered, in the order it did — the wrapped ones under the
 * value they were handed, one inside a component under a value of its own.
 * Once mounted this is the list: it holds exactly the panels that exist, so a
 * wrapper that drops its slot leaves no trigger behind, and a component that
 * draws its own tabs gets theirs. Before that — on the server and while
 * hydrating — it is not complete when the strip renders, so `declared` is.
 */
const registered = ref<{ value: string; label: string }[]>([]);
let nested = 0;
const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
});
const tabs = computed(() =>
  mounted.value ? registered.value : declared.value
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
  register(label: string, handed?: string) {
    const value = handed ?? `nested-${nested++}`;
    registered.value.push({ value, label });
    local.value ??= value;
    return value;
  },
  unregister(value: string) {
    registered.value = registered.value.filter((tab) => tab.value !== value);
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

    <Panels />
  </TabsRoot>
</template>
