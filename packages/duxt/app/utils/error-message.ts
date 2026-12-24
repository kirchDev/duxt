/**
 * The message key for an error nobody wrote a message for: the layer's own 404,
 * and the two phrases Nuxt and Nitro fill in. `undefined` for any other message,
 * which is a site's own and is shown as written.
 */
export function standingErrorMessage(error: {
  statusCode?: number;
  statusMessage?: string;
}): string | undefined {
  const message = error.statusMessage?.trim();

  if (error.statusCode === 404) {
    // Nuxt's router adds the path to the phrase.
    if (!message || /^page not found(?:: \/\S*)?$/i.test(message))
      return 'duxt.error.notFound';
    return undefined;
  }

  return !message || /^(?:internal )?server error$/i.test(message)
    ? 'duxt.error.title'
    : undefined;
}
