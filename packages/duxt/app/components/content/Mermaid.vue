<script setup lang="ts">
import diagrams from '#build/duxt-mermaid';
import { renderDuxtMermaid } from '../../utils/mermaid-render';
import {
  mermaidBox,
  mermaidInstance,
  type MermaidThemes
} from '../../utils/mermaid-svg';

const props = defineProps<{ code?: string }>();
const authored = useTemplateRef<HTMLElement>('authored');
const colorMode = useColorMode();
const { t } = useI18n();
const label = computed(() => t('duxt.page.diagram.zoom'));
const id = `duxt-mermaid-${useId().replace(/[^A-Za-z0-9_-]/g, '_')}`;

const source = ref(props.code?.trim() ?? '');
const dark = computed(() => colorMode.value === 'dark');
const open = ref(false);
const failed = ref(false);
const svg = ref('');
const initial = diagrams.get(source.value);
const prerendered = shallowRef<MermaidThemes | undefined>(
  initial ? await initial() : undefined
);
let prerenderedSource = prerendered.value ? source.value : '';

const box = prerendered.value ? mermaidBox(prerendered.value.light) : undefined;
// Keep the first paint's dimensions while the diagram loads. Unknown sources
// get a wider frame for horizontal flows and a taller one for other diagrams.
const frame = {
  aspectRatio: box
    ? box.width / box.height
    : /^(?:(?:flowchart|graph)\s+|\s*direction\s+)(?:LR|RL)\b/m.test(
          source.value
        )
      ? 2.5
      : 1.5,
  maxWidth: box ? `${box.width}px` : undefined
};
const inline = computed(() => mermaidInstance(svg.value, id));
const themes = computed(() => {
  const pair = prerendered.value;
  return pair
    ? {
        light: mermaidInstance(pair.light, `${id}-light`),
        dark: mermaidInstance(pair.dark, `${id}-dark`)
      }
    : undefined;
});
const activeSvg = computed(() => {
  const theme = dark.value ? 'dark' : 'light';
  return prerendered.value?.[theme] ?? svg.value;
});
const viewerSvg = computed(() =>
  mermaidInstance(activeSvg.value, `${id}-viewer`)
);
const viewerRatio = computed(() => {
  const { width, height } = mermaidBox(activeSvg.value);
  return width / height;
});

function openViewer(event: MouseEvent) {
  // Safari does not focus a clicked button, and the viewer returns focus to it.
  (event.currentTarget as HTMLElement).focus({ preventScroll: true });
  open.value = true;
}

let revision = 0;
async function render() {
  const current = ++revision;
  const text = source.value;
  if (prerendered.value && prerenderedSource === text) return;
  if (!text) {
    prerendered.value = undefined;
    svg.value = '';
    failed.value = false;
    return;
  }

  try {
    const load = diagrams.get(text);
    const pair = load ? await load() : undefined;
    const rendered = pair ? '' : await renderDuxtMermaid(text, dark.value);
    if (current !== revision) return;
    prerenderedSource = pair ? text : '';
    prerendered.value = pair;
    svg.value = rendered;
    failed.value = false;
  } catch {
    if (current !== revision) return;
    prerendered.value = undefined;
    svg.value = '';
    failed.value = true;
  }
}

function updateSource() {
  source.value = (props.code ?? authored.value?.textContent ?? '').trim();
}

onMounted(() => {
  updateSource();
  watch([source, dark], render, { immediate: true });
});
onUpdated(updateSource);
onBeforeUnmount(() => revision++);
</script>

<template>
  <div
    class="relative my-6 rounded-lg border p-4 pt-9"
    data-duxt-mermaid
    :data-mermaid-built="prerendered ? '' : undefined"
  >
    <div class="frame mx-auto" :style="frame">
      <button
        v-if="themes || inline"
        type="button"
        class="group ring-offset-background absolute inset-0 w-full cursor-zoom-in rounded-lg p-[inherit] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        :aria-label="label"
        @click="openViewer"
      >
        <template v-if="themes">
          <span class="art" data-mermaid-theme="light" v-html="themes.light" />
          <span class="art" data-mermaid-theme="dark" v-html="themes.dark" />
        </template>
        <span v-else class="art" v-html="inline" />
        <span
          aria-hidden="true"
          class="pointer-events-none absolute top-2 end-2 flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground shadow-sm transition-colors group-hover:text-foreground"
        >
          <Icon name="lucide:zoom-in" class="size-4" />
        </span>
      </button>
      <div
        v-else-if="!failed"
        aria-hidden="true"
        class="placeholder absolute inset-x-4 inset-y-4 grid place-items-center rounded-md bg-muted/40 text-muted-foreground"
      >
        <Icon name="lucide:workflow" class="size-6 opacity-60" />
      </div>
      <details
        v-if="!prerendered"
        class="source absolute inset-0 overflow-auto rounded-md bg-background p-4 text-sm"
        :class="{ 'source-error': failed }"
      >
        <summary class="cursor-pointer">
          {{
            t(failed ? 'duxt.page.diagram.error' : 'duxt.page.diagram.source')
          }}
        </summary>
        <div ref="authored" class="mt-2 font-mono whitespace-pre">
          <slot>{{ code }}</slot>
        </div>
      </details>
    </div>

    <DuxtMediaViewer v-if="activeSvg" v-model:open="open" :title="label">
      <template #default="{ media }">
        <div
          v-bind="media"
          class="box-content bg-background p-6 [&>svg]:size-full [&>svg]:max-w-none!"
          :style="{
            aspectRatio: viewerRatio,
            width: `min(100cqw - 3rem, 80rem, (100cqh - 3rem) * ${viewerRatio})`
          }"
          v-html="viewerSvg"
        />
      </template>
    </DuxtMediaViewer>
  </div>
</template>

<style scoped>
.art {
  display: grid;
  align-items: center;
  width: 100%;
  height: 100%;
  overflow-x: auto;
  margin-inline: auto;
}

.art :deep(svg) {
  display: block;
  max-height: 100%;
  margin-inline: auto;
}

[data-mermaid-theme='dark'],
:global(.dark [data-mermaid-theme='light']) {
  display: none;
}

:global(.dark [data-mermaid-theme='dark']) {
  display: grid;
}

.source:not(.source-error) {
  display: none;
}

@media (scripting: none) {
  .frame:has(.placeholder) {
    aspect-ratio: auto !important;
  }

  .placeholder {
    display: none;
  }

  .source:not(.source-error) {
    display: block;
    position: static;
  }
}
</style>
