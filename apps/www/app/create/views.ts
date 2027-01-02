/** The original Docs link used "app". Keep those links and old presets valid. */
export const siteViews = [
  'app',
  'home',
  'showcase',
  'releases',
  'components'
] as const;
export const demoViews = ['wiki', 'terraform', 'openapi', 'bruno'] as const;
export const views = [...siteViews, ...demoViews];
export type CreateView = (typeof views)[number];

export const viewPaths: Record<CreateView, string> = {
  app: '/customization/theme',
  home: '/',
  showcase: '/showcase',
  releases: '/releases',
  components: '/create-preview',
  wiki: '/wiki',
  terraform: '/terraform',
  openapi: '/openapi',
  bruno: '/bruno'
};

export function readView(value: unknown): CreateView | undefined {
  return value === 'docs' ? 'app' : views.find((name) => name === value);
}

export const isDemoView = (view: CreateView) =>
  demoViews.some((name) => name === view);

/** The demo cannot read the editor's DOM. Include its first theme on entry,
 * then update it in place. Local pages take their colours from the editor. */
export function frameSource(
  view: CreateView,
  target: string,
  preset: string,
  mode: string
) {
  if (!isDemoView(view)) return target;
  const url = new URL(target);
  url.searchParams.set('duxt-preview', preset);
  url.searchParams.set('mode', mode);
  return url.href;
}
