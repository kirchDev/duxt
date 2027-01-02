import type { Nodes } from 'mdast';

/**
 * MDC expands tabs in both the text sent to Shiki and the code prop sent to
 * the copy button. That turns a dollar followed by a tab into a prompt.
 * Carry the text of the fence through remark's code element and give both
 * readers that same text, including MDC's final newline.
 */
function keepTabs(node: Nodes) {
  if (
    node.type === 'code' &&
    node.lang?.split(/[[{|]/, 1)[0] === 'console' &&
    node.value.includes('\t')
  ) {
    Object.assign((node.data ??= {}), {
      hChildren: [{ type: 'text', value: node.value + '\n' }]
    });
  }
  if ('children' in node) node.children.forEach(keepTabs);
}

interface Element {
  tagName?: string;
  properties?: { code?: string; language?: string };
  children?: Element[];
  value?: string;
}

function copyTabs(node: Element) {
  if (node.tagName === 'pre' && node.properties?.language === 'console') {
    const text = node.children?.[0]?.children?.[0]?.value;
    if (text?.includes('\t')) node.properties.code = text;
  }
  node.children?.forEach(copyTabs);
}

interface Processor {
  use: (plugin: unknown) => unknown;
}

const remark = () => keepTabs;
remark.textOnly = true;

export const consoleTabs = {
  unified: {
    remark: (processor: Processor) => processor.use(remark),
    rehype: (processor: Processor) => processor.use(() => copyTabs)
  }
};
