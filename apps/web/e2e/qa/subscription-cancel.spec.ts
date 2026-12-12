import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';

import { clerk } from '@clerk/testing/playwright';
import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/qa';
import { API_URL, requireEnv } from '../support/env';
import { expectPlanPill } from '../support/planPill';
import { activateProViaWebhook, sendSubscriptionWebhook } from '../support/proWebhook';
import { resetToFree } from '../support/subscriptionState';

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const TEST_RUN = randomUUID().slice(0, 8);
const PROFILE_URL = '/profile?tab=user';
const CANCEL_ROUTE = '**/payments/subscription/cancel';
const RESUME_ROUTE = '**/payments/subscription/resume';
const HTTP_OK = 200;
const HTTP_BAD_GATEWAY = 502;
const SHOT_DIR = 'test-results/qa/subscription-cancel';

type PlanStatus = { plan: string; cancelAtPeriodEnd: boolean };

async function readStatus(page: Page): Promise<PlanStatus> {
  await clerk.loaded({ page });
  const token = await page.evaluate(async () => {
    const t = await window.Clerk.session?.getToken();
    if (!t) throw new Error('[e2e] Clerk session token unavailable');
    return t;
  });
  const res = await page.request.get(`${API_URL}/users/${E2E_USER_ID}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok(), `GET /users failed: ${res.status()}`).toBeTruthy();
  const user = (await res.json()) as PlanStatus;
  return { plan: user.plan, cancelAtPeriodEnd: user.cancelAtPeriodEnd };
}

/** Stubs cancel/resume: no Dodo call; the provider's effect arrives as the signed webhook it would send. */
async function stubProviderChange(page: Page, subscriptionId: string) {
  await page.route(CANCEL_ROUTE, async (route) => {
    const res = await sendSubscriptionWebhook(page, {
      type: 'subscription.cancelled',
      userId: E2E_USER_ID,
      subscriptionId,
    });
    expect(res.status()).toBe(HTTP_OK);
    await route.fulfill({ status: HTTP_OK, json: { cancelAtPeriodEnd: true } });
  });
  await page.route(RESUME_ROUTE, async (route) => {
    const res = await sendSubscriptionWebhook(page, {
      type: 'subscription.active',
      userId: E2E_USER_ID,
      subscriptionId,
    });
    expect(res.status()).toBe(HTTP_OK);
    await route.fulfill({ status: HTTP_OK, json: { cancelAtPeriodEnd: false } });
  });
}

async function openProfileAsPro(page: Page, subscriptionId: string) {
  const res = await activateProViaWebhook(page, E2E_USER_ID, subscriptionId);
  expect(res.status()).toBe(HTTP_OK);
  await page.goto(PROFILE_URL);
  await expect(page.getByTestId('profile-pro-status')).toContainText('Renews on');
}

async function cancelViaDialog(page: Page) {
  await page.getByTestId('cancel-subscription').click();
  const dialog = page.getByTestId('cancel-subscription-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Pro stays active until');
  await page.getByTestId('cancel-subscription-confirm').click();
}

async function shot(page: Page, name: string) {
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage: true });
}

test.describe('Subscription cancel', () => {
  // One shared Clerk user whose plan is mutated: tests must run one at a time.
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async () => {
    await resetToFree(E2E_USER_ID);
  });

  test.afterEach(async () => {
    await resetToFree(E2E_USER_ID);
  });

  test('@critical Pro user cancels from Profile and keeps Pro until period end', async ({
    page,
  }) => {
    const subId = `sub_e2e_${TEST_RUN}_cancel`;
    await stubProviderChange(page, subId);
    await openProfileAsPro(page, subId);

    await cancelViaDialog(page);

    const status = page.getByTestId('profile-pro-status');
    await expect(status).toContainText('Pro ends on');
    await expect(page.getByTestId('keep-pro')).toBeVisible();
    await expect(page.getByTestId('cancel-subscription')).toHaveCount(0);
    await expect(page.getByTestId('cancel-subscription-dialog')).toBeHidden();
    expect(await readStatus(page)).toEqual({ plan: 'pro', cancelAtPeriodEnd: true });
    await shot(page, 'cancelled-pending');
  });

  test('@high Keep Pro reverses cancellation', async ({ page }) => {
    const subId = `sub_e2e_${TEST_RUN}_keep`;
    await stubProviderChange(page, subId);
    await openProfileAsPro(page, subId);
    await cancelViaDialog(page);
    await expect(page.getByTestId('keep-pro')).toBeVisible();

    await page.getByTestId('keep-pro').click();

    await expect(page.getByTestId('profile-pro-status')).toContainText('Renews on');
    await expect(page.getByTestId('cancel-subscription')).toBeVisible();
    await expect(page.getByTestId('keep-pro')).toHaveCount(0);
    expect(await readStatus(page)).toEqual({ plan: 'pro', cancelAtPeriodEnd: false });
    await shot(page, 'kept-pro');
  });

  test.describe('provider failure', () => {
    test.use({
      expectedConsoleErrors: [
        /ERROR api \w+ \S+ → 502|cancelSubscription failed|status of 502 \(Bad Gateway\)/,
      ],
    });

    test('@high provider failure leaves state unchanged', async ({ page }) => {
      await page.route(CANCEL_ROUTE, (route) =>
        route.fulfill({
          status: HTTP_BAD_GATEWAY,
          json: { message: 'Provider unavailable' },
        }),
      );
      await openProfileAsPro(page, `sub_e2e_${TEST_RUN}_fail`);

      await cancelViaDialog(page);

      await expect(page.getByText('Could not cancel your subscription right now')).toBeVisible();
      await expect(page.getByTestId('cancel-subscription-dialog')).toBeVisible();
      await expect(page.getByTestId('profile-pro-status')).toContainText('Renews on');
      await expect(page.getByTestId('keep-pro')).toHaveCount(0);
      expect(await readStatus(page)).toEqual({ plan: 'pro', cancelAtPeriodEnd: false });
      await shot(page, 'cancel-failed');
    });
  });

  test('@medium free user sees no cancel control', async ({ page }) => {
    await page.goto(PROFILE_URL);
    await expectPlanPill(page, 'Free');
    expect(await readStatus(page)).toMatchObject({ plan: 'free' });

    await expect(page.getByTestId('profile-pro-status')).toHaveCount(0);
    await expect(page.getByTestId('cancel-subscription')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel subscription' })).toHaveCount(0);
  });

  test('@high cancelled state survives reload and a later expired webhook returns to free', async ({
    page,
  }) => {
    const subId = `sub_e2e_${TEST_RUN}_expire`;
    await stubProviderChange(page, subId);
    await openProfileAsPro(page, subId);
    await cancelViaDialog(page);
    await expect(page.getByTestId('profile-pro-status')).toContainText('Pro ends on');

    await page.reload();
    await expect(page.getByTestId('profile-pro-status')).toContainText('Pro ends on');
    await expect(page.getByTestId('keep-pro')).toBeVisible();

    const expired = await sendSubscriptionWebhook(page, {
      type: 'subscription.expired',
      userId: E2E_USER_ID,
      subscriptionId: subId,
    });
    expect(expired.status()).toBe(HTTP_OK);
    expect(await readStatus(page)).toEqual({ plan: 'free', cancelAtPeriodEnd: false });

    await page.reload();
    await expectPlanPill(page, 'Free');
    await expect(page.getByTestId('profile-pro-status')).toHaveCount(0);
    await expect(page.getByTestId('cancel-subscription')).toHaveCount(0);
    await shot(page, 'expired-free');
  });
});
