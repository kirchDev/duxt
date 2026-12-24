import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  duxtAnnouncementHeight,
  trackAnnouncementHeight
} from '../app/utils/announcement-height';

const style = new Map<string, string>();
type Report = (entries: { borderBoxSize: { blockSize: number }[] }[]) => void;
const observers = new Set<{ report: Report; element?: unknown }>();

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
        if (observer.element === element)
          observer.report([{ borderBoxSize: [{ blockSize: next }] }]);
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
      entry: { report: Report; element?: unknown };
      constructor(report: Report) {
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

it('takes the reported size where the strip cannot be read', () => {
  const notice = strip(41);
  notice.element.getBoundingClientRect = () => {
    throw new Error('no box');
  };
  const stop = trackAnnouncementHeight(notice.element);
  expect(published()).toBeUndefined();

  notice.resize(41);
  expect(published()).toBe('41px');
  notice.resize(82);
  expect(published()).toBe('82px');
  expect(duxtAnnouncementHeight.value).toBe(82);

  // A strip that arrives unread leaves the height alone until it reports.
  const arriving = strip(60);
  arriving.element.getBoundingClientRect = notice.element.getBoundingClientRect;
  const stopArriving = trackAnnouncementHeight(arriving.element);
  expect(published()).toBe('82px');
  arriving.resize(60);
  expect(published()).toBe('60px');
  stopArriving();
  expect(published()).toBe('82px');

  stop();
  expect(published()).toBeUndefined();
  expect(duxtAnnouncementHeight.value).toBe(0);
  expect(observers.size).toBe(0);
});
