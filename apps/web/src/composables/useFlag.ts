import type { FeatureFlagKey } from '@visual-ai/shared';
import { computed, type ComputedRef } from 'vue';

import { useFlagsStore } from '@/stores/flags';

/** Reactive on/off for one feature flag; false until flags have loaded. */
export function useFlag(key: FeatureFlagKey): ComputedRef<boolean> {
  const store = useFlagsStore();
  return computed(() => store.isEnabled(key));
}
