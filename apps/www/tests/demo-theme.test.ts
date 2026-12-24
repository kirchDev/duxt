import type { Browser } from 'playwright-core';
import { expect, it } from 'vitest';
import { checkDemoTheme } from '../scripts/demo-theme.ts';

it('closes a mode that fails and does not open the other', async () => {
  const steps: string[] = [];
  const browser = {
    newContext: async ({ colorScheme }: { colorScheme: string }) => {
      steps.push(`open ${colorScheme}`);
      return {
        newPage: async () => {
          throw new Error(`no page for ${colorScheme}`);
        },
        close: async () => {
          await new Promise((resolve) => setImmediate(resolve));
          steps.push(`close ${colorScheme}`);
        }
      };
    }
  } as unknown as Browser;

  await expect(checkDemoTheme(browser, 'http://demo.test')).rejects.toThrow(
    'no page for light'
  );
  expect(steps).toEqual(['open light', 'close light']);
});
