<script setup lang="ts">
import type {
  ThemeCode,
  ThemeModes,
  ThemeTokens
} from '@duxt/lib/theme-presets';
import { frameSource, isDemoView, viewPaths } from '../create/views';
import { createMessages } from '../create/messages';
import {
  CREATE_APPLY,
  CREATE_FAILED,
  CREATE_MODE,
  CREATE_READY,
  CREATE_REQUEST
} from '../create/preview';
import type {
  CreateMode,
  CreatePreview,
  CreateStatus,
  CreateView
} from '../create/preview';

/** Keep the interactive demo and the documentation independent of the editor’s theme. */
const props = defineProps<{
  view: CreateView;
  enabled: boolean;
  preset: string;
  tokens: ThemeModes<ThemeTokens>;
  code: ThemeCode;
}>();
const mode = defineModel<CreateMode>('mode', { required: true });

const TIMEOUT = 30_000;

const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const localeLink = useDuxtLink();
const remote = isDemoView(props.view);
const demoOrigin = new URL(useRuntimeConfig().public.createDemoOrigin).origin;
const target = computed(() => {
  const path = localeLink(viewPaths[props.view])!;
  return remote ? new URL(path, demoOrigin).href : path;
});

const frame = useTemplateRef<HTMLIFrameElement>('frame');
/** A new number replaces the frame, which adds nothing to the history. */
const attempt = ref(0);
const status = defineModel<CreateStatus>('status', { required: true });
let preview: CreatePreview | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

// Capture the preset only when opening a page. Updating src for later edits
// would reload the document, discard scroll position and add history entries.
const source = shallowRef<string>();
watch(
  [target, () => props.enabled, attempt],
  () => {
    if (!props.enabled) return;
    preview = undefined;
    source.value = frameSource(
      props.view,
      target.value,
      props.preset,
      mode.value
    );
    if (import.meta.client) {
      status.value = 'loading';
      wait();
    }
  },
  { immediate: true }
);

function send(type: string) {
  frame.value?.contentWindow?.postMessage(
    { type, preset: props.preset, mode: mode.value },
    demoOrigin
  );
}
function onMessage(event: MessageEvent) {
  if (
    event.origin !== demoOrigin ||
    event.source !== frame.value?.contentWindow
  )
    return;
  const data = event.data;
  if (data?.type === CREATE_READY) {
    clearTimeout(timer);
    send(CREATE_APPLY);
    status.value = 'ready';
  } else if (data?.type === CREATE_FAILED) fail();
  else if (
    data?.type === CREATE_MODE &&
    (data.mode === 'light' || data.mode === 'dark')
  )
    mode.value = data.mode;
}
function apply() {
  if (remote && status.value === 'ready') send(CREATE_APPLY);
  else preview?.apply(toRaw(props.tokens), props.code);
}
watch(() => props.preset, apply);
watch(mode, (value) => (remote ? apply() : preview?.setMode(value)));

function wait() {
  clearTimeout(timer);
  timer = setTimeout(fail, TIMEOUT);
}

function fail() {
  if (status.value === 'loading') status.value = 'failed';
}

function onReady(event: Event) {
  clearTimeout(timer);
  preview = (event as CustomEvent<CreatePreview>).detail;
  preview.setMode(mode.value);
  apply();
  status.value = 'ready';
  frame.value!.contentWindow!.addEventListener('pagehide', onGone);
}

/** What the frame loads next has to get ready itself. */
function onGone({ persisted }: PageTransitionEvent) {
  // Kept as it is, together with the page around it.
  if (persisted) return;
  preview = undefined;
  status.value = 'loading';
  wait();
}

function onMode(event: Event) {
  mode.value = (event as CustomEvent<CreateMode>).detail;
}

/** An error page of the browser or of a proxy never gets ready. */
function onLoad() {
  if (!props.enabled || frame.value?.contentDocument?.URL === 'about:blank')
    return;
  if (remote) {
    if (status.value !== 'ready') send(CREATE_REQUEST);
  } else if (!frame.value?.contentDocument?.getElementById('__nuxt')) fail();
}

function retry() {
  attempt.value++;
}

onMounted(() => {
  // A server-rendered iframe may already have announced itself before
  // Vue attached the listeners. Ask the current document to replay once.
  if (remote) window.addEventListener('message', onMessage);
  if (props.enabled && !preview) {
    const child = frame.value!.contentDocument;
    if (
      !child ||
      (child.readyState === 'complete' && child.URL !== 'about:blank')
    )
      onLoad();
    child?.dispatchEvent(new Event(CREATE_REQUEST));
  }
});
onUnmounted(() => {
  clearTimeout(timer);
  if (remote) window.removeEventListener('message', onMessage);
});
</script>

<template>
  <div
    :data-create-pane="view"
    :data-create-status="enabled ? status : 'idle'"
    class="absolute inset-0"
  >
    <iframe
      v-show="status !== 'failed'"
      :key="`${target} ${attempt}`"
      ref="frame"
      :src="source"
      :data-create-src="target"
      referrerpolicy="origin"
      :data-create-view="view"
      :title="text[view]"
      class="absolute top-0 left-0 size-full origin-top-left"
      @load="onLoad"
      @create-preview-ready="onReady"
      @create-preview-failed="fail"
      @create-preview-mode="onMode"
    />
    <div
      v-if="status === 'failed'"
      class="absolute inset-0 grid place-content-center justify-items-center gap-4 p-6 text-center"
    >
      <p class="max-w-md text-sm text-muted-foreground">{{ text.failed }}</p>
      <UiButton variant="outline" @click="retry">
        <Icon name="lucide:rotate-ccw" />
        {{ text.retry }}
      </UiButton>
    </div>
    <p role="status" class="sr-only">
      {{
        status === 'loading'
          ? text.loading
          : status === 'failed'
            ? text.failed
            : ''
      }}
    </p>
  </div>
</template>

<style scoped>
/* Let new frames initialise at full size. Once ready, keep their documents
   mounted without painting and laying out every hidden page on each edit. */
[data-create-pane][inert][data-create-status='ready'] {
  display: none;
}

[data-create-pane]:not([data-create-pane='components']) {
  container: create-app / size;
}

/* Fit the desktop table of contents from the very first paint. Below
   940px the documentation switches to its native mobile layout instead. */
@container create-app (940px <= width < 1280px) {
  @supports (transform: scale(calc(100cqw / 1280px))) {
    iframe {
      --scale: calc(100cqw / 1280px);
      width: 1280px;
      height: calc(100cqh / var(--scale));
      transform: scale(var(--scale));
    }
  }
}
</style>
