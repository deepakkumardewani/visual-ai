import { ref } from 'vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import type { CreditPackId } from '@visual-ai/shared';

import {
  AlreadySubscribedClientError,
  CheckoutClientError,
  createCheckoutSession,
  createSubscriptionSession,
  fetchCheckoutStatus,
  type CheckoutSessionStatus,
} from './checkoutClient';
import { PAYMENT_POLL_INTERVAL_MS, PAYMENT_POLL_TIMEOUT_MS, PAYMENT_TOAST } from './constants';
import { openDodoCheckout } from './dodoOverlay';
import { showPaymentToast as showToast } from './paymentToast';
import { clearPendingCheckout, savePendingCheckout } from './pendingCheckout';

export type PurchaseOutcome = 'succeeded' | 'failed' | 'timeout' | 'cancelled';
export type SubscribeOutcome = PurchaseOutcome | 'already_pro';

const isPurchasing = ref(false);

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function pollUntilTerminal(sessionId: string): Promise<CheckoutSessionStatus> {
  const deadline = Date.now() + PAYMENT_POLL_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const { status } = await fetchCheckoutStatus(sessionId);
    if (status === 'succeeded' || status === 'failed') {
      return status;
    }
    await sleep(PAYMENT_POLL_INTERVAL_MS);
  }

  return 'pending';
}

async function pollUntilPro(): Promise<boolean> {
  const userStore = useUserStore();
  const deadline = Date.now() + PAYMENT_POLL_TIMEOUT_MS;

  while (Date.now() < deadline) {
    await userStore.getUserDetails();
    if (userStore.isPro) return true;
    await sleep(PAYMENT_POLL_INTERVAL_MS);
  }

  return false;
}

export function usePurchase() {
  async function start(packId: CreditPackId): Promise<PurchaseOutcome> {
    if (isPurchasing.value) {
      return 'cancelled';
    }

    isPurchasing.value = true;
    const userStore = useUserStore();

    try {
      const { checkoutUrl, sessionId } = await createCheckoutSession(packId);
      // Dodo may redirect the whole page back; the return handler needs to know what was bought.
      savePendingCheckout({ kind: 'pack', sessionId });
      await openDodoCheckout(checkoutUrl);

      const terminal = await pollUntilTerminal(sessionId);
      clearPendingCheckout();

      if (terminal === 'succeeded') {
        await userStore.getUserDetails();
        showToast(PAYMENT_TOAST.SUCCESS);
        return 'succeeded';
      }

      if (terminal === 'failed') {
        showToast(PAYMENT_TOAST.FAILED);
        return 'failed';
      }

      showToast(PAYMENT_TOAST.PROCESSING);
      return 'timeout';
    } catch (error) {
      if (error instanceof CheckoutClientError) {
        showToast(PAYMENT_TOAST.CHECKOUT_UNAVAILABLE);
      }
      return 'failed';
    } finally {
      isPurchasing.value = false;
    }
  }

  /** Pro is granted by the signed webhook, so we poll the user record rather than the checkout status. */
  async function subscribe(): Promise<SubscribeOutcome> {
    if (isPurchasing.value) {
      return 'cancelled';
    }

    isPurchasing.value = true;

    try {
      const { checkoutUrl, sessionId } = await createSubscriptionSession();
      savePendingCheckout({ kind: 'subscription', sessionId });
      await openDodoCheckout(checkoutUrl);

      const becamePro = await pollUntilPro();
      clearPendingCheckout();
      if (becamePro) {
        // The welcome dialog replaces the subscribed toast.
        useDialogStore().showProWelcome();
        return 'succeeded';
      }

      showToast(PAYMENT_TOAST.SUBSCRIPTION_PROCESSING);
      return 'timeout';
    } catch (error) {
      if (error instanceof AlreadySubscribedClientError) {
        showToast(PAYMENT_TOAST.ALREADY_PRO);
        return 'already_pro';
      }
      if (error instanceof CheckoutClientError) {
        showToast(PAYMENT_TOAST.CHECKOUT_UNAVAILABLE);
      }
      return 'failed';
    } finally {
      isPurchasing.value = false;
    }
  }

  return { start, subscribe, isPurchasing };
}
