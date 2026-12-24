/** Errors with a message of the site's own, which no language replaces. */
export default defineNuxtRouteMiddleware((to) => {
  if (to.path.endsWith('/retired'))
    return abortNavigation(
      createError({ statusCode: 404, statusMessage: 'Retired by the site' })
    );
});
