import type { GalleryConfig } from './gallery';

declare module 'nuxt/schema' {
  interface AppConfigInput {
    gallery?: GalleryConfig;
  }
  interface AppConfig {
    gallery: GalleryConfig;
  }
}
