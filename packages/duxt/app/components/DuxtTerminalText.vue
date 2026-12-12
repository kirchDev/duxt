<script setup lang="ts">
import type { DuxtPlayback } from '@duxt/composables/useDuxtPlayback';

/**
 * A terminal session from written steps.
 *
 * The finished session is always in the page: it is what the server renders,
 * what a screen reader reads and what search in the page finds. Playback draws
 * a second, hidden-from-assistive-technology copy over it.
 */
const props = defineProps<{
  steps: readonly object[];
  title: string;
  loop?: boolean;
}>();
const emit = defineEmits<{ ready: [playback: DuxtPlayback] }>();

const timeline = computed(() => terminalTimeline(props.steps));
const root = useTemplateRef<HTMLElement>('root');

/** The frame on screen. Undefined shows the finished session. */
const at = ref<number>();
let timer: ReturnType<typeof setTimeout> | undefined;

const playback = useDuxtPlayback(
  root,
  {
    reset() {
      clearTimeout(timer);
      at.value = 0;
      if (root.value) root.value.scrollTop = 0;
    },
    play: step,
    pause: () => clearTimeout(timer),
    finish() {
      clearTimeout(timer);
      at.value = undefined;
    }
  },
  () => props.loop
);

function step() {
  clearTimeout(timer);
  const index = at.value ?? 0;
  timer = setTimeout(() => {
    if (index + 1 < timeline.value.frames.length) {
      at.value = index + 1;
      step();
    } else {
      at.value = undefined;
      playback.ended();
    }
  }, timeline.value.frames[index]?.delay ?? 0);
}

watch(timeline, playback.settle);

/** Until then the window looks empty where the session is about to play. */
const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
  emit('ready', playback);
});

const frame = computed(() =>
  at.value === undefined ? undefined : timeline.value.frames[at.value]
);

// A window of a fixed height scrolls with the session, as a terminal does.
const screen = useTemplateRef<HTMLElement>('screen');
watch(
  frame,
  () => {
    if (!root.value || playback.state.value !== 'playing' || !screen.value)
      return;
    root.value.scrollTop = Math.max(
      0,
      screen.value.offsetHeight + 32 - root.value.clientHeight
    );
  },
  { flush: 'post' }
);

const { copied, copy } = useDuxtCopy();
const copiedLine = ref<number>();
function copyCommand(index: number, command: string | undefined) {
  copiedLine.value = index;
  void copy(command);
}
</script>

<template>
  <div
    ref="root"
    dir="ltr"
    role="group"
    tabindex="0"
    :aria-label="title"
    :data-duxt-terminal="playback.state.value"
    class="h-full overflow-auto p-4 font-mono text-sm leading-normal whitespace-pre outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
  >
    <div
      class="grid w-max items-start"
      :style="{
        minHeight: `${timeline.rows * 1.5}em`,
        minWidth: `max(100%, ${timeline.columns}ch)`
      }"
    >
      <div
        data-duxt-terminal-session
        class="col-start-1 row-start-1"
        :class="[
          frame && 'opacity-0 select-none print:opacity-100',
          !mounted && 'duxt-terminal-pending'
        ]"
      >
        <DuxtTerminalLine
          v-for="(line, index) in timeline.lines"
          :key="index"
          :line="line"
        >
          <DuxtCopyButton
            v-if="line.command"
            :copied="copied && copiedLine === index"
            :label="$t('duxt.code.copyCommand')"
            class="absolute ms-1 -mt-px size-6 text-muted-foreground print:hidden"
            :class="frame ? 'invisible' : ''"
            @click="copyCommand(index, line.command)"
          />
        </DuxtTerminalLine>
      </div>

      <div
        v-if="frame"
        ref="screen"
        aria-hidden="true"
        data-duxt-terminal-playback
        class="col-start-1 row-start-1 print:hidden"
      >
        <DuxtTerminalLine
          v-for="(line, index) in timeline.lines.slice(0, frame.done)"
          :key="index"
          :line="line"
        />
        <DuxtTerminalLine
          v-for="(line, index) in frame.live"
          :key="`live-${index}`"
          :line="line"
          cursor
        />
      </div>
    </div>
  </div>
</template>
