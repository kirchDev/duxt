<script setup lang="ts">
defineProps<{ wide?: boolean; padBottom?: boolean }>();

const inContent = inject(DUXT_LANDING_IN_CONTENT, false);
</script>

<template>
  <div
    :data-duxt-landing="wide ? 'wide' : 'contained'"
    class="grid grid-cols-1 gap-(--duxt-landing-gap) [--duxt-landing-gap:clamp(5rem,10vw,8rem)]"
    :class="{
      'pb-(--duxt-landing-gap) has-[[data-duxt-landing-closing]]:pb-0':
        padBottom
    }"
  >
    <!-- A default version served at `/` starts on a landing. -->
    <DuxtVersionNotice
      v-if="!inContent"
      class="mx-auto mt-8 mb-[calc(1.5rem-var(--duxt-landing-gap))] w-[calc(100%-2rem)] max-w-5xl self-start"
    />
    <slot />
  </div>
</template>
