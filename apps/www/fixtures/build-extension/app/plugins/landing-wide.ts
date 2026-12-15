/**
 * `?fixture-landing=wide` turns on `duxt.landing.wide` for one request (#222),
 * and supplies a feature grid for the checks that exercise the layer's
 * existing landing options.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute();
  if (route.query['fixture-landing'] !== 'wide') return;
  const duxt = useAppConfig().duxt as DuxtConfig;
  duxt.landing = {
    ...duxt.landing,
    wide: true,
    featuresTitle: 'Fixture features',
    features: [{ title: 'Fixture feature' }]
  };
});
