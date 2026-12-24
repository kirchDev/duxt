/** Contrast of the two notations `duxt.theme.accent` accepts: hex and oklch. */

/** Linear sRGB, each channel from 0 to 1. */
type LinearRgb = [number, number, number];

const HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;
const NUMBER = String.raw`(\d+(?:\.\d+)?|\.\d+)`;
const OKLCH = new RegExp(
  String.raw`^oklch\(\s*${NUMBER}(%?)\s+${NUMBER}\s+${NUMBER}(?:deg)?\s*\)$`,
  'i'
);

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The colour as an sRGB screen shows it, or undefined for anything else. */
export function parseThemeColor(value: unknown): LinearRgb | undefined {
  if (typeof value !== 'string') return;
  if (HEX.test(value)) {
    const digits = value.slice(1);
    const size = digits.length / 3;
    return [0, 1, 2].map((at) => {
      const part = digits.slice(at * size, (at + 1) * size);
      const channel =
        Number.parseInt(size === 1 ? part + part : part, 16) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    }) as LinearRgb;
  }

  const match = OKLCH.exec(value);
  if (!match) return;
  const lightness = Number(match[1]) / (match[2] ? 100 : 1);
  if (lightness > 1) return;
  const chroma = Number(match[3]);
  const hue = (Number(match[4]) * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ];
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
