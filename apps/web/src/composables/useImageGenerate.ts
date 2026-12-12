import { storeToRefs } from 'pinia';
import { computed } from 'vue';
import { v4 as uuidv4 } from 'uuid';
import { useUser } from 'vue-clerk';

import { type ImageBody, FeatureType } from '@/types';

import { useAppStore } from '@/stores/app';
import { useAsideStore } from '@/stores/aside';
import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';

import { useFeatureSubmit } from '@/composables/useFeatureSubmit';

import { getGenerationCreditCost } from '@/utils/generationCredits';
import { outputQualityFromToggle, pickSupportedImageFields } from '@/utils/modelPayload';

/** Image-submit logic shared by every Generate button for the image feature. */
export function useImageGenerate() {
  const generateStore = useGenerateStore();
  const appStore = useAppStore();
  const dialogStore = useDialogStore();
  const asideStore = useAsideStore();
  const userStore = useUserStore();

  const { isSignedIn } = useUser();
  const { progressUrl } = storeToRefs(appStore);
  const { isLoading } = storeToRefs(generateStore);
  const { aspectRatio, noOfOutputs, outputQuality, imageFormat, mode, typingPrompt } =
    storeToRefs(asideStore);

  const isPremium = computed(() => mode.value.tier === 'premium');
  const costPerImage = computed(() => mode.value.creditCost ?? 1);
  const creditCost = computed(() => getGenerationCreditCost(noOfOutputs.value, costPerImage.value));
  const canAfford = computed(() =>
    userStore.canAffordOutputs(noOfOutputs.value, costPerImage.value),
  );
  const isLowCredits = computed(() => Boolean(isSignedIn.value) && !canAfford.value);
  const isDisabled = computed(() => typingPrompt.value === '' || isLoading.value);

  async function generateImage() {
    if (isDisabled.value) return;

    if (!isSignedIn.value) {
      dialogStore.showSignup();
      return;
    }

    if (!canAfford.value) {
      dialogStore.showLowCredits();
      return;
    }

    const jobId = uuidv4();
    const input: ImageBody = {
      jobId,
      modelId: mode.value.id,
      imageType: aspectRatio.value.type,
      modelName: mode.value.title,
      prompt: typingPrompt.value,
      ...pickSupportedImageFields(mode.value.id, {
        aspectRatio: aspectRatio.value.title,
        outputFormat: imageFormat.value.title.toLowerCase(),
        outputQuality: outputQualityFromToggle(outputQuality.value),
        noOfOutputs: noOfOutputs.value,
      }),
    };

    generateStore.generateImage(input);

    progressUrl.value = `${import.meta.env.VITE_API_BASEPATH}/progress?jobId=${jobId}`;
    appStore.imageOpen();
  }

  // The registry is keyed by feature and ref-counted, so several mounted CTAs
  // still resolve to one registered submit and Mod+Enter fires a single request.
  useFeatureSubmit(FeatureType.IMAGE, {
    canSubmit: () => !isDisabled.value && !isLowCredits.value,
    submit: generateImage,
  });

  return { isLoading, isPremium, creditCost, isLowCredits, isDisabled, generateImage };
}
