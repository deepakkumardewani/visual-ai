<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import CancelSubscriptionDialog from '@/components/Dialogs/CancelSubscriptionDialog.vue';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import { formatPaymentAmount } from '@/utils/paymentAmount';
import type { PaymentRecord } from '@visual-ai/shared';

const userStore = useUserStore();
const dialogStore = useDialogStore();
const { payments, isReady, isPro, periodEnd, cancelAtPeriodEnd } = storeToRefs(userStore);

const loading = computed(() => !isReady.value);
const hasPayments = computed(() => (payments.value?.length ?? 0) > 0);

const subscriptionStatus = computed(() => {
  if (!periodEnd.value) return '';
  const date = new Date(periodEnd.value).toLocaleDateString(undefined, { dateStyle: 'medium' });
  return cancelAtPeriodEnd.value ? `Ends on ${date}` : `Renews on ${date}`;
});

function paymentRowKey(item: PaymentRecord) {
  return item.providerPaymentId ?? item.transactionId;
}

function statusClass(status: string) {
  const normalized = status?.toLowerCase() ?? '';
  if (
    normalized.includes('success') ||
    normalized.includes('paid') ||
    normalized === 'captured' ||
    normalized === 'completed'
  ) {
    return 'status status--ok';
  }
  if (normalized.includes('fail') || normalized.includes('cancel')) {
    return 'status status--bad';
  }
  return 'status';
}
</script>

<template>
  <div class="payments">
    <section
      v-if="isPro && !loading"
      class="payments__subscription"
      aria-label="Subscription"
      data-testid="payments-subscription"
    >
      <div class="payments__subscription-main">
        <h2 class="payments__eyebrow">Subscription</h2>
        <p class="payments__subscription-line">
          <span class="payments__badge">Pro</span>
          <span v-if="subscriptionStatus" class="payments__subscription-status">
            {{ subscriptionStatus }}
          </span>
        </p>
      </div>
      <button
        v-if="!cancelAtPeriodEnd"
        type="button"
        class="payments__link"
        data-testid="payments-cancel-subscription"
        @click="dialogStore.showCancelSubscription()"
      >
        Cancel subscription
      </button>
    </section>

    <h2 class="payments__title">Receipts</h2>

    <div v-if="loading" class="payments__card" role="status" aria-live="polite">
      <span class="payments__sr-only">Loading receipts</span>
      <div v-for="n in 3" :key="n" class="payments__skeleton" />
    </div>

    <div v-else-if="!hasPayments" class="payments__empty">
      <span class="payments__empty-icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
      </span>
      <p class="payments__empty-title">No receipts yet</p>
      <p class="payments__empty-copy">
        Receipts for credit packs and Pro appear here after your first purchase.
      </p>
      <button
        type="button"
        class="payments__cta tw-rounded-chip"
        @click="dialogStore.showBuyCredits()"
      >
        Buy credits
      </button>
    </div>

    <div v-else class="payments__card payments__table-wrap">
      <table class="payments__table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Method</th>
            <th scope="col">Status</th>
            <th scope="col" class="payments__num">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in payments" :key="paymentRowKey(item as PaymentRecord)">
            <td data-label="Date">{{ item.humanReadableDate }}</td>
            <td data-label="Description">{{ item.description }}</td>
            <td data-label="Method">{{ item.paymentMethod || '—' }}</td>
            <td data-label="Status">
              <span :class="statusClass(item.status)">{{ item.status }}</span>
            </td>
            <td data-label="Amount" class="payments__num payments__amount">
              {{ formatPaymentAmount(item) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <CancelSubscriptionDialog v-if="isPro" />
  </div>
</template>

<style scoped lang="scss">
.payments {
  --payments-ok: 47 125 62;
  --payments-bad: 176 60 60;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.tw-dark .payments {
  --payments-ok: 111 175 122;
  --payments-bad: 224 133 133;
}

.payments__title {
  margin: 0;
  font-family: 'Young Serif', Georgia, serif;
  font-size: 1.35rem;
  font-weight: 400;
  color: rgb(var(--tw-ink-primary));
}

.payments__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.payments__subscription {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  padding: 1rem 1.25rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 0.75rem;
  background: rgb(var(--tw-surface-1));
}

.payments__eyebrow {
  margin: 0 0 0.4rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-secondary));
}

.payments__subscription-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  margin: 0;
  font-size: 0.9375rem;
  color: rgb(var(--tw-ink-secondary));
}

