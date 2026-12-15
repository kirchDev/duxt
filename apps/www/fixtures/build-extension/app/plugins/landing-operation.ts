export default defineNuxtPlugin(() => {
  if (useRoute().query['fixture-landing'] !== 'operation') return;
  const landing = useAppConfig().duxt?.landing;
  if (landing) {
    landing.showcase = [
      {
        title: 'Operation fixture',
        demo: {
          type: 'operation',
          to: '/fixture-reference/openapi/demo/echoconsignment',
          layout: 'columns'
        }
      }
    ];
  }
});
