/** Maps the legacy landing configuration into component inputs. */
export function useDuxtConfiguredLanding() {
  const duxt = useDuxtConfig();
  const { t } = useI18n();

  /**
   * Where a hero button goes when the config did not say — the same fallback
   * `index.vue` and `DuxtHeader` use, because the layer cannot know what a
   * consumer called its first page.
   */
  const firstSection = computed(
    () => menuAnchor(duxt.sections?.[0] ?? {}) ?? '/'
  );

  const landing = computed(() => duxt.landing);

  if (import.meta.dev && (landing.value?.actions?.length ?? 0) > 2)
    console.warn('[duxt] Use at most two actions in duxt.landing.actions.');

  /**
   * The badge, in either of its two shapes. A string is the label and nothing
   * else; an object may carry an icon, a colour and a link.
   */
  const badge = computed(() => {
    const value = landing.value?.badge as
      | string
      | DuxtResolved<DuxtBadge>
      | undefined;

    if (!value) return undefined;

    const resolved = typeof value === 'string' ? { label: value } : value;

    // `{version}` in the label reads the site's own `version`. A release badge
    // wants the number, and a number typed out here is a second copy of what
    // `version` already holds — wrong from the next release onwards.
    return {
      ...resolved,
      label: String(resolved.label ?? '').replace(
        '{version}',
        String(duxt.version ?? '')
      )
    };
  });

  /**
   * The tabs of the big window.
   *
   * `demo` is the tabbed form and wins where it is set; `preview` is the same
   * idea with one page, and is what a site that has already configured
   * `index.vue` still has. Neither: the first section, framed — the window is the
   * one band worth drawing on a claim as thin as "there is a site behind this".
   */
  const demoTabs = computed<readonly DuxtResolved<DuxtDemoTab>[]>(() => {
    const tabs = landing.value?.demo?.tabs;
    if (tabs?.length) return tabs;

    const preview = landing.value?.preview;
    // A preview pointed at the root would frame this very page, which nests the
    // landing page inside itself.
    const to =
      preview?.to && preview.to !== '/' ? preview.to : firstSection.value;

    return [{ label: t('duxt.defaults.landing.preview'), to }];
  });

  const demoHeight = computed(
    () => landing.value?.demo?.height ?? landing.value?.preview?.height
  );

  /**
   * The screenshot half of `preview`, which only the single-page form has.
   *
   * A poster is a picture of ONE page, so a tab bar cannot carry one: it would be
   * right for the first tab and a lie for the other three. A site that configured
   * `demo` has said it wants the live thing anyway.
   */
  const poster = computed(() =>
    landing.value?.demo?.tabs?.length ? undefined : landing.value?.preview
  );

  const featureGridKey = Symbol('features');

  const blocks = computed(() =>
    duxtShowcaseBlocks(landing.value?.showcase ?? [])
  );

  return {
    duxt,
    landing,
    firstSection,
    badge,
    demoTabs,
    demoHeight,
    poster,
    featureGridKey,
    blocks
  };
}
