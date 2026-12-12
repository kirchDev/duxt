import { Comment, Fragment, Text } from 'vue';
import type { InjectionKey, VNode } from 'vue';

/** Set by `::comparison`: an image inside it is a logo, not a figure. */
export const duxtLogoImagesKey: InjectionKey<boolean> =
  Symbol('duxt-logo-images');

export interface DuxtComparisonCell {
  nodes: VNode[];
  /** The words in the cell, or a lone logo's alternative text. */
  text: string;
  /** Only `--:` is kept: a product's column is centred otherwise. */
  align?: 'end';
}

export interface DuxtComparisonTable {
  head: DuxtComparisonCell[];
  rows: DuxtComparisonCell[][];
}

function children(node: VNode): VNode[] {
  const value = node.children as
    | VNode[]
    | string
    | { default?: () => VNode[] }
    | null;
  if (Array.isArray(value)) return value;
  return value && typeof value === 'object' ? (value.default?.() ?? []) : [];
}

/** MDC notes the tag on the component it renders for it, like `ProseTr`. */
const isTag = (node: VNode, tag: string) =>
  node.type === tag || (node.type as { tag?: unknown } | null)?.tag === tag;

/** An empty slot or a bare citation can be rendered next to the mark. */
export function hasComparisonNote(nodes: VNode[] = []): boolean {
  return nodes.some((node) => {
    // The inline answer components forward their MDC slot through a fragment.
    if (node.type === Fragment) return hasComparisonNote(children(node));
    if (node.type === Text) return Boolean(String(node.children).trim());
    return node.type !== Comment && !isTag(node, 'a');
  });
}

const words = (node: VNode): string =>
  node.type === Text || typeof node.children === 'string'
    ? String(node.children ?? '')
    : children(node).map(words).join('');

const alternatives = (node: VNode): string =>
  String(node.props?.alt ?? '') + children(node).map(alternatives).join('');

function cell(node: VNode): DuxtComparisonCell {
  const nodes = children(node);
  return {
    nodes,
    text: words(node).trim() || nodes.map(alternatives).join('').trim(),
    align: node.props?.align === 'right' ? 'end' : undefined
  };
}

/** The cells of a Markdown table as MDC hands it to a slot. */
export function duxtComparisonTable(
  node: VNode
): DuxtComparisonTable | undefined {
  if (!isTag(node, 'table')) return undefined;

  const rows = (section: string) =>
    children(node)
      .filter((child) => isTag(child, section))
      .flatMap(children)
      .filter((child) => isTag(child, 'tr'))
      .map((row) =>
        children(row)
          .filter((child) => isTag(child, 'th') || isTag(child, 'td'))
          .map(cell)
      );

  const [head] = rows('thead');
  return head && { head, rows: rows('tbody') };
}

export interface DuxtComparisonSection {
  title?: DuxtComparisonCell;
  rows: DuxtComparisonCell[][];
}

const blank = ({ nodes }: DuxtComparisonCell) =>
  nodes.every((node) => node.type === Text && !String(node.children).trim());

/**
 * The rows under the section they belong to. A row that names a feature and
 * says nothing about any product is the title of the rows below it.
 */
export function duxtComparisonSections(
  rows: DuxtComparisonCell[][]
): DuxtComparisonSection[] {
  const sections: DuxtComparisonSection[] = [];
  for (const row of rows) {
    const [title, ...products] = row;
    if (title?.text && products.length && products.every(blank))
      sections.push({ title, rows: [] });
    else if (sections.length) sections.at(-1)!.rows.push(row);
    else sections.push({ rows: [row] });
  }
  return sections;
}

export interface DuxtComparisonHeading {
  id?: string;
  level: number;
  nodes: VNode[];
  text: string;
}

/**
 * A heading written inside `::comparison`, between its tables: it names the
 * section that the table after it holds. Its id is the anchor the outline links.
 */
export function duxtComparisonHeading(
  node: VNode
): DuxtComparisonHeading | undefined {
  for (const level of [2, 3, 4]) {
    if (!isTag(node, `h${level}`)) continue;
    const id = node.props?.id;
    return {
      id: typeof id === 'string' && id ? id : undefined,
      level,
      nodes: children(node),
      text: words(node).trim()
    };
  }
  return undefined;
}

/** Two header rows naming the same products in the same order. */
export const duxtComparisonSameHead = (
  a: readonly Pick<DuxtComparisonCell, 'text'>[],
  b: readonly Pick<DuxtComparisonCell, 'text'>[]
): boolean =>
  a.length === b.length &&
  a.every((cell, index) => index === 0 || cell.text === b[index]!.text);

/** The highlighted product's column, or -1. The feature names are not one. */
export function duxtComparisonHighlight(
  head: readonly Pick<DuxtComparisonCell, 'text'>[],
  highlight: string | undefined
): number {
  const wanted = highlight?.trim().toLowerCase();
  if (!wanted) return -1;
  return head.findIndex(
    ({ text }, index) => index > 0 && text.toLowerCase() === wanted
  );
}
