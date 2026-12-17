<script setup lang="ts">
import DuxtLandingPage from '@duxt/pages/index.vue';
</script>

<template>
  <DuxtLandingPage>
    <template #features="{ features, title, headingId }">
      <LandingFeatures
        :features="features"
        :title="title"
        :heading-id="headingId"
      />
    </template>
    <template #operation="{ showcase, reversed, headingId, splitTabs }">
      <LandingApi
        v-if="
          showcase.demo.type === 'operation' &&
          showcase.demo.to === '/demo/openapi/demo/echoconsignment'
        "
        :showcase="showcase"
        :reversed="reversed"
        :split-tabs="splitTabs"
        :heading-id="headingId"
      />
      <DuxtOperationDemo
        v-else
        :showcase="showcase"
        :reversed="reversed"
        :split-tabs="splitTabs"
        :heading-id="headingId"
      />
    </template>
  </DuxtLandingPage>
</template>
