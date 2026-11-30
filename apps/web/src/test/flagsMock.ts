import { FEATURE_FLAG_KEYS, type FeatureFlagKey } from '@visual-ai/shared';
import { reactive } from 'vue';

/**
 * Stand-in for `@/stores/flags` in component tests, so they need no Clerk or network.
 * Use: vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule)
 * Every flag starts ON; call setFlags to switch some off.
 */
export const flagState = reactive<Record<string, boolean>>({});

export function setFlags(on: 'all' | 'none' | readonly FeatureFlagKey[]): void {
  for (const key of FEATURE_FLAG_KEYS) {
    flagState[key] = on === 'all' || (on !== 'none' && on.includes(key));
  }
}

setFlags('all');

export const flagsModule = {
  useFlagsStore: () => ({
    flags: flagState,
    isEnabled: (key: FeatureFlagKey) => flagState[key] === true,
    ensureLoaded: () => Promise.resolve(),
    refresh: () => Promise.resolve(),
  }),
};
