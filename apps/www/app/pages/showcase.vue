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
  <a href="https://duxt.app/contributing/missing-465" hidden>
    A page that does not exist, by its full address
  </a>
  <a href="//duxt.app/contributing/missing-465" hidden>
    The same page, without the scheme
  </a>
  <a href="https://duxt.app/contributing/checks#no-such-heading" hidden>
    A heading that does not exist, by its full address
  </a>
  <a href="/contributing/checks#commands#no-such-heading" hidden>
    A fragment that goes on after a heading
  </a>
  <a href="https://duxt.app/contributing/checks#commands" hidden>
    A heading that exists, by its full address
  </a>
  <a href="//duxt.app/contributing/checks" hidden>
    A page that exists, without the scheme
  </a>
</template>
