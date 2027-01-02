<script setup lang="ts">
import { onKeyStroke, useFullscreen, useMediaQuery } from '@vueuse/core';
import { viewPaths, views } from '../create/views';
import { useCreateEditor } from '../create/editor';
import { createMessages } from '../create/messages';
import type { CreateStatus, CreateView } from '../create/preview';

definePageMeta({ layout: false });
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
useSeoMeta({
  title: () => text.value.title,
  description: () => text.value.intro
});

// The crawler does not follow iframe sources.
if (import.meta.prerender)
  prerenderRoutes(useDuxtLink()(viewPaths.components)!);

const editor = useCreateEditor();
const { selection, tokens, mode, view, preset, shareUrl, invalid } = editor;
const mobile = useMediaQuery('(width < 48rem)', { ssrWidth: 1280 });
// Keep the same frames and controls mounted through both transitions. An
// embedded browser can deny native fullscreen and still show just the preview.
const { isFullscreen, isSupported, enter, exit } = useFullscreen(undefined, {
  autoExit: true
});
const inWindow = ref(false);
const expanded = computed(() => isFullscreen.value || inWindow.value);
async function togglePreview() {
  if (inWindow.value) {
    inWindow.value = false;
    return;
  }
  if (isFullscreen.value) return exit();
  if (isSupported.value && document.fullscreenEnabled !== false) {
    try {
      await enter();
      return;
    } catch {
      // The embedding page or browser policy can still refuse the request.
    }
  }
  inWindow.value = true;
}
onKeyStroke('Escape', () => (inWindow.value = false));
const { copied, copy } = useDuxtCopy();
// Moving an iframe reloads it. Start Docs and Components in parallel, and
// keep each additional page (including its scroll position) after first use.
const opened = reactive(new Set<CreateView>(['app', 'components', view.value]));
const status = reactive(
  Object.fromEntries(views.map((name) => [name, 'loading'])) as Record<
    CreateView,
    CreateStatus
  >
);

// Only an explicit switch to a pending page needs a spinner. Keep it
// visible for at least 300 ms, but never delay a switch to a ready page.
const holding = ref(false);
watch(
  view,
  (name, _, onCleanup) => {
    opened.add(name);
    holding.value = status[name] === 'loading';
    if (!holding.value) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const paint = requestAnimationFrame(() => {
      timer = setTimeout(() => (holding.value = false), 300);
    });
    onCleanup(() => {
      cancelAnimationFrame(paint);
      clearTimeout(timer);
    });
  },
  { flush: 'sync' }
);
const visible = computed<CreateView>((previous) =>
  previous && (status[view.value] === 'loading' || holding.value)
    ? previous
    : view.value
);
const switching = computed(() => visible.value !== view.value);
</script>

<template>
  <div
    data-create-editor
    :data-create-expanded="expanded || undefined"
    class="flex h-dvh flex-col overflow-clip bg-background text-foreground"
  >
    <div
      class="grid shrink-0 motion-safe:transition-[grid-template-rows,opacity,visibility] motion-safe:duration-200 motion-safe:ease-out"
      :class="
        expanded ? 'invisible grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'
      "
      :inert="expanded"
    >
      <div class="min-h-0 overflow-clip">
        <DuxtSkipLink />
        <DuxtShortcuts v-if="!expanded" />
        <DuxtAnnouncements placement="above-header" />
        <DuxtHeader />
        <DuxtAnnouncements placement="below-header" />
      </div>
    </div>
    <main
      id="duxt-main"
      tabindex="-1"
      class="flex min-h-0 flex-1 flex-col outline-none motion-safe:transition-[gap,padding] motion-safe:duration-200 motion-safe:ease-out md:flex-row"
      :class="!expanded && 'gap-2 p-2 md:gap-4 md:p-4'"
    >
      <UiSheet v-if="!expanded">
        <div class="flex flex-wrap items-center gap-1 md:hidden">
          <component
            :is="mobile ? 'h1' : 'div'"
            class="me-auto flex"
            :aria-label="mobile ? text.title : undefined"
          >
            <UiSheetTrigger as-child>
              <UiButton variant="outline" type="button" class="gap-1.5 px-2">
                <Icon name="lucide:sliders-horizontal" />
                {{ text.controls }}
                <Icon name="lucide:chevron-down" class="size-3.5" />
              </UiButton>
            </UiSheetTrigger>
          </component>
          <UiButton
            variant="ghost"
            size="icon"
            :aria-label="text.copyLink"
            @click="copy(shareUrl())"
          >
            <Icon :name="copied ? 'lucide:check' : 'lucide:link'" />
          </UiButton>
          <CreateExport :selection="selection" />
        </div>
        <p
          v-if="mobile && invalid"
          role="alert"
          class="text-sm text-destructive"
        >
          {{ text.badPreset }}
        </p>
        <UiSheetContent
          v-if="mobile"
          side="start"
          class="w-[min(21rem,100%)] gap-0 bg-card p-0"
        >
          <UiSheetDescription class="sr-only">{{
            text.intro
          }}</UiSheetDescription>
          <CreateControls :editor="editor">
            <UiSheetTitle>{{ text.title }}</UiSheetTitle>
          </CreateControls>
        </UiSheetContent>
      </UiSheet>
      <aside
        v-if="!mobile"
        :aria-label="text.controls"
        :inert="expanded"
        class="flex min-h-0 w-[17rem] shrink-0 flex-col rounded-2xl border bg-card shadow-sm motion-safe:transition-[margin-inline-start,opacity,visibility] motion-safe:duration-200 motion-safe:ease-out max-md:hidden"
        :class="expanded && 'invisible -ms-[17rem] opacity-0'"
      >
        <CreateControls :editor="editor" />
      </aside>

      <section
        data-create-preview
        :data-create-mode="mode"
        :data-create-code="selection.code"
        :data-create-colours="JSON.stringify(tokens)"
        :aria-label="text.preview"
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-clip bg-background motion-safe:transition-[border-radius] motion-safe:duration-200"
        :class="!expanded && 'rounded-2xl border'"
      >
        <CreateToolbar
          v-model:mode="mode"
          v-model:view="view"
          :expanded="expanded"
          @expand="togglePreview"
          @prepare="opened.add($event)"
        />
        <div class="relative min-h-0 flex-1">
          <div
            data-duxt-window
            :aria-busy="switching"
            :inert="switching"
            class="absolute inset-0"
          >
            <CreatePreview
              v-for="name in views"
              :key="name"
              :enabled="opened.has(name)"
              :preset="preset"
              :inert="name !== visible"
              :class="{ invisible: name !== visible }"
              v-model:status="status[name]"
              :mode="mode"
              @update:mode="name === visible && (mode = $event)"
              :view="name"
              :tokens="tokens"
              :code="selection.code"
            />
          </div>
          <div
            v-if="switching"
            data-create-loading
            role="status"
            class="absolute inset-0 grid cursor-progress place-items-center bg-background/50 text-foreground backdrop-blur-xs"
          >
            <Icon
              name="lucide:loader-circle"
              class="size-7 motion-safe:animate-spin"
            />
            <span class="sr-only">{{ text[view] }}. {{ text.loading }}</span>
          </div>
        </div>
      </section>
    </main>
    <UiToaster position="bottom-right" />
  </div>
</template>
