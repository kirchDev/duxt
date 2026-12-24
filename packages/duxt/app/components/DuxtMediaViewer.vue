<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core';

/**
 * The full-screen viewer an image or a diagram opens into: one lightbox, so a
 * picture and a mermaid diagram zoom, pan and close the same way.
 *
 * What it shows is the caller's: the default slot draws the media inside the
 * stage and binds `media` to each element that IS the picture. `media` carries
 * the transform, the cursor and the click that zooms; `zoomed` lets an image
 * swap to its original file once a reader zooms in.
 *
 * THE VIEWER IS A LIGHTBOX, NOT A CARD. A picture framed by chrome reads as a
 * form, not as the picture. It takes the whole viewport over a blurred,
 * darkened page, on a phone as on a desktop: controls float in a row of their
 * own ABOVE the media and the title sits BELOW it, so neither ever covers a
 * pixel (`check:images` measures exactly that). The surface is dark in both
 * colour modes, which is why its controls are white-on-translucent rather than
 * theme tokens — a lightbox that turned white in light mode would glare.
 *
 * It ZOOMS, because media fitted to a screen is still often too small to read:
 * the wheel zooms around the cursor, a pinch around the fingers, a click on the
 * media to 200% at that point and back, `+`, `-` and `0` from the keyboard, and
 * zoomed media is dragged to pan. The toolbar says the level and resets it.
 * Clicking the empty space around the media closes, as every viewer a reader
 * already knows does.
 */
const props = defineProps<{
  /** Named below the media, or read to a screen reader alone when `described` is off. */
  title: string;
  /** Whether the title is shown, or only read. */
  described?: boolean;
  /** A link to the original, opened in a tab of its own. */
  original?: string;
}>();

const open = defineModel<boolean>('open', { default: false });

const { t } = useI18n();

/**
 * ZOOM IS ONE SCALE AND ONE OFFSET, applied as a transform on the media.
 *
 * A transform rather than a larger box in a scroller, for two reasons: it zooms
 * around a POINT — the cursor, the fingers — which a scroller can only fake by
 * chasing its own scroll position, and it never changes layout, so the media
 * keeps the fitted box `check:images` measures. The offset is kept inside the
 * media's reach, so it can be panned to its edge but never off-screen.
 *
 * Reset on every open: a viewer that remembered the last zoom would open the
 * next picture already cropped.
 */
/**
 * The levels `+` and `-` stop at — round numbers, because the toolbar prints
 * the level and 338% reads as a bug. The wheel and a pinch stay continuous,
 * which is what a hand expects; the next button press snaps back onto a step.
 */
const ZOOM_STEPS = [1, 1.5, 2, 3, 4, 6, 8];
const MAX_SCALE = ZOOM_STEPS.at(-1)!;
const ZOOM_CLICK = 2;

const scale = ref(1);
const offset = ref({ x: 0, y: 0 });
const dragging = ref(false);
const zoomed = computed(() => scale.value > 1);
const stage = useTemplateRef<HTMLElement>('stage');

/** What the reader opened the viewer from, and where it stood on which screen. */
let opener: { control: HTMLElement; top: number; screen: string } | undefined;

const screenSize = () => `${window.innerWidth}x${window.innerHeight}`;

watch(open, (isOpen) => {
  resetZoom();
  releasePointers();

  const control = document.activeElement;
  if (isOpen) {
    opener =
      control instanceof HTMLElement && control !== document.body
        ? {
            control,
            top: control.getBoundingClientRect().top,
            screen: screenSize()
          }
        : undefined;
  }
});

/**
 * Where the page starts to show below the bars pinned over it, read off the
 * room a jump to `#duxt-main` leaves for them. The document's own padding
 * counts the notice and, on a phone, the context bar with the header above it.
 */
function barsEnd(): number {
  const px = (value: string) => Number.parseFloat(value) || 0;
  const main = document.getElementById('duxt-main');
  return Math.max(
    px(getComputedStyle(document.documentElement).scrollPaddingTop),
    duxtAnnouncementHeight.value +
      (main ? px(getComputedStyle(main).scrollMarginTop) : 0)
  );
}

/**
 * Focus returns to the control without the scroll a plain `focus()` causes, and
 * the control to where it stood: turning the phone lays the page out again
 * behind the viewer. A control that place would leave off the turned screen, or
 * behind its pinned bars, is brought to the middle.
 */
function returnToOpener(event: Event): void {
  if (!opener?.control.isConnected) return;
  event.preventDefault();

  const { control, top, screen } = opener;
  control.focus({ preventScroll: true });
  window.scrollBy({
    top: control.getBoundingClientRect().top - top,
    behavior: 'instant'
  });

  if (screen === screenSize()) return;
  const box = control.getBoundingClientRect();
  if (box.bottom <= barsEnd() || box.top >= window.innerHeight)
    control.scrollIntoView({ block: 'center', behavior: 'instant' });
}

