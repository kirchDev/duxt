<script setup lang="ts">
useSeoMeta({
  title: 'Harbour Docs',
  description: 'Guides and examples for the harbour crew.',
  ogType: 'website'
});
</script>

<template>
  <DuxtLandingShell pad-bottom>
    <DuxtLandingHero
      headline="Harbour Docs"
      description="Guides and examples for the harbour crew."
      :actions="[{ label: 'Read the guide', to: '/guide' }]"
      command="pnpm add @acme/harbour"
      :stats="[{ value: '2', label: 'public guides' }]"
    />
    <DuxtLandingSection title="On board">
      <DuxtLandingFeatures
        :features="[
          {
            title: 'Arrivals',
            description: 'Plan your first visit.',
            to: '/guide'
          }
        ]"
      />
    </DuxtLandingSection>
    <DuxtLandingHighlights
      title="Ready to sail"
      :items="[
        {
          title: 'Offline handbook',
          description: 'Keep a copy with your charts.'
        }
      ]"
    />
  </DuxtLandingShell>
</template>
