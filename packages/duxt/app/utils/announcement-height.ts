import { shallowRef } from 'vue';

const PROPERTY = '--duxt-announcement-height';

/**
 * The mounted `above-header` strips, oldest first, each with its last known
 * height. Filled in the browser only.
 */
const strips: { height?: number }[] = [];

/**
 * How much of the window's top the pinned `above-header` strip takes, in
 * pixels. CSS reads the same length as `--duxt-announcement-height`.
 */
export const duxtAnnouncementHeight = shallowRef(0);

/**
 * Two layouts overlap while one replaces the other, so the newest strip still
 * mounted decides, whichever of them reported.
 */
function publish() {
  const root = document.documentElement;
  const strip = strips.at(-1);
  const height = strip ? strip.height : 0;
  // Not measured yet: the last height stands until the strip's size is known.
  if (height === undefined) return;

  if (strip) root.style.setProperty(PROPERTY, `${height}px`);
  else root.style.removeProperty(PROPERTY);
  duxtAnnouncementHeight.value = height;
}

/** Follow a strip's rendered height until the returned function is called. */
export function trackAnnouncementHeight(element: HTMLElement): () => void {
  const strip: { height?: number } = {};
  try {
    strip.height = element.getBoundingClientRect().height;
  } catch {
    // Thrown on, a failed reading would replace the page with the error page.
    // The observer reports the size before the strip is painted.
  }
  strips.push(strip);
  publish();

  // The size comes with the report. Reading the strip again could fail, and
  // nothing would ask for another reading until the size changed once more.
  const observer = new ResizeObserver(([entry]) => {
    strip.height = entry!.borderBoxSize[0]!.blockSize;
    publish();
  });
  observer.observe(element, { box: 'border-box' });

  return () => {
    observer.disconnect();
    strips.splice(strips.indexOf(strip), 1);
    publish();
  };
}
