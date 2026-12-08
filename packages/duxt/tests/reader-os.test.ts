import { describe, expect, it } from 'vitest';
import {
  duxtCommandsByOs,
  duxtOsAttributes,
  duxtReaderOs
} from '../app/utils/reader-os';

describe('duxtReaderOs', () => {
  it.each([
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'macos'],
    ['Mozilla/5.0 (X11; Linux x86_64)', 'linux'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'windows'],
    // Both name a desktop system they are not.
    ['Mozilla/5.0 (Linux; Android 10; K)', undefined],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', undefined],
    ['', undefined]
  ])('reads %s', (agent, os) => {
    expect(duxtReaderOs(agent)).toBe(os);
  });
});

describe('duxtCommandsByOs', () => {
  it('takes the first choice meant for each system', () => {
    const labels = duxtCommandsByOs([
      { label: 'npm' },
      { label: 'Homebrew', os: ['macos'] },
      { label: 'curl', os: ['macos', 'linux'] }
    ]);
    expect(labels).toEqual({ macos: 'Homebrew', linux: 'curl' });
    expect(duxtOsAttributes(labels)).toEqual({
      'data-duxt-os-macos': 'Homebrew',
      'data-duxt-os-linux': 'curl'
    });
  });
});
