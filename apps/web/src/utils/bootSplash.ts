import type { Router } from 'vue-router';

import { createLogger } from '@/utils/logger';

const log = createLogger('boot-splash');

/**
 * Boot splash handshake with the inline script and styles in index.html.
 * While `data-boot` is absent on <html>, #app is hidden behind #boot-splash.
 */
export const BOOT_ATTR = 'data-boot';
export const BOOT_STATE_READY = 'ready';
const APP_CONTAINER = '#app';

interface MountableApp {
  mount: (container: string) => unknown;
}

/** Hides the splash and reveals #app. Call once the app is mounted on its resolved route. */
export function markAppBooted(root: HTMLElement = document.documentElement): void {
  root.setAttribute(BOOT_ATTR, BOOT_STATE_READY);
}

/**
 * Mounts only after the initial navigation resolves, so route-derived layout is right on first
 * paint and the splash covers the guards' wait for Clerk (flagGuard awaits it on every route).
 * A failed initial navigation still mounts and reveals the app: a stuck splash is worse than an
 * app that can recover by navigating.
 */
export async function mountWhenRouterReady(
  app: MountableApp,
  router: Pick<Router, 'isReady'>,
): Promise<void> {
  try {
    await router.isReady();
  } catch (error) {
    log.error('initial navigation failed; mounting anyway to dismiss the boot splash', { error });
  }
  app.mount(APP_CONTAINER);
  markAppBooted();
}
