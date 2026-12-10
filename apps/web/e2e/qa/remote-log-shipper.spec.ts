// Base fixtures, not qa: the triggered errors print console.error, which qa's consoleGuard rejects.
// The enabled path needs VITE_REMOTE_LOGS=true, which only the e2e-preview build sets, so it runs
// under E2E_SERVER=prod. The always-running dev server (.env.local) asserts the disabled case.
// POST /logs is fulfilled by page.route and never reaches the API or Axiom.
import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/base';
import { API_URL } from '../support/env';

const LOGS_URL = `${API_URL}/logs`;
const IS_PROD_PREVIEW = process.env.E2E_SERVER === 'prod';
const EXPECTED_RELEASE = 'e2e';
const PAGE_PATH = '/';
// Shipper flushes every 5s; wait past it so a missing timer flush cannot hide as a pass.
const FLUSH_INTERVAL_MS = 5_000;
const FLUSH_SLACK_MS = 3_000;
// A hide flush must beat the 5s timer, proving it came from pagehide/visibility, not the timer.
const HIDE_FLUSH_TIMEOUT_MS = 3_000;
const ENQUEUE_SETTLE_MS = 200;

type ShippedEvent = {
  level: string;
  scope: string;
  message: string;
  stack?: string;
  timestamp: string;
  route: string;
  release: string;
  userAgent: string;
  source?: string;
};

type LogsRecorder = { events: ShippedEvent[]; contentTypes: string[] };

async function recordLogs(page: Page): Promise<LogsRecorder> {
  const recorder: LogsRecorder = { events: [], contentTypes: [] };
  await page.route(LOGS_URL, async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      const body = JSON.parse(request.postData() ?? '{}') as { events?: ShippedEvent[] };
      recorder.events.push(...(body.events ?? []));
      recorder.contentTypes.push(request.headers()['content-type'] ?? '');
    }
    await route.fulfill({
      status: 204,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
    });
  });
  return recorder;
}

/** Fires an uncaught error from a timer and an unhandled rejection on a URL carrying a query. */
async function triggerErrors(page: Page, tag: string): Promise<void> {
  await page.evaluate((id) => {
    setTimeout(() => {
      throw new Error(`e2e-uncaught-${id}`);
    }, 0);
    history.pushState({}, '', `${location.pathname}?token=secret-${id}`);
    void Promise.reject(new Error(`e2e-rejection-${id}`));
  }, tag);
}

/** Simulates the tab going to the background: the shipper listens to both events. */
async function hidePage(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
  });
}

test.describe('remote log shipper', () => {
  test.describe('disabled (dev server, VITE_REMOTE_LOGS unset)', () => {
    test.skip(IS_PROD_PREVIEW, 'dev-server build has remote logs off; prod preview has them on');

    test('@critical sends no /logs request after errors, timer and page hide', async ({ page }) => {
      const logs = await recordLogs(page);
      const logRequests: string[] = [];
      page.on('request', (request) => {
        if (request.url().startsWith(LOGS_URL)) logRequests.push(request.url());
      });
      await page.goto(PAGE_PATH);

      await triggerErrors(page, 'disabled');
      await page.waitForTimeout(FLUSH_INTERVAL_MS + FLUSH_SLACK_MS);
      await hidePage(page);
      await page.waitForTimeout(FLUSH_SLACK_MS);

      expect(logRequests).toEqual([]);
      expect(logs.events).toEqual([]);
    });
  });

  test.describe('enabled (E2E_SERVER=prod, VITE_REMOTE_LOGS=true)', () => {
    test.skip(!IS_PROD_PREVIEW, 'needs the e2e-preview build: run with E2E_SERVER=prod');

    test('@critical ships an uncaught error and an unhandled rejection within one flush', async ({
      page,
    }) => {
      const logs = await recordLogs(page);
      await page.goto(PAGE_PATH);

      await triggerErrors(page, 'batch');

      await expect
        .poll(() => logs.events.length, { timeout: FLUSH_INTERVAL_MS + FLUSH_SLACK_MS })
        .toBeGreaterThanOrEqual(2);
      const uncaught = logs.events.find((e) => e.message.includes('e2e-uncaught-batch'));
      const rejection = logs.events.find((e) => e.message.includes('e2e-rejection-batch'));

      expect(uncaught).toMatchObject({
        level: 'error',
        source: 'window.error',
        release: EXPECTED_RELEASE,
        route: PAGE_PATH,
      });
      expect(rejection).toMatchObject({
        level: 'error',
        source: 'unhandledrejection',
        release: EXPECTED_RELEASE,
        // pathname only: the ?token=... query must not be shipped
        route: PAGE_PATH,
      });
      expect(rejection?.stack).toContain('e2e-rejection-batch');
      expect(Date.parse(rejection?.timestamp ?? '')).not.toBeNaN();
      expect(rejection?.userAgent).toBeTruthy();
      expect(JSON.stringify(logs.events)).not.toContain('secret-batch');
      expect(logs.contentTypes[0]).toContain('application/json');
    });

    test('@critical flushes a pending event immediately when the page is hidden', async ({
      page,
    }) => {
      const logs = await recordLogs(page);
      await page.goto(PAGE_PATH);

      await triggerErrors(page, 'hide');
      // Let the error handlers enqueue before hiding.
      await page.waitForTimeout(ENQUEUE_SETTLE_MS);
      await hidePage(page);

      // Faster than the 5s timer, so the delivery came from the hide flush (sendBeacon).
      await expect
        .poll(() => logs.events.some((e) => e.message.includes('e2e-rejection-hide')), {
          timeout: HIDE_FLUSH_TIMEOUT_MS,
        })
        .toBe(true);
      expect(logs.contentTypes[0]).toContain('text/plain');
      expect(logs.events.every((e) => e.release === EXPECTED_RELEASE)).toBe(true);
    });
  });
});
