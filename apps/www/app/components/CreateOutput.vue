<script setup lang="ts">
import { createMessages, fillMessage } from '../create/messages';

/** Text to take along. Plain, so that the page needs no highlighter. */
const props = defineProps<{ name: string; code: string }>();

const { locale } = useI18n();
const copyLabel = computed(() =>
  fillMessage(createMessages(locale.value).copy, { name: props.name })
);
const { copied, copy } = useDuxtCopy();
</script>

<template>
  <div dir="ltr" class="min-w-0 overflow-hidden rounded-lg border bg-card">
    <div
      class="flex min-h-11 items-center gap-2 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
    >
      <span class="min-w-0 font-mono break-words">{{ name }}</span>
      <DuxtCopyButton
        :copied="copied"
        :label="copyLabel"
        class="ms-auto"
        @click="copy(code)"
      />
    </div>
    <!-- Reachable by keyboard, because a long line scrolls. -->
    <pre
      tabindex="0"
      :aria-label="name"
      role="region"
      class="overflow-x-auto p-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    ><code>{{ code }}</code></pre>
  </div>
</template>
