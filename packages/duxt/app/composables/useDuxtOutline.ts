import type { DuxtTocLink } from '@duxt/utils/page-controls';

/**
 * The page's outline, handed from the page to the header.
 *
 * Below `xl` the contents column is gone, and the outline opens from the
 * header as a sidebar on the end side — the mirror of the menu on the start
 * side. The header renders in every layout and knows no page, so the page
 * publishes its headings here and the header reads them.
 */
export function useDuxtOutline() {
  const links = useState<DuxtTocLink[]>('duxt-outline', () => []);
  const open = useState('duxt-outline-open', () => false);
  return { links, open };
}
