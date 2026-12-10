export default defineNuxtPlugin(() => {
  if (useRoute().query['fixture-aside'] !== 'empty') return;
  useAppConfig().duxt.aside.links = [];
});