function resetZoom(): void {
  scale.value = 1;
  offset.value = { x: 0, y: 0 };
}

/**
 * Keep the media's edge from leaving its side of the stage.
 *
 * `offsetWidth` is the laid-out box, untouched by the transform — so this is
 * the scale-1 size whatever the current zoom. A hidden theme twin measures 0
 * and drops out of the `max`.
 */
function clamp(x: number, y: number, next: number) {
  const el = stage.value;
  if (!el) return { x, y };

  const media = [...el.querySelectorAll<HTMLElement>('[data-viewer-image]')];
  const width = Math.max(0, ...media.map((item) => item.offsetWidth));
  const height = Math.max(0, ...media.map((item) => item.offsetHeight));
  const maxX = Math.max(0, (width * next - el.clientWidth) / 2);
  const maxY = Math.max(0, (height * next - el.clientHeight) / 2);

  return {
    x: Math.min(maxX, Math.max(-maxX, x)),
    y: Math.min(maxY, Math.max(-maxY, y))
  };
}

/** A turned phone or another image candidate changes how far the media reaches. */
function keepInReach(): void {
  offset.value = clamp(offset.value.x, offset.value.y, scale.value);
}

useResizeObserver(stage, keepInReach);

/** A viewport point, relative to the centre of the stage the media is centred in. */
function fromClient(clientX: number, clientY: number) {
  const rect = stage.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };

  return {
    x: clientX - rect.x - rect.width / 2,
    y: clientY - rect.y - rect.height / 2
  };
}

/**
 * The next step above the current level, or below it — strictly, so a level
 * the wheel left between two steps moves to the nearer one in that direction
 * rather than skipping it.
 */
function stepZoom(direction: 1 | -1): void {
  const current = scale.value;
  const next =
    direction === 1
      ? ZOOM_STEPS.find((step) => step > current + 0.001)
      : ZOOM_STEPS.findLast((step) => step < current - 0.001);

  zoomTo(next ?? (direction === 1 ? MAX_SCALE : 1));
}

/** Zoom to `next`, keeping the media's pixel under `point` where it is. */
function zoomTo(next: number, point = { x: 0, y: 0 }): void {
  const target = Math.min(MAX_SCALE, Math.max(1, next));
  const ratio = target / scale.value;

  scale.value = target;
  offset.value =
    target === 1
      ? { x: 0, y: 0 }
      : clamp(
          point.x - (point.x - offset.value.x) * ratio,
          point.y - (point.y - offset.value.y) * ratio,
          target
        );
}

function onWheel(event: WheelEvent): void {
  // Line-mode wheels report in lines, not pixels.
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
  zoomTo(
    scale.value * Math.exp(-delta * 0.0015),
    fromClient(event.clientX, event.clientY)
  );
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === '+' || event.key === '=') stepZoom(1);
  else if (event.key === '-') stepZoom(-1);
  else if (event.key === '0') resetZoom();
  else return;

  event.preventDefault();
}

/**
 * Drag to pan, two fingers to pinch.
 *
 * `moved` is what tells a drag from a click: a pan that ends over the empty
 * stage must not close the viewer, and one that ends over the media must not
 * zoom it. The pointer is captured only once it has MOVED — captured from
 * `pointerdown`, every click would be retargeted to the stage and a click on
 * the media could no longer be told from a click beside it.
 */
const pointers = new Map<number, { x: number; y: number }>();
let pinch: { distance: number; scale: number } | undefined;
let travel = 0;
let moved = false;

/** Forget every pointer, including one whose release never reached the stage. */
function releasePointers(): void {
  pointers.clear();
  pinch = undefined;
  dragging.value = false;
}

function onPointerDown(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  // The first finger down: whatever is still tracked was interrupted.
  if (event.isPrimary) releasePointers();

  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  travel = 0;
  moved = false;

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = {
      distance: Math.hypot(a!.x - b!.x, a!.y - b!.y),
      scale: scale.value
    };
  }
}

function onPointerMove(event: PointerEvent): void {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  if (!event.buttons) return onPointerUp(event);

  const now = { x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, now);

  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    moved = true;
    zoomTo(
      (pinch.scale * Math.hypot(a!.x - b!.x, a!.y - b!.y)) / pinch.distance,
      fromClient((a!.x + b!.x) / 2, (a!.y + b!.y) / 2)
    );
    return;
  }

  if (!zoomed.value) return;

  const dx = now.x - previous.x;
  const dy = now.y - previous.y;
  travel += Math.abs(dx) + Math.abs(dy);

  if (!moved && travel > 4) {
    moved = true;
    dragging.value = true;
    stage.value?.setPointerCapture(event.pointerId);
  }

  if (moved) {
    offset.value = clamp(offset.value.x + dx, offset.value.y + dy, scale.value);
  }
}

