<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import AppModal from '@/components/AppModal.vue';

import { cancelSubscription } from '@/payments/checkoutClient';
import { PAYMENT_TOAST, subscriptionCancelledToast } from '@/payments/constants';
import { showPaymentToast } from '@/payments/paymentToast';

import { DAILY_CREDITS } from '@visual-ai/shared';

const dialogStore = useDialogStore();
const userStore = useUserStore();
const { showCancelSubscriptionDialog } = storeToRefs(dialogStore);
const { periodEnd } = storeToRefs(userStore);

const loading = ref(false);

const endDate = computed(() =>
  periodEnd.value
    ? new Date(periodEnd.value).toLocaleDateString(undefined, { dateStyle: 'long' })
    : 'the end of your billing period',
);

async function confirmCancel() {
  if (loading.value) return;
  loading.value = true;
  try {
    await cancelSubscription();
    await userStore.getUserDetails();
    showPaymentToast(subscriptionCancelledToast(endDate.value));
    dialogStore.hideCancelSubscription();
  } catch {
    // The client already logged the failure; state is unchanged so the dialog stays open to retry.
    showPaymentToast(PAYMENT_TOAST.CANCEL_FAILED);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AppModal
    :open="showCancelSubscriptionDialog"
    max-width="34rem"
    labelled-by="cancel-subscription-title"
    @close="dialogStore.hideCancelSubscription"
  >
    <template #title>
      <span id="cancel-subscription-title">Cancel your Pro subscription?</span>
    </template>

    <div class="cancel-sub__body" data-testid="cancel-subscription-dialog">
      <p class="cancel-sub__lead">Pro stays active until {{ endDate }}.</p>
      <ul class="cancel-sub__list">
        <li>
          After that, daily credits drop from {{ DAILY_CREDITS.pro }} to {{ DAILY_CREDITS.free }}.
        </li>
        <li>Premium models lock again.</li>
        <li>Credits you purchased are always kept.</li>
      </ul>
    </div>

    <template #actions>
      <button
        type="button"
        class="modal-btn modal-btn--ghost modal-btn--stable"
        :disabled="loading"
        data-testid="cancel-subscription-confirm"
        @click="confirmCancel"
      >
        <!-- Both labels share one grid cell so the button keeps the wider label's width while loading. -->
        <span class="modal-btn__label" :class="{ 'modal-btn__label--hidden': loading }"
          >Cancel subscription</span
        >
        <span class="modal-btn__label" :class="{ 'modal-btn__label--hidden': !loading }"
          >Cancelling…</span
        >
      </button>
      <button
        type="button"
        class="modal-btn modal-btn--primary"
        :disabled="loading"
        @click="dialogStore.hideCancelSubscription"
      >
        Keep Pro
      </button>
    </template>
  </AppModal>
</template>

<style scoped lang="scss">
.cancel-sub__body {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.cancel-sub__lead {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
}

.cancel-sub__list {
  margin: 0;
  padding-left: 1.1rem;
  list-style: disc;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 0.95rem;
  line-height: 1.55;
  color: rgb(var(--tw-ink-muted));
}

.modal-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0.55rem 1.15rem;
  border-radius: 999px;
  border: 1px solid transparent;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    opacity 150ms ease,
    transform 150ms ease;

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    &:active:not(:disabled) {
      transform: none;
    }
  }
}

.modal-btn--stable {
  display: inline-grid;
}

.modal-btn__label {
  grid-area: 1 / 1;
  text-align: center;
  white-space: nowrap;
}

.modal-btn__label--hidden {
  visibility: hidden;
}

.modal-btn--ghost {
  border-color: rgb(var(--tw-border));
  background: transparent;
  color: rgb(var(--tw-ink-muted));

  &:hover:not(:disabled) {
    background: rgb(var(--tw-surface-2));
    color: rgb(var(--tw-ink-primary));
  }
}

.modal-btn--primary {
  background: rgb(var(--tw-accent));
  color: rgb(var(--tw-canvas));

  &:hover:not(:disabled) {
    opacity: 0.92;
  }
}
</style>
