import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  duxtAnnouncementHeight,
  trackAnnouncementHeight
} from '../app/utils/announcement-height';

const style = new Map<string, string>();
const observers = new Set<{ report: () => void; element?: unknown }>();

/** A strip whose height the test decides, and a report of its new size. */
function strip(height: number) {
  const element = {
    height,
    getBoundingClientRect: () => ({ height: element.height })
  };
  return {
    element: element as unknown as HTMLElement,
    resize(next: number) {
      element.height = next;
      for (const observer of observers)
        if (observer.element === element) observer.report();
    }
  };
}

const published = () => style.get('--duxt-announcement-height');

beforeEach(() => {
  vi.stubGlobal('document', {
    documentElement: {
      style: {
        setProperty: (name: string, value: string) => style.set(name, value),
        removeProperty: (name: string) => style.delete(name)
      }
    }
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      entry: { report: () => void; element?: unknown };
      constructor(report: () => void) {
        this.entry = { report };
      }
      observe(element: unknown) {
        this.entry.element = element;
        observers.add(this.entry);
      }
      disconnect() {
        observers.delete(this.entry);
      }
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  style.clear();
  observers.clear();
});

it('publishes the height of the strip and follows it', () => {
  const notice = strip(41);
  const stop = trackAnnouncementHeight(notice.element);
  expect(published()).toBe('41px');

  notice.resize(61.5);
  expect(published()).toBe('61.5px');
  expect(duxtAnnouncementHeight.value).toBe(61.5);

  // Hidden by the site's CSS: mounted, and without a box.
  notice.resize(0);
  expect(published()).toBe('0px');

  stop();
  expect(published()).toBeUndefined();
  expect(duxtAnnouncementHeight.value).toBe(0);
  expect(observers.size).toBe(0);
});

it('lets the newest strip decide while two layouts overlap', () => {
  const leaving = strip(41);
  const stopLeaving = trackAnnouncementHeight(leaving.element);
  const arriving = strip(82);
  const stopArriving = trackAnnouncementHeight(arriving.element);
  expect(published()).toBe('82px');

  leaving.resize(20);
  expect(published()).toBe('82px');

  stopLeaving();
  expect(published()).toBe('82px');

  stopArriving();
  expect(published()).toBeUndefined();
});

it('returns to the strip that is left when the newest one goes', () => {
  const kept = strip(41);
  const stopKept = trackAnnouncementHeight(kept.element);
  const stopNewest = trackAnnouncementHeight(strip(82).element);

  stopNewest();
  expect(published()).toBe('41px');
  stopKept();
});

it('keeps following a strip whose reading failed', () => {
  const notice = strip(41);
  const read = notice.element.getBoundingClientRect;
  const fail = () => {
    throw new Error('no box');
  };
  notice.element.getBoundingClientRect = fail;
  const stop = trackAnnouncementHeight(notice.element);
  expect(published()).toBeUndefined();

  notice.element.getBoundingClientRect = read;
  notice.resize(41);
  expect(published()).toBe('41px');

  // The last reading stands until one succeeds.
  notice.element.getBoundingClientRect = fail;
  expect(() => notice.resize(82)).not.toThrow();
  expect(published()).toBe('41px');
  expect(duxtAnnouncementHeight.value).toBe(41);

  stop();
  expect(published()).toBeUndefined();
  expect(duxtAnnouncementHeight.value).toBe(0);
  expect(observers.size).toBe(0);
});
