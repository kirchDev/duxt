export default defineNuxtPlugin(() => {
  if (useRequestURL().searchParams.get('fixture-landing') !== 'tabs') return;
  const duxt = useAppConfig().duxt as DuxtConfig;
  duxt.landing = {
    ...duxt.landing,
    showcase: [
      {
        afterFeatures: true,
        tabGroup: { title: 'API showcase tabs' },
        title: 'Reference fixture',
        demo: {
          type: 'code',
          files: [
            { name: 'openapi.yaml', language: 'yaml', code: 'openapi: 3.1.0' }
          ]
        }
      },
      {
        tabGroup: true,
        title: 'Client fixture',
        full: true,
        demo: {
          type: 'operation',
          to: '/demo/openapi/demo/echoconsignment',
          samples: { title: 'Samples fixture' }
        }
      },
      {
        tabGroup: true,
        title: 'Machine fixture',
        demo: { type: 'frame', to: '/llms.txt' }
      }
    ]
  };
});
