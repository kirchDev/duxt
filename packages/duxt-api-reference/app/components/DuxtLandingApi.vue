<script setup lang="ts">
import type {
  DuxtOpenApiOperation,
  DuxtOpenApiSecurityScheme,
  DuxtOpenApiServer
} from '../../build/openapi/openapi-model';

defineProps<{
  showcase: DuxtResolved<DuxtShowcase>;
  reversed: boolean;
  splitTabs?: number;
  headingId: string;
  operation: DuxtOpenApiOperation;
  securitySchemes?: DuxtOpenApiSecurityScheme[];
  servers?: DuxtOpenApiServer[];
}>();
</script>

<template>
  <DuxtOpenApiClient
    :operation="operation"
    :security="operation.security"
    :security-schemes="securitySchemes"
    :servers="servers"
    :reverse="reversed"
    :split-tabs="splitTabs"
    layout="split"
  >
    <template #beside-form>
      <DuxtLandingProse :prose="showcase" :heading-id="headingId" />
    </template>
    <template #beside-samples>
      <DuxtLandingProse
        v-if="showcase.demo.type === 'operation' && showcase.demo.samples"
        :prose="showcase.demo.samples"
        :level="3"
      />
    </template>
  </DuxtOpenApiClient>
</template>
