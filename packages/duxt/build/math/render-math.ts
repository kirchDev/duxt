import { renderToString } from 'katex';
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import { mathSource } from '../../app/utils/math-source';

type Element = [string, Record<string, unknown>, ...Node[]];
type Node = Element | string;

function elements(nodes: DefaultTreeAdapterTypes.ChildNode[]): Node[] {
  return nodes.flatMap<Node>((node) => {
    if ('value' in node) return [node.value];
    if (!('tagName' in node)) return [];
    const props = Object.fromEntries(
      node.attrs.map(({ name, prefix, value }) => [
        prefix ? `${prefix}:${name}` : name,
        value
      ])
    );
    return [[node.tagName, props, ...elements(node.childNodes)]];
  });
}

/** Typeset after Content has taken the title, slug and outline from the source. */
export function renderMath<T>(body: T, page: string, stylesheet: string): T {
  const tree = body as { type?: string; value?: Node[] } | undefined;
  if (tree?.type !== 'minimark' || !Array.isArray(tree.value)) return body;
  let hasMath = false;

  function visit(nodes: Node[]) {
    for (const [index, node] of nodes.entries()) {
      if (typeof node === 'string') continue;
      const [tag, props, ...children] = node;
      const source = props[mathSource];
      if (typeof source !== 'string') {
        visit(children);
        node.splice(2, node.length - 2, ...children);
        continue;
      }

      const displayMode = tag === 'div';
      const latex = displayMode
        ? source.slice(source.indexOf('\n') + 1, source.lastIndexOf('\n'))
        : source.slice(1, -1);
      hasMath = true;
      try {
        const rendered = renderToString(latex, {
          displayMode,
          output: 'htmlAndMathml',
          strict: 'ignore',
          trust: false
        });
        nodes[index] = [
          tag,
          {
            [mathSource]: source,
            ...(displayMode
              ? { class: 'duxt-math-display', tabindex: '0' }
              : {})
          },
          ...elements(parseFragment(rendered).childNodes)
        ];
      } catch (error) {
        console.warn(`[duxt] Math in ${page}: ${String(error)}`);
        nodes[index] = [
          tag,
          { [mathSource]: source, class: 'duxt-math-error' },
          ['strong', {}, 'Invalid formula'],
          ' ',
          source
        ];
      }
    }
  }

  visit(tree.value);
  if (hasMath)
    tree.value.unshift(['link', { rel: 'stylesheet', href: stylesheet }]);
  return body;
}
