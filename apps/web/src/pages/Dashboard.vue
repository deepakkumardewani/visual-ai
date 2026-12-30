<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { useRoute } from 'vue-router';

import { FeatureType } from '@/types';

import { useAppStore } from '@/stores/app';

import { useComposerPersistence } from '@/composables/useComposerPersistence';
import { provideOpenMobileSettings } from '@/composables/useMobileSettings';
import { usePageSeo } from '@/composables/usePageSeo';
import { usePremiumModelFallback } from '@/composables/usePremiumModelFallback';
import { useStudioPromptPrefill } from '@/composables/useStudioPromptPrefill';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import ResultCanvas from '@/components/Dashboard/Canvas/ResultCanvas.vue';
import PromptBar from '@/components/Dashboard/Composer/PromptBar.vue';
import DashboardShell from '@/components/Dashboard/DashboardShell.vue';
import MobileSettingsSheet from '@/components/Dashboard/MobileSettingsSheet.vue';
import ExploreFeed from '@/components/Dashboard/Feed/ExploreFeed.vue';
import DashboardSidebar from '@/components/Dashboard/Sidebar/DashboardSidebar.vue';
import LibraryPage from '@/components/Library/LibraryPage.vue';
import SignupDialog from '@/components/Dialogs/SignupDialog.vue';

import { faSliders } from '@/plugins/icons';

import {
  APP_SURFACE,
  APP_SURFACE_TAB,
  resolveCreateFeature,
  tabFromRouteName,
} from '@/utils/dashboardRoutes';
import {
  CREATE_LAYOUT_SM,
  HEIGHT_BELOW_HEADER_ABOVE_PLAYER_CLASS,
  HEIGHT_BELOW_HEADER_CLASS,
} from '@/utils/layout';

const appStore = useAppStore();
const { tab, feature } = storeToRefs(appStore);
const route = useRoute();
const isSmUp = useMediaQuery(`(min-width: ${CREATE_LAYOUT_SM}px)`);

useComposerPersistence();
usePremiumModelFallback();
useStudioPromptPrefill();

const isImageFeature = computed(() => !feature.value || feature.value === FeatureType.IMAGE);
const settingsOpen = ref(false);
provideOpenMobileSettings(() => {
  settingsOpen.value = true;
});

watch(isSmUp, (up) => {
  if (up) settingsOpen.value = false;
});

/** Keep Pinia tab/feature in sync with the URL so existing consumers keep working. */
function syncStoresFromRoute() {
  const nextTab = tabFromRouteName(route.name);
  if (nextTab !== null) {
    tab.value = nextTab;
  }

  if (route.name === APP_SURFACE.CREATE) {
    appStore.setFeature(resolveCreateFeature(route.params.feature));
  }
}

watch(
  () => [route.name, route.params.feature] as const,
  () => {
    syncStoresFromRoute();
  },
  { immediate: true },
);

const CREATE_SEO = {
  title: 'Create with Visual AI',
  description: 'Generate, upscale, colorize, and restore images in the Visual AI studio.',
};
const LIBRARY_SEO = {
  title: 'Library',
  description: 'Every image, video, song, track and voice clip you made with Visual AI.',
};

usePageSeo(() => ({
  ...(route.name === APP_SURFACE.LIBRARY ? LIBRARY_SEO : CREATE_SEO),
  path: route.path,
  robots: 'noindex, follow',
}));
</script>

<template>
  <div v-show="tab === APP_SURFACE_TAB.create" data-testid="dashboard-generate-panel">
    <DashboardShell>
      <template #rail>
        <DashboardSidebar v-if="isSmUp" />
      </template>
      <template #canvas>
        <div class="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
          <!-- Desktop: prompt stays on top -->
          <div
            v-if="isImageFeature && isSmUp"
            class="tw-shrink-0 tw-px-3 tw-pb-2 tw-pt-3 sm:tw-px-6 sm:tw-pt-5"
          >
            <PromptBar />
          </div>

          <div class="tw-min-h-0 tw-flex-1 tw-overflow-y-auto no-scrollbar">
            <ResultCanvas />
          </div>

          <!-- Mobile: settings + prompt docked to viewport bottom (safe-area aware) -->
          <div
            v-if="!isSmUp"
            data-testid="mobile-composer-dock"
            class="tw-shrink-0 tw-border-t tw-border-hairline tw-bg-surface-1/95 tw-px-3 tw-pt-2 tw-backdrop-blur-md"
            :style="{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }"
          >
            <div class="tw-mb-2 tw-flex tw-items-center">
              <button
                type="button"
                data-testid="mobile-settings-trigger"
                class="tw-inline-flex tw-min-h-11 tw-min-w-11 tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-hairline tw-bg-surface-2 tw-px-3 tw-text-sm tw-font-medium tw-text-ink focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
                @click="settingsOpen = true"
              >
                <font-awesome-icon :icon="faSliders" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
                Settings
              </button>
            </div>
            <PromptBar v-if="isImageFeature" />
          </div>
        </div>
      </template>
    </DashboardShell>

    <MobileSettingsSheet v-model="settingsOpen">
      <DashboardSidebar v-if="!isSmUp" />
    </MobileSettingsSheet>

    <SignupDialog />
    <BuyMoreCreditsDialog />
    <LowCreditsDialog />
  </div>

  <div
    v-show="tab === APP_SURFACE_TAB.explore"
    data-testid="dashboard-explore-panel"
    :class="HEIGHT_BELOW_HEADER_CLASS"
    class="tw-overflow-y-auto tw-bg-canvas no-scrollbar"
  >
    <ExploreFeed />
  </div>

  <div
    v-show="tab === APP_SURFACE_TAB.library"
    data-testid="dashboard-assets-panel"
    :class="HEIGHT_BELOW_HEADER_ABOVE_PLAYER_CLASS"
    class="tw-overflow-y-auto tw-bg-canvas no-scrollbar"
  >
    <LibraryPage v-if="tab === APP_SURFACE_TAB.library" />
  </div>
</template>
