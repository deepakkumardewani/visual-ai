/** Deleting an output from a tool's pane, with the delete itself answered in the browser. */
import { expect, type Locator, type Page } from '@playwright/test';

import { E2E_WEB_ORIGIN } from './env';

/** Videos and tool images are deleted by id; sketches are image records with their own endpoint. */
const DELETE_URL = /\/media\/assets\/[^/?]+$|\/image\/delete\/?$/;
const HEADERS = {
  'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, DELETE, OPTIONS',
};

/** What the browser and the app log when a stubbed delete is refused. */
export const REFUSED_DELETE_ERRORS = [/status of 500|→ 500|delete(Media|Image) failed/];

export interface DeleteStub {
  /** Accepted deletes. */
  accepted: () => number;
  failNext: () => void;
}

/** Register after the library stub. No delete reaches the API, so no stored file is removed. */
export async function stubDeletes(page: Page): Promise<DeleteStub> {
  let accepted = 0;
  let shouldFail = false;
  await page.route(DELETE_URL, (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: HEADERS });
    if (method !== 'DELETE') return route.fallback();
    if (shouldFail) {
      shouldFail = false;
      return route.fulfill({ status: 500, headers: HEADERS, json: { message: 'Delete failed' } });
    }
    accepted += 1;
    return route.fulfill({ status: 200, headers: HEADERS, json: { message: 'Deleted' } });
  });
  return {
    accepted: () => accepted,
    failNext: () => {
      shouldFail = true;
    },
  };
}

export const moreButton = (page: Page, title: string) =>
  page.getByRole('button', { name: `More actions for ${title}` });

/** From the keyboard, as the focus afterwards matters; resolves once the toast has answered. */
export async function deleteOutput(page: Page, title: string, answer: string | RegExp = 'Deleted') {
  await moreButton(page, title).focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('row-menu-delete').press('Enter');
  await page.getByTestId('library-delete-confirm').press('Enter');
  const toast = page.getByRole('status').filter({ hasText: answer });
  await expect(toast).toBeVisible();
  // Left over from the "ready" toast, it would act on the file that is gone.
  await expect(toast.getByRole('button')).toHaveCount(0);
  await expect(page.getByTestId('library-delete-confirm')).toHaveCount(0);
}

/** Focus settles a frame after the dialog closes, and has to stay there. */
export async function expectFocusOn(page: Page, target: Locator) {
  await expect(target).toBeFocused();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect(target).toBeFocused();
}
