<script setup lang="ts">
const { t } = useI18n();
useSeoMeta({ title: () => t('duxt.search.label'), robots: 'noindex, follow' });
</script>

<template>
  <h1
    class="mx-auto max-w-(--duxt-container-width) px-4 py-8 text-2xl font-semibold lg:px-8"
  >
    {{ $t('duxt.search.label') }}
  </h1>
</template>
