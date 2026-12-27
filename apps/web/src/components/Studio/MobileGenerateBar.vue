<script setup lang="ts">
/**
 * Below 1024px the composer's actions live in this bar, pinned directly above the compact player
 * (StudioFrame places it with the player-offset variable), so Generate stays in reach however
 * long the composer gets. Model pill, Generate and its cost on one row; 44px targets.
 */
import { computed, useId } from 'vue';

import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import { totalCredits } from '@/utils/creditCopy';
import { canAffordGeneration } from '@/utils/generationCredits';

const props = withDefaults(
  defineProps<{
    cost: number;
    modelLabel: string;
    modelExpanded?: boolean;
    /** Why Generate is blocked (empty prompt, over the limit); empty means it can run. */
    disabledReason?: string;
    /** What pressing Generate will do next, when that needs saying; a block takes its place. */
    notice?: string;
    busy?: boolean;
  }>(),
  { modelExpanded: false, disabledReason: '', notice: '', busy: false },
);

const emit = defineEmits<{ generate: []; 'open-model': [] }>();

const userStore = useUserStore();
const dialogStore = useDialogStore();
const reasonId = useId();

/** The server spends daily credits first, then purchased ones, so both count here. */
const balance = computed(() => totalCredits(userStore.dailyCredits, userStore.credits));
const shortfall = computed(() => Math.max(props.cost - balance.value, 0));
const canAfford = computed(() => canAffordGeneration(balance.value, { cost: props.cost }));
const reason = computed(() => {
  if (props.disabledReason) return props.disabledReason;
  if (!canAfford.value) return `You need ${shortfall.value} more credits.`;
  return props.notice;
});

function onGenerate() {
  if (!canAfford.value) {
    dialogStore.showLowCredits({ required: props.cost, available: balance.value });
    return;
  }
  emit('generate');
}
</script>

<template>
  <div
    data-testid="mobile-generate-bar"
    class="tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-bg-canvas tw-px-4 tw-py-3"
  >
    <p
      v-if="reason"
      :id="reasonId"
      data-testid="mobile-generate-reason"
      class="tw-m-0 tw-text-[0.8125rem] tw-text-ink-muted"
    >
      {{ reason }}
    </p>
    <div class="tw-flex tw-items-center tw-gap-2">
      <PillButton
        name="Model"
        :label="modelLabel"
        :expanded="modelExpanded"
        class="!tw-h-11"
        @click="emit('open-model')"
      >
        <template v-if="$slots['model-icon']" #icon>
          <slot name="model-icon" />
        </template>
      </PillButton>
      <GenerateButton
        block
        class="tw-flex-1"
        :cost="cost"
        :busy="busy"
        :disabled="Boolean(disabledReason)"
        :described-by="reason ? reasonId : undefined"
        @generate="onGenerate"
      />
    </div>
  </div>
</template>
