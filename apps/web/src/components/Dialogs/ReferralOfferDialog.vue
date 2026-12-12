<script setup lang="ts">
import { faCheck, faCopy, faGift } from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { onBeforeUnmount, ref } from 'vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import { REFERRAL_BONUS } from '@visual-ai/shared';

import AppModal from '@/components/AppModal.vue';

const COPY_REVERT_MS = 2000;

const dialogStore = useDialogStore();
const userStore = useUserStore();
const { referralOfferDialog } = storeToRefs(dialogStore);
const { userDetails } = storeToRefs(userStore);

const steps = [
  'Share your code',
  'They sign up and choose Use Referral Code in their account menu',
  `You both get ${REFERRAL_BONUS} credits instantly`,
];

const copied = ref(false);
const copyFailed = ref(false);
const codeEl = ref<HTMLElement | null>(null);
let revertTimer: ReturnType<typeof setTimeout> | undefined;

function clearRevertTimer() {
  if (revertTimer !== undefined) {
    clearTimeout(revertTimer);
    revertTimer = undefined;
  }
}

// Pre-selects the code so a failed clipboard write still leaves a one-keystroke manual copy.
function selectCode() {
  const el = codeEl.value;
  if (!el) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

async function copyReferralCode() {
  const code = userDetails.value?.referralCode ?? '';
  if (!code) return;

  copyFailed.value = false;
  try {
    await navigator.clipboard.writeText(code);
    copied.value = true;
    clearRevertTimer();
    revertTimer = setTimeout(() => {
      copied.value = false;
      revertTimer = undefined;
    }, COPY_REVERT_MS);
  } catch (err) {
    console.error('Failed to copy referral code to clipboard:', err);
    copied.value = false;
    clearRevertTimer();
    copyFailed.value = true;
    selectCode();
  }
}

onBeforeUnmount(() => {
  clearRevertTimer();
});
</script>

<template>
  <AppModal
    :open="referralOfferDialog"
    max-width="30rem"
    labelled-by="referral-offer-title"
    described-by="referral-offer-desc"
    @close="dialogStore.hideReferralOffer"
  >
    <template #title>
      <span id="referral-offer-title" class="offer__title">
        <font-awesome-icon :icon="faGift" class="offer__icon" aria-hidden="true" />
        Refer a friend
      </span>
    </template>

    <div class="offer" data-testid="referral-offer-dialog">
      <p class="offer__headline">
        Give {{ REFERRAL_BONUS }} credits, get {{ REFERRAL_BONUS }} credits
      </p>

      <p id="referral-offer-desc" class="offer__how">
        Send a friend your code. When they enter it, you each get {{ REFERRAL_BONUS }} bonus
        credits.
      </p>

      <ol class="offer__steps" aria-label="How it works">
        <li v-for="(step, index) in steps" :key="step" class="offer__step">
          <span class="offer__step-num" aria-hidden="true">{{ index + 1 }}</span>
          <span class="offer__step-text">{{ step }}</span>
        </li>
      </ol>

      <div class="offer__code-block">
        <p class="offer__code-label">Your referral code</p>
        <code ref="codeEl" class="offer__code" data-testid="referral-offer-code">
          {{ userDetails?.referralCode ?? '—' }}
        </code>
      </div>

      <button
        type="button"
        class="offer__copy"
        data-testid="referral-offer-copy-btn"
        :aria-label="copied ? 'Referral code copied' : 'Copy referral code'"
        @click="copyReferralCode"
      >
        <Transition name="copy-swap" mode="out-in">
          <span :key="copied ? 'copied' : 'idle'" class="offer__copy-label">
            <font-awesome-icon
              :icon="copied ? faCheck : faCopy"
              class="offer__copy-icon"
              aria-hidden="true"
            />
            {{ copied ? 'Copied' : 'Copy code' }}
          </span>
        </Transition>
      </button>

      <p
        v-if="copyFailed"
        class="offer__copy-error"
        role="alert"
        data-testid="referral-offer-copy-error"
      >
        Couldn't copy. Select the code and copy it manually.
      </p>

      <p class="offer__footnote">Bonus credits never expire and stack with your daily credits.</p>

      <p class="offer__live" aria-live="polite" aria-atomic="true">
        {{ copied ? 'Referral code copied to clipboard.' : '' }}
      </p>
    </div>
  </AppModal>
</template>

<style scoped lang="scss">
.offer__title {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.offer__icon {
  color: rgb(var(--tw-accent));
  font-size: 0.95rem;
}

.offer {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.offer__headline {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 600;
  line-height: 1.3;
  color: rgb(var(--tw-ink-primary));
}

.offer__steps {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.offer__step {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  font-size: 0.9rem;
  line-height: 1.45;
  color: rgb(var(--tw-ink-primary));
}

.offer__step-num {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
  background: rgb(var(--tw-accent) / 0.16);
  color: rgb(var(--tw-accent));
}

.offer__step-text {
  padding-top: 0.1rem;
}

.offer__footnote {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.45;
  color: rgb(var(--tw-ink-muted));
}

.offer__how {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.55;
  color: rgb(var(--tw-ink-muted));
}

.offer__code-block {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem 1.1rem;
  border: 1px solid rgb(var(--tw-border) / 0.85);
  border-radius: 12px;
  background: rgb(var(--tw-surface-2));
}

.offer__code-label {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-muted));
}

.offer__code {
  display: block;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 1.15rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: rgb(var(--tw-ink-primary));
  word-break: break-all;
}

.offer__copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  width: 100%;
  padding: 0.65rem 1.25rem;
  border: 0;
  border-radius: 999px;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  background: rgb(var(--tw-accent));
  color: rgb(var(--tw-canvas));
  transition:
    opacity 150ms ease,
    transform 150ms ease;

  &:hover {
    opacity: 0.92;
  }

  &:active {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

.offer__copy-label {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.offer__copy-error {
  margin: 0;
  padding: 0.6rem 0.85rem;
  border: 1px solid rgb(var(--tw-danger) / 0.45);
  border-radius: 10px;
  font-size: 0.85rem;
  line-height: 1.4;
  background: rgb(var(--tw-danger) / 0.12);
  color: rgb(var(--tw-danger));
  animation: offer-copy-error-in 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

@keyframes offer-copy-error-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}

.copy-swap-enter-active,
.copy-swap-leave-active {
  transition:
    opacity 200ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.copy-swap-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.copy-swap-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* Announce-only: the button carries the visible "Copied" feedback. */
.offer__live {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

@media (prefers-reduced-motion: reduce) {
  .offer__copy {
    transition: none;

    &:active {
      transform: none;
    }
  }

  .copy-swap-enter-active,
  .copy-swap-leave-active {
    transition: none;
  }

  .offer__copy-error {
    animation: none;
  }
}
</style>
