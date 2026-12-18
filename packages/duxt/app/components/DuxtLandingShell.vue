<script setup lang="ts">
defineProps<{ wide?: boolean; padBottom?: boolean }>();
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
    <slot />
  </div>
</template>
