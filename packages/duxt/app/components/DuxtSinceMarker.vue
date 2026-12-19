<script setup lang="ts">
const props = defineProps<{ version: string }>();
const shows = useDuxtSince();
const { t } = useI18n();
const label = computed(() => t('duxt.page.since', { version: props.version }));
</script>

<template>
  <UiBadge
    v-if="shows(props.version)"
    as="span"
    data-duxt-since
    role="img"
    :aria-label="label"
    :title="label"
    class="gap-px overflow-visible rounded-md px-0.5 py-0 text-[11px] leading-4 [&>svg]:size-2.5"
  >
    <Icon name="lucide:rocket" class="size-2.5 shrink-0" aria-hidden="true" />
    {{ t('duxt.page.new') }}
  </UiBadge>
</template>
