import { duxtAnnouncementHeight } from './announcement-height';

/**
 * Where the page starts to show below the bars pinned over it, read off the
 * room a jump to `#duxt-main` leaves for them. The document's own padding
 * counts the notice and, on a phone, the context bar with the header above it.
 */
export function barsEnd(): number {
  const px = (value: string) => Number.parseFloat(value) || 0;
  const main = document.getElementById('duxt-main');
  return Math.max(
    px(getComputedStyle(document.documentElement).scrollPaddingTop),
    duxtAnnouncementHeight.value +
      (main ? px(getComputedStyle(main).scrollMarginTop) : 0)
  );
}
