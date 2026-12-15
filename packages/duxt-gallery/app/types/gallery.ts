import type { GalleryMessages } from '../utils/gallery-messages.ts';
import type { GalleryEntryFields } from '../../build/entries.ts';

export type GalleryLabel = string | Record<string, string>;

export interface GalleryCategory {
  id: string;
  label: GalleryLabel;
  icon: string;
}

export interface GalleryKind extends GalleryCategory {
  requiresWebsite?: boolean;
}

export interface GalleryConfig {
  directory?: string;
  entryFile?: string;
  route?: string;
  kinds?: GalleryKind[];
  categories?: GalleryCategory[];
  facets?: Partial<
    Record<'kind' | 'category' | 'official' | 'packages', boolean>
  >;
  packageLabelPrefix?: string;
  messages?: Record<string, Partial<GalleryMessages>>;
  submission?: { url: string };
}

export interface GalleryEntry extends GalleryEntryFields {
  id: string;
  preview: string;
}