.payments__badge {
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  background: rgb(var(--tw-accent) / 0.18);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-primary));
}

.payments__link {
  padding: 0.25rem 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.875rem;
  color: rgb(var(--tw-ink-secondary));
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
  transition:
    color 150ms ease,
    transform 150ms ease;

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 3px;
    border-radius: 0.25rem;
  }
}

.payments__card {
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 0.75rem;
  background: rgb(var(--tw-surface-1));
}

.payments__card:has(.payments__skeleton) {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
}

.payments__skeleton {
  height: 2.5rem;
  border-radius: 0.5rem;
  background: rgb(var(--tw-surface-2));
}

.payments__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 3rem 1.5rem;
  border: 1px dashed rgb(var(--tw-border));
  border-radius: 0.75rem;
  text-align: center;
}

.payments__empty-icon {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-bottom: 0.25rem;
  border-radius: 999px;
  background: rgb(var(--tw-surface-2));
  color: rgb(var(--tw-ink-secondary));
}

.payments__empty-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
}

.payments__empty-copy {
  max-width: 26rem;
  margin: 0;
  font-size: 0.9rem;
  color: rgb(var(--tw-ink-secondary));
}

.payments__cta {
  min-height: 44px;
  margin-top: 0.75rem;
  padding: 0 1.25rem;
  border: 1px solid rgb(var(--tw-border));
  background: transparent;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background-color 150ms ease,
    transform 150ms ease;

  &:hover {
    border-color: rgb(var(--tw-accent) / 0.5);
    background: rgb(var(--tw-surface-1));
  }

  &:active {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 3px;
  }
}

.payments__table-wrap {
  overflow-x: auto;
}

.payments__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.payments__table th,
.payments__table td {
  padding: 0.85rem 1.1rem;
  text-align: left;
  vertical-align: middle;
}

.payments__table th {
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-secondary));
  background: rgb(var(--tw-surface-2) / 0.5);
  border-bottom: 1px solid rgb(var(--tw-hairline));
  white-space: nowrap;
}

.payments__table td {
  color: rgb(var(--tw-ink-primary));
  border-bottom: 1px solid rgb(var(--tw-hairline));
  transition: background-color 150ms ease;
}

.payments__table tbody tr:last-child td {
  border-bottom: 0;
}

.payments__table tbody tr:hover td {
  background: rgb(var(--tw-surface-2) / 0.45);
}

.payments__table th.payments__num,
.payments__table td.payments__num {
  text-align: right;
}

.payments__amount {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.8125rem;
  font-weight: 500;
  text-transform: capitalize;
  color: rgb(var(--tw-ink-secondary));
}

.status::before {
  content: '';
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 999px;
  background: rgb(var(--tw-ink-faint));
}

.status--ok {
  color: rgb(var(--tw-ink-primary));
}

.status--ok::before {
  background: rgb(var(--payments-ok));
}

.status--bad {
  color: rgb(var(--tw-ink-primary));
}

.status--bad::before {
  background: rgb(var(--payments-bad));
}

@media (max-width: 720px) {
  .payments__table thead {
    display: none;
  }

  .payments__table,
  .payments__table tbody,
  .payments__table tr,
  .payments__table td {
    display: block;
    width: 100%;
  }

  .payments__table tr {
    padding: 0.85rem 1rem;
    border-bottom: 1px solid rgb(var(--tw-hairline));
  }

  .payments__table tbody tr:last-child {
    border-bottom: 0;
  }

  .payments__table td,
  .payments__table td.payments__num {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.35rem 0;
    border-bottom: 0;
    text-align: right;
  }

  .payments__table tbody tr:hover td {
    background: transparent;
  }

  .payments__table td::before {
    content: attr(data-label);
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: rgb(var(--tw-ink-secondary));
  }
}

@media (prefers-reduced-motion: reduce) {
  .payments__link,
  .payments__cta,
  .payments__table td {
    transition: none;
  }

  .payments__link:active,
  .payments__cta:active {
    transform: none;
  }
}
</style>
