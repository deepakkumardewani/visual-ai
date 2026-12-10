import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { useAppStore } from '@/stores/app';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import { createLogger } from '@/utils/logger';

import { fetchCheckoutStatus } from './checkoutClient';
import { PAYMENT_TOAST } from './constants';
import {
  pollWithBackoff,
  readPaymentReturn,
  stripPaymentReturnParams,
  type PaymentReturn,
  type PollCheckResult,
  type PollResult,
} from './paymentReturn';
import { showPaymentToast } from './paymentToast';
import { clearPendingCheckout, loadPendingCheckout, type PendingCheckout } from './pendingCheckout';

const log = createLogger('payment-return');

/** True while a returned checkout waits for its webhook; the header shows "Payment processing…". */
export const isPaymentProcessing = ref(false);

type UserStore = ReturnType<typeof useUserStore>;

/** Subscriptions are confirmed by the plan flipping to Pro on the refreshed user record. */
async function checkSubscription(userStore: UserStore): Promise<PollCheckResult> {
  await userStore.getUserDetails();
  return userStore.isPro ? 'confirmed' : 'pending';
}

/** Packs are confirmed by the checkout session status, then the user record is refreshed. */
async function checkPack(userStore: UserStore, sessionId: string): Promise<PollCheckResult> {
  const { status } = await fetchCheckoutStatus(sessionId);
  if (status === 'pending') return 'pending';
  await userStore.getUserDetails();
  return status === 'succeeded' ? 'confirmed' : 'failed';
}

function isSubscriptionReturn(pending: PendingCheckout | null, returned: PaymentReturn): boolean {
  return pending ? pending.kind === 'subscription' : returned.isSubscription;
}

/** No remembered checkout (new tab, storage blocked): wait for the webhook's receipt row. */
async function checkReceipt(
  userStore: UserStore,
  paymentId: string | null,
): Promise<PollCheckResult> {
  await userStore.getUserDetails();
  // Dodo receipts store the provider payment id as transactionId.
  const recorded = userStore.payments.some((payment) => payment.transactionId === paymentId);
  return paymentId && recorded ? 'confirmed' : 'pending';
}

function checkFor(pending: PendingCheckout | null, returned: PaymentReturn) {
  const userStore = useUserStore();
  const isSubscription = isSubscriptionReturn(pending, returned);

  return async (): Promise<PollCheckResult> => {
    // The return lands before Clerk resolves the user; keep waiting instead of failing.
    if (!userStore.userId) return 'pending';
    try {
      if (isSubscription) return await checkSubscription(userStore);
      if (pending) return await checkPack(userStore, pending.sessionId);
      return await checkReceipt(userStore, returned.paymentId);
    } catch (error) {
      log.warn('Payment confirmation check failed; retrying', { error });
      return 'pending';
    }
  };
}

function resultToast(result: PollResult, pending: PendingCheckout | null): string {
  if (result === 'failed') return PAYMENT_TOAST.FAILED;
  if (result !== 'confirmed') return PAYMENT_TOAST.RETURN_PROCESSING;
  // Only a remembered pack checkout proves credits were granted; otherwise stay neutral.
  return pending ? PAYMENT_TOAST.SUCCESS : PAYMENT_TOAST.RETURN_CONFIRMED;
}

/** Shows the redirect's outcome, then polls until the webhook has applied the payment. */
export async function settlePaymentReturn(returned: PaymentReturn): Promise<PollResult> {
  const pending = loadPendingCheckout();
  clearPendingCheckout();

  if (returned.status === 'failed' || returned.status === 'cancelled') {
    showPaymentToast(returned.status === 'failed' ? PAYMENT_TOAST.FAILED : PAYMENT_TOAST.CANCELLED);
    return 'failed';
  }

  isPaymentProcessing.value = true;
  showPaymentToast(PAYMENT_TOAST.RETURN_PROCESSING);
  try {
    const result = await pollWithBackoff({ check: checkFor(pending, returned) });
    if (result === 'confirmed' && isSubscriptionReturn(pending, returned)) {
      // The welcome dialog replaces the subscribed toast; drop the lingering "processing" one.
      useAppStore().snackbar = false;
      useDialogStore().showProWelcome();
    } else {
      showPaymentToast(resultToast(result, pending));
    }
    return result;
  } finally {
    isPaymentProcessing.value = false;
  }
}

/**
 * Handles Dodo's redirect back to the app: strips the payment params from the URL right away
 * (so a refresh or share can't replay them) and settles the payment. Mount once, app-wide.
 */
export function usePaymentReturn(): void {
  const route = useRoute();
  const router = useRouter();

  watch(
    () => route.query,
    (query) => {
      const returned = readPaymentReturn(query);
      if (!returned) return;
      void router.replace({ query: stripPaymentReturnParams(query), hash: route.hash });
      void settlePaymentReturn(returned);
    },
    { immediate: true },
  );
}
