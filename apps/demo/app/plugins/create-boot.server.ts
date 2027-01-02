import boot from '#build/create-boot';
import { demoViews, viewPaths } from '../../../www/app/create/views';

export default defineNuxtPlugin(() => {
  const { locales } = useRuntimeConfig().public.i18n as {
    locales?: Parameters<typeof localeCodesOf>[0];
  };
  const path = stripLocalePrefix(useRoute().path, localeCodesOf(locales));
  if (!demoViews.some((name) => viewPaths[name] === path)) return;
  useHead({
    script: [{ key: 'create-boot', tagPosition: 'bodyOpen', innerHTML: boot }]
  });
});
