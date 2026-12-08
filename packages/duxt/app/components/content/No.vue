<template>
  <!-- MDC: `:no`, or `:no[an explanation]`, in a `::comparison` cell. -->
  <DuxtComparisonAnswer answer="no">
    <template v-if="$slots.default" #default><slot /></template>
  </DuxtComparisonAnswer>
</template>
