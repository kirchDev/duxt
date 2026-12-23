import { shallowRef } from 'vue';

const PROPERTY = '--duxt-announcement-height';

/** The mounted `above-header` strips, oldest first. Filled in the browser only. */
const strips: HTMLElement[] = [];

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
  let height = 0;
  try {
    if (strip) height = strip.getBoundingClientRect().height;
  } catch {
    // Thrown on, a failed reading would replace the page with the error page.
    // The last height stands until the strip is read again.
    return;
  }

  if (strip) root.style.setProperty(PROPERTY, `${height}px`);
  else root.style.removeProperty(PROPERTY);
  duxtAnnouncementHeight.value = height;
}

/** Follow a strip's rendered height until the returned function is called. */
export function trackAnnouncementHeight(strip: HTMLElement): () => void {
  strips.push(strip);
  publish();

  const observer = new ResizeObserver(publish);
  observer.observe(strip, { box: 'border-box' });

  return () => {
    observer.disconnect();
    strips.splice(strips.indexOf(strip), 1);
    publish();
  };
}
