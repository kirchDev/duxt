<script setup lang="ts">
defineProps<{
  actions: readonly DuxtResolved<DuxtAction>[];
  fallbackTo?: string;
}>();
const localeLink = useDuxtLink();
</script>

<template>
  <div
    v-if="actions.length"
    class="mt-6 flex flex-wrap items-center justify-center gap-3 lg:mt-(--duxt-hero-gap)"
  >
    <UiButton
      v-for="(action, index) in actions"
      :key="index"
      as-child
      size="lg"
      :variant="action.variant ?? 'default'"
    >
      <NuxtLink
        :to="localeLink(action.to ?? fallbackTo ?? '/')"
        :target="action.external ? '_blank' : undefined"
        :rel="action.external ? 'noopener' : undefined"
      >
        <Icon v-if="action.icon" :name="action.icon" class="size-4" />
        {{ action.label }}
      </NuxtLink>
    </UiButton>
  </div>
</template>
