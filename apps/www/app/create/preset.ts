import type { CreateMode, CreateView } from './preview';
import { readView } from './views';
import {
  acceptDraft,
  createDefaults,
  createDraft,
  type CreateSelection
} from './selection';

export interface CreatePreset {
  selection: CreateSelection;
  mode?: CreateMode;
  view?: CreateView;
}

// Each name has a stable position independent of how the layer sorts
// its catalogue. Append in unused slots, or use a new version for a new layout.
const BASES = ['neutral', 'zinc', 'stone', 'slate', 'gray', 'custom'] as const;
const ACCENTS = [
  'none',
  'red',
  'rose',
  'orange',
  'green',
  'blue',
  'yellow',
  'violet',
  'custom'
] as const;
const RADII = ['md', 'none', 'sm', 'lg'] as const;
const FONTS = ['system', 'inter', 'geist'] as const;
const CODES = ['github', 'github-default', 'github-high-contrast'] as const;
const CODE_FONTS = ['system', 'geist-mono', 'jetbrains-mono'] as const;
const WIDTHS = ['normal', 'narrow', 'wide'] as const;
const DENSITIES = ['normal', 'compact', 'relaxed'] as const;
const ACTIVE_ITEMS = ['bar', 'background'] as const;
const ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const base64 = (bytes: string) =>
  btoa(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const unbase64 = (value: string) =>
  atob(value.replaceAll('-', '+').replaceAll('_', '/'));

// The picker supplies six lowercase digits. Store each as three RGB bytes,
// or just one byte per colour if the whole palette consists of greys.
// Keep other notations verbatim, including wide-gamut OKLCH.
function encodeColours({ base, accent }: CreateSelection) {
  const values = [base, accent].flatMap((pair) =>
    typeof pair === 'string' ? [] : [pair.light, pair.dark]
  );
  if (!values.length) return '';
  if (values.every((value) => /^#[0-9a-f]{6}$/.test(value))) {
    const grey = values.every((value) => /^#(..)\1\1$/.test(value));
    const hex = values.map((value) => value.slice(1, grey ? 3 : 7)).join('');
    return base64(
      hex.replace(/../g, (byte) => String.fromCharCode(parseInt(byte, 16)))
    );
  }
  return values.map((value) => '.' + encodeColour(value)).join('');
}

function encodeColour(value: string) {
  return value.startsWith('#') ? value.slice(1) : '_' + base64(value);
}

function decodeColour(value: string) {
  return value.startsWith('_') ? unbase64(value.slice(1)) : '#' + value;
}

function unpackColours(value: string, count: number) {
  if (!/^[\w-]{1,16}$/.test(value)) return;
  const bytes = unbase64(value);
  if (base64(bytes) !== value) return;
  const hex = Array.from(bytes, (byte) =>
    byte.charCodeAt(0).toString(16).padStart(2, '0')
  );
  if (bytes.length === count) return hex.map((byte) => byte.repeat(3));
  if (bytes.length === count * 3) return hex.join('').match(/.{6}/g);
}

/** Keep the three digits of d for existing themes. Format e adds one digit
 * for the four new choices. Both keep view and mode outside the code. */
export function encodePreset(selection: CreateSelection): string {
  const { base, accent, radius, body, heading, code } = selection;
  let packed =
    BASES.indexOf(typeof base === 'string' ? base : 'custom') |
    (ACCENTS.indexOf(typeof accent === 'string' ? accent : 'custom') << 3) |
    (RADII.indexOf(radius) << 7) |
    (FONTS.indexOf(body) << 9) |
    (FONTS.indexOf(heading) << 11) |
    (CODES.indexOf(code) << 13) |
    (CODE_FONTS.indexOf(selection.codeFont) << 15) |
    (WIDTHS.indexOf(selection.readingWidth) << 17) |
    (DENSITIES.indexOf(selection.density) << 19) |
    (ACTIVE_ITEMS.indexOf(selection.activeItem) << 21);
  const extended = packed >> 15;
  let digits = '';
  for (let i = 0; i < (extended ? 4 : 3); i++) {
    digits = ALPHABET[packed % 62]! + digits;
    packed = Math.floor(packed / 62);
  }
  return `${extended ? 'e' : 'd'}${digits}${encodeColours(selection)}`;
}

/** RGB palettes fit on one line. Keep long CSS expressions intact for copying. */
export function displayPreset(code: string) {
  return code.length <= 21 ? code : `${code.slice(0, 10)}…${code.slice(-8)}`;
}

export function decodePreset(value: unknown): CreatePreset | undefined {
  if (typeof value !== 'string' || value.length > 1400) return;
  const code = /^(?:d[0-9A-Za-z]{3}|e[0-9A-Za-z]{4})/.exec(value)?.[0];
  if (!code) return;
  const extended = code.startsWith('e');
  const suffix = value.slice(code.length);
  let packed = 0;
  for (const digit of code.slice(1))
    packed = packed * 62 + ALPHABET.indexOf(digit);

  const base = BASES[packed & 7];
  const accent = ACCENTS[(packed >> 3) & 15];
  const radius = RADII[(packed >> 7) & 3];
  const body = FONTS[(packed >> 9) & 3];
  const heading = FONTS[(packed >> 11) & 3];
  const syntax = CODES[(packed >> 13) & 3];
  // Only legacy d links used the high bits for preview mode and view.
  const extra = extended ? packed >> 15 : 0;
  const codeFont = CODE_FONTS[extra & 3];
  const readingWidth = WIDTHS[(extra >> 2) & 3];
  const density = DENSITIES[(extra >> 4) & 3];
  const activeItem = ACTIVE_ITEMS[extra >> 6];
  if (
    (extended ? !extra : packed >> 17) ||
    !codeFont ||
    !readingWidth ||
    !density ||
    !activeItem ||
    !base ||
    !accent ||
    !radius ||
    !body ||
    !heading ||
    !syntax
  )
    return;
  const draft = {
    ...createDraft(),
    base,
    accent,
    radius,
    body,
    heading,
    code: syntax,
    codeFont,
    readingWidth,
    density,
    activeItem
  };
  const pairs = [];
  if (base === 'custom') pairs.push(draft.customBase);
  if (accent === 'custom') pairs.push(draft.custom);
  try {
    const count = pairs.length * 2;
    // The dot-separated spelling remains valid for previously shared links.
    const colours =
      !suffix || suffix.startsWith('.')
        ? suffix.split('.').slice(1)
        : unpackColours(suffix, count);
    if (!colours || colours.length !== count) return;
    for (const pair of pairs) {
      for (const mode of ['light', 'dark'] as const) {
        const part = colours.shift()!;
        const color = decodeColour(part);
        // An input is a single line and exports a quoted string literal.
        if (
          color.length > 256 ||
          /[\r\n]/.test(color) ||
          encodeColour(color) !== part
        )
          return;
        pair[mode] = color;
      }
    }
  } catch {
    return;
  }

  // A shared link has to pass exactly the same format and contrast checks as
  // typed colours. Never silently substitute defaults for a broken preset.
  const { selection, problems } = acceptDraft(createDefaults, draft);
  if (Object.keys(problems).length) return;
  if (extended || !(packed >> 15)) return { selection };
  return {
    selection,
    mode: packed & (1 << 15) ? 'dark' : 'light',
    view: packed & (1 << 16) ? 'components' : 'app'
  };
}

/** A raw code keeps the current preview. A link reopens the shared view. */
export function sharedPreset(
  code: unknown,
  mode: unknown,
  view: unknown
): CreatePreset | undefined {
  const preset = decodePreset(code);
  if (!preset) return;
  return {
    selection: preset.selection,
    mode: mode === 'dark' || mode === 'light' ? mode : preset.mode,
    view: readView(view) ?? preset.view ?? 'app'
  };
}

/** The inline script and the editor must agree on the very first frame. */
export function initialPreview(
  code: unknown,
  mode: unknown,
  view: unknown,
  dark: boolean
): Required<CreatePreset> {
  const preset = sharedPreset(code, mode, view);
  return {
    selection: preset?.selection ?? createDefaults,
    mode:
      preset?.mode ??
      (mode === 'dark' || (mode !== 'light' && dark) ? 'dark' : 'light'),
    view: preset?.view ?? readView(view) ?? 'app'
  };
}

/** Read the pasted value only. A link never becomes a navigation target. */
export function parsePreset(input: string): CreatePreset | undefined {
  const value = input.trim();
  if (/^https?:\/\//i.test(value)) {
    const params = URL.parse(value)?.searchParams;
    if (!params || params.getAll('preset').length !== 1) return;
    return sharedPreset(
      params.get('preset'),
      params.get('mode'),
      params.get('view')
    );
  }
  // A pasted code only changes the theme, even if an old code still
  // carries the bits for the view and mode. Only a URL restores those.
  const preset = decodePreset(value.replace(/^--preset\s+/, ''));
  return preset && { selection: preset.selection };
}
