<script setup lang="ts">
import { computed } from 'vue';

import { useDashboardMotion } from '@/composables/useDashboardMotion';

import CreditCostBadge from '@/components/primitives/CreditCostBadge.vue';

const props = withDefaults(
  defineProps<{
    label: string;
    cost: number;
    testId: string;
    loading?: boolean;
    disabled?: boolean;
    premium?: boolean;
    lowCredits?: boolean;
    fullWidth?: boolean;
    creditsTestId?: string;
    ariaLabel?: string;
    busyLabel?: string;
  }>(),
  {
    busyLabel: 'Working…',
    loading: false,
    disabled: false,
    premium: false,
    lowCredits: false,
    fullWidth: false,
  },
);

defineEmits<{
  click: [];
}>();

const { pressable } = useDashboardMotion();

const CTA_LAYER_CLASS =
  'tw-inline-flex tw-items-center tw-gap-2 tw-whitespace-nowrap [grid-area:1/1]';

const displayLabel = computed(() => (props.lowCredits ? 'Low credits' : props.label));
</script>

<template>
  <button
    type="button"
    :data-testid="testId"
    :class="[
      'tw-inline-grid tw-min-h-[38px] tw-place-items-center tw-rounded-lg tw-px-4 tw-py-1.5 tw-text-body-sm tw-font-semibold tw-text-canvas tw-shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_1px_2px_rgba(0,0,0,0.35)] tw-transition-[filter,background-color] tw-duration-fast tw-ease-soft focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[3px] motion-reduce:tw-transition-none',
      pressable,
      // A busy button is still the active action, so it must not read as unavailable.
      loading
        ? 'tw-cursor-progress'
        : 'disabled:tw-cursor-not-allowed disabled:tw-opacity-40 disabled:tw-shadow-none',
      fullWidth ? 'tw-h-11 tw-w-full' : '',
      premium
        ? 'tw-bg-gradient-gold hover:tw-brightness-110 focus-visible:tw-outline-gold'
        : 'tw-bg-accent focus-visible:tw-outline-accent hover:tw-bg-accent-hover',
      lowCredits && !disabled ? 'tw-opacity-80' : '',
    ]"
    :data-premium-cue="premium ? 'true' : undefined"
    :disabled="disabled"
    :aria-busy="loading"
    :aria-label="loading ? undefined : ariaLabel"
    :title="lowCredits ? `Needs ${cost} credits` : undefined"
    @click="$emit('click')"
  >
    <!-- Both layers share one grid cell so the button keeps the wider layer's width. -->
    <span
      :class="[CTA_LAYER_CLASS, { 'tw-invisible': loading }]"
      :aria-hidden="loading ? 'true' : undefined"
    >
      <span>{{ displayLabel }}</span>
      <CreditCostBadge
        :data-testid="creditsTestId"
        :cost="cost"
        :class="{ 'tw-ring-1 tw-ring-canvas/50': lowCredits }"
      />
    </span>
    <span
      data-testid="feature-cta-busy"
      :class="[CTA_LAYER_CLASS, { 'tw-invisible': !loading }]"
      :aria-hidden="loading ? undefined : 'true'"
    >
      <span
        class="tw-inline-block tw-h-4 tw-w-4 tw-shrink-0 tw-animate-spin tw-rounded-full tw-border-2 tw-border-canvas/30 tw-border-t-canvas motion-reduce:tw-animate-none"
        aria-hidden="true"
      />
      <span>{{ busyLabel }}</span>
    </span>
  </button>
</template>
