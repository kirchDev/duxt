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

const groupType = resolveComponent('TabGroup');

function isGroup(type: unknown): boolean {
  if (!type || typeof type !== 'object') return false;
  if (type === groupType) return true;
  const resolved = (type as { __asyncResolved?: unknown }).__asyncResolved;
  return resolved !== undefined && isGroup(resolved);
}

/**
 * The block's own children, every fragment opened (`duxtSlotChildren`).
 * Every one is read: a `:::tab` without a `label` still renders and still
 * registers, so skipping it put every later trigger one panel off (review of
 * #202, round 2).
 */
const children = () => duxtSlotChildren(slots.default?.() ?? []);

/**
 * Whether every child is a `:::tab`. Then each is rendered with its value
 * handed down (`TabValue`), so trigger and panel share one identity by
 * construction. Otherwise — a native wrapper, a component holding tabs — the
 * slot renders as it is and every tab registers, in document order, as on
 * `dev` (review of #202, round 3).
 */
const direct = computed(() => {
  const nodes = children();
  return nodes.length > 0 && nodes.every((node) => isTab(node.type));
});

/**
 * The tabs, read off the slot in document order — direct ones and those
 * nested in fragments, native elements and wrapping components alike
 * (`duxtTabNodes`). Their positions are the values the tabs register under,
 * so the SERVER renders every trigger, and a synced group can show its
 * remembered panel before the app hydrates (review of #202, round 4).
 */
const declared = computed(() =>
  duxtTabNodes(slots.default?.() ?? [], isTab, isGroup).map((node, index) => ({
    value: `tab-${index}`,
    label: String((node.props as { label?: unknown } | null)?.label ?? '')
  }))
);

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
// More registered than the slot showed: a component drew tabs from its own
// template. What registered is then the whole list, once the app runs.
const tabs = computed(() =>
  registered.value.length > declared.value.length
    ? registered.value
    : declared.value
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

    <template v-if="direct">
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
