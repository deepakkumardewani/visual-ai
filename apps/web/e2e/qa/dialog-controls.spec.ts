import type { Locator, Page } from '@playwright/test';

import { expect, test } from '../fixtures/qa';
import { API_URL, requireEnv } from '../support/env';
import { presetTheme } from '../support/headerAudit';
import { readContrast } from '../support/pageAudits';
import {
  replaceHistoryWithSeed,
  restoreHistory,
  uniqueToken,
  type HistorySnapshot,
} from '../support/proPerksSeed';
import { gotoStudio } from '../support/studio';

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const DELETE_URL = '**/image/delete';
const HEIGHT = 900;
const WIDTHS = [375, 1440];
const THEMES = ['light', 'dark'] as const;
const MIN_TAP_PX = 44;
const MIN_TEXT_CONTRAST = 4.5;
const PRESSED_SCALE = /^matrix\(0\.97, 0, 0, 0\.97, 0, 0\)$/;
const UNSCALED = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/;
/** Nothing here may reach payments; the profile page only has to render. */
const PAYMENT_PATH = /pay|subscription|checkout|invoice|portal/i;
const isPaymentCall = ({ href, pathname }: URL) =>
  href.startsWith(API_URL) && PAYMENT_PATH.test(pathname);
/** Every store dialog that shows the shared close button, by a page that mounts it. */
const STORE_DIALOGS = [
  { path: '/create', action: 'showBuyCredits' },
  { path: '/create', action: 'showFeedback' },
  { path: '/create', action: 'showLowCredits' },
  { path: '/create', action: 'showProWelcome' },
  { path: '/create', action: 'showReferral' },
  { path: '/create', action: 'showReferralOffer' },
  { path: '/create', action: 'showSignup' },
  { path: '/profile', action: 'showCancelSubscription' },
  { path: '/profile', action: 'showDelete' },
];

const closeButton = (page: Page) => page.getByRole('button', { name: 'Close dialog' });
const transformOf = (target: Locator) =>
  target.evaluate((node) => getComputedStyle(node).transform);

async function settle(target: Locator) {
  await target.evaluate((node) =>
    Promise.all(node.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
}

/** The dialog has faded and scaled in; before that its text and boxes measure wrong. */
async function dialogArrived(page: Page) {
  const overlay = page.locator('.app-modal').last();
  await expect(overlay).toHaveCSS('opacity', '1');
  await expect(overlay.locator('.app-modal__panel')).toHaveCSS('opacity', '1');
  await expect(overlay.locator('.app-modal__panel')).toHaveCSS('transform', 'none');
}

async function contrastOf(target: Locator) {
  await settle(target);
  const ratios = (await readContrast(target)).map(({ ratio }) => ratio);
  expect(ratios.length).toBeGreaterThan(0);
  return Math.min(...ratios);
}

/**
 * Presses without clicking: the pointer leaves before the button is released. Inside a dialog it
 * stays on the panel, because a release over the backdrop counts as a click there and closes it.
 */
async function pressAndRelease(page: Page, target: Locator, whilePressed: () => Promise<void>) {
  await target.hover();
  await page.mouse.down();
  await whilePressed();
  const title = page.locator('.app-modal__title');
  if (await title.isVisible()) await title.hover();
  else await page.mouse.move(2, 2);
  await page.mouse.up();
}

async function expectPressed(page: Page, target: Locator, label: string) {
  await pressAndRelease(page, target, async () => {
    await expect.poll(() => transformOf(target), { message: label }).toMatch(PRESSED_SCALE);
  });
}

test.describe('delete image dialog', () => {
  let snapshot: HistorySnapshot | undefined;

  test.beforeEach(async ({ page }) => {
    // No test confirms a delete; this makes sure a stray click never reaches the API.
    await page.route(DELETE_URL, (route) => route.abort());
    snapshot = await replaceHistoryWithSeed(E2E_USER_ID, 1, uniqueToken());
  });

  test.afterEach(async () => {
    if (snapshot) await restoreHistory(E2E_USER_ID, snapshot);
    snapshot = undefined;
  });

  async function openDeleteDialog(page: Page, width: number) {
    await page.setViewportSize({ width, height: HEIGHT });
    await gotoStudio(page);
    const card = page.getByTestId('user-generation-card').first();
    await card.hover();
    await card.getByRole('button', { name: 'More actions' }).first().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete generation' });
    await expect(dialog).toBeVisible();
    await dialogArrived(page);
    return dialog;
  }

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      test(`@high Keep and Delete stay readable and press in ${theme} at ${width}`, async ({
        page,
      }) => {
        await presetTheme(page, theme);
        const dialog = await openDeleteDialog(page, width);
        for (const name of ['Keep', 'Delete']) {
          const button = dialog.getByRole('button', { name, exact: true });
          await page.mouse.move(2, 2);
          expect
            .soft(await contrastOf(button), `${name} rest`)
            .toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
          await button.focus();
          expect
            .soft(await contrastOf(button), `${name} focus`)
            .toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
          await button.hover();
          expect
            .soft(await contrastOf(button), `${name} hover`)
            .toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
          await expectPressed(page, button, name);
        }
        await expectPressed(page, closeButton(page), 'Close dialog');
      });
    }
  }

  test('@medium Reduced motion dims the press instead of scaling', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const dialog = await openDeleteDialog(page, 1440);
    const button = dialog.getByRole('button', { name: 'Delete', exact: true });
    await pressAndRelease(page, button, async () => {
      await expect(button).toHaveCSS('opacity', '0.8');
      expect(await transformOf(button)).toMatch(UNSCALED);
    });
  });
});

