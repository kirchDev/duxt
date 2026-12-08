import type { Ref } from 'vue';

/** What plays: written steps or a recording. */
export interface DuxtPlaybackDriver {
  /** Show the start and wait. */
  reset: () => void;
  play: () => void;
  pause: () => void;
  /** Show the finished session. */
  finish: () => void;
}

export interface DuxtPlayback {
  state: Readonly<Ref<DuxtPlaybackState>>;
  toggle: () => void;
  replay: () => void;
}

export type DuxtPlaybackState = 'waiting' | 'playing' | 'paused' | 'ended';

/** How long a looping session shows its end. */
const LOOP_PAUSE = 3000;

/**
 * When a terminal session plays: by itself once it is in view, not while it is
 * out of view, and never by itself for a reader who asked for reduced motion.
 *
 * The state is `ended` until the page is mounted, because the server renders
 * the finished session.
 */
export function useDuxtPlayback(
  root: Readonly<Ref<HTMLElement | null>>,
  driver: DuxtPlaybackDriver,
  loop: () => boolean | undefined
) {
  const state = ref<DuxtPlaybackState>('ended');
  let inView = false;
  /** Playing, but out of view. */
  let suspended = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function start() {
    state.value = 'playing';
    suspended = false;
    driver.play();
  }

  function replay() {
    clearTimeout(timer);
    driver.reset();
    start();
  }

  function toggle() {
    clearTimeout(timer);
    if (state.value === 'playing') {
      state.value = 'paused';
      driver.pause();
    } else if (state.value === 'ended') replay();
    else start();
  }

  function repeat() {
    timer = setTimeout(() => {
      // Not while a reader is on a command's copy button: it would vanish.
      if (!inView || root.value?.contains(document.activeElement)) repeat();
      else replay();
    }, LOOP_PAUSE);
  }

  /** The driver has reached the end on its own. */
  function ended() {
    if (state.value !== 'playing') return;
    state.value = 'ended';
    if (loop()) repeat();
  }

  /** There is nothing left to play, and nothing to repeat. */
  function stop() {
    clearTimeout(timer);
    state.value = 'ended';
  }

  /** The session itself changed, e.g. with the reader's language. */
  function settle() {
    if (state.value === 'waiting') return driver.reset();
    stop();
    driver.finish();
  }

  onMounted(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      driver.finish();
      return;
    }

    state.value = 'waiting';
    driver.reset();

    const view = (visible: boolean) => {
      if (visible === inView) return;
      inView = visible;
      if (state.value === 'waiting' && visible) start();
      else if (state.value === 'playing') {
        suspended = !visible;
        if (visible) driver.play();
        else driver.pause();
      }
    };

    if (!root.value || !('IntersectionObserver' in window)) {
      view(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)!;
        // Half of it, or enough of the screen where it is taller than that.
        view(
          entry.isIntersecting &&
            (inView ||
              entry.intersectionRatio >= 0.5 ||
              entry.intersectionRect.height >= window.innerHeight * 0.4)
        );
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5] }
    );
    observer.observe(root.value);
    onBeforeUnmount(() => observer.disconnect());
  });

  onBeforeUnmount(() => {
    clearTimeout(timer);
    driver.pause();
  });

  return {
    state: readonly(state),
    running: () => state.value === 'playing' && !suspended,
    toggle,
    replay,
    ended,
    stop,
    settle
  };
}
