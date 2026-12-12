<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import LandingButton from '@/components/Landing/LandingButton.vue';
import { totalCredits as sumCredits } from '@/utils/creditCopy';
import { dailyResetLabel } from '@/utils/dailyReset';

const userStore = useUserStore();
const dialogStore = useDialogStore();
const { credits, dailyCredits, dailyAllowance } = storeToRefs(userStore);

const dailyLeft = computed(() => dailyCredits.value || 0);
const purchased = computed(() => credits.value || 0);
const totalCredits = computed(() => sumCredits(dailyLeft.value, purchased.value));

// Daily balance can exceed the allowance (e.g. after a plan downgrade); cap the label.
const overAllowance = computed(() => dailyLeft.value > dailyAllowance.value);
const dailyLabel = computed(() =>
  overAllowance.value ? `${dailyLeft.value}` : `${dailyLeft.value} of ${dailyAllowance.value}`,
);

const dailyRatio = computed(() => {
  if (!dailyAllowance.value) return 0;
  return Math.min(1, Math.max(0, dailyLeft.value / dailyAllowance.value));
});
const barStyle = computed(() => ({ transform: `scaleX(${dailyRatio.value})` }));
</script>

<template>
  <section class="credits" aria-label="Credits">
    <h3 class="credits__eyebrow">Credits available</h3>
    <p class="credits__total">{{ totalCredits }}</p>

    <div class="credits__row">
      <div class="credits__line">
        <span class="credits__label">Daily</span>
        <span class="credits__value" data-testid="profile-credits-daily">
          {{ dailyLabel }}
        </span>
      </div>
      <div
        class="credits__bar"
        role="progressbar"
        aria-label="Daily credits left"
        :aria-valuenow="dailyLeft"
        aria-valuemin="0"
        :aria-valuemax="Math.max(dailyAllowance, dailyLeft)"
      >
        <div class="credits__fill" :style="barStyle" />
      </div>
      <p class="credits__note" data-testid="profile-credits-reset">{{ dailyResetLabel() }}</p>
    </div>

    <div class="credits__row">
      <div class="credits__line">
        <span class="credits__label">Purchased</span>
        <span class="credits__value" data-testid="profile-credits-purchased">{{ purchased }}</span>
      </div>
      <p class="credits__note">Never expires. Bonus and referral credits are counted here.</p>
    </div>

    <LandingButton
      variant="ghost"
      size="md"
      class="credits__buy"
      @click="dialogStore.showBuyCredits()"
    >
      Buy credits
    </LandingButton>
  </section>
</template>

<style scoped lang="scss">
.credits {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.credits__eyebrow {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-secondary));
}

.credits__total {
  margin: -0.4rem 0 0;
  font-family: 'Young Serif', Georgia, serif;
  font-size: 2.5rem;
  font-weight: 400;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--tw-ink-primary));
}

.credits__row {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.credits__line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.credits__label {
  font-size: 0.9375rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
}

.credits__value {
  font-size: 0.9375rem;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--tw-ink-primary));
}

.credits__bar {
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: rgb(var(--tw-surface-3));
}

.credits__fill {
  height: 100%;
  border-radius: inherit;
  background: rgb(var(--tw-accent));
  transform-origin: left center;
  animation: credits-fill 400ms cubic-bezier(0.16, 1, 0.3, 1) both;
  transition: transform 400ms cubic-bezier(0.16, 1, 0.3, 1);
}

.credits__note {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.4;
  color: rgb(var(--tw-ink-secondary));
}

.credits__buy {
  width: 100%;
  margin-top: 0.25rem;
}

@keyframes credits-fill {
  from {
    transform: scaleX(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .credits__fill {
    animation: none;
    transition: none;
  }
}
</style>
