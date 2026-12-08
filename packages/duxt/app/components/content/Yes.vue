<template>
  <!-- MDC: `:yes`, or `:yes[an explanation]`, in a `::comparison` cell. -->
  <DuxtComparisonAnswer answer="yes">
    <template v-if="$slots.default" #default><slot /></template>
  </DuxtComparisonAnswer>
</template>
