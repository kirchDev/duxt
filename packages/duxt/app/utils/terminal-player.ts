import type { Player } from 'asciinema-player';
import { TERMINAL_COLORS } from './terminal-ansi';

const MAX_LINE_HEIGHT = 19;

export interface TerminalPlayerOptions {
  src: string;
  speed?: number;
  maxPause?: number;
}

/**
 * A colour of the theme as the hex code the player wants. Painted and read
 * back, because a site may write its tokens in any notation.
 */
function hexReader(host: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const style = getComputedStyle(host);

  return (token: string) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = style.getPropertyValue(token).trim();
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return `#${[r, g, b].map((part) => part!.toString(16).padStart(2, '0')).join('')}`;
  };
}

/**
 * The site's palette in the terminal's order. Black is the background, so that
 * black on a colour stays readable; white is the text colour.
 */
function theme(host: HTMLElement): string {
  const hex = hexReader(host);
  const token = (color: string) =>
    hex(color === 'gray' ? '--muted-foreground' : `--terminal-${color}`);
  const background = hex('--background');
  const foreground = hex('--foreground');
  const [gray, ...hues] = [...TERMINAL_COLORS].reverse().map(token);
  hues.reverse();
  const palette = [background, ...hues, foreground, gray, ...hues, foreground];

  return `.asciinema-player-theme-duxt {
    --term-color-background: ${background};
    --term-color-foreground: ${foreground};
    ${palette.map((color, index) => `--term-color-${index}: ${color};`).join('')}
  }
  div.ap-wrapper { justify-content: flex-start; }
  div.ap-wrapper div.ap-player { border-radius: 0; }
  div.ap-player div.ap-overlay.ap-overlay-start { display: none; }`;
}

/**
 * The asciinema player in a shadow root: its stylesheet cannot reach the page,
 * and the page's typography cannot reach the recording.
 *
 * Both imports happen here and nowhere else, so a page without a recording
 * loads neither.
 */
export async function createTerminalPlayer(
  host: HTMLElement,
  options: TerminalPlayerOptions,
  current: () => boolean
): Promise<Player | undefined> {
  const [{ create }, { default: css }] = await Promise.all([
    import('asciinema-player'),
    import('asciinema-player/dist/bundle/asciinema-player.css?inline')
  ]);
  if (!current()) return undefined;

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css + theme(host);
  const screen = document.createElement('div');
  screen.style.height = '100%';
  shadow.replaceChildren(style, screen);

  const player = create(options.src, screen, {
    preload: true,
    controls: false,
    fit: 'both',
    theme: 'duxt',
    adaptivePalette: true,
    speed: options.speed,
    idleTimeLimit: options.maxPause,
    terminalFontFamily: getComputedStyle(host).fontFamily
  });
  // The window's own buttons operate it; its shortcuts would take the page's.
  for (const element of screen.querySelectorAll('[tabindex]'))
    element.removeAttribute('tabindex');

  // The first command loads the file, or rejects where there is none.
  try {
    await player.seek(0);
  } catch (error) {
    player.dispose();
    throw error;
  }
  // The player draws the recording's size in the next frame.
  await new Promise(requestAnimationFrame);
  // Scaled down to fit a small window, but never far above the page's own size.
  const rows = Number(
    screen
      .querySelector<HTMLElement>('.ap-term')
      ?.style.getPropertyValue('--term-rows')
  );
  if (rows) screen.style.maxHeight = `${(rows + 2) * MAX_LINE_HEIGHT}px`;

  return player;
}
