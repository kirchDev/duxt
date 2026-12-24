<script setup lang="ts">
/** The controls of the theme's components that no page of the layer draws. */
const dialog = ref(false);
const command = ref(false);
</script>

<template>
  <div data-owned-controls>
    <UiBreadcrumb>
      <UiBreadcrumbList><UiBreadcrumbEllipsis /></UiBreadcrumbList>
    </UiBreadcrumb>
    <UiSidebarProvider class="min-h-0">
      <UiSidebarTrigger />
      <UiSidebarRail />
    </UiSidebarProvider>

    <UiButton data-open="dialog" @click="dialog = true">Dialog</UiButton>
    <UiDialog v-model:open="dialog">
      <UiDialogScrollContent>
        <UiDialogTitle>Fixture</UiDialogTitle>
        <UiDialogDescription>Fixture</UiDialogDescription>
        <UiDialogFooter show-close-button />
      </UiDialogScrollContent>
    </UiDialog>

    <UiButton data-open="command" @click="command = true">Command</UiButton>
    <UiCommandDialog v-model:open="command">
      <UiCommandInput />
    </UiCommandDialog>
  </div>
</template>
