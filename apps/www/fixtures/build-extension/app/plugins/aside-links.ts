export default defineNuxtPlugin(() => {
  if (useRoute().query['fixture-aside'] !== 'empty') return;
  const aside = useAppConfig().duxt?.aside;
  if (aside) aside.links = [];
});
