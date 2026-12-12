import { describe, expect, it } from 'vitest';
import { lineStart, showSince, sinceVersion } from '../app/utils/since';

describe('sinceVersion', () => {
  it('reads tags, partial versions and line labels', () => {
    expect(sinceVersion('v12.2.0')).toEqual([12, 2, 0]);
    expect(sinceVersion('duxt@v0.17.1')).toEqual([0, 17, 1]);
    expect(sinceVersion('2.1')).toEqual([2, 1, 0]);
    expect(sinceVersion('0.17.x')).toEqual([0, 17, 0]);
    expect(sinceVersion('v3.0.0-rc.1')).toEqual([3, 0, 0]);
    expect(sinceVersion('main')).toBeUndefined();
    expect(sinceVersion(undefined)).toBeUndefined();
  });
});

describe('lineStart', () => {
  it('groups by major from 1.0 and by minor below it', () => {
    expect(lineStart([12, 4, 1])).toEqual([12, 0, 0]);
    expect(lineStart([0, 17, 3])).toEqual([0, 17, 0]);
  });
});

describe('showSince', () => {
  const reading = sinceVersion('v12.4.1');

  it('shows what arrived within the line being read', () => {
    expect(showSince('v12.2.0', reading)).toBe(true);
  });

  it('hides what an older line already had', () => {
    expect(showSince('v11.21.1', reading)).toBe(false);
  });

  it('hides the line start itself', () => {
    expect(showSince('v12.0.0', reading)).toBe(false);
    expect(showSince('v0.17.0', sinceVersion('v0.17.2'))).toBe(false);
  });

  it('shows a version not released yet', () => {
    expect(showSince('v13.0.0', reading)).toBe(true);
  });

  it('keeps every badge where hiding is off or nothing is being read', () => {
    expect(showSince('v11.21.1', reading, false)).toBe(true);
    expect(showSince('v11.21.1', undefined)).toBe(true);
    expect(showSince('soon', reading)).toBe(true);
  });
});
