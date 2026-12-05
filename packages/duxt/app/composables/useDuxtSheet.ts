/**
 * The mobile sheet's open state, shared so a control outside the header can
 * open it (#197): the context bar under the header opens it on the reader's
 * scope — the section's level with its version and tree — rather than on the
 * site's top level the burger opens.
 *
 * `useState`, so the header and the bar read one value; both start closed on
 * the server, so nothing about it reaches the rendered HTML.
 */
export function useDuxtSheet() {
  const open = useState('duxt-sheet-open', () => false);
  const atScope = useState('duxt-sheet-scope', () => false);

  function openScope() {
    atScope.value = true;
    open.value = true;
  }

  return { open, atScope, openScope };
}
