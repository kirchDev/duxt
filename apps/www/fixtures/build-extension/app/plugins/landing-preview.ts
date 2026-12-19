export default defineNuxtPlugin(() => {
  if (!useRequestURL().searchParams.has('fixture-preview-consent')) return;
  const duxt = useAppConfig().duxt as DuxtConfig;
  duxt.landing = {
    ...duxt.landing,
    showcase: [
      {
        title: 'Consent preview fixture',
        demo: {
          type: 'frame',
          to: '/getting-started/installation?fixture-posthog=consent'
        }
      }
    ]
  };
});
