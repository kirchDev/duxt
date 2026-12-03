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
 * The block's own children: every COMPONENT among them is a `:::tab`, labelled
 * or not, the way every component in `::code-group` is a fence.
 *
 * Not "the children with a `label` prop": a `:::tab` without one still renders
 * and still registers, so skipping it put every later trigger one panel off —
 * the trigger read "Second" and showed the first panel (review of #202). And
 * not "the children whose type is `Tab`": content components are registered
 * lazily, so the type is an async wrapper until it has loaded.
 */
function children(): VNode[] {
  return (slots.default?.() ?? [])
    .flatMap((node) =>
      Array.isArray(node.children) && typeof node.type === 'symbol'
        ? (node.children as VNode[])
        : [node]
    )
    .filter((node) => typeof node.type === 'object');
}

const declared = computed(() =>
  children().map((node, index) => ({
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
    <!-- No direct children: tabs nested deeper register themselves. -->
    <slot v-else />
  </TabsRoot>
</template>
