import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PLAN } from '@visual-ai/shared';

const mocks = vi.hoisted(() => ({
  createCheckoutSession: vi.fn(),
  fetchCheckoutStatus: vi.fn(),
  createSubscriptionSession: vi.fn(),
  openDodoCheckout: vi.fn(),
}));

vi.mock('./checkoutClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./checkoutClient')>();
  return {
    ...actual,
    createCheckoutSession: mocks.createCheckoutSession,
    createSubscriptionSession: mocks.createSubscriptionSession,
    fetchCheckoutStatus: mocks.fetchCheckoutStatus,
  };
});
vi.mock('./dodoOverlay', () => ({ openDodoCheckout: mocks.openDodoCheckout }));

import { useAppStore } from '@/stores/app';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import { AlreadySubscribedClientError, CheckoutClientError } from './checkoutClient';
import { PAYMENT_TOAST } from './constants';
import { usePurchase } from './usePurchase';

describe('usePurchase.subscribe welcome trigger', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.createSubscriptionSession.mockReset();
    mocks.createCheckoutSession.mockReset();
    mocks.fetchCheckoutStatus.mockReset();
    mocks.createCheckoutSession.mockResolvedValue({
      checkoutUrl: 'https://checkout.test/p',
      sessionId: 'sess_pack',
    });
    mocks.openDodoCheckout.mockReset();
    mocks.createSubscriptionSession.mockResolvedValue({
      checkoutUrl: 'https://checkout.test/s',
      sessionId: 'sess_sub',
    });
    mocks.openDodoCheckout.mockResolvedValue('closed');
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens the welcome dialog once, without the subscribed toast, when Pro is confirmed', async () => {
    const userStore = useUserStore();
    let calls = 0;
    vi.spyOn(userStore, 'getUserDetails').mockImplementation(async () => {
      calls += 1;
      if (calls === 2) userStore.plan = PLAN.PRO;
    });
    const showProWelcome = vi.spyOn(useDialogStore(), 'showProWelcome');

    const pending = usePurchase().subscribe();
    await vi.runAllTimersAsync();

    expect(await pending).toBe('succeeded');
    expect(showProWelcome).toHaveBeenCalledTimes(1);
    expect(useDialogStore().showProWelcomeDialog).toBe(true);
    expect(useAppStore().snackbar).toBe(false);
  });

  it('shows only the processing toast when Pro is not confirmed before the timeout', async () => {
    vi.spyOn(useUserStore(), 'getUserDetails').mockResolvedValue(undefined);

    const pending = usePurchase().subscribe();
    await vi.runAllTimersAsync();

    expect(await pending).toBe('timeout');
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.SUBSCRIPTION_PROCESSING);
  });

  it('does not open the welcome dialog when the user is already Pro', async () => {
    mocks.createSubscriptionSession.mockRejectedValue(new AlreadySubscribedClientError());

    const outcome = await usePurchase().subscribe();

    expect(outcome).toBe('already_pro');
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.ALREADY_PRO);
  });

  it('does not open the welcome dialog when checkout creation fails', async () => {
    mocks.createSubscriptionSession.mockRejectedValue(new CheckoutClientError('boom'));

    const outcome = await usePurchase().subscribe();

    expect(outcome).toBe('failed');
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.CHECKOUT_UNAVAILABLE);
  });
});

describe('usePurchase.start (credit packs)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.createCheckoutSession.mockReset();
    mocks.fetchCheckoutStatus.mockReset();
    mocks.openDodoCheckout.mockReset();
    mocks.createCheckoutSession.mockResolvedValue({
      checkoutUrl: 'https://checkout.test/p',
      sessionId: 'sess_pack',
    });
    mocks.openDodoCheckout.mockResolvedValue('closed');
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes the user and shows the success toast when the pack succeeds', async () => {
    const getUserDetails = vi.spyOn(useUserStore(), 'getUserDetails').mockResolvedValue(undefined);
    mocks.fetchCheckoutStatus
      .mockResolvedValueOnce({ status: 'pending' })
      .mockResolvedValueOnce({ status: 'succeeded' });

    const pending = usePurchase().start('pack_small' as never);
    await vi.runAllTimersAsync();

    expect(await pending).toBe('succeeded');
    expect(getUserDetails).toHaveBeenCalledTimes(1);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.SUCCESS);
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
  });

  it('reports failure when the checkout fails', async () => {
    mocks.fetchCheckoutStatus.mockResolvedValue({ status: 'failed' });

    const pending = usePurchase().start('pack_small' as never);
    await vi.runAllTimersAsync();

    expect(await pending).toBe('failed');
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.FAILED);
  });

  it('times out with the processing toast when the status stays pending', async () => {
    mocks.fetchCheckoutStatus.mockResolvedValue({ status: 'pending' });

    const pending = usePurchase().start('pack_small' as never);
    await vi.runAllTimersAsync();

    expect(await pending).toBe('timeout');
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.PROCESSING);
  });

  it('shows the unavailable toast when the session cannot be created', async () => {
    mocks.createCheckoutSession.mockRejectedValue(new CheckoutClientError('boom'));

    expect(await usePurchase().start('pack_small' as never)).toBe('failed');
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.CHECKOUT_UNAVAILABLE);
  });

  it('ignores a second purchase while one is in flight', async () => {
    mocks.fetchCheckoutStatus.mockResolvedValue({ status: 'failed' });
    const purchase = usePurchase();

    const first = purchase.start('pack_small' as never);
    expect(await purchase.start('pack_small' as never)).toBe('cancelled');
    await vi.runAllTimersAsync();
    await first;
  });
});
