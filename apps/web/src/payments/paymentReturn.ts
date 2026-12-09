import type { LocationQuery } from 'vue-router';

import { PAYMENT_RETURN_QUERY_KEYS, RETURN_POLL } from './constants';

/** What the checkout redirect told us, before the webhook has confirmed anything. */
export type PaymentReturnStatus = 'succeeded' | 'failed' | 'cancelled' | 'pending';

export type PaymentReturn = {
  status: PaymentReturnStatus;
  isSubscription: boolean;
  /** Dodo payment id from the redirect; untrusted, only matched against our own receipts. */
  paymentId: string | null;
};

const SUCCEEDED_STATUSES: ReadonlySet<string> = new Set(['succeeded', 'active']);
const FAILED_STATUSES: ReadonlySet<string> = new Set(['failed', 'expired']);
const CANCELLED_STATUSES: ReadonlySet<string> = new Set(['cancelled', 'canceled']);

function firstValue(value: LocationQuery[string] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

function toReturnStatus(raw: string | null): PaymentReturnStatus {
  const normalized = raw?.toLowerCase() ?? '';
  if (SUCCEEDED_STATUSES.has(normalized)) return 'succeeded';
  if (FAILED_STATUSES.has(normalized)) return 'failed';
  if (CANCELLED_STATUSES.has(normalized)) return 'cancelled';
  return 'pending';
}

/** Reads a Dodo checkout return from the query, or null when this is not a payment return. */
export function readPaymentReturn(query: LocationQuery): PaymentReturn | null {
  const paymentId = firstValue(query.payment_id);
  const subscriptionId = firstValue(query.subscription_id);
  if (!paymentId && !subscriptionId) return null;

  return {
    status: toReturnStatus(firstValue(query.status)),
    isSubscription: subscriptionId !== null,
    paymentId,
  };
}

/** The same query without the payment return params; every other param is kept. */
export function stripPaymentReturnParams(query: LocationQuery): LocationQuery {
  const stripped: LocationQuery = { ...query };
  for (const key of PAYMENT_RETURN_QUERY_KEYS) {
    delete stripped[key];
  }
  return stripped;
}

export function nextBackoffDelay(previousDelayMs: number): number {
  return Math.min(previousDelayMs * RETURN_POLL.BACKOFF_FACTOR, RETURN_POLL.MAX_DELAY_MS);
}

export type PollCheckResult = 'confirmed' | 'failed' | 'pending';
export type PollResult = PollCheckResult | 'timeout';

export type PollWithBackoffOptions = {
  check: () => Promise<PollCheckResult>;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

function defaultSleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Runs `check` with exponential backoff until it settles or the total time cap is reached. */
export async function pollWithBackoff({
  check,
  timeoutMs = RETURN_POLL.TIMEOUT_MS,
  sleep = defaultSleep,
  now = Date.now,
}: PollWithBackoffOptions): Promise<PollResult> {
  const deadline = now() + timeoutMs;
  let delayMs: number = RETURN_POLL.INITIAL_DELAY_MS;

  while (now() < deadline) {
    const result = await check();
    if (result !== 'pending') return result;
    await sleep(Math.min(delayMs, Math.max(deadline - now(), 0)));
    delayMs = nextBackoffDelay(delayMs);
  }

  return 'timeout';
}
