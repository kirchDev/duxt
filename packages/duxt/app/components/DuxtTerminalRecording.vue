<script setup lang="ts">
import type { Player } from 'asciinema-player';
import type { DuxtPlayback } from '@duxt/composables/useDuxtPlayback';
import { createTerminalPlayer } from '@duxt/utils/terminal-player';

/**
 * A terminal session from an asciinema recording. The player loads when the
 * recording comes near the view; until then, without JavaScript and for a
 * screen reader there is a link to the file.
 */
const props = defineProps<{
  cast: string;
  title: string;
  speed?: number;
  maxPause?: number;
  loop?: boolean;
}>();
const emit = defineEmits<{ ready: [playback: DuxtPlayback] }>();

const root = useTemplateRef<HTMLElement>('root');
const host = useTemplateRef<HTMLElement>('host');
const colorMode = useColorMode();

const { baseURL } = useRuntimeConfig().app;
const src = computed(() =>
  /^\/(?!\/)/.test(props.cast)
    ? baseURL.replace(/\/$/, '') + props.cast
    : props.cast
);

const loaded = ref(false);
let player: Promise<Player | undefined> | undefined;
/** Raised when a player is replaced, so one still loading is dropped. */
let generation = 0;

function load() {
  const mine = ++generation;
  const current = () => mine === generation;
  player = createTerminalPlayer(
    host.value!,
    {
      src: src.value,
      speed: Number(props.speed) || undefined,
      maxPause: Number(props.maxPause) || undefined
    },
    current
  ).then((created) => {
    if (!created) return undefined;
    if (!current()) {
      created.dispose();
      return undefined;
    }
    created.addEventListener('ended', () => current() && playback.ended());
    loaded.value = true;
    return created;
  });
  player.catch(() => current() && failed());
}

function dispose() {
  generation++;
  void player?.then(
    (created) => created?.dispose(),
    () => {}
  );
  player = undefined;
}

/** The link comes back: a recording that does not load is still a file. */
function failed() {
  loaded.value = false;
  dispose();
  playback.stop();
}

/** The player queues its commands, so they run in the order they were given. */
function command(run: (player: Player) => Promise<unknown>) {
  if (!player) load();
  const mine = generation;
  player!
    .then((created) => created && run(created))
    .catch(() => mine === generation && failed());
}

const playback = useDuxtPlayback(
  root,
  {
    reset: () => player && command((created) => created.seek(0)),
    play: () => command((created) => created.play()),
    pause: () => player && command((created) => created.pause()),
    finish: () => near(() => command((created) => created.seek('100%')))
  },
  () => props.loop
);

/** Once, when the recording is about to come into view. */
function near(run: () => void) {
  if (!root.value || !('IntersectionObserver' in window)) return run();
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      run();
    },
    { rootMargin: '600px' }
  );
  observer.observe(root.value);
  stops.push(() => observer.disconnect());
}
const stops: (() => void)[] = [];

onMounted(() => {
  near(() => player || load());
  emit('ready', playback);
});

// The player reads its colours once, so another theme is another player, put
// back where the last one was.
watch(
  () => colorMode.value,
  async () => {
    const before = await player?.catch(() => undefined);
    if (!before) return;
    const time = before.getCurrentTime();
    await nextTick();
    requestAnimationFrame(() => {
      if (!host.value) return;
      dispose();
      const state = playback.state.value;
      command((created) => created.seek(state === 'ended' ? '100%' : time));
      if (playback.running()) command((created) => created.play());
    });
  }
);

watch(src, () => {
  dispose();
  playback.settle();
});

onBeforeUnmount(() => {
  for (const stop of stops) stop();
  dispose();
});
</script>

<template>
  <div
    ref="root"
    role="group"
    :aria-label="title"
    :data-duxt-terminal="playback.state.value"
    :data-duxt-terminal-recording="loaded ? 'loaded' : 'link'"
    class="relative h-full p-2"
  >
    <div
      ref="host"
      aria-hidden="true"
      dir="ltr"
      class="h-full font-mono"
      :class="loaded ? '' : 'invisible'"
    />
    <div
      class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
    >
      <a
        :href="src"
        class="pointer-events-auto rounded-md bg-background px-3 py-1.5 text-center text-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        :class="loaded ? 'sr-only focus:not-sr-only' : ''"
        >{{ $t('duxt.terminal.recording', { title }) }}</a
      >
    </div>
  </div>
</template>