function onPointerUp(event: PointerEvent): void {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinch = undefined;
  if (!pointers.size) dragging.value = false;
}

function onMediaClick(event: MouseEvent): void {
  if (moved) return;

  if (zoomed.value) resetZoom();
  else zoomTo(ZOOM_CLICK, fromClient(event.clientX, event.clientY));
}

function onStageClick(): void {
  if (!moved) open.value = false;
}

/** One look for the viewer's round controls, which sit on the dark surface in both themes. */
const viewerButton =
  'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none';

/** The zoom group's buttons, drawn inside one shared pill rather than each in its own. */
const zoomButton =
  'inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent';

/** What the slot binds to each element that is the picture. */
const media = computed(() => ({
  'data-viewer-image': '',
  draggable: false,
  class: [
    'm-auto rounded-lg shadow-2xl ring-1 ring-white/10 select-none',
    dragging.value
      ? 'transition-none'
      : 'transition-transform duration-150 ease-out',
    zoomed.value
      ? dragging.value
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : 'cursor-zoom-in'
  ],
  style: {
    transform: `translate(${offset.value.x}px, ${offset.value.y}px) scale(${scale.value})`
  },
  onClick: onMediaClick
}));
</script>

<template>
  <UiDialog v-model:open="open">
    <!-- `touch-none` hands pinches and drags to the stage's handlers instead of
         scrolling or zooming the page underneath. -->
    <UiDialogContent
      :show-close-button="false"
      :aria-describedby="undefined"
      overlay-class="bg-neutral-950/90 backdrop-blur-md"
      class="inset-0 flex h-dvh w-screen max-w-none translate-none touch-none flex-col gap-0 rounded-none border-0 bg-transparent p-0 shadow-none sm:max-w-none"
      @click.self="open = false"
      @keydown="onKeydown"
      @close-auto-focus="returnToOpener"
    >
      <div class="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto]">
        <div
          class="flex items-center justify-end gap-2 p-3 sm:p-4"
          @click.self="open = false"
        >
          <div
            class="flex items-center gap-0.5 rounded-full bg-white/10 p-0.5 ring-1 ring-white/15"
          >
            <button
              type="button"
              :aria-label="t('duxt.page.image.zoomOut')"
              :disabled="!zoomed"
              :class="[zoomButton, 'w-8']"
              @click="stepZoom(-1)"
            >
              <Icon name="lucide:minus" class="size-4" />
            </button>
            <button
              type="button"
              :aria-label="t('duxt.page.image.resetZoom')"
              :disabled="!zoomed"
              :class="[
                zoomButton,
                'min-w-14 px-2 text-xs font-medium tabular-nums'
              ]"
              @click="resetZoom"
            >
              {{ Math.round(scale * 100) }}%
            </button>
            <button
              type="button"
              :aria-label="t('duxt.page.image.zoomIn')"
              :disabled="scale >= MAX_SCALE"
              :class="[zoomButton, 'w-8']"
              @click="stepZoom(1)"
            >
              <Icon name="lucide:plus" class="size-4" />
            </button>
          </div>
          <a
            v-if="props.original"
            :href="props.original"
            target="_blank"
            rel="noopener"
            :aria-label="t('duxt.page.image.original')"
            :class="viewerButton"
          >
            <Icon name="lucide:external-link" class="size-4" />
          </a>
          <UiDialogClose
            :aria-label="t('duxt.page.image.close')"
            :class="viewerButton"
          >
            <Icon name="lucide:x" class="size-4" />
          </UiDialogClose>
        </div>

        <!-- `m-auto` centres the media. A size container, so media without an
             intrinsic size — a diagram — can fit itself with `cqw`/`cqh`. -->
        <div
          ref="stage"
          class="flex [container-type:size] min-h-0 overflow-hidden px-3 sm:px-8"
          @click.self="onStageClick"
          @wheel.prevent="onWheel"
          @load.capture="keepInReach"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <slot :media="media" :zoomed="zoomed" />
        </div>

        <div class="px-4 py-3 sm:py-4" @click.self="open = false">
          <UiDialogTitle
            :class="
              props.described
                ? 'mx-auto max-w-prose text-center text-sm text-balance text-white/80'
                : 'sr-only'
            "
          >
            <DuxtBidi :text="props.title" />
          </UiDialogTitle>
        </div>
      </div>
    </UiDialogContent>
  </UiDialog>
</template>
