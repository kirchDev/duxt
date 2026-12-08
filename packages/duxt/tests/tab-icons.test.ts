import { describe, expect, it } from 'vitest';
import { fileIcon } from '../app/utils/file-icons';
import {
  duxtFenceIcon,
  duxtLabelIcon,
  duxtToolIcon
} from '../app/utils/tab-icons';

describe('duxtToolIcon', () => {
  it.each([
    ['Homebrew', 'vscode-icons:file-type-brew'],
    ['npm', 'vscode-icons:file-type-npm'],
    ['pnpm', 'vscode-icons:file-type-pnpm'],
    ['Yarn', 'vscode-icons:file-type-yarn'],
    ['Bun', 'vscode-icons:file-type-bun'],
    ['cargo install', 'vscode-icons:file-type-cargo'],
    ['GitHub Actions', 'simple-icons:githubactions'],
    ['Docker', 'vscode-icons:file-type-docker'],
    ['macOS (Apple silicon)', 'simple-icons:apple'],
    ['Linux', 'simple-icons:linux'],
    ['Windows', 'simple-icons:windows']
  ])('knows %s', (label, icon) => {
    expect(duxtToolIcon(label)).toBe(icon);
  });

  it('matches whole words, so a path or a longer name is not the tool', () => {
    expect(duxtToolIcon('docker/app.conf')).toBeUndefined();
    expect(duxtToolIcon('npmrc')).toBeUndefined();
    expect(duxtToolIcon('GitHub')).toBeUndefined();
  });

  it('picks neither of two tools', () => {
    expect(duxtToolIcon('macOS, Linux')).toBeUndefined();
    expect(duxtToolIcon('brew (Homebrew)')).toBe('vscode-icons:file-type-brew');
  });

  it('answers nothing for no label and for an inherited object key', () => {
    expect(duxtToolIcon(undefined)).toBeUndefined();
    expect(duxtToolIcon('')).toBeUndefined();
    expect(duxtToolIcon('constructor')).toBeUndefined();
  });
});

describe('duxtLabelIcon', () => {
  it.each(['nuxt.config.ts', 'package.json', 'Dockerfile', 'bash', 'sh'])(
    'leaves %s the icon it has',
    (label) => {
      expect(duxtLabelIcon(label)).toBe(fileIcon(label));
    }
  );

  it('falls through to the tool, then to nothing', () => {
    expect(duxtLabelIcon('Homebrew')).toBe('vscode-icons:file-type-brew');
    expect(duxtLabelIcon('Something else')).toBeUndefined();
  });
});

describe('duxtFenceIcon', () => {
  it('reads the icon wherever it stands on the info line', () => {
    expect(duxtFenceIcon('icon=simple-icons:homebrew')).toBe(
      'simple-icons:homebrew'
    );
    expect(duxtFenceIcon('line-numbers icon=lucide:beer /brew/')).toBe(
      'lucide:beer'
    );
    expect(duxtFenceIcon('icon="lucide:beer"')).toBe('lucide:beer');
  });

  it('ignores a longer name, an empty value and no info line', () => {
    expect(duxtFenceIcon('favicon=lucide:beer')).toBeUndefined();
    expect(duxtFenceIcon('icon=""')).toBeUndefined();
    expect(duxtFenceIcon(undefined)).toBeUndefined();
  });
});
