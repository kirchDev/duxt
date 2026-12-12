<script setup lang="ts">
/**
 * A comparison mark with its word for a screen reader and, where the author
 * wrote one, the explanation behind a button.
 *
 * The mark is drawn in the answer's own colour over a tint of it. The colour
 * leans towards the text colour, because the palette's success and warning are
 * too light for an icon on the page — `tests/contrast.test.ts` measures them.
 * A dark page swallows a faint tint, so the discs are stronger there.
 */
const props = defineProps<{ answer: 'yes' | 'no' | 'partly' | 'unknown' }>();

const { t } = useI18n();
const titleId = useId();

const word = computed(
  () =>
    ({
      yes: t('duxt.page.comparison.yes'),
      no: t('duxt.page.comparison.no'),
      partly: t('duxt.page.comparison.partly'),
      unknown: t('duxt.page.comparison.unknown')
    })[props.answer]
);

const mark = computed(
  () =>
    ({
      yes: {
        icon: 'lucide:check',
        tone: 'bg-success/15 text-[color-mix(in_oklab,var(--success),var(--foreground)_30%)] dark:bg-success/70 dark:text-[color-mix(in_oklab,var(--success),var(--foreground)_85%)]'
      },
      no: {
        icon: 'lucide:x',
        tone: 'bg-destructive/12 text-[color-mix(in_oklab,var(--destructive),var(--foreground)_10%)] dark:bg-destructive/70 dark:text-[color-mix(in_oklab,var(--destructive),var(--foreground)_85%)]'
      },
      partly: {
        icon: 'lucide:minus',
        tone: 'bg-warning/20 text-[color-mix(in_oklab,var(--warning),var(--foreground)_40%)] dark:bg-warning/65 dark:text-[color-mix(in_oklab,var(--warning),var(--foreground)_85%)]'
      },
      unknown: {
        icon: 'lucide:question-mark',
        tone: 'bg-muted-foreground/15 text-[color-mix(in_oklab,var(--muted-foreground),var(--foreground)_25%)]'
      }
    })[props.answer]
);

const disc =
  'inline-flex size-6 shrink-0 items-center justify-center rounded-full';

/**
 * A mouse opens the explanation by pointing at the mark, and a click keeps it
 * open. Touch and keyboard have no pointing, so there the button toggles.
 */
const open = ref(false);
const pinned = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

function point(event: PointerEvent, inside: boolean) {
  if (event.pointerType !== 'mouse') return;
  clearTimeout(timer);
  // The delays let the pointer cross a row of marks, and reach the explanation
  // across the gap below its mark, without anything flickering.
  timer = setTimeout(
    () => {
      if (inside) open.value = true;
      else if (!pinned.value) open.value = false;
    },
    inside ? 80 : 200
  );
}

function toggle() {
  clearTimeout(timer);
  pinned.value = !pinned.value;
  open.value = pinned.value;
}

function dismiss(value: boolean) {
  clearTimeout(timer);
  open.value = value;
  if (!value) pinned.value = false;
}

/**
 * Pointing at a mark must not take the focus from where the reader is, so the
 * mark gets it back only after the focus was in the explanation.
 */
const entered = ref(false);

function focusIn(event: Event) {
  if (!pinned.value) event.preventDefault();
}

function focusBack(event: Event) {
  if (!entered.value) event.preventDefault();
  entered.value = false;
}

onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <!-- `relative` keeps the visually hidden word inside the table's scroller. -->
  <span
    :data-duxt-answer="answer"
    class="relative inline-flex items-center align-middle"
  >
    <span class="sr-only">{{ word }}</span>

    <UiPopover
      v-if="hasComparisonNote($slots.default?.())"
      :open="open"
      @update:open="dismiss"
    >
      <!-- The dotted line says that there is more to read, as under a word.
           The click is taken before reka's own, which would close what
           pointing has just opened. -->
      <UiPopoverTrigger
        :aria-label="t('duxt.page.comparison.explain', { answer: word })"
        class="relative cursor-pointer ring-current transition-shadow after:absolute after:inset-x-0.5 after:-bottom-1.5 after:border-b-2 after:border-dotted after:border-muted-foreground hover:ring-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:ring-2"
        :class="[disc, mark.tone]"
        @click.capture.stop="toggle"
        @pointerenter="point($event, true)"
        @pointerleave="point($event, false)"
      >
        <Icon :name="mark.icon" class="size-4" />
      </UiPopoverTrigger>
      <UiPopoverContent
        :aria-labelledby="titleId"
        :collision-padding="16"
        :side-offset="10"
        class="max-h-(--reka-popover-content-available-height) w-fit max-w-[min(18rem,calc(100vw-2rem))] overflow-y-auto p-3 text-start text-sm"
        @focusin="entered = true"
        @open-auto-focus="focusIn"
        @close-auto-focus="focusBack"
        @pointerenter="point($event, true)"
        @pointerleave="point($event, false)"
      >
        <p :id="titleId" class="mb-1 font-medium">{{ word }}</p>
        <div class="typeset wrap-anywhere [--typeset-size:0.875rem]">
          <slot />
        </div>
      </UiPopoverContent>
    </UiPopover>
    <template v-else>
      <span :class="[disc, mark.tone]" aria-hidden="true">
        <Icon :name="mark.icon" class="size-4" />
      </span>
      <span v-if="$slots.default" class="ms-2"><slot /></span>
    </template>
  </span>
</template>
