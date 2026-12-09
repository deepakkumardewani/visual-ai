import { FEATURE_FLAGS, type FeatureFlagKey } from '@visual-ai/shared';
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';

import { useFlagsStore } from '@/stores/flags';

import { comingSoonEntries } from '@/utils/comingSoon';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

/** Route name of the coming-soon page a disabled surface lands on. */
export const COMING_SOON_ROUTE = APP_SURFACE.COMING_SOON;

/** Fallback for a disabled surface that has no coming-soon copy. */
export const FLAG_FALLBACK: RouteLocationRaw = { path: '/create' };

export interface FlagGuardDeps {
  ensureLoaded: () => Promise<void>;
  isEnabled: (key: FeatureFlagKey) => boolean;
}

/**
 * Loads flags before every navigation (so first paint already knows them), then bounces routes
 * whose `meta.flag` is off. No admin bypass: a disabled surface is gone for everyone.
 */
export async function flagGuard(
  to: Pick<RouteLocationNormalized, 'meta'>,
  deps: FlagGuardDeps,
): Promise<true | RouteLocationRaw> {
  await deps.ensureLoaded();
  const flag = to.meta.flag;
  if (!flag || deps.isEnabled(flag)) return true;
  const hasPage = comingSoonEntries(() => false).some((entry) => entry.flagKey === flag);
  return hasPage ? { name: COMING_SOON_ROUTE, params: { flag } } : FLAG_FALLBACK;
}

/**
 * Guards the coming-soon page itself: a flag that is now on sends the visitor to the live surface
 * (stale bookmark), and an unknown flag is a real 404.
 */
export function comingSoonPageGuard(
  to: Pick<RouteLocationNormalized, 'params' | 'path'>,
  isEnabled: (key: FeatureFlagKey) => boolean,
): true | RouteLocationRaw {
  const flag = FEATURE_FLAGS.find((item) => item.key === to.params.flag);
  const listed = comingSoonEntries(() => false).some((entry) => entry.flagKey === flag?.key);
  if (!flag || !listed) {
    return { name: 'not-found', params: { pathMatch: to.path.split('/').filter(Boolean) } };
  }
  return isEnabled(flag.key) ? { path: flag.path } : true;
}

export function comingSoonPageGuardForRoute(to: RouteLocationNormalized) {
  return comingSoonPageGuard(to, useFlagsStore().isEnabled);
}

export function flagGuardForRoute(to: RouteLocationNormalized) {
  const store = useFlagsStore();
  return flagGuard(to, { ensureLoaded: store.ensureLoaded, isEnabled: store.isEnabled });
}
