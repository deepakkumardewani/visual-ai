<script setup lang="ts">
import { faQuestionCircle } from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { useMutationObserver, useResizeObserver } from '@vueuse/core';
import { computed, onBeforeUnmount, ref, watchEffect } from 'vue';
import { SignedIn, SignedOut, useAuth } from 'vue-clerk';
import { useRoute } from 'vue-router';

import { shortcutsHelpOpen } from '@/composables/useGlobalShortcuts';
import { useHeaderBreakpoint } from '@/composables/useHeaderBreakpoint';
import { useDialogStore } from '@/stores/dialog';
import { useFlagsStore } from '@/stores/flags';
import { useUserStore } from '@/stores/user';

import CustomButton from '@/components/CustomButton.vue';
import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import ReferralOfferDialog from '@/components/Dialogs/ReferralOfferDialog.vue';
import FeatureSelect from '@/components/Header/FeatureSelect.vue';
import HeaderActions from '@/components/Header/HeaderActions.vue';
import Logo from '@/components/Header/Logo.vue';
import NavMobileAccordion from '@/components/Header/NavMobileAccordion.vue';
import NavTabs from '@/components/Header/NavTabs.vue';
import ReferralOffer from '@/components/Header/ReferralOffer.vue';
import ShortcutsPopover from '@/components/Studio/ShortcutsPopover.vue';
import ThemeButton from '@/components/Header/ThemeButton.vue';
import UserMenu from '@/components/Header/UserMenu.vue';

import { isAnyStudioEnabled } from '@/utils/featureFlags';
import { APP_SURFACE, isAppShellRoute } from '@/utils/dashboardRoutes';
import { APP_HEADER_HEIGHT_VAR, HEADER_BAR_PX } from '@/utils/layout';

const { isMobile } = useHeaderBreakpoint();
const { isLoaded: isAuthLoaded } = useAuth();
const userStore = useUserStore();
const dialogStore = useDialogStore();
const route = useRoute();
const { isReady: isUserReady } = storeToRefs(userStore);

const isDashboard = computed(() => isAppShellRoute(route));
const flagsStore = useFlagsStore();
// The shortcuts help documents the studio player, so it only exists while a studio is on.
const showShortcuts = computed(() => isDashboard.value && isAnyStudioEnabled(flagsStore.isEnabled));
const isCreateSurface = computed(() => route.name === APP_SURFACE.CREATE);

const isThemeButtonVisible = computed(() => {
  return route.path !== '/privacy' && route.path !== '/terms' && route.path !== '/refund';
});

const showDesktopNavTabs = computed(() => !isMobile.value && isDashboard.value);
const showMobileNavTabs = computed(() => isMobile.value && isDashboard.value);

/** Dashboard is auth-gated — show tabs once Clerk is loaded (don't wait for SignedIn). */
const showNavTabs = computed(() => Boolean(isAuthLoaded.value) && isDashboard.value);

/**
 * Right chrome needs credits/profile data. Keep a layout-matched skeleton until
 * Clerk is loaded and (on dashboard) user details have synced.
 */
const showEndSkeleton = computed(() => {
  if (!isAuthLoaded.value) return true;
  if (isDashboard.value && !isUserReady.value) return true;
  return false;
});

/**
 * Publishes the space the header takes above page content as `--app-header-h`.
 * Mobile dashboard: banner + bar + tabs row sit in flow, so measure them (banner height
 * depends on text wrapping). Otherwise the fixed bar is a constant.
 */
const headerEl = ref<HTMLElement | null>(null);
const bannerEl = ref<HTMLElement | null>(null);
const measuredInFlowHeight = ref<number>(HEADER_BAR_PX);
const headerParent = computed(() => headerEl.value?.parentElement ?? null);

function measureInFlowHeight() {
  const header = headerEl.value;
  if (!header) return;
  bannerEl.value = header.previousElementSibling as HTMLElement | null;
  measuredInFlowHeight.value = header.offsetHeight + (bannerEl.value?.offsetHeight ?? 0);
}

// The banner mounts after user data loads and does not resize the header, so watch child changes too.
useResizeObserver([headerEl, bannerEl], measureInFlowHeight);
useMutationObserver(headerParent, measureInFlowHeight, { childList: true });

watchEffect(() => {
  const isInFlow = showMobileNavTabs.value;
  const height = isInFlow ? measuredInFlowHeight.value : HEADER_BAR_PX;
  document.documentElement.style.setProperty(APP_HEADER_HEIGHT_VAR, `${height}px`);
});

onBeforeUnmount(() => document.documentElement.style.removeProperty(APP_HEADER_HEIGHT_VAR));
</script>

