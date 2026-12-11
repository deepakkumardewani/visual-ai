import { inject, provide, type InjectionKey } from 'vue';

/** Opens the dashboard's mobile Settings sheet; provided by the Dashboard page that owns it. */
export const OPEN_MOBILE_SETTINGS_KEY: InjectionKey<() => void> = Symbol('openMobileSettings');

export function provideOpenMobileSettings(open: () => void) {
  provide(OPEN_MOBILE_SETTINGS_KEY, open);
}

/** Undefined outside the dashboard, so callers can hide controls that would have no effect. */
export function useOpenMobileSettings(): (() => void) | undefined {
  return inject(OPEN_MOBILE_SETTINGS_KEY, undefined);
}
