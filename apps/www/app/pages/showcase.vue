<template>
  <GalleryDirectory>
    <template #submission-media="{ previews, placement }">
      <ShowcaseScene
        :previews="previews"
        :class="
          placement === 'dialog'
            ? 'max-w-xs'
            : 'shrink-0 overflow-hidden @lg:w-[42%] @lg:max-w-80 @lg:overflow-visible'
        "
      />
    </template>
  </GalleryDirectory>
</template>
