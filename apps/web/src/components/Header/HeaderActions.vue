<script setup lang="ts">
import { faGem, faSpinner } from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import { useHeaderBreakpoint } from '@/composables/useHeaderBreakpoint';
import { isPaymentProcessing } from '@/payments/usePaymentReturn';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import { PRESS_CONTROL } from '@/utils/pressFeedback';

import CreditsChip from '@/components/Header/CreditsChip.vue';
import ReferralOffer from '@/components/Header/ReferralOffer.vue';
import UserMenu from '@/components/Header/UserMenu.vue';
import Tooltip from '@/components/primitives/Tooltip.vue';

const UPGRADE_LABEL = 'Upgrade to Pro';
const PROCESSING_LABEL = 'Payment processing…';

const { isMobile, isCompact } = useHeaderBreakpoint();
const dialogStore = useDialogStore();
const { isPro, isReady } = storeToRefs(useUserStore());

const showUpgrade = computed(() => isReady.value && !isPro.value && !isPaymentProcessing.value);
</script>

<template>
  <ReferralOffer v-if="!isMobile" :icon-only="isCompact" />

  <span
    v-if="isPaymentProcessing"
    data-testid="payment-processing"
    role="status"
    :aria-label="PROCESSING_LABEL"
    class="upgrade-button tw-inline-flex tw-h-11 tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-border-gold-text/40 tw-bg-gold/10 tw-px-3 tw-text-sm tw-font-semibold tw-text-gold-text"
  >
    <font-awesome-icon :icon="faSpinner" spin class="tw-text-xs" aria-hidden="true" />
    <span v-if="!isCompact">{{ PROCESSING_LABEL }}</span>
  </span>

  <template v-if="showUpgrade">
    <Tooltip v-if="isCompact" :text="UPGRADE_LABEL" placement="bottom">
      <button
        type="button"
        data-testid="upgrade-button"
        :aria-label="UPGRADE_LABEL"
        class="upgrade-button tw-inline-flex tw-h-11 tw-w-11 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-gold-text/40 tw-bg-gold/10 tw-text-sm tw-text-gold-text hover:tw-bg-gold/20 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-gold"
        :class="PRESS_CONTROL"
        @click="dialogStore.showPricing()"
      >
        <font-awesome-icon :icon="faGem" aria-hidden="true" />
      </button>
    </Tooltip>
    <button
      v-else
      type="button"
      data-testid="upgrade-button"
      :aria-label="UPGRADE_LABEL"
      class="upgrade-button tw-inline-flex tw-h-11 tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-border-gold-text/40 tw-bg-gold/10 tw-px-3 tw-text-sm tw-font-semibold tw-text-gold-text hover:tw-bg-gold/20 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-gold"
      :class="PRESS_CONTROL"
      @click="dialogStore.showPricing()"
    >
      <font-awesome-icon :icon="faGem" class="tw-text-xs" aria-hidden="true" />
      {{ UPGRADE_LABEL }}
    </button>
  </template>

  <CreditsChip />
  <UserMenu />
</template>
