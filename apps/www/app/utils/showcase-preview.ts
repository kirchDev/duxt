const previews = import.meta.glob<string>(
  '../../showcase/sites/**/preview.webp',
  {
    eager: true,
    import: 'default',
    query: '?url'
  }
);

export function showcasePreview(path: string) {
  return previews[`../../showcase/sites/${path}`];
}
