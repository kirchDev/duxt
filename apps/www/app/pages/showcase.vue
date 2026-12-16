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
  <a href="/contributing/no-such-page" hidden>A page that does not exist</a>
  <a href="/contributing/checks#no-such-heading" hidden>
    A heading that does not exist
  </a>
</template>
