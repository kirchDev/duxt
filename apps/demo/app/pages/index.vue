<script setup lang="ts">
const { duxt, landing, firstSection, demoTabs, demoHeight, poster } =
  useDuxtConfiguredLanding();

useDuxtLandingSeo();
</script>

<template>
  <DuxtLandingShell :wide="landing?.wide" pad-bottom>
    <div class="grid grid-cols-1 gap-8">
      <section class="demo-hero px-4 pt-8 text-center">
        <h1
          class="text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
        >
          {{ landing?.headline ?? duxt.title }}
        </h1>
        <p
          v-if="landing?.description"
          class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground text-pretty sm:text-xl"
        >
          {{ landing.description }}
        </p>
        <DuxtLandingActions
          v-if="landing?.actions?.length"
          :actions="landing.actions"
          :fallback-to="firstSection"
        />
      </section>

      <DuxtLandingDemo
        heading-id="duxt-demo"
        :tabs="demoTabs"
        :height="demoHeight"
        :poster="poster"
        prefetch
      />
    </div>

    <DuxtLandingSection
      v-if="landing?.features?.length"
      heading-id="duxt-features"
      :title="landing.featuresTitle"
    >
      <DuxtLandingFeatures :features="landing.features" />
    </DuxtLandingSection>
  </DuxtLandingShell>
</template>

<style scoped>
.demo-hero {
  --duxt-hero-gap: 1.5rem;
  background-image: radial-gradient(
    ellipse at 50% 35%,
    color-mix(in srgb, var(--color-primary) 12%, transparent),
    transparent 65%
  );
}
</style>
