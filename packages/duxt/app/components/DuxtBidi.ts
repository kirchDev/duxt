import { h } from 'vue';
import type { PropType } from 'vue';
import { asText } from '../utils/duxt-text';

/**
 * A title or a description, read in its own direction.
 *
 * For text a SITE delivers — a page title, a card, a menu entry — which may be
 * in another language than the interface around it. Draws the plain text where
 * the two run the same way, and a `<span dir>` where they do not, so the line
 * keeps the place the layout gives it and only its words turn round.
 *
 * Use it as the only text of its element: rendered beside other text, the plain
 * form would merge with it and hydration would find one node instead of two.
 */
export default defineComponent({
  name: 'DuxtBidi',
  props: {
    /** Resolved by now; the config type still allows a record of strings. */
    text: { type: [String, Object] as PropType<DuxtText>, default: '' }
  },
  setup(props) {
    const layout = useDuxtDirection();

    return () => {
      const text = asText(props.text) ?? '';
      const dir = foreignDirection(text, layout.value);
      return dir ? h('span', { dir }, text) : text;
    };
  }
});
