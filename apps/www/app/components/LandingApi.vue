<script setup lang="ts">
import { DuxtOpenApiClient } from '#components';
import echo from '#build/duxt-landing-echo';

defineProps<{
  showcase: DuxtResolved<DuxtShowcase>;
  reversed: boolean;
  splitTabs?: number;
  headingId: string;
}>();

const requestUrl = useRequestURL({
  xForwardedHost: true,
  xForwardedProto: true
});
// Nitro's prerender request uses localhost. Published assets use the site URL.
const prerenderOrigin = import.meta.prerender
  ? useRuntimeConfig().public.i18n.baseUrl
  : undefined;
const origin =
  typeof prerenderOrigin === 'string' && prerenderOrigin
    ? prerenderOrigin
    : requestUrl.origin;
const servers = [{ url: new URL('/api/landing', origin).href }];
</script>

<template>
  <DuxtOpenApiClient
    :operation="echo.operation"
    :security="echo.operation.security"
    :security-schemes="echo.securitySchemes"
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
