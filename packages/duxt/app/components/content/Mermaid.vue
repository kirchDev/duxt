<script setup lang="ts">
import { renderDuxtMermaid } from '../../utils/mermaid-render';
/**
 * A mermaid diagram, from ```mermaid or from `::mermaid`.
 *
 * Loaded on demand and only in the browser: mermaid is roughly half a megabyte
 * and pulls in its own parser, and a documentation site where three pages in
 * sixty carry a diagram must not make the other fifty-seven pay for it. That
 * also means the diagram is client-rendered — the SSR output is the source
 * text, which is the honest fallback for a reader with no JavaScript.
 *
 * The theme follows the site's own: mermaid takes a base theme at init, so the
 * colour mode is read and the diagram is re-rendered when it changes.
 *
 * A wide diagram fitted to the prose column is often unreadable, so it opens
 * into `DuxtMediaViewer`, the lightbox an image opens into, and zooms and pans
 * the same way. It has no intrinsic size, so the viewer box takes the SVG's
 * `viewBox` ratio — on its content box, so the padding does not eat into a
 * wide diagram's height — and fits the stage with container units; its surface is the
 * page's own background, because the diagram is drawn for the site's theme
 * and would vanish on the viewer's dark surface in light mode.
 */
const props = defineProps<{ code?: string }>();

const authored = useTemplateRef<HTMLElement>('authored');
const colorMode = useColorMode();
const source = ref('');
const failed = ref(false);
const svg = ref('');
const open = ref(false);
const { t } = useI18n();
const label = computed(() => t('duxt.page.diagram.zoom'));

/** Width over height, read from the rendered `viewBox`; square until there is one. */
const ratio = computed(() => {
  const box = /viewBox="[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)"/.exec(
    svg.value
  );
  const width = Number(box?.[1]);
  const height = Number(box?.[2]);
  return width > 0 && height > 0 ? width / height : 1;
});

const id = `duxt-mermaid-${useId().replace(/[^A-Za-z0-9_-]/g, '_')}`;
let revision = 0;
let mounted = false;

async function render() {
  if (!import.meta.client || !mounted) return;
  const current = ++revision;
  const text = source.value.trim();
  if (!text) {
    svg.value = '';
    return;
  }

  try {
    const rendered = await renderDuxtMermaid(
      `${id}-${current}`,
      text,
      colorMode.value === 'dark',
      () => mounted && current === revision
    );
    if (current !== revision || !mounted) return;
    svg.value = rendered;
    failed.value = false;
  } catch {
    if (current !== revision || !mounted) return;
    // A diagram that does not parse must not take the page with it. The source
    // stays on screen, which is more useful than an empty box.
    svg.value = '';
    failed.value = true;
  }
}

onMounted(() => {
  mounted = true;
  source.value = props.code ?? authored.value?.textContent?.trim() ?? '';
  void render();
});
onUpdated(() => {
  const next = props.code ?? authored.value?.textContent?.trim() ?? '';
  if (next !== source.value) {
    source.value = next;
    void render();
  }
});
watch(() => colorMode.value, render);
onBeforeUnmount(() => {
  mounted = false;
  revision++;
});
</script>

<template>
  <div class="my-6 rounded-lg border">
    <!-- Kept in the DOM while the diagram shows: `onUpdated` reads the
         authored source from it. -->
    <div
      ref="authored"
      :hidden="Boolean(svg)"
      class="flex justify-center overflow-x-auto p-4"
      :class="{ 'text-sm whitespace-pre': failed }"
    >
      <slot>{{ code }}</slot>
    </div>
    <button
      v-if="svg"
      type="button"
      class="group ring-offset-background relative block w-full cursor-zoom-in rounded-lg p-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
      :aria-label="label"
      @click="open = true"
    >
      <span class="block w-full overflow-x-auto [&>svg]:mx-auto" v-html="svg" />
      <span
        aria-hidden="true"
        class="pointer-events-none absolute top-2 end-2 flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground shadow-sm transition-colors group-hover:text-foreground"
      >
        <Icon name="lucide:zoom-in" class="size-4" />
      </span>
    </button>

    <DuxtMediaViewer v-if="svg" v-model:open="open" :title="label">
      <template #default="{ media }">
        <div
          v-bind="media"
          class="box-content bg-background p-6 [&>svg]:size-full [&>svg]:max-w-none!"
          :style="{
            aspectRatio: ratio,
            width: `min(100cqw - 3rem, 80rem, (100cqh - 3rem) * ${ratio})`
          }"
          v-html="svg"
        />
      </template>
    </DuxtMediaViewer>
  </div>
</template>
