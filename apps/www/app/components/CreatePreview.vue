<script setup lang="ts">
import type {
  ThemeCode,
  ThemeModes,
  ThemeTokens
} from '@duxt/lib/theme-presets';
import { CREATE_PAGE } from '../create/code';
import { createMessages } from '../create/messages';
import type { CreateMode, CreatePreview } from '../create/preview';

/** A real documentation page in a frame, drawn with a selection of presets. */
const props = defineProps<{
  tokens: ThemeModes<ThemeTokens>;
  code: ThemeCode;
}>();
const mode = defineModel<CreateMode>('mode', { required: true });

/** Narrower than this, a documentation page hides its table of contents. */
const DESKTOP = 1280;
const TIMEOUT = 30_000;

const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const localeLink = useDuxtLink();
const target = computed(() => localeLink(CREATE_PAGE));

const box = useTemplateRef<HTMLElement>('box');
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const mounted = ref(false);
/** A new number replaces the frame, which adds nothing to the history. */
const attempt = ref(0);
const status = ref<'loading' | 'ready' | 'failed'>('loading');
const size = reactive({ width: 0, height: 0, scale: 1 });
let preview: CreatePreview | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

const apply = () => preview?.apply(toRaw(props.tokens), props.code);
watch(() => [props.tokens, props.code], apply);
watch(mode, (value) => preview?.setMode(value));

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
  if (!frame.value?.contentDocument?.getElementById('__nuxt')) fail();
}

function retry() {
  preview = undefined;
  status.value = 'loading';
  attempt.value++;
  wait();
}

onMounted(() => {
  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry!.contentRect;
    const desktop = window.matchMedia('(min-width: 64rem)').matches;
    size.scale = desktop ? Math.min(1, width / DESKTOP) : 1;
    size.width = width / size.scale;
    size.height = height / size.scale;
  });
  observer.observe(box.value!);
  mounted.value = true;
  wait();
  // Later than the frame, whose page goes last of all.
  onUnmounted(() => {
    observer.disconnect();
    clearTimeout(timer);
  });
});
</script>

<template>
  <section
    :aria-label="text.preview"
    class="overflow-hidden rounded-xl border bg-background shadow-sm"
  >
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/60 px-3 py-2"
    >
      <span class="text-sm font-medium">{{ text.preview }}</span>
      <DuxtSegmented
        v-model="mode"
        :label="text.previewMode"
        :options="[
          { value: 'light', label: text.light, icon: 'lucide:sun' },
          { value: 'dark', label: text.dark, icon: 'lucide:moon' }
        ]"
      />
    </div>

    <!-- `data-duxt-window` keeps the consent banner out of the frame. -->
    <div
      ref="box"
      data-duxt-window
      data-create-preview
      :data-create-status="status"
      class="relative h-[36rem] overflow-hidden lg:h-[44rem]"
    >
      <iframe
        v-if="mounted"
        v-show="status !== 'failed'"
        :key="`${target} ${attempt}`"
        ref="frame"
        :src="target"
        :title="text.preview"
        class="absolute top-0 left-0 origin-top-left"
        :class="{ invisible: status !== 'ready' }"
        :style="{
          width: `${size.width}px`,
          height: `${size.height}px`,
          transform: `scale(${size.scale})`
        }"
        @load="onLoad"
        @create-preview-ready="onReady"
        @create-preview-failed="fail"
        @create-preview-mode="onMode"
      />
      <div
        v-if="status === 'loading'"
        aria-hidden="true"
        class="@container absolute inset-0 overflow-hidden bg-background"
      >
        <DuxtPreviewSkeleton />
      </div>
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
  </section>
</template>
