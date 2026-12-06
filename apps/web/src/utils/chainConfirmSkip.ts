import { createLogger } from '@/utils/logger';

const log = createLogger('chain-confirm-skip');

/** Actions cheaper than this many credits can skip the confirm dialog once the user opts out. */
export const CHAIN_CONFIRM_SKIP_UNDER = 10;

const STORAGE_KEY_PREFIX = 'chainConfirmSkip:';
const ANONYMOUS_USER = 'anonymous';

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_KEY_PREFIX}${userId || ANONYMOUS_USER}`;
}

/** Storage can throw (private mode, blocked site data): treat that as "always ask". */
export function readChainConfirmSkip(userId: string | null | undefined): boolean {
  try {
    return localStorage.getItem(storageKey(userId)) === 'true';
  } catch (error) {
    log.warn('could not read the confirm preference', { error });
    return false;
  }
}

export function writeChainConfirmSkip(userId: string | null | undefined, skip: boolean): void {
  try {
    if (skip) localStorage.setItem(storageKey(userId), 'true');
    else localStorage.removeItem(storageKey(userId));
  } catch (error) {
    log.warn('could not save the confirm preference', { error });
  }
}
