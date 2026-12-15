<script setup lang="ts">
import UiSheet from '@duxt/components/ui/sheet/Sheet.vue';
import UiSheetContent from '@duxt/components/ui/sheet/SheetContent.vue';
import UiSheetDescription from '@duxt/components/ui/sheet/SheetDescription.vue';
import UiSheetHeader from '@duxt/components/ui/sheet/SheetHeader.vue';
import UiSheetTitle from '@duxt/components/ui/sheet/SheetTitle.vue';
import UiSheetTrigger from '@duxt/components/ui/sheet/SheetTrigger.vue';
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
 * THE DRAWER'S CLIENT EXISTS ONLY WHILE IT IS OPEN — `v-if` on the open
 * state, not the dialog's own unmount. The dialog keeps its content for the
 * 300 ms exit animation, so a request ran on past the close and a drawer
 * reopened inside that window got the same client back, typed credentials
 * included (review of #212). Unmounted at the close itself, `useDuxtRequest`
 * aborts on dispose, as a navigation does, and every open starts empty.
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

// Widened into the inline layout, the drawer closes. Its content is portalled
// to the body, so hiding the bar hides only the trigger: the modal stayed over
// the inline client with its request still running (review of #212). Closing
// unmounts the client, which aborts it.
let inline: MediaQueryList | undefined;
const crossed = (event: MediaQueryListEvent) => {
  if (event.matches) open.value = false;
};

onMounted(() => {
  inline = window.matchMedia('(width >= 80rem)');
  inline.addEventListener('change', crossed);
  follow(window.location.hash);
});
onBeforeUnmount(() => inline?.removeEventListener('change', crossed));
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
          v-if="open"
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
