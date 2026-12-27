<script setup lang="ts">
import { faCoins } from '@fortawesome/free-solid-svg-icons';
import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';

import { useDialogStore, type ChainConfirmAction } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import AppModal from '@/components/AppModal.vue';

import { CHAIN_CONFIRM_SKIP_UNDER, writeChainConfirmSkip } from '@/utils/chainConfirmSkip';

const props = withDefaults(
  defineProps<{
    open: boolean;
    actionName: string;
    creditCost: number;
    extraCopy?: string;
    layer?: number;
    /** Confirms a studio Generate instead of the chain action held in the dialog store. */
    forGenerate?: boolean;
  }>(),
  {
    extraCopy: '',
    layer: 2,
    forGenerate: false,
  },
);

const emit = defineEmits<{
  close: [];
  confirm: [];
}>();

const CONFIRM_LABELS: Record<ChainConfirmAction, string> = {
  upscale: 'Upscale',
  'remove-bg': 'Remove background',
  colorize: 'Colorize',
  'more-like-this': 'Create variations',
};

const GENERATE_CONFIRM_LABEL = 'Generate';
const GENERATE_DESCRIPTION = 'This is a high-cost job. Check the credits before you start.';

const DEFAULT_DESCRIPTIONS: Record<ChainConfirmAction, string> = {
  upscale: 'Sharpens and enlarges the image.',
  'remove-bg': 'Cuts out the subject onto a transparent background.',
  colorize: 'Adds natural color to a black-and-white photo.',
  'more-like-this': 'Generates new images from the same prompt and model.',
};

const dialogStore = useDialogStore();
const userStore = useUserStore();
const { chainAction, chainActionSourceUrl, chainActionDescription } = storeToRefs(dialogStore);
const { credits, userId } = storeToRefs(userStore);

const dontAskAgain = ref(false);

const description = computed(() => {
  if (props.forGenerate) return GENERATE_DESCRIPTION;
  return chainActionDescription.value || DEFAULT_DESCRIPTIONS[chainAction.value];
});
const sourceUrl = computed(() => (props.forGenerate ? '' : chainActionSourceUrl.value));
const canAfford = computed(() => credits.value >= props.creditCost);
const creditsAfter = computed(() => Math.max(credits.value - props.creditCost, 0));
const shortfall = computed(() => props.creditCost - credits.value);
const confirmLabel = computed(() =>
  props.forGenerate ? GENERATE_CONFIRM_LABEL : CONFIRM_LABELS[chainAction.value],
);
const creditWord = (count: number) => (count === 1 ? 'credit' : 'credits');
const canOptOut = computed(() => canAfford.value && props.creditCost < CHAIN_CONFIRM_SKIP_UNDER);

watch(
  () => props.open,
  (open) => {
    if (open) dontAskAgain.value = false;
  },
);

function handleConfirm() {
  if (dontAskAgain.value && canOptOut.value) writeChainConfirmSkip(userId.value, true);
  emit('confirm');
}

function handleGetCredits() {
  emit('close');
  dialogStore.getCreditsForChainAction();
}
</script>

