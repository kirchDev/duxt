export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('duxt:health:checks', (register) => {
    register('edition-fixture', (event) => {
      if (getHeader(event, 'x-fixture-health') === 'fail') {
        return { status: 'fail', reason: 'fixture private diagnostic' };
      }
      return { status: 'pass' };
    });
  });
});
