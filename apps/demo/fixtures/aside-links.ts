export default defineNuxtPlugin(() => {
  const { duxt } = useAppConfig();
  if (!duxt) return;
  duxt.aside = {
    links:
      useRoute().query['fixture-aside'] === 'empty'
        ? []
        : [
            {
              label: 'Star on GitHub',
              to: 'https://github.com/kirchDev/duxt',
              icon: 'lucide:star',
              external: true
            }
          ]
  };
});
