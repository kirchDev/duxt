/**
 * Terminal output as styled text: the SGR codes (`\x1b[32m`) a command prints
 * for colour and weight. Every other escape sequence is dropped.
 */
export const TERMINAL_COLORS = [
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'gray'
] as const;

export type TerminalColor = (typeof TERMINAL_COLORS)[number];

export interface TerminalSpan {
  text: string;
  color?: TerminalColor;
  /** `foreground` is reversed text, and black or white as a background. */
  background?: TerminalColor | 'foreground';
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

type Style = Omit<TerminalSpan, 'text'> & { dim?: boolean; reverse?: boolean };

/** Codes 0 to 15. Black and white are the theme's own text colour. */
const BASIC: (TerminalColor | undefined)[] = [
  undefined,
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  undefined,
  'gray'
];
const basic = (index: number) => BASIC[index] ?? BASIC[index - 8];

/** Six hues, 60 degrees apart. */
const HUES = ['red', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const;

/**
 * The palette colour nearest to an exact one. An exact colour is chosen for one
 * background; the palette is readable on both.
 */
function nearest(r: number, g: number, b: number): TerminalColor | undefined {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range < 40) return max > 70 && max < 190 ? 'gray' : undefined;

  const hue =
    max === r
      ? (g - b) / range
      : max === g
        ? 2 + (b - r) / range
        : 4 + (r - g) / range;

  return HUES[(Math.round(hue) + 6) % 6];
}

function indexed(index: number): TerminalColor | undefined {
  if (index < 16) return basic(index);
  if (index >= 232) {
    const level = 8 + (index - 232) * 10;
    return nearest(level, level, level);
  }

  const level = (value: number) => (value ? 55 + value * 40 : 0);
  const cube = index - 16;
  return nearest(
    level(Math.floor(cube / 36)),
    level(Math.floor(cube / 6) % 6),
    level(cube % 6)
  );
}

function apply(style: Style, codes: number[]): Style {
  let next = { ...style };

  for (let at = 0; at < codes.length; at++) {
    const code = codes[at]!;
    if (code === 0) next = {};
    else if (code === 1) next.bold = true;
    else if (code === 2) next.dim = true;
    else if (code === 3) next.italic = true;
    else if (code === 4) next.underline = true;
    else if (code === 7) next.reverse = true;
    else if (code === 9) next.strike = true;
    else if (code === 22) next.bold = next.dim = undefined;
    else if (code === 23) next.italic = undefined;
    else if (code === 24) next.underline = undefined;
    else if (code === 27) next.reverse = undefined;
    else if (code === 29) next.strike = undefined;
    else if (code === 39) next.color = undefined;
    else if (code === 49) next.background = undefined;
    else if (code >= 30 && code <= 37) next.color = basic(code - 30);
    else if (code >= 90 && code <= 97) next.color = basic(code - 82);
    else if (code >= 40 && code <= 47)
      next.background = basic(code - 40) ?? 'foreground';
    else if (code >= 100 && code <= 107)
      next.background = basic(code - 92) ?? 'foreground';
    else if (code === 38 || code === 48) {
      const exact = codes[at + 1] === 2;
      const color = exact
        ? nearest(codes[at + 2] ?? 0, codes[at + 3] ?? 0, codes[at + 4] ?? 0)
        : indexed(codes[at + 2] ?? 0);
      at += exact ? 4 : 2;
      if (code === 38) next.color = color;
      else next.background = color ?? 'foreground';
    }
  }

  return next;
}

function span(text: string, style: Style): TerminalSpan {
  const { dim, reverse, color, background, ...rest } = style;
  const result: TerminalSpan = { text };
  for (const [key, value] of Object.entries({
    ...rest,
    color: color ?? (dim ? 'gray' : undefined),
    background: reverse ? (color ?? 'foreground') : background
  }))
    if (value) Object.assign(result, { [key]: value });

  return result;
}

/** The escape character as it is typed where a file cannot hold the real one. */
const WRITTEN = /\\(?:e|x1b|033|u001b)(?=[[\]])/gi;

/* oxlint-disable no-control-regex -- escape sequences are the input here */
const SEQUENCE =
  /\x1b(?:\[([\d;:]*)m|\[[\d;:?<=>]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[ -/]*[0-9:;<=>?@A-Z\\^-~])/g;
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f]/g;
/* oxlint-enable no-control-regex */

/** The lines of one block of output. A colour runs on until it is reset. */
export function terminalSpans(text: string): TerminalSpan[][] {
  const lines: TerminalSpan[][] = [[]];
  let style: Style = {};

  const write = (value: string) => {
    for (const [index, part] of value
      .replace(CONTROL, '')
      .split('\n')
      .entries()) {
      if (index) lines.push([]);
      if (part) lines.at(-1)!.push(span(part, style));
    }
  };

  const source = text.replace(WRITTEN, '\x1b');
  let at = 0;
  for (const match of source.matchAll(SEQUENCE)) {
    write(source.slice(at, match.index));
    if (match[1] !== undefined)
      style = apply(style, match[1].split(/[;:]/).map(Number));
    at = match.index + match[0].length;
  }
  write(source.slice(at));

  return lines;
}
