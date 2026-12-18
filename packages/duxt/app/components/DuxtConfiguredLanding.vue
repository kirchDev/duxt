<script setup lang="ts">
const {
  duxt,
  landing,
  firstSection,
  badge,
  demoTabs,
  demoHeight,
  poster,
  featureGridKey,
  blocks
} = useDuxtConfiguredLanding();
</script>

<template>
  <DuxtLandingShell :wide="landing?.wide" :pad-bottom="!landing?.closing">
    <div class="grid grid-cols-1 [row-gap:inherit]">
      <DuxtLandingHero
        :headline="landing?.headline ?? duxt.title"
        :description="landing?.description"
        :badge="badge"
        :actions="landing?.actions"
        :fallback-to="firstSection"
        :command="landing?.command"
        :stats="landing?.stats"
      />
      <DuxtLandingDemo
        heading-id="duxt-demo"
        :tabs="demoTabs"
        :height="demoHeight"
        :poster="poster"
        prefetch
      />
    </div>

    <template
      v-for="block in blocks"
      :key="block?.bands[0]?.index ?? featureGridKey"
    >
      <DuxtLandingTabs
        v-if="block?.heading"
        :heading="block.heading"
        :bands="block.bands"
      >
        <template v-if="$slots.operation" #operation="operation">
          <slot name="operation" v-bind="operation" />
        </template>
      </DuxtLandingTabs>
      <DuxtLandingShowcase v-else-if="block" v-bind="block.bands[0]!">
        <template v-if="$slots.operation" #operation="operation">
          <slot name="operation" v-bind="operation" />
        </template>
      </DuxtLandingShowcase>
      <DuxtLandingSection
        v-else-if="landing?.features?.length"
        aria-labelledby="duxt-features"
      >
        <slot
          name="features"
          :features="landing.features"
          :title="
            landing.featuresTitle || $t('duxt.defaults.landing.featuresTitle')
          "
          heading-id="duxt-features"
        >
          <h2
            id="duxt-features"
            :class="
              landing.featuresTitle
                ? 'mb-10 text-center text-2xl font-semibold tracking-tight text-balance'
                : 'sr-only'
            "
          >
            {{
              landing.featuresTitle || $t('duxt.defaults.landing.featuresTitle')
            }}
          </h2>
          <DuxtLandingFeatures :features="landing.features" />
        </slot>
      </DuxtLandingSection>
    </template>

    <DuxtLandingHighlights
      heading-id="duxt-highlights"
      :title="landing?.highlightsTitle"
      :items="landing?.highlights"
      :groups="landing?.highlightGroups"
    />
    <DuxtLandingClosing
      v-if="landing?.closing"
      heading-id="duxt-closing"
      v-bind="landing.closing"
      :command="landing.command"
      :fallback-to="firstSection"
    />
  </DuxtLandingShell>
</template>
