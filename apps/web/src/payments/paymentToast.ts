import { useAppStore } from '@/stores/app';

import { PAYMENT_TOAST_TIMEOUT_MS } from './constants';

export function showPaymentToast(message: string): void {
  const appStore = useAppStore();
  appStore.snackbarText = message;
  appStore.snackbarTimeout = PAYMENT_TOAST_TIMEOUT_MS;
  appStore.snackbar = true;
}
