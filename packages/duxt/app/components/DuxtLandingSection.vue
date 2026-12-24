<script setup lang="ts">
const props = defineProps<{
  title?: string;
  headingId?: string;
  hideHeading?: boolean;
}>();
const generatedId = useId();
const id = computed(() => props.headingId ?? generatedId);
</script>

<template>
  <section
    class="mx-auto w-full max-w-(--duxt-container-width) px-4 lg:px-8"
    :aria-labelledby="title || $slots.heading ? id : undefined"
  >
    <slot name="heading" :id="id">
      <h2
        v-if="title"
        :id="id"
        :class="
          hideHeading
            ? 'sr-only'
            : 'mb-10 text-center text-2xl font-semibold tracking-tight text-balance'
        "
      >
        <DuxtBidi :text="title" />
      </h2>
    </slot>
    <slot />
  </section>
</template>
