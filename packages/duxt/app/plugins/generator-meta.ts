import meta from '#build/duxt-generator-meta';

const defaults = Object.entries(meta).map(([name, content]) => {
  const key = `duxt-default-${name}`;
  // Unhead uses data-hid to adopt keyed tags from SSR and omits it on meta tags.
  return { key, name, content, 'data-hid': key };
});

export default defineNuxtPlugin(() => {
  if (!defaults.length) return;
  const head = injectHead();
  // Resolve by name so a consumer's keyed meta tag can also replace a default.
  head.hooks?.hook('tags:resolve', (context) => {
    for (const { key, name } of defaults) {
      const override = context.tags.find(
        (tag) =>
          tag.tag === 'meta' &&
          String(tag.props.name).toLowerCase() === name &&
          tag.key !== key
      );
      if (!override) continue;
      if (override.key) override.props['data-hid'] ??= override.key;
      context.tags = context.tags.filter((tag) => tag.key !== key);
    }
  });
  useHead({ meta: defaults }, { head });
});
