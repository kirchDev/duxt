/** Contrast of the two notations `duxt.theme.accent` accepts: hex and oklch. */

/** Linear sRGB, each channel from 0 to 1. */
type LinearRgb = [number, number, number];

// The site's stylesheet gets a value as it was written, so what is accepted
// here has to be a colour to CSS too. Its whitespace is not JavaScript's `\s`.
const SPACE = String.raw`[ \t\n\r\f]*`;
const HEX = new RegExp(
  `^${SPACE}#(?:([\\da-f]{3})f?|([\\da-f]{6})(?:ff)?)${SPACE}$`,
  'i'
);
const OKLCH = new RegExp(`^${SPACE}oklch\\(([^()]*)\\)${SPACE}$`, 'i');
/**
 * A number with its unit, `none` or a slash. Read one by one, because CSS
 * needs no space where two cannot be mistaken for one, as in `55%50%`.
 */
const PARTS = new RegExp(
  String.raw`${SPACE}(?:([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)(%|(?:--|-?[a-z_])[\w-]*)?|none(?![\w-])|(/))${SPACE}`,
  'giy'
);

/** What one of each unit is worth. */
const LIGHTNESS = { '': 1, '%': 0.01 };
const CHROMA = { '': 1, '%': 0.004 };
const HUE = { '': 1, deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };
const ALPHA = { '': 1, '%': 0.01 };

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Lightness, chroma and hue, or undefined for what CSS or a contrast cannot use. */
function parseOklch(value: string) {
  const inner = OKLCH.exec(value)?.[1];
  if (inner === undefined) return;
  const parts = [...inner.matchAll(PARTS)];
  if (parts.map(([text]) => text).join('') !== inner) return;
  if (parts.length !== 3 && parts.length !== 5) return;
  if (parts.some(([, , , slash], at) => !!slash !== (at === 3))) return;

  const read = (at: number, units: Record<string, number>) => {
    const [, number, unit = ''] = parts[at]!;
    if (number === undefined) return 0;
    const name = unit.toLowerCase();
    return Object.hasOwn(units, name) ? Number(number) * units[name]! : NaN;
  };
  const alpha = parts.length === 5 ? read(4, ALPHA) : 1;
  const lch = [read(0, LIGHTNESS), read(1, CHROMA), read(2, HUE)] as const;
  if (!(alpha >= 1) || ![alpha, ...lch].every(Number.isFinite)) return;
  return [clamp(lch[0]), Math.max(0, lch[1]), lch[2]] as const;
}

/** The colour as an sRGB screen shows it, or undefined for anything else. */
export function parseThemeColor(value: unknown): LinearRgb | undefined {
  if (typeof value !== 'string') return;
  const hex = HEX.exec(value);
  if (hex) {
    const digits = hex[2] ?? hex[1]!.replaceAll(/./g, '$&$&');
    return [0, 2, 4].map((at) => {
      const channel = Number.parseInt(digits.slice(at, at + 2), 16) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    }) as LinearRgb;
  }

  const lch = parseOklch(value);
  if (!lch) return;
  const [lightness, chroma, degrees] = lch;
  const hue = (degrees * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channels = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ];
  // A chroma can be finite and still too large to convert.
  if (!channels.every(Number.isFinite)) return;
  return channels.map(clamp) as LinearRgb;
}

const luminance = ([r, g, b]: LinearRgb) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The WCAG contrast of two colours in either notation. */
export function themeContrast(one: string, other: string): number {
  const [high, low] = [one, other]
    .map((value) => {
      const color = parseThemeColor(value);
      if (!color) throw new Error(`duxt: "${value}" is not a colour.`);
      return luminance(color);
    })
    .sort((a, b) => b - a);
  return (high! + 0.05) / (low! + 0.05);
}

const WHITE = 'oklch(1 0 0)';
const BLACK = 'oklch(0 0 0)';

/** White or black text, whichever reads better. The better one reaches AA on any colour. */
export const readableOn = (background: string) =>
  themeContrast(WHITE, background) >= themeContrast(BLACK, background)
    ? WHITE
    : BLACK;