<template>
  <div data-testid="app-header-v2" :class="{ 'header-v2-root--mobile': showMobileNavTabs }">
    <SignedIn>
      <ReferralOffer v-if="isMobile && isDashboard" />
    </SignedIn>
    <header
      ref="headerEl"
      class="header-v2 tw-fixed tw-left-0 tw-right-0 tw-top-0 tw-z-50 tw-bg-surface-1/80 tw-backdrop-blur-[14px]"
      :class="isMobile && isDashboard ? 'header-v2--dashboard-mobile' : 'tw-h-16'"
    >
      <div
        class="header-v2__inner tw-mx-auto tw-flex tw-h-16 tw-w-full tw-items-center tw-gap-2 tw-px-4 sm:tw-gap-3 lg:tw-gap-5 lg:tw-px-6"
      >
        <div
          class="header-v2__start tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2 sm:tw-gap-3 md:tw-flex-none lg:tw-basis-1/4"
        >
          <Logo />
          <div
            v-if="isCreateSurface"
            class="tw-relative tw-flex-none sm:tw-min-w-0 sm:tw-flex-1 md:tw-max-w-[17rem] md:tw-flex-none"
          >
            <FeatureSelect />
          </div>
        </div>

        <div
          v-if="showDesktopNavTabs"
          class="header-v2__center tw-flex tw-flex-1 tw-justify-center"
        >
          <div
            v-if="!showNavTabs"
            aria-hidden="true"
            class="tw-h-11 tw-w-full tw-max-w-md tw-animate-pulse tw-rounded-full tw-bg-surface-2"
          />
          <NavTabs v-else />
        </div>

        <div
          class="header-v2__end tw-ml-auto tw-flex tw-shrink-0 tw-items-center tw-gap-2 lg:tw-min-w-max lg:tw-basis-1/4 lg:tw-justify-end lg:tw-gap-3"
        >
          <div
            v-if="showEndSkeleton"
            aria-hidden="true"
            data-testid="header-end-skeleton"
            class="tw-flex tw-items-center tw-gap-2 lg:tw-gap-3"
          >
            <div
              v-if="isDashboard"
              class="tw-hidden tw-h-11 tw-w-11 tw-animate-pulse tw-rounded-full tw-bg-surface-2 md:tw-block lg:tw-w-32"
            />
            <div
              v-if="isDashboard"
              class="tw-h-11 tw-w-11 tw-animate-pulse tw-rounded-full tw-bg-surface-2 lg:tw-w-40"
            />
            <div
              v-if="isDashboard"
              class="tw-h-11 tw-w-[4.75rem] tw-animate-pulse tw-rounded-full tw-bg-surface-2"
            />
            <div class="tw-h-9 tw-w-9 tw-animate-pulse tw-rounded-full tw-bg-surface-2" />
          </div>
          <div v-else id="export-area" class="tw-flex tw-items-center tw-gap-2 lg:tw-gap-3">
            <SignedOut>
              <ThemeButton v-if="isThemeButtonVisible" />
              <router-link
                v-if="route.path === '/'"
                to="/dashboard"
                class="tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-chip tw-border tw-border-accent/30 tw-bg-accent/10 tw-px-3 tw-py-1.5 tw-text-sm tw-font-medium tw-text-ink-primary tw-transition-colors tw-duration-fast hover:tw-bg-accent/20 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
              >
                Try it now
              </router-link>
              <router-link
                v-if="isDashboard"
                to="/signin"
                data-testid="header-sign-in"
                class="tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-chip tw-border tw-border-border tw-bg-surface-1/60 tw-px-3 tw-py-1.5 tw-text-sm tw-font-medium tw-text-ink-primary tw-transition-colors tw-duration-fast hover:tw-bg-surface-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
              >
                Sign In
              </router-link>
            </SignedOut>

            <SignedIn>
              <button
                v-if="showShortcuts"
                type="button"
                data-testid="header-shortcuts"
                class="tw-hidden md:tw-inline-flex tw-h-11 tw-w-11 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-border/60 tw-bg-surface-1/50 tw-text-ink-muted tw-transition-colors tw-duration-fast hover:tw-bg-surface-2 hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (?)"
                @click="shortcutsHelpOpen = true"
              >
                <font-awesome-icon :icon="faQuestionCircle" aria-hidden="true" />
              </button>
              <HeaderActions v-if="isDashboard" />
              <template v-else>
                <CustomButton title="Dashboard" />
                <UserMenu />
              </template>
            </SignedIn>
          </div>
        </div>
      </div>
      <div
        v-if="showMobileNavTabs"
        data-testid="header-mobile-tabs"
        class="header-v2__tabs-row tw-border-b tw-border-border tw-bg-surface-1 tw-px-4 tw-py-2"
      >
        <div
          v-if="!showNavTabs"
          aria-hidden="true"
          class="tw-h-11 tw-w-full tw-animate-pulse tw-rounded-full tw-bg-surface-2"
        />
        <template v-else>
          <NavTabs variant="segmented" />
          <NavMobileAccordion />
        </template>
      </div>
    </header>
    <BuyMoreCreditsDialog />
    <ReferralOfferDialog />
    <ShortcutsPopover v-if="showShortcuts" />
  </div>
</template>

<style scoped lang="scss">
.header-v2 {
  border-bottom: 1px solid transparent;
  border-image: linear-gradient(90deg, transparent, rgba(201, 168, 76, 0.35), transparent) 1;
}

/* Lets the sticky header stick against the app column, not this wrapper. */
.header-v2-root--mobile {
  display: contents;
}

.header-v2--dashboard-mobile {
  position: sticky !important;
  /* Park the 64px top bar off-screen so only the tabs row stays pinned. */
  top: -4rem;
}

@media (prefers-reduced-motion: reduce) {
  .header-v2 {
    backdrop-filter: none;
  }
}
</style>
