/**
 * A box whose height FOLLOWS its content instead of switching to it.
 *
 * Two places need this and they need exactly the same thing: the request-sample
 * card, whose `curl` of four lines becomes a Go client of twenty, and
 * `CodeGroup`, whose tabs hold files of different lengths. Both used to change
 * height in a single frame, which moves everything below them at once.
 *
 * MEASURED, because CSS cannot do it. `transition: height` needs two computed
 * values to travel between, and a box that sizes to its content is `auto`
 * before and `auto` after — no change a browser can see. `interpolate-size:
 * allow-keywords` does not help either: it makes `auto` a value a transition
 * can REACH, not one that transitions to itself.
 *
 * A `ResizeObserver` rather than a watcher on whatever changed, and that is the
 * part that matters. Highlighted code arrives asynchronously — the string
 * changes on the click, the markup a tick or two later — so anything measuring
 * straight after the click measures the content on its way out. The observer
 * measures what is actually there, whenever it is there, and catches the other
 * reasons a box resizes too: the window narrowing, a line rewrapping, a font
 * finishing loading.
 */

/**
 * THE HEIGHT IS THE CONTENT'S, to the pixel.
 *
 * It once moved on a grid of 24px, so that a reflow of two pixels landed on the
 * same step and did not count as a change. That also left up to a line's worth
 * of empty box under the last line: a one-line command, 52px tall, stood in a
 * block of 72. A small change now animates like a large one, over the same
 * 300ms, which a reader does not see as a jump; the settle window below is what
 * keeps the steps on the way to a new file from being followed.
 */

/**
 * How long a measurement has to hold still before it counts.
 *
 * Long enough to cover an unmount, a mount and the tick that swaps plain code
 * for highlighted code; short enough that the box does not feel late. Every
 * resize inside the window replaces the one before it, so only the last one is
 * ever acted on.
 */
const SETTLE_MS = 60;

export function useDuxtAnimatedHeight(
  shell: Readonly<import('vue').ShallowRef<HTMLElement | null>>,
  body: Readonly<import('vue').ShallowRef<HTMLElement | null>>,
  /** Whether to follow at all — a layout that should size at once passes false. */
  enabled: () => boolean = () => true
): void {
  onMounted(() => {
    if (!enabled() || !('ResizeObserver' in window)) return;

    const box = shell.value;
    const content = body.value;
    if (!box || !content) return;

    // The box carries the border and `box-sizing: border-box`, so its height
    // has to include what that border takes; the content's height does not.
    const borderHeight = box.offsetHeight - box.clientHeight;

    const boxHeight = (height: number) => Math.ceil(height + borderHeight);

    let last = boxHeight(content.offsetHeight);

    // PIN THE STARTING HEIGHT, without animating to it.
    //
    // Until a height is set the box is `auto`, and `auto` is not a value a
    // transition can travel FROM — so the very first change jumped instead of
    // sliding, however carefully everything after it was handled. Set once, on
    // mount, with the transition off for that one frame.
    box.style.transition = 'none';
    box.style.height = `${last}px`;
    requestAnimationFrame(() => {
      box.style.transition = '';
    });

    let settle: ReturnType<typeof setTimeout> | undefined;

    const observer = new ResizeObserver(() => {
      const next = boxHeight(content.offsetHeight);
      if (next === last) return;

      // NOTHING FADES. The content used to be hidden while the box travelled and
      // faded back in as it arrived, so a taller file was never seen cut off.
      // What a reader saw instead was the block emptying first and filling
      // again — the code gone for the length of the fade on every tab change.
      // Clipped by `overflow-hidden` and revealed as the box opens, the new file
      // is there the whole time.

      // ONLY THE VALUE IT SETTLES ON, never the ones on the way.
      //
      // A tab change is not one resize, it is several: the old panel unmounts,
      // leaving nothing for a frame; the new one mounts unhighlighted; the
      // highlighted markup replaces it a tick later. Followed literally, the box
      // collapsed to nothing, sprang open at one size and slid to another —
      // which is the "the tab disappears first, then it expands" of it.
      //
      // Waiting for the measurement to hold still skips all of that: one
      // animation, from the height before the click to the height after it.
      clearTimeout(settle);
      settle = setTimeout(() => {
        const settled = boxHeight(content.offsetHeight);

        if (settled !== last) {
          last = settled;
          box.style.height = `${settled}px`;
        }
      }, SETTLE_MS);
    });

    observer.observe(content);

    onBeforeUnmount(() => {
      observer.disconnect();
      clearTimeout(settle);
      box.style.height = '';
      box.style.transition = '';
    });
  });
}