<template>
  <AppModal
    :open="open"
    max-width="26rem"
    :layer="layer"
    labelled-by="chain-confirm-title"
    described-by="chain-confirm-desc"
    @close="emit('close')"
  >
    <template #title>
      <span id="chain-confirm-title">{{ actionName }}</span>
    </template>

    <div class="chain-confirm" data-testid="chain-confirm">
      <div class="chain-confirm__summary">
        <img
          v-if="sourceUrl"
          :src="sourceUrl"
          alt="Image this action will use"
          class="chain-confirm__thumb"
          data-testid="chain-confirm-thumb"
        />
        <div class="chain-confirm__text">
          <p id="chain-confirm-desc" class="chain-confirm__desc">{{ description }}</p>
          <p class="chain-confirm__cost" data-testid="chain-confirm-cost">
            <span class="chain-confirm__price">
              <font-awesome-icon :icon="faCoins" class="chain-confirm__coin" aria-hidden="true" />
              {{ creditCost }} {{ creditWord(creditCost) }}
            </span>
            <span aria-hidden="true">·</span>
            <span v-if="canAfford">{{ creditsAfter }} left</span>
            <span v-else>you have {{ credits }}</span>
          </p>
        </div>
      </div>

      <p v-if="extraCopy" class="chain-confirm__note">{{ extraCopy }}</p>

      <p
        v-if="!canAfford"
        class="chain-confirm__note chain-confirm__note--short"
        data-testid="chain-confirm-shortfall"
      >
        You need {{ shortfall }} more {{ creditWord(shortfall) }} to continue.
      </p>

      <label v-else-if="canOptOut" class="chain-confirm__optout">
        <input v-model="dontAskAgain" type="checkbox" data-testid="chain-confirm-skip" />
        <span>Don't ask again for actions under {{ CHAIN_CONFIRM_SKIP_UNDER }} credits</span>
      </label>
    </div>

    <template #actions>
      <button type="button" class="modal-btn modal-btn--ghost" @click="emit('close')">
        Cancel
      </button>
      <button
        v-if="canAfford"
        type="button"
        class="modal-btn modal-btn--primary"
        data-testid="chain-confirm-cta"
        @click="handleConfirm"
      >
        {{ confirmLabel }}
      </button>
      <button
        v-else
        type="button"
        class="modal-btn modal-btn--primary"
        data-testid="chain-confirm-get-credits"
        @click="handleGetCredits"
      >
        Get credits
      </button>
    </template>
  </AppModal>
</template>

<style scoped lang="scss">
$ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);

.chain-confirm {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.chain-confirm__summary {
  display: flex;
  align-items: center;
  gap: 0.875rem;
}

.chain-confirm__thumb {
  width: 4rem;
  height: 4rem;
  flex-shrink: 0;
  border-radius: 0.625rem;
  object-fit: cover;
  background: rgb(var(--tw-surface-2));
  box-shadow: inset 0 0 0 1px rgb(var(--tw-hairline) / 0.6);
}

.chain-confirm__text {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.375rem;
}

.chain-confirm__desc {
  margin: 0;
  font-size: 0.9375rem;
  line-height: 1.5;
  color: rgb(var(--tw-ink));
  text-wrap: pretty;
}

.chain-confirm__cost {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.375rem;
  margin: 0;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--tw-ink-muted));
}

.chain-confirm__price {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  font-weight: 500;
  color: rgb(var(--tw-ink-secondary));
}

.chain-confirm__coin {
  width: 0.8125rem;
  height: 0.8125rem;
  color: rgb(var(--tw-accent));
}

.chain-confirm__note {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: rgb(var(--tw-ink-muted));
}

.chain-confirm__note--short {
  color: rgb(var(--tw-ink));
}

.chain-confirm__optout {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  gap: 0.625rem;
  margin-block: -0.5rem;
  font-size: 0.8125rem;
  line-height: 1.4;
  color: rgb(var(--tw-ink-muted));
  cursor: pointer;

  &:hover {
    color: rgb(var(--tw-ink));
  }

  input {
    width: 1rem;
    height: 1rem;
    flex-shrink: 0;
    margin: 0;
    accent-color: rgb(var(--tw-accent));
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid rgb(var(--tw-accent));
      outline-offset: 2px;
    }
  }
}

.modal-btn {
  display: inline-flex;
  min-height: 2.75rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.75rem;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    filter 150ms $ease-out-expo,
    background-color 150ms $ease-out-expo,
    color 150ms $ease-out-expo;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

.modal-btn--ghost {
  background: transparent;
  color: rgb(var(--tw-ink-muted));

  &:hover {
    background: rgb(var(--tw-surface-2));
    color: rgb(var(--tw-ink));
  }
}

.modal-btn--primary {
  background: rgb(var(--tw-accent));
  color: rgb(var(--tw-canvas));

  &:hover {
    filter: brightness(1.1);
  }
}
</style>
