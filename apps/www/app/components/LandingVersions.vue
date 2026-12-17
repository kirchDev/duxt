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

const routes = `/guides/deploying
/api/guides/retries
/api/main/guides/retries
/api/v1.4.0/guides/retries`;
</script>

<template>
  <CodeGroup class="my-0! min-w-0">
    <DuxtCodeBlock
      :code="sources"
      filename="app/app.config.ts"
      language="typescript"
    />
    <DuxtCodeBlock :code="routes" filename="routes" language="text" />
  </CodeGroup>
</template>
