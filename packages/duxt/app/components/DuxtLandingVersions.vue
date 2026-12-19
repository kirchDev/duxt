<script setup lang="ts">
defineProps<{
  files: readonly { name?: string; language?: string; code: string }[];
}>();
</script>

<template>
  <CodeGroup v-if="files.length > 1" class="my-0! min-w-0">
    <DuxtCodeBlock
      v-for="(file, index) in files"
      :key="index"
      :code="file.code"
      :filename="file.name"
      :language="file.language"
    />
  </CodeGroup>
  <DuxtCodeBlock
    v-else-if="files[0]"
    :code="files[0].code"
    :filename="files[0].name"
    :language="files[0].language"
    class="my-0! min-w-0"
  />
</template>
