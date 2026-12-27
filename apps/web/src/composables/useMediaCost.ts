import type { MediaCostInput, MediaModelKey } from '@visual-ai/shared';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';

import { useUserStore } from '@/stores/user';

import { canAffordGeneration } from '@/utils/generationCredits';
import { mediaCredits } from '@/utils/mediaCredits';

/** Billed on a quantity the client can only approximate (character count after tag expansion). */
const ESTIMATED_COST_MODELS: readonly MediaModelKey[] = [
  'MINIMAX_SPEECH_28_HD',
  'MINIMAX_SPEECH_28_TURBO',
];
/** P-Video bills audio-driven runs on the stored audio duration, which is known only server-side (G1). */
const AUDIO_DRIVEN_ESTIMATED_MODEL: MediaModelKey = 'P_VIDEO';

export interface MediaCostOptions {
  modelKey: MaybeRefOrGetter<MediaModelKey>;
  input: MaybeRefOrGetter<MediaCostInput>;
  /** True when the P-Video run takes its length from an audio file. */
  audioDriven?: MaybeRefOrGetter<boolean>;
}

/** Reactive price of a job, from the same function the model picker and the API use. */
export function useMediaCost(options: MediaCostOptions) {
  const userStore = useUserStore();

  const cost = computed(() => mediaCredits(toValue(options.modelKey), toValue(options.input)));

  const estimated = computed(() => {
    const modelKey = toValue(options.modelKey);
    if (ESTIMATED_COST_MODELS.includes(modelKey)) return true;
    return modelKey === AUDIO_DRIVEN_ESTIMATED_MODEL && Boolean(toValue(options.audioDriven));
  });

  const balance = computed(() => (userStore.dailyCredits || 0) + (userStore.credits || 0));

  const canAfford = computed(
    () => cost.value !== null && canAffordGeneration(balance.value, { cost: cost.value }),
  );

  return { cost, estimated, balance, canAfford };
}
