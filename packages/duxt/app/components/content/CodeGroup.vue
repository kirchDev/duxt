<script setup lang="ts">
import { TabsContent, TabsRoot } from 'reka-ui';

/**
 * Several fences, one block, one tab each.
 *
 * `::code-group` around a run of fenced blocks. The label of each tab is the
 * fence's own filename — ```ts [nuxt.config.ts] — because that is what a reader
 * is choosing between, and it is already written.
 *
 * The icon is the fence's `icon=…`, then what the label names: a file, a
 * language or a common tool — see `app/utils/tab-icons.ts`.
 *
 * The children are read from the default slot's VNodes rather than registered
 * by a child component: a fence is a `ProsePre`, not something this block can
 * ask to announce itself, and its filename is a prop on that VNode.
 *
 * NOT ONLY FOR FENCES. Anything rendering a `DuxtCodeBlock` and carrying a
 * `filename` or `language` prop works here — the landing page's code demos hand
 * it blocks built from config rather than from Markdown. That is why this is a
 * component and the landing page does not grow a second tab bar of its own.
 *
 * THE BAR IS `PackageManagers`' BAR: pills with the file's own icon, and the
 * copy button at the end of the same row. Those two components are the same
 * control — pick one of several spellings of one thing, copy the one you
 * picked — and they read as one only if they look alike.
 *
 * `sync="os"` switches this group together with every other group synced on
 * `os`, on this page and the next, and the browser remembers the label — see
 * `app/utils/tab-sync.ts`. A group without the remembered label shows its first tab.
 */
const props = defineProps<{
  /** Groups with the same key switch together; the label is remembered. */
  sync?: string;
}>();

const slots = useSlots();

interface Entry {
  value: string;
  label: string;
  icon: string;
  code: string;
  /** The fence's own language, where it declared one — for the copy event. */
  language?: string;
  node: VNode;
}

const entries = computed<Entry[]>(() => {
  const nodes = (slots.default?.() ?? []).flatMap((node) =>
    Array.isArray(node.children) && typeof node.type === 'symbol'
      ? (node.children as VNode[])
      : [node]
  );

  return nodes
    .filter((node) => typeof node.type === 'object')
    .map((node, index) => {
      const props = (node.props ?? {}) as {
        filename?: string;
        language?: string;
        code?: string;
        meta?: string;
      };

      return {
        value: `code-${index}`,
        label: props.filename ?? props.language ?? `${index + 1}`,
        icon:
          duxtFenceIcon(props.meta) ??
          duxtLabelIcon(props.filename ?? props.language) ??
          (props.language ? 'lucide:terminal' : 'lucide:file'),
        code: props.code ?? '',
        language: props.language,
        node
      };
    });
});

const local = ref('code-0');

watchEffect(() => {
  if (!entries.value.some((entry) => entry.value === local.value)) {
    local.value = entries.value[0]?.value ?? 'code-0';
  }
});

// While a label is remembered under this group's key, the group shows it, or
// its first tab where it lacks it — never its own earlier pick, which a reload
// would take away (`duxtTabActive`). Otherwise its own selection, starting on
// the first tab. Without `sync` nothing is stored, exactly as before.
const remembered = useDuxtTabSync(() => props.sync);

const active = computed({
  get: () =>
    duxtTabActive(entries.value, remembered.value, local.value) ?? local.value,
  set: (value: string) => {
    local.value = value;
    const entry = entries.value.find((candidate) => candidate.value === value);
    if (entry) remembered.value = entry.label;
  }
});

const current = computed(() =>
  entries.value.find((entry) => entry.value === active.value)
);

/**
 * The copy button, on the group rather than on each fence.
 *
 * `code` is the fence's raw source and is the honest thing to copy; a group
 * whose children were built without it falls back to the rendered text of the
 * panel that is showing, which is what `DuxtCodeBlock` does for itself.
 */
const root = useTemplateRef<HTMLElement>('root');

/** The height follows the file that is showing — see the composable. */
const shell = useTemplateRef<HTMLElement>('shell');
const body = useTemplateRef<HTMLElement>('body');

useDuxtAnimatedHeight(shell, body);
const { copied, copy: copyText } = useDuxtCopy();
const analytics = useDuxtAnalytics();

