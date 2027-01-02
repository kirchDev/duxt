import type { Browser } from 'playwright-core';
import { expect, it } from 'vitest';
import { checkCreatePage } from '../scripts/create-page.ts';

it('opens one context at a time and closes one it could not prepare', async () => {
  let open = 0;
  let peak = 0;
  const browser = {
    newContext: async () => {
      peak = Math.max(peak, ++open);
      return {
        on: () => {},
        route: async () => {
          throw new Error('no route');
        },
        close: async () => void open--
      };
    }
  };
  await expect(
    // Nothing answers there, should the check ask first.
    checkCreatePage(
      browser as unknown as Browser,
      'http://127.0.0.1:1',
      'http://127.0.0.1:2'
    )
  ).rejects.toThrow('no route');
  expect({ open, peak }).toEqual({ open: 0, peak: 1 });
});
