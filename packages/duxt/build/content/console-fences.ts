import type { Nodes } from 'mdast';
import { consoleSession } from '../../app/lib/console-session';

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
  type: string;
  tagName?: string;
  properties?: {
    code?: string;
    language?: string;
    class?: string;
    emptyLinePlaceholder?: boolean;
  };
  children?: Element[];
  value?: string;
}

function prepareConsole(node: Element, highlight: boolean) {
  if (node.tagName !== 'pre' || node.properties?.language !== 'console') {
    node.children?.forEach((child) => prepareConsole(child, highlight));
    return;
  }
  const code = node.children?.[0];
  const text = code?.children?.[0];
  if (
    code?.tagName !== 'code' ||
    code.children?.length !== 1 ||
    text?.type !== 'text' ||
    !text.value
  )
    return;

  // Keep the clipboard source verbatim. Shiki only splits lines at LF.
  if (text.value.includes('\t')) node.properties.code = text.value;
  text.value = text.value.replace(/\r\n?/g, '\n');
  if (highlight) return;

  // Without Shiki the code is a single text node. Give it the same lines as
  // highlighted code, accounting for the newline MDC appends to every fence.
  const session = consoleSession(text.value);
  if (!session) return;
  code.children = session.lines.slice(0, -1).map((line, index) => ({
    type: 'element',
    tagName: 'span',
    properties: {
      class: session.output.has(index) ? 'line duxt-console-output' : 'line',
      ...(line === '' && { emptyLinePlaceholder: true })
    },
    children: [{ type: 'text', value: line + '\n' }]
  }));
}

interface Processor {
  use: (plugin: unknown) => unknown;
}

const remark = () => keepTabs;
remark.textOnly = true;

export const consoleFences = (highlight: boolean, tabs: boolean) => ({
  unified: {
    remark: (processor: Processor) =>
      tabs ? processor.use(remark) : processor,
    // Prepare Shiki's input before it runs. Without it, wrap lines after
    // rehype-raw so the blank-line markers reach MDC intact.
    [highlight ? 'rehype' : 'post']: (processor: Processor) =>
      processor.use(() => (tree: Element) => prepareConsole(tree, highlight))
  }
});