async function callDialogStore(page: Page, action: string) {
  await page.evaluate((name) => {
    type Store = Record<string, () => void>;
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: {
        config: { globalProperties: { $pinia: { _s: Map<string, Store> } } };
      };
    };
    root.__vue_app__.config.globalProperties.$pinia._s.get('dialog')![name]!();
  }, action);
}

/** Labels of the other controls in the dialog whose box the close button covers. */
function coveredControls(close: Locator) {
  return close.evaluate((button) => {
    const a = button.getBoundingClientRect();
    const others = button.parentElement!.querySelectorAll('button, a, input, textarea, select');
    return Array.from(others)
      .filter((other) => other !== button && other.checkVisibility())
      .filter((other) => {
        const b = other.getBoundingClientRect();
        return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      })
      .map(
        (other) => other.textContent?.trim() || other.getAttribute('aria-label') || other.tagName,
      );
  });
}

async function expectRoomyClose(page: Page, label: string) {
  // Buy Credits is mounted by both the header and the page, so two can be open; check the top one.
  const close = closeButton(page).last();
  await expect(close, label).toBeVisible();
  await dialogArrived(page);
  const box = (await close.boundingBox())!;
  expect.soft(box.width, `${label} width`).toBeGreaterThanOrEqual(MIN_TAP_PX);
  expect.soft(box.height, `${label} height`).toBeGreaterThanOrEqual(MIN_TAP_PX);
  expect.soft(await coveredControls(close), `${label} covered controls`).toEqual([]);
}

for (const width of WIDTHS) {
  test(`@high Every dialog's close button is 44px and covers nothing at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await page.route(isPaymentCall, (route) => route.fulfill({ status: 200, json: {} }));
    for (const { path, action } of STORE_DIALOGS) {
      await page.goto(path);
      await expect(page.getByTestId('user-menu-trigger')).toBeVisible();
      await expect(async () => {
        await callDialogStore(page, action);
        await expect(closeButton(page).last()).toBeVisible({ timeout: 1000 });
      }).toPass();
      await expectRoomyClose(page, action);
      if (process.env.DIALOG_SHOTS) {
        await page.screenshot({ path: `${process.env.DIALOG_SHOTS}/${action}-${width}.png` });
      }
    }
    await gotoStudio(page);
    await page.keyboard.press('Shift+?');
    await expectRoomyClose(page, 'keyboard shortcuts');
  });
}

for (const theme of THEMES) {
  for (const path of ['/create', '/library']) {
    test(`@high Free pill is readable in ${theme} on ${path}`, async ({ page }) => {
      await presetTheme(page, theme);
      await page.goto(path);
      await page.getByTestId('user-menu-trigger').click();
      const pill = page.getByTestId('plan-pill');
      await expect(pill).toHaveText('Free');
      await expect(page.getByTestId('user-menu-panel')).toHaveCSS('opacity', '1');
      await page.mouse.move(2, 2);
      expect.soft(await contrastOf(pill), 'rest').toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      await pill.hover();
      expect.soft(await contrastOf(pill), 'hover').toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      await pill.focus();
      expect.soft(await contrastOf(pill), 'focus').toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      await expectPressed(page, pill, 'plan pill');
    });
  }
}
