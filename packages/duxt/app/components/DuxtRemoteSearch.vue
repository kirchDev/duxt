<script setup lang="ts">
import { docsSearchPath } from '@duxt/utils/deployment-links';

const docsLink = useDuxtDocsLink();
const target = computed(() => docsLink(`${docsSearchPath}?search=1`));
const { hint, on } = useDuxtShortcuts();
const searchHint = computed(() => hint('search'));

on('search', () => {
  if (target.value) window.location.assign(target.value);
});
</script>

<template>
  <UiButton
    as-child
    variant="outline"
    size="sm"
    class="w-full justify-start gap-2 text-muted-foreground"
  >
    <NuxtLink :to="target">
      <Icon name="lucide:search" class="size-4" />
      <span class="text-sm">{{ $t('duxt.search.label') }}</span>
      <kbd
        v-if="searchHint"
        class="ltr:ml-auto rtl:mr-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline-block"
      >
        {{ searchHint }}
      </kbd>
    </NuxtLink>
  </UiButton>
</template>
