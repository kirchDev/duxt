import { fileIcon } from './file-icons';

/**
 * Tools and systems a tab is commonly named after. A tool the reader runs is
 * part of the stack (vscode-icons); a platform or an operating system is named
 * as itself (simple-icons). `docs/09.about/3.icons.md` has the rule.
 */
const tools: Record<string, string> = {
  homebrew: 'vscode-icons:file-type-brew',
  brew: 'vscode-icons:file-type-brew',
  npm: 'vscode-icons:file-type-npm',
  pnpm: 'vscode-icons:file-type-pnpm',
  yarn: 'vscode-icons:file-type-yarn',
  bun: 'vscode-icons:file-type-bun',
  cargo: 'vscode-icons:file-type-cargo',
  docker: 'vscode-icons:file-type-docker',
  curl: 'simple-icons:curl',
  'github actions': 'simple-icons:githubactions',
  macos: 'simple-icons:apple',
  linux: 'simple-icons:linux',
  windows: 'simple-icons:windows'
};

/**
 * Marks with white parts, and the spelling the collection ships for a light
 * background. Drawn by `DuxtTabIcon`.
 */
export const duxtLightIcons: Record<string, string> = {
  'vscode-icons:file-type-pnpm': 'vscode-icons:file-type-light-pnpm'
};

/**
 * The icon of the one tool a label names: "Homebrew", "cargo install",
 * "macOS (Apple silicon)". Whole words only, so a file called
 * `docker/app.conf` is not Docker, and a label naming two tools gets neither.
 */
export function duxtToolIcon(label?: string): string | undefined {
  const words = ` ${(label ?? '')
    .toLowerCase()
    .split(/[\s(),]+/)
    .join(' ')} `;
  const found = new Set(
    Object.keys(tools)
      .filter((name) => words.includes(` ${name} `))
      .map((name) => tools[name]!)
  );

  return found.size === 1 ? [...found][0] : undefined;
}

/** The icon for a label: a file name or language first, then a tool. */
export function duxtLabelIcon(label?: string): string | undefined {
  return fileIcon(label, '') || duxtToolIcon(label);
}

/** `icon=…` on a fence's info line: ```sh [Homebrew] icon=lucide:beer */
export function duxtFenceIcon(meta?: string): string | undefined {
  const match = /(?:^|\s)icon=(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(meta ?? '');

  return match?.[1] || match?.[2] || match?.[3] || undefined;
}
