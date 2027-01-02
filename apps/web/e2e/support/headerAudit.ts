import type { Locator, Page } from '@playwright/test';

const PROFILE_URL = /\/users\/user_[^/?]+(\?.*)?$/;
const THEME_KEY = 'visual-ai-theme';

/** Shows the signed-in user as Pro in this browser only; the database and payments are untouched. */
export async function simulatePro(page: Page) {
  await page.route(PROFILE_URL, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    return route.fulfill({ response, json: { ...body, plan: 'pro' } });
  });
}

/** Applies before the first paint of every later navigation. */
export async function presetTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    THEME_KEY,
    String(theme === 'dark'),
  ] as const);
}

/**
 * Clicks the trigger and records the `transform` of the panel and its wrappers on every frame of its entrance, so a slide
 * is caught even though it is gone by the time a screenshot is taken.
 */
export async function entranceTransforms(trigger: Locator, panelTestId: string): Promise<string[]> {
  return trigger.evaluate(async (button, testId) => {
    const RECORD_MS = 300;
    const seen = new Set<string>();
    const start = performance.now();
    (button as HTMLElement).click();
    while (performance.now() - start < RECORD_MS) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      let node = document.querySelector(`[data-testid="${testId}"]`);
      // The animated element can be a wrapper around the panel, so read its ancestors too.
      while (node && node !== document.body) {
        seen.add(getComputedStyle(node).transform);
        node = node.parentElement;
      }
    }
    return [...seen];
  }, panelTestId);
}
