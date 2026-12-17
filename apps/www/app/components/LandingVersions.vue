<script setup lang="ts">
const sources = `sources: [
  { path: 'docs' },
  {
    repo: 'acme/api',
    path: 'docs',
    releases: { select: 'line' },
    refs: [{ branch: 'main', status: 'upcoming' }]
  }
]`;
</script>

<template>
  <div class="rounded-xl border bg-card p-4 sm:p-5">
    <DuxtVersion variant="block" />
    <DuxtCodeBlock
      :code="sources"
      filename="app/app.config.ts"
      language="typescript"
      class="mt-4 mb-0!"
    />
  </div>
</template>
