<script setup lang="ts">
import type {
  DuxtOpenApiOperation,
  DuxtOpenApiSecurity,
  DuxtOpenApiSecurityScheme,
  DuxtOpenApiServer
} from '../../build/openapi/openapi-model';

/**
 * The try-it client below `xl`, for OpenAPI and Bruno pages alike (#197).
 *
 * Inline, the client stood after the whole description and competed with it
 * for a narrow screen. Below `xl` a fixed "Try it" bar stays at the bottom
 * instead, and opens the client as a bottom drawer.
 *
 * THE DRAWER'S CLIENT EXISTS ONLY WHILE IT IS OPEN. Closing unmounts it, and
 * `useDuxtRequest` aborts on dispose — the same rule a navigation follows, so
 * a closed drawer never leaves a request running. Nothing typed outlives it
 * either: no credential is kept anywhere, a drawer included.
 */
const props = defineProps<{
  operation: DuxtOpenApiOperation;
  servers?: DuxtOpenApiServer[];
  security?: DuxtOpenApiSecurity;
  securitySchemes?: DuxtOpenApiSecurityScheme[];
  /** The inline client's anchor: a link to it opens the drawer here. */
  anchor?: string;
}>();

const open = ref(false);
const route = useRoute();

// A `#…-try-it` link points at the control the page is about. Below `xl` the
// inline column it names is hidden, so the drawer answers it instead.
function follow(hash: string) {
  if (
    props.anchor &&
    hash === `#${props.anchor}` &&
    window.matchMedia('(width < 80rem)').matches
  )
    open.value = true;
}

onMounted(() => follow(window.location.hash));
watch(
  () => route.hash,
  (hash) => follow(hash)
);
</script>

<template>
  <div
    data-duxt-try-it-bar
    class="not-typeset fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 py-3 backdrop-blur-md xl:hidden"
  >
    <UiSheet v-model:open="open">
      <UiSheetTrigger as-child>
        <UiButton class="w-full">
          <Icon name="lucide:send" class="size-4" />
          {{ $t('duxt.openapi.client.tryIt') }}
        </UiButton>
      </UiSheetTrigger>

      <UiSheetContent
        side="bottom"
        data-duxt-try-it-drawer
        class="flex h-[85dvh] flex-col gap-0 p-0"
      >
        <UiSheetHeader class="border-b pe-14">
          <UiSheetTitle>{{ $t('duxt.openapi.client.title') }}</UiSheetTitle>
          <UiSheetDescription class="font-mono text-xs break-all">
            {{ operation.method.toUpperCase() }} {{ operation.path }}
          </UiSheetDescription>
        </UiSheetHeader>

        <DuxtOpenApiClient
          layout="drawer"
          :operation="operation"
          :servers="servers"
          :security="security"
          :security-schemes="securitySchemes"
        />
      </UiSheetContent>
    </UiSheet>
  </div>
</template>

<style>
/* The bar is fixed over the page's last lines: the page gives them back. */
@media (width < 80rem) {
  body:has([data-duxt-try-it-bar]) {
    padding-block-end: 4.5rem;
  }
}
</style>
