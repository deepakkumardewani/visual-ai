<script setup lang="ts">
import { faGift, faUserPlus } from '@/plugins/icons';
import { ref, watch } from 'vue';

import Tooltip from '@/components/primitives/Tooltip.vue';

import { useHeaderBreakpoint } from '@/composables/useHeaderBreakpoint';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import { PRESS_CONTROL, PRESS_ROW } from '@/utils/pressFeedback';

withDefaults(defineProps<{ iconOnly?: boolean }>(), { iconOnly: false });

const dialogStore = useDialogStore();
const { isMobile } = useHeaderBreakpoint();
const userStore = useUserStore();

const isUserDataLoaded = ref(false);

watch(
  () => userStore.userDetails,
  (newValue) => {
    if (newValue) isUserDataLoaded.value = true;
  },
  { immediate: true },
);
</script>

<template>
  <template v-if="isUserDataLoaded">
    <button
      v-if="isMobile"
      type="button"
      data-testid="referral-offer-mobile"
      class="referral-offer--mobile tw-flex tw-min-h-11 tw-w-full tw-items-center tw-justify-center tw-gap-2 tw-border-0 tw-bg-gold/15 tw-px-4 tw-py-2 tw-text-center tw-text-sm tw-font-medium tw-text-gold-text hover:tw-bg-gold/25 focus-visible:tw-outline focus-visible:tw-outline-2 -tw-outline-offset-2 focus-visible:tw-outline-gold"
      :class="PRESS_ROW"
      @click="dialogStore.showReferralOffer()"
    >
      <font-awesome-icon :icon="faGift" class="tw-text-xs" aria-hidden="true" />
      Refer a friend and earn credits
    </button>

    <Tooltip v-else-if="iconOnly" text="Earn credits" placement="bottom">
      <button
        type="button"
        data-testid="referral-offer-desktop"
        aria-label="Earn credits"
        class="referral-offer--desktop tw-inline-flex tw-h-11 tw-w-11 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-gold-text/40 tw-bg-gold/10 tw-text-sm tw-text-gold-text hover:tw-border-gold-text/60 hover:tw-bg-gold/15 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-gold"
        :class="PRESS_CONTROL"
        @click="dialogStore.showReferralOffer()"
      >
        <font-awesome-icon :icon="faUserPlus" aria-hidden="true" />
      </button>
    </Tooltip>

    <button
      v-else
      type="button"
      data-testid="referral-offer-desktop"
      class="referral-offer--desktop tw-inline-flex tw-h-11 tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-border-gold-text/40 tw-bg-gold/10 tw-px-3 tw-text-sm tw-font-medium tw-text-gold-text hover:tw-border-gold-text/60 hover:tw-bg-gold/15 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-gold"
      :class="PRESS_CONTROL"
      @click="dialogStore.showReferralOffer()"
    >
      <font-awesome-icon :icon="faUserPlus" class="tw-text-xs" aria-hidden="true" />
      Earn credits
    </button>
  </template>
</template>
