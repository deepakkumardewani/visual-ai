import type { MediaAssetDto } from '@visual-ai/shared';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';

import { useAuthStore } from '@/stores/auth';
import { useHistoryStore } from '@/stores/history';

/**
 * One studio's finished generations, and whether that list can be trusted yet. The page loads it
 * itself because LibraryView is not mounted while the frame shows its loading or hero state.
 */
export function useStudioLibrary(feature: MediaAssetDto['feature']) {
  const authStore = useAuthStore();
  const historyStore = useHistoryStore();
  const { mediaAssets, isMediaLoading, mediaLoadFailed } = storeToRefs(historyStore);

  const hasRequested = ref(mediaAssets.value.length > 0);
  /** Latched: a later refetch must not drop the page back to its first-load state. */
  const isLoaded = ref(false);

  watch(
    () => authStore.isSignedIn,
    (isSignedIn) => {
      if (!isSignedIn || hasRequested.value) return;
      void historyStore.loadMedia();
      hasRequested.value = true;
    },
    { immediate: true },
  );
  watch(
    () => hasRequested.value && !isMediaLoading.value,
    (isSettled) => {
      if (isSettled) isLoaded.value = true;
    },
    { immediate: true },
  );

  const count = computed(
    () => mediaAssets.value.filter((asset) => asset.feature === feature).length,
  );

  return { count, isLoaded, hasFailed: mediaLoadFailed };
}
