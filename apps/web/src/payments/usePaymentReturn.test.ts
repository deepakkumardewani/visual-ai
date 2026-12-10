import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';

const mocks = vi.hoisted(() => ({ fetchCheckoutStatus: vi.fn() }));

vi.mock('./checkoutClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./checkoutClient')>();
  return { ...actual, fetchCheckoutStatus: mocks.fetchCheckoutStatus };
});

import { useAppStore } from '@/stores/app';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import { PLAN } from '@visual-ai/shared';

import { PAYMENT_TOAST, PENDING_CHECKOUT_STORAGE_KEY } from './constants';
import { savePendingCheckout } from './pendingCheckout';
import { isPaymentProcessing, settlePaymentReturn, usePaymentReturn } from './usePaymentReturn';

const Blank = defineComponent({ render: () => h('div') });

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/create/:feature?', component: Blank },
      { path: '/profile', component: Blank },
    ],
  });
}

async function mountAt(router: Router, url: string) {
  await router.push(url);
  await router.isReady();
  const Host = defineComponent({
    setup() {
      usePaymentReturn();
      return () => h('div');
    },
  });
  mount(Host, { global: { plugins: [router] } });
}

function signedInUser() {
  const userStore = useUserStore();
  userStore.userId = 'user_1';
  return userStore;
}

describe('usePaymentReturn', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.fetchCheckoutStatus.mockReset();
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('strips payment_id, status and email but keeps the origin route and other params', async () => {
    const router = makeRouter();
    const userStore = signedInUser();
    vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);

    await mountAt(
      router,
      '/create/remove_bg?payment_id=test_x&status=succeeded&email=a%40b.c&tab=history',
    );
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/create/remove_bg');
    expect(router.currentRoute.value.query).toEqual({ tab: 'history' });
    await vi.runAllTimersAsync();
  });

  it('does nothing on a normal visit', async () => {
    const router = makeRouter();
    await mountAt(router, '/create/remove_bg?tab=history');
    await flushPromises();

    expect(router.currentRoute.value.query).toEqual({ tab: 'history' });
    expect(useAppStore().snackbar).toBe(false);
    expect(isPaymentProcessing.value).toBe(false);
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
  });

  it('opens the Pro welcome dialog once when a redirect return confirms a subscription', async () => {
    const router = makeRouter();
    const userStore = signedInUser();
    vi.spyOn(userStore, 'getUserDetails').mockImplementation(async () => {
      userStore.plan = PLAN.PRO;
    });
    const showProWelcome = vi.spyOn(useDialogStore(), 'showProWelcome');

    await mountAt(router, '/profile?payment_id=pay_1&status=succeeded&subscription_id=sub_1');
    await vi.runAllTimersAsync();

    expect(showProWelcome).toHaveBeenCalledTimes(1);
    expect(useDialogStore().showProWelcomeDialog).toBe(true);
    expect(useAppStore().snackbar).toBe(false);
  });

  it('keeps the welcome dialog closed for a failed redirect return', async () => {
    const router = makeRouter();
    signedInUser();

    await mountAt(router, '/profile?payment_id=pay_1&status=failed');
    await vi.runAllTimersAsync();

    expect(useDialogStore().showProWelcomeDialog).toBe(false);
  });

  it('shows a failure toast and does not poll when the payment failed', async () => {
    const router = makeRouter();
    const userStore = signedInUser();
    const getUserDetails = vi.spyOn(userStore, 'getUserDetails');

    await mountAt(router, '/profile?payment_id=pay_1&status=failed');
    await flushPromises();

    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.FAILED);
    expect(getUserDetails).not.toHaveBeenCalled();
    expect(isPaymentProcessing.value).toBe(false);
  });
});

