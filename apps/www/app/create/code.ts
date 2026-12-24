import type {
  ThemeCode,
  ThemeModes,
  ThemeTokens
} from '@duxt/lib/theme-presets';

/** The page the preview frames, without a locale. */
export const CREATE_PAGE = '/customization/theme';

/** What one kind of token is coloured by each code preset. */
export type CreateColour = Record<ThemeCode, ThemeModes<string>>;

/** The framed page's code, prepared by `modules/create-code.ts`. */
export interface CreateCode {
  colours: CreateColour[];
  /** By `codeKey`: how many characters each colour covers in turn. */
  blocks: Record<string, [length: number, colour: number][]>;
}

/** Names a block. The same text can be code in more than one language. */
export const codeKey = (language: string, code: string) =>
  `${language}\n${code.trimEnd()}`;

const token = (index: number) => `create-code-${index}`;

/** The variables that colour the prepared code with one preset. */
export function codeTokens(
  { colours }: CreateCode,
  preset: ThemeCode
): ThemeModes<ThemeTokens> {
  const mode = (name: 'light' | 'dark') =>
    Object.fromEntries(
      colours.map((colour, index) => [token(index), colour[preset][name]])
    );
  return { light: mode('light'), dark: mode('dark') };
}

/** The parts of a block that starts at `start`, cut where its colour changes. */
export function cutRuns(
  runs: CreateCode['blocks'][string],
  start: number,
  length: number
): [length: number, colour: number][] {
  const parts: [number, number][] = [];
  let at = 0;
  for (const [size, colour] of runs) {
    const from = Math.max(at, start);
    const to = Math.min(at + size, start + length);
    if (to > from) parts.push([to - from, colour]);
    at += size;
  }
  return parts;
}

/**
 * Lets the prepared variables colour one block. Content's own token classes
 * stay, but they hold one pair of themes and split the text only where that
 * pair changes, so a token can need more than one span.
 */
export function adoptCode(block: Element, { blocks }: CreateCode): boolean {
  // A command of a package manager names no language.
  const [, language = 'bash'] =
    /(?:^|\s)language-(\S+)/.exec(block.parentElement?.className ?? '') ?? [];
  const key = codeKey(language, block.textContent ?? '');
  const runs = Object.hasOwn(blocks, key) ? blocks[key] : undefined;
  if (!runs) return false;

  const document = block.ownerDocument;
  const walker = document.createTreeWalker(block, 4 /* SHOW_TEXT */);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  let start = 0;
  for (const node of nodes) {
    const size = node.length;
    let rest = node;
    for (const [length, colour] of cutRuns(runs, start, size)) {
      const part = rest;
      if (length < part.length) rest = part.splitText(length);
      const span = document.createElement('span');
      part.replaceWith(span);
      span.append(part);
      for (const name of ['default', 'light', 'dark'])
        span.style.setProperty(`--shiki-${name}`, `var(--${token(colour)})`);
    }
    start += size;
  }
  return true;
}
