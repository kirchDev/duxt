<template>
  <!-- MDC: `:partly`, or `:partly[an explanation]`, in a `::comparison` cell. -->
  <DuxtComparisonAnswer answer="partly">
    <template v-if="$slots.default" #default><slot /></template>
  </DuxtComparisonAnswer>
</template>
