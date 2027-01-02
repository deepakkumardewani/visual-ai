import { computed } from 'vue';
import { useRoute } from 'vue-router';

import { shortcutsHelpOpen } from '@/composables/useGlobalShortcuts';
import { useFlagsStore } from '@/stores/flags';
import { isAppShellRoute } from '@/utils/dashboardRoutes';
import { isAnyStudioEnabled } from '@/utils/featureFlags';

/** The shortcuts help documents the studio player, so it only exists while a studio is on. */
export function useShortcutsHelp() {
  const route = useRoute();
  const flagsStore = useFlagsStore();
  const isAvailable = computed(
    () => isAppShellRoute(route) && isAnyStudioEnabled(flagsStore.isEnabled),
  );

  function open() {
    shortcutsHelpOpen.value = true;
  }

  return { isAvailable, open };
}
