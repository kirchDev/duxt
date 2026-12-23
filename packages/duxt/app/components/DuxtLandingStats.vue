<script setup lang="ts">
defineProps<{ stats: readonly DuxtResolved<DuxtStat>[] }>();
</script>

<template>
  <dl
    v-if="stats.length"
    class="mx-auto mt-6 flex max-w-3xl flex-wrap items-start justify-center gap-x-4 gap-y-4 sm:gap-x-14 lg:mt-[calc(var(--duxt-hero-gap)+0.5rem)]"
  >
    <div
      v-for="stat in stats"
      :key="stat.value"
      class="text-center sm:min-w-28"
    >
      <dt class="sr-only"><DuxtBidi :text="stat.label" /></dt>
      <dd>
        <span class="block text-2xl font-semibold tracking-tight sm:text-3xl">
          {{ stat.value }}
        </span>
        <span
          aria-hidden="true"
          class="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"
        >
          <Icon v-if="stat.icon" :name="stat.icon" class="size-3.5" />
          <DuxtBidi :text="stat.label" />
        </span>
      </dd>
    </div>
  </dl>
</template>
