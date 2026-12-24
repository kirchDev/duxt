import { EventEmitter } from 'node:events';
import type { Browser } from 'playwright-core';
import { afterEach, expect, it, vi } from 'vitest';
import { limitContexts } from '../scripts/context-limit.ts';

/** A browser that counts the contexts it has open, as Playwright closes them. */
function fakeBrowser() {
  const state = { open: 0, peak: 0, fail: false };
  const context = () => {
    if (state.fail) throw new Error('the browser refused');
    state.peak = Math.max(state.peak, ++state.open);
    const events = new EventEmitter();
    return Object.assign(events, {
      close: async () => {
        state.open--;
        events.emit('close');
      }
    });
  };
  const browser = {
    version: () => 'fake',
    newContext: async () => context(),
    newPage: async () => {
      const owned = context();
      return { context: () => owned, close: owned.close };
    }
  };
  return { state, browser: browser as unknown as Browser };
}

const turn = () => new Promise((resolve) => setImmediate(resolve));

afterEach(() => vi.useRealTimers());

it('keeps parallel checks within the limit, whichever way they open a page', async () => {
  const { state, browser } = fakeBrowser();
  const limited = limitContexts(browser, 3);
  let done = 0;

  await Promise.all(
    Array.from({ length: 20 }, async (_, index) => {
      const opened = await (index % 2
        ? limited.newContext()
        : limited.newPage());
      await turn();
      await opened.close();
      done++;
    })
  );

  expect(state).toMatchObject({ open: 0, peak: 3 });
  expect(done).toBe(20);
  expect(limited.version()).toBe('fake');
});

it('serves waiting checks in the order they asked', async () => {
  const limited = limitContexts(fakeBrowser().browser, 1);
  const first = await limited.newContext();
  const order: number[] = [];
  const waiting = [1, 2, 3].map(async (number) => {
    const context = await limited.newContext();
    order.push(number);
    await context.close();
  });
  await first.close();
  await Promise.all(waiting);
  expect(order).toEqual([1, 2, 3]);
});

it('gives the place back when the browser opens nothing', async () => {
  const { state, browser } = fakeBrowser();
  const limited = limitContexts(browser, 1);
  state.fail = true;
  await expect(limited.newContext()).rejects.toThrow('refused');
  await expect(limited.newPage()).rejects.toThrow('refused');
  state.fail = false;
  await expect(limited.newContext()).resolves.toBeDefined();
});

it('names the cause when no place becomes free', async () => {
  vi.useFakeTimers();
  const limited = limitContexts(fakeBrowser().browser, 1);
  const held = await limited.newContext();
  const nested = expect(limited.newContext()).rejects.toThrow(
    /1 browser contexts stayed open for 300 seconds/
  );
  await vi.advanceTimersByTimeAsync(300_000);
  await nested;

  // The one that gave up no longer takes the place of the next.
  await held.close();
  await expect(limited.newContext()).resolves.toBeDefined();
});
