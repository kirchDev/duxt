<script setup lang="ts">
defineProps<{
  features: readonly DuxtResolved<DuxtFeature>[];
  illustrated?: boolean;
}>();
</script>

<template>
  <ul v-if="illustrated" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
    <li
      v-for="(feature, index) in features"
      :key="feature.to ?? feature.title"
      class="row-span-3 grid min-w-0 grid-rows-subgrid"
      :class="index < 2 ? 'lg:col-span-3' : 'lg:col-span-2'"
    >
      <DuxtLandingFeatureCard :feature="feature" illustrated>
        <template v-if="$slots.art" #art
          ><slot name="art" :feature="feature" :index="index"
        /></template>
      </DuxtLandingFeatureCard>
    </li>
  </ul>
  <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <DuxtLandingFeatureCard
      v-for="(feature, index) in features"
      :key="feature.title"
      :feature="feature"
    >
      <template v-if="$slots.art" #art
        ><slot name="art" :feature="feature" :index="index"
      /></template>
    </DuxtLandingFeatureCard>
  </div>
</template>