describe('settlePaymentReturn', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.fetchCheckoutStatus.mockReset();
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows "Payment processing…" until the plan flips to Pro, then the Pro welcome dialog', async () => {
    savePendingCheckout({ kind: 'subscription', sessionId: 'sess_sub' });
    const userStore = signedInUser();
    let calls = 0;
    vi.spyOn(userStore, 'getUserDetails').mockImplementation(async () => {
      calls += 1;
      if (calls === 3) userStore.plan = PLAN.PRO;
    });

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: false,
      paymentId: 'pay_1',
    });
    expect(isPaymentProcessing.value).toBe(true);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.RETURN_PROCESSING);

    await vi.runAllTimersAsync();

    expect(await settled).toBe('confirmed');
    expect(calls).toBe(3);
    expect(isPaymentProcessing.value).toBe(false);
    expect(useDialogStore().showProWelcomeDialog).toBe(true);
    expect(sessionStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY)).toBeNull();
  });

  it('waits for the signed-in user before polling', async () => {
    const userStore = useUserStore();
    const getUserDetails = vi.spyOn(userStore, 'getUserDetails').mockImplementation(async () => {
      userStore.plan = PLAN.PRO;
    });

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: true,
      paymentId: null,
    });
    await vi.advanceTimersByTimeAsync(3000);
    expect(getUserDetails).not.toHaveBeenCalled();

    userStore.userId = 'user_1';
    await vi.runAllTimersAsync();

    expect(await settled).toBe('confirmed');
    expect(getUserDetails).toHaveBeenCalledTimes(1);
  });

  it('confirms a credit pack from the checkout status, then refreshes credits', async () => {
    savePendingCheckout({ kind: 'pack', sessionId: 'sess_pack' });
    const userStore = signedInUser();
    const getUserDetails = vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);
    mocks.fetchCheckoutStatus
      .mockResolvedValueOnce({ status: 'pending' })
      .mockResolvedValueOnce({ status: 'succeeded', credits: 300 });

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: false,
      paymentId: 'pay_1',
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('confirmed');
    expect(mocks.fetchCheckoutStatus).toHaveBeenCalledWith('sess_pack');
    expect(getUserDetails).toHaveBeenCalledTimes(1);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.SUCCESS);
  });

  it('keeps polling through transient errors', async () => {
    savePendingCheckout({ kind: 'pack', sessionId: 'sess_pack' });
    const userStore = signedInUser();
    vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);
    mocks.fetchCheckoutStatus
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ status: 'succeeded' });

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: false,
      paymentId: 'pay_1',
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('confirmed');
  });

  it('gives up at the time cap and leaves a processing toast', async () => {
    const userStore = signedInUser();
    const getUserDetails = vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: true,
      paymentId: null,
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('timeout');
    // 1s, 2s, 4s then 8s steps across the 90s cap: a bounded number of refetches.
    expect(getUserDetails.mock.calls.length).toBeLessThanOrEqual(15);
    expect(isPaymentProcessing.value).toBe(false);
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.RETURN_PROCESSING);
  });

  it('without a remembered checkout, confirms only once our receipt for that payment exists', async () => {
    const userStore = signedInUser();
    let calls = 0;
    vi.spyOn(userStore, 'getUserDetails').mockImplementation(async () => {
      calls += 1;
      if (calls === 2) {
        userStore.payments = [
          { providerPaymentId: 'pay_real', transactionId: 'pay_real' },
        ] as never;
      }
    });

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: false,
      paymentId: 'pay_real',
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('confirmed');
    // Neutral copy: we can't tell whether credits or Pro were bought.
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.RETURN_CONFIRMED);
  });

  it('never claims success for a payment id we have no receipt for', async () => {
    const userStore = signedInUser();
    vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: false,
      paymentId: 'test_x',
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('timeout');
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.RETURN_PROCESSING);
  });

  it.each(['failed', 'cancelled'] as const)(
    'a %s subscription return shows no welcome dialog',
    async (status) => {
      const userStore = signedInUser();
      const getUserDetails = vi.spyOn(userStore, 'getUserDetails');

      const result = await settlePaymentReturn({
        status,
        isSubscription: true,
        paymentId: 'pay_1',
      });

      expect(result).toBe('failed');
      expect(getUserDetails).not.toHaveBeenCalled();
      expect(useDialogStore().showProWelcomeDialog).toBe(false);
    },
  );

  it('shows no welcome dialog when a subscription return is still processing at the cap', async () => {
    const userStore = signedInUser();
    vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: true,
      paymentId: null,
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('timeout');
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
  });

  it('shows the success toast, not the welcome dialog, for a confirmed credit pack', async () => {
    savePendingCheckout({ kind: 'pack', sessionId: 'sess_pack' });
    const userStore = signedInUser();
    vi.spyOn(userStore, 'getUserDetails').mockResolvedValue(undefined);
    mocks.fetchCheckoutStatus.mockResolvedValueOnce({ status: 'succeeded', credits: 300 });

    const settled = settlePaymentReturn({
      status: 'succeeded',
      isSubscription: false,
      paymentId: 'pay_1',
    });
    await vi.runAllTimersAsync();

    expect(await settled).toBe('confirmed');
    expect(useAppStore().snackbarText).toBe(PAYMENT_TOAST.SUCCESS);
    expect(useDialogStore().showProWelcomeDialog).toBe(false);
  });
});
