<script setup lang="ts">
/**
 * The picture beside "Is your site missing?": two listed sites fanned out
 * behind a browser holding a duxt site still to come, drawn as a skeleton of
 * the docs layout. Decoration only; it says nothing a reader needs.
 */
defineProps<{ previews: string[] }>();
</script>

<template>
  <div aria-hidden="true" class="relative aspect-video w-full">
    <img
      v-for="(src, index) in previews.slice(0, 2)"
      :key="src"
      :src="src"
      width="1280"
      height="720"
      alt=""
      loading="lazy"
      class="absolute aspect-video w-[56%] rounded-lg border border-border object-cover"
      :class="
        index
          ? 'end-[4%] top-[6%] rotate-6 opacity-45'
          : 'start-[4%] top-[14%] -rotate-9 opacity-35'
      "
    />
    <div
      class="absolute start-[19%] top-[12%] w-[62%] overflow-hidden rounded-lg border bg-background shadow-lg"
    >
      <div class="flex items-center gap-1 border-b bg-muted/60 px-2 py-1.5">
        <span
          v-for="dot in 3"
          :key="dot"
          class="size-1.5 shrink-0 rounded-full bg-muted-foreground/30"
        />
        <span
          class="ms-1.5 min-w-0 flex-1 truncate rounded bg-background/70 px-1.5 text-center font-mono text-[0.5625rem] text-muted-foreground"
          >docs.example.com</span
        >
      </div>
      <!-- A duxt page in outline, in a window of a real window's proportions:
           the header with its brand and search, the sidebar tree, and a page
           with its title, text and a code block. -->
      <div class="flex aspect-video flex-col">
        <div class="flex items-center gap-1.5 border-b px-2 py-1">
          <span class="h-1.5 w-5 rounded-full bg-primary/70" />
          <span class="ms-auto h-2.5 w-1/3 rounded-sm border bg-muted/40" />
        </div>
        <div class="flex min-h-0 flex-1 gap-2 p-2">
          <div class="flex w-1/4 flex-col gap-1.5 border-e pe-2">
            <span class="h-1 w-full rounded-full bg-muted" />
            <span class="h-1 w-3/4 rounded-full bg-primary/50" />
            <span class="h-1 w-5/6 rounded-full bg-muted" />
            <span class="h-1 w-2/3 rounded-full bg-muted" />
            <span class="h-1 w-3/4 rounded-full bg-muted" />
            <span class="h-1 w-1/2 rounded-full bg-muted" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <span class="h-2 w-1/2 rounded-sm bg-foreground/25" />
            <span class="h-1 w-full rounded-full bg-muted" />
            <span class="h-1 w-5/6 rounded-full bg-muted" />
            <span class="min-h-4 flex-1 rounded-sm border bg-muted/40" />
            <span class="h-1 w-2/3 rounded-full bg-muted" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
