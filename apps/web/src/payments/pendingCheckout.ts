import { createLogger } from '@/utils/logger';

import { PENDING_CHECKOUT_STORAGE_KEY } from './constants';

const log = createLogger('pending-checkout');

export type PendingCheckoutKind = 'pack' | 'subscription';

/** The checkout started in this tab, remembered across Dodo's full-page redirect back. */
export type PendingCheckout = {
  kind: PendingCheckoutKind;
  sessionId: string;
};

function isPendingCheckout(value: unknown): value is PendingCheckout {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    (candidate.kind === 'pack' || candidate.kind === 'subscription') &&
    typeof candidate.sessionId === 'string'
  );
}

// Storage can throw (private mode, blocked site data); the return flow still works without it.
export function savePendingCheckout(checkout: PendingCheckout): void {
  try {
    sessionStorage.setItem(PENDING_CHECKOUT_STORAGE_KEY, JSON.stringify(checkout));
  } catch (error) {
    log.warn('Could not remember the pending checkout', { error });
  }
}

export function loadPendingCheckout(): PendingCheckout | null {
  try {
    const raw = sessionStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isPendingCheckout(parsed) ? parsed : null;
  } catch (error) {
    log.warn('Could not read the pending checkout', { error });
    return null;
  }
}

export function clearPendingCheckout(): void {
  try {
    sessionStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
  } catch (error) {
    log.warn('Could not clear the pending checkout', { error });
  }
}
