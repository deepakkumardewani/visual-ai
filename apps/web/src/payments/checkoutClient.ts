import { useFetch } from '@/composables/useFetch';
import { createLogger } from '@/utils/logger';

import { HTTP_CONFLICT } from './constants';
import { withDevCountry } from './devCountry';

const log = createLogger('checkout-client');

export type CheckoutSessionStatus = 'pending' | 'succeeded' | 'failed';

export class CheckoutClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckoutClientError';
  }
}

/** 409 from POST /payments/subscribe: the user already has an active subscription. */
export class AlreadySubscribedClientError extends CheckoutClientError {
  constructor() {
    super('Already subscribed');
    this.name = 'AlreadySubscribedClientError';
  }
}

export type CheckoutSessionResponse = {
  checkoutUrl: string;
  sessionId: string;
};

export type CheckoutStatusResponse = {
  status: CheckoutSessionStatus;
  credits?: number;
};

/** The app path checkout should send the buyer back to; the API validates it. */
function currentReturnPath(): string {
  return window.location.pathname;
}

export async function createCheckoutSession(packId: string): Promise<CheckoutSessionResponse> {
  // The server picks the currency from the buyer's country; the body carries the pack and return path.
  const { error, data, response } = await useFetch(withDevCountry('/payments/checkout'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ packId, returnPath: currentReturnPath() }),
  }).json<CheckoutSessionResponse>();

  if (error.value || !response.value?.ok) {
    log.error('createCheckoutSession failed', {
      error: error.value,
      status: response.value?.status,
    });
    throw new CheckoutClientError('Could not start checkout');
  }

  const payload = data.value;
  if (!payload?.checkoutUrl || !payload?.sessionId) {
    throw new CheckoutClientError('Invalid checkout response');
  }

  return payload;
}

export async function createSubscriptionSession(): Promise<CheckoutSessionResponse> {
  const { error, data, response } = await useFetch('/payments/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnPath: currentReturnPath() }),
  }).json<CheckoutSessionResponse>();

  if (response.value?.status === HTTP_CONFLICT) {
    throw new AlreadySubscribedClientError();
  }

  if (error.value || !response.value?.ok) {
    log.error('createSubscriptionSession failed', {
      error: error.value,
      status: response.value?.status,
    });
    throw new CheckoutClientError('Could not start subscription');
  }

  const payload = data.value;
  if (!payload?.checkoutUrl || !payload?.sessionId) {
    throw new CheckoutClientError('Invalid subscription response');
  }

  return payload;
}

async function postSubscriptionChange(
  action: 'cancel' | 'resume',
  failureMessage: string,
): Promise<void> {
  const { error, response } = await useFetch(`/payments/subscription/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }).json();

  if (error.value || !response.value?.ok) {
    log.error(`${action}Subscription failed`, {
      error: error.value,
      status: response.value?.status,
    });
    throw new CheckoutClientError(failureMessage);
  }
}

/** Ends Pro at the close of the paid period; the user keeps access until then. */
export function cancelSubscription(): Promise<void> {
  return postSubscriptionChange('cancel', 'Could not cancel subscription');
}

/** Undoes a pending cancellation ("Keep Pro"). */
export function resumeSubscription(): Promise<void> {
  return postSubscriptionChange('resume', 'Could not keep Pro');
}

export async function fetchCheckoutStatus(sessionId: string): Promise<CheckoutStatusResponse> {
  const { error, data, response } = await useFetch(
    `/payments/checkout/${encodeURIComponent(sessionId)}/status`,
    { method: 'GET' },
  ).json<CheckoutStatusResponse>();

  if (error.value || !response.value?.ok) {
    log.error('fetchCheckoutStatus failed', {
      error: error.value,
      status: response.value?.status,
      sessionId,
    });
    throw new CheckoutClientError('Could not read payment status');
  }

  const payload = data.value;
  if (!payload?.status) {
    throw new CheckoutClientError('Invalid status response');
  }

  return payload;
}
