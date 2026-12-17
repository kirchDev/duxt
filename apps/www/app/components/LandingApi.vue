<script setup lang="ts">
import { DuxtOpenApiClient } from '#components';
import echo from '#build/duxt-landing-echo';

const origin = useRequestURL().origin;
const server = ref('/api/landing');
onMounted(() => {
  server.value = new URL(server.value, origin).href;
});
</script>

<template>
  <DuxtOpenApiClient
    :operation="echo.operation"
    :security="echo.operation.security"
    :security-schemes="echo.securitySchemes"
    :servers="[{ url: server }]"
    layout="columns"
  />
</template>
