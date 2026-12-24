import type { Browser, BrowserContext } from 'playwright-core';

const WAIT = 300_000;

/**
 * The same browser with at most `limit` contexts open at once. A further one
 * waits, in the order asked, until another closes.
 *
 * A check closes its context before it opens the next. Checks that hold one
 * while they wait for a second can take every place and block each other.
 */
export function limitContexts(browser: Browser, limit: number): Browser {
  let free = limit;
  const queue: (() => void)[] = [];

  const release = () => {
    const next = queue.shift();
    if (next) next();
    else free++;
  };
  const acquire = () =>
    new Promise<void>((resolve, reject) => {
      if (free) {
        free--;
        return resolve();
      }
      const enter = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        queue.splice(queue.indexOf(enter), 1);
        reject(
          new Error(
            `${limit} browser contexts stayed open for ${WAIT / 1000} seconds. ` +
              'Does a check open a second one before it closes its first?'
          )
        );
      }, WAIT);
      queue.push(enter);
    });
  const within = async <T>(
    open: () => Promise<T>,
    contextOf: (opened: T) => BrowserContext
  ) => {
    await acquire();
    try {
      const opened = await open();
      contextOf(opened).once('close', release);
      return opened;
    } catch (error) {
      release();
      throw error;
    }
  };

  const limited: Pick<Browser, 'newContext' | 'newPage'> = {
    newContext: (options) =>
      within(
        () => browser.newContext(options),
        (context) => context
      ),
    newPage: (options) =>
      within(
        () => browser.newPage(options),
        (page) => page.context()
      )
  };
  return new Proxy(browser, {
    get(target, key) {
      if (key in limited) return limited[key as keyof typeof limited];
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
}
