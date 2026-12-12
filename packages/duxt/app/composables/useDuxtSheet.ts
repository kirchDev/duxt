/**
 * The mobile sheet's open state, shared so a control outside the header can
 * open it. On a page with a scope the sheet opens on it — the section's level
 * with its version and tree — with the site's top level one step back; the
 * burger and `openScope()` therefore land in the same place, and `atScope` is
 * kept for callers that set it.
 *
 * `useState`, so the header and any other control read one value; both start
 * closed on the server, so nothing about it reaches the rendered HTML.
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
