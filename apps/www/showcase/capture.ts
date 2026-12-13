import { chromium } from 'playwright-core';
import { getPublicPage } from './public-web.ts';
import { browserPath, launchBrowser } from '../scripts/browser.ts';
import { folderForWebsite } from './entries.ts';
import { captureHeight, captureWidth, readCapture } from './preview.ts';

export async function captureWebsite(website: string, onlyOrigin = false) {
  folderForWebsite(website);
  const executable = browserPath();
  if (!executable)
    throw new Error('Install Chrome before capturing a preview.');
  const browser = onlyOrigin
    ? await launchBrowser(executable)
    : await chromium.launch({
        executablePath: executable,
        chromiumSandbox: true,
        proxy: { server: 'http://127.0.0.1:9', bypass: '<-loopback>' },
        args: [
          '--disable-background-networking',
          '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'
        ]
      });
  try {
    const page = await browser.newPage({
      viewport: { width: captureWidth, height: captureHeight },
      serviceWorkers: 'block'
    });
    const origin = new URL(website).origin;
    if (onlyOrigin) {
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin
          ? route.continue()
          : route.abort()
      );
    } else {
      await page.routeWebSocket('**/*', (socket) => socket.close());
      let requests = 0;
      const expected = new URL(website).href;
      await page.context().route('**/*', async (route) => {
        const request = route.request();
        const url = request.url();
        if (
          request.method() !== 'GET' ||
          ++requests > 120 ||
          (request.isNavigationRequest() && url !== expected)
        ) {
          await route.abort();
          return;
        }
        try {
          const { status, type, body } = await getPublicPage(url);
          if (status !== 200) {
            await route.abort();
            return;
          }
          await route.fulfill({ status, contentType: type, body });
        } catch {
          await route.abort().catch(() => undefined);
        }
      });
    }
    const response = await page.goto(website, {
      waitUntil: 'load',
      timeout: 25_000
    });
    const expected = new URL(website).href;
    if (!response?.ok() || page.url() !== expected) {
      throw new Error(
        'The website must load successfully at its submitted URL.'
      );
    }
    return readCapture(
      await page.screenshot({ animations: 'disabled', timeout: 10_000 })
    );
  } finally {
    await browser.close();
  }
}