async function copy() {
  const text =
    current.value?.code ||
    root.value?.querySelector('[data-state="active"] code')?.textContent ||
    '';

  if (!(await copyText(text))) return;

  // Which tab was showing is the interesting part — a group exists because
  // the same thing is spelled several ways, and this says which spelling won.
  analytics.track({
    name: 'copy',
    kind: 'code-group',
    language: current.value?.language
  });
}

// Reka writes the interface's direction on this root. The block belongs to the
// page's text, which may run the other way.
const contentLanguage = useDuxtContentLanguage();
</script>

<template>
  <TabsRoot
    ref="root"
    :dir="contentLanguage.dir"
    v-model="active"
    data-duxt-tabs
    :data-duxt-sync="sync || undefined"
    class="duxt-code my-6 overflow-hidden rounded-lg border bg-card"
  >
    <!-- THE BUTTON IS NOT IN THE TABLIST. It looks like one row and has to be
         one row, but `role="tablist"` may only contain tabs — a copy button
         inside it is a control a screen reader is told to treat as a tab and
         cannot. So the row is a plain box and the tablist is the part of it
         that actually holds tabs. -->
    <DuxtCodeToolbar>
      <UiTabsList
        variant="bare"
        class="min-w-0 flex-1 overflow-x-auto"
        :aria-label="$t('duxt.page.tabs') as string"
      >
        <UiTabsTrigger
          v-for="entry in entries"
          :key="entry.value"
          :value="entry.value"
          :data-duxt-tab-choice="entry.label"
          :data-duxt-selected="entry.value === active ? '' : undefined"
          variant="pill"
          class="font-mono"
        >
          <DuxtTabIcon :name="entry.icon" />
          {{ entry.label }}
        </UiTabsTrigger>
      </UiTabsList>

      <DuxtCopyButton :copied="copied" @click="copy" />
    </DuxtCodeToolbar>

    <!-- THE BLOCK FOLLOWS THE FILE THAT IS SHOWING, over 300ms.

         The first version mounted every panel stacked in one grid cell, so the
         block was always as tall as the LONGEST file. It never moved, which was
         the point — and it left a three-line config sitting in the space a
         twelve-line one needs, which is a lot of empty box on a landing page.

         So one panel at a time, and the height is animated instead of switched:
         the same treatment the request-sample card gets, out of the same
         composable. Nothing below the block jumps, and nothing above it sits in
         a hole. -->
    <div
      ref="shell"
      class="overflow-hidden motion-safe:transition-[height] motion-safe:duration-300 motion-safe:ease-out"
    >
      <div ref="body" class="relative">
        <!-- EVERY PANEL STAYS MOUNTED, and the switch is a CROSSFADE. Mounted on
             demand, a new panel left the body empty for about 150ms and the box
             folded shut and opened again; hidden outright, the new file was
             simply there, cut off by the box it had not yet grown into.

             So the panel leaving is lifted out of the flow — absolute, over the
             top of the one arriving — and fades out while the new one fades in.
             Out of the flow it takes no height, so the box still follows the
             file that shows. `invisible` lands when the fade ends, which keeps
             the hidden panels out of the tab order and away from a screen
             reader. -->
        <TabsContent
          v-for="entry in entries"
          :key="entry.value"
          :value="entry.value"
          :data-duxt-tab-panel="entry.label"
          :data-duxt-selected="entry.value === active ? '' : undefined"
          force-mount
          class="focus-visible:outline-none motion-safe:transition-[opacity,visibility] motion-safe:duration-200 motion-safe:ease-out data-[state=inactive]:pointer-events-none data-[state=inactive]:invisible data-[state=inactive]:absolute data-[state=inactive]:inset-x-0 data-[state=inactive]:top-0 data-[state=inactive]:opacity-0 [&_.duxt-code]:my-0 [&_.duxt-code]:rounded-none [&_.duxt-code]:border-0"
        >
          <!-- `:header="false"`: the tab above already says what the bar inside
               would, and the copy button now sits beside the tabs. -->
          <component :is="entry.node" :header="false" />
        </TabsContent>
      </div>
    </div>
  </TabsRoot>
</template>
