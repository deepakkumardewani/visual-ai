import type { FeatureFlagKey } from '@visual-ai/shared';
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';

import { useFlagsStore } from '@/stores/flags';

/** Where a disabled surface sends visitors. */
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
  if (flag && !deps.isEnabled(flag)) return FLAG_FALLBACK;
  return true;
}

export function flagGuardForRoute(to: RouteLocationNormalized) {
  const store = useFlagsStore();
  return flagGuard(to, { ensureLoaded: store.ensureLoaded, isEnabled: store.isEnabled });
}
