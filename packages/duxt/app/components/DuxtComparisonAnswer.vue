<script setup lang="ts">
/**
 * What `:yes`, `:no` and `:partly` draw: a mark with its word for a screen
 * reader and, where the author wrote one, the explanation behind a button.
 *
 * The mark is a filled disc because only the palette's fill and foreground
 * pairs are sure to be readable — `tests/contrast.test.ts` measures them.
 */
const props = defineProps<{ answer: 'yes' | 'no' | 'partly' }>();

const { t } = useI18n();
const titleId = useId();

const word = computed(
  () =>
    ({
      yes: t('duxt.page.comparison.yes'),
      no: t('duxt.page.comparison.no'),
      partly: t('duxt.page.comparison.partly')
    })[props.answer]
);

const mark = computed(
  () =>
    ({
      yes: { icon: 'lucide:check', tone: 'bg-success text-success-foreground' },
      no: {
        icon: 'lucide:x',
        tone: 'bg-destructive text-destructive-foreground'
      },
      partly: {
        icon: 'lucide:minus',
        tone: 'bg-warning text-warning-foreground'
      }
    })[props.answer]
);
</script>

<template>
  <!-- `relative` keeps the visually hidden word inside the table's scroller. -->
  <span
    :data-duxt-answer="answer"
    class="relative inline-flex items-center gap-1 align-middle"
  >
    <span
      class="inline-flex size-5 shrink-0 items-center justify-center rounded-full"
      :class="mark.tone"
      aria-hidden="true"
    >
      <Icon :name="mark.icon" class="size-3.5" />
    </span>
    <span class="sr-only">{{ word }}</span>

    <UiPopover v-if="$slots.default">
      <UiPopoverTrigger
        :aria-label="t('duxt.page.comparison.explain', { answer: word })"
        class="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:text-foreground"
      >
        <Icon name="lucide:info" class="size-4" />
      </UiPopoverTrigger>
      <UiPopoverContent
        :aria-labelledby="titleId"
        :collision-padding="16"
        class="max-h-(--reka-popover-content-available-height) max-w-[calc(100vw-2rem)] overflow-y-auto p-3 text-sm"
      >
        <p :id="titleId" class="mb-1 font-medium">{{ word }}</p>
        <div class="typeset wrap-anywhere [--typeset-size:0.875rem]">
          <slot />
        </div>
      </UiPopoverContent>
    </UiPopover>
  </span>
</template>
