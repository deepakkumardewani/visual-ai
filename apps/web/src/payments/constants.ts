export const PAYMENT_POLL_INTERVAL_MS = 2000;
export const PAYMENT_POLL_TIMEOUT_MS = 60_000;

export const PAYMENT_TOAST = {
  SUCCESS: 'Payment successful — credits updated.',
  FAILED: 'Payment failed. Please try again.',
  PROCESSING: 'Payment processing — credits will appear shortly after confirmation.',
  CHECKOUT_UNAVAILABLE: 'Checkout is unavailable right now. Please try again.',
  SUBSCRIBED: 'Welcome to Pro! Your perks are active.',
  ALREADY_PRO: "You're already on Pro. Manage your subscription from your profile.",
  SUBSCRIPTION_PROCESSING:
    'Subscription processing — Pro will activate shortly after confirmation.',
  RETURN_PROCESSING: 'Payment processing… we’ll update your account as soon as it’s confirmed.',
  RETURN_CONFIRMED: 'Payment received — your account is up to date.',
  CANCELLED: 'Checkout cancelled. You have not been charged.',
} as const;

export const PAYMENT_TOAST_TIMEOUT_MS = 4000;

/** Query params Dodo appends to the return URL; stripped once read so a refresh can't replay them. */
export const PAYMENT_RETURN_QUERY_KEYS = [
  'payment_id',
  'subscription_id',
  'status',
  'email',
] as const;

/** Backoff for confirming a payment after the checkout redirect: 1s, 2s, 4s, 8s, 8s… for 90s. */
export const RETURN_POLL = {
  INITIAL_DELAY_MS: 1000,
  MAX_DELAY_MS: 8000,
  BACKOFF_FACTOR: 2,
  TIMEOUT_MS: 90_000,
} as const;

/** sessionStorage key for the checkout started before Dodo redirected away from the app. */
export const PENDING_CHECKOUT_STORAGE_KEY = 'visual-ai:pending-checkout';

export const HTTP_CONFLICT = 409;
