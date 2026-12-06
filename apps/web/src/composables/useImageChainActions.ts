import { MODEL_REGISTRY, type ModelKey } from '@visual-ai/shared';
import { storeToRefs } from 'pinia';
import { useRouter } from 'vue-router';
import { v4 as uuidv4 } from 'uuid';
import { useUser } from 'vue-clerk';

import type { IImage, IImageObject, ImageBody } from '@/types';
import { FeatureType } from '@/types';

import { useAppStore } from '@/stores/app';
import { useAsideStore } from '@/stores/aside';
import {
  useDialogStore,
  type ChainConfirmAction,
  type ConfirmChainActionOptions,
} from '@/stores/dialog';
import { useGenerateStore, type TransformRequest } from '@/stores/generate';
import { useUserStore } from '@/stores/user';

import { useShareActions } from '@/composables/useShareActions';
import { thumbUrl } from '@/utils/cloudinaryUrl';
import { ASPECT_RATIOS } from '@/utils/constants';
import { createFeatureLocation } from '@/utils/dashboardRoutes';
import { getGenerationCreditCost, getTransformCreditCost } from '@/utils/generationCredits';
import { getDownloadImageUrl } from '@/utils/helpers';
import { createLogger } from '@/utils/logger';
import { MODELS } from '@/utils/models';
import { pluralize } from '@/utils/pluralize';
import { DEFAULT_UPSCALE_SCALE, type TransformFeature } from '@/utils/transformFeatures';

const log = createLogger('image-chain');

const REFERENCE_MODEL_KEYS: ModelKey[] = [
  'NANO_BANANA_2',
  'SEEDREAM_4',
  'GPT_IMAGE_2',
  'GROK_IMAGINE',
];

export type ChainImageSource = IImage | string;

export interface GenerationSettingsSource {
  prompt?: string;
  modelName?: string;
  imageType?: string;
  images?: IImage[];
}

export interface ChainNavigateOptions {
  /** Push dashboard Create tab after applying the action (Explore → Create). */
  navigateToDashboard?: boolean;
}

interface ChainTransformSpec {
  feature: TransformFeature;
  action: ChainConfirmAction;
  /** Used in toasts, e.g. "Could not start Upscale". */
  label: string;
  description: string;
  request?: Omit<TransformRequest, 'image'>;
}

const CHAIN_SOURCE_FILE_NAME = 'from-result';

const UPSCALE_CHAIN: ChainTransformSpec = {
  feature: FeatureType.UPSCALE,
  action: 'upscale',
  label: 'Upscale',
  description: `Sharpens and enlarges the image ${DEFAULT_UPSCALE_SCALE}×.`,
  request: { scale: DEFAULT_UPSCALE_SCALE },
};

const REMOVE_BG_CHAIN: ChainTransformSpec = {
  feature: FeatureType.REMOVE_BG,
  action: 'remove-bg',
  label: 'Remove background',
  description: 'Cuts out the subject onto a transparent background.',
};

export const COLORIZE_ALREADY_COLORED_COPY =
  'This image already looks colored. Colorize anyway? It still uses credits.';

/**
 * Shared image chaining: use-as-reference, Upscale/Remove BG preload, and
 * “More like this” re-generation. Used by results, history, dialog, and explore.
 */
export function useImageChainActions() {
  const router = useRouter();
  const appStore = useAppStore();
  const asideStore = useAsideStore();
  const dialogStore = useDialogStore();
  const generateStore = useGenerateStore();
  const userStore = useUserStore();
  const { isSignedIn } = useUser();
  const { showToast } = useShareActions();

  const { progressUrl } = storeToRefs(appStore);
  const {
    typingPrompt,
    mode,
    aspectRatio,
    noOfOutputs,
    outputQuality,
    imageFormat,
    supportsImageInput,
  } = storeToRefs(asideStore);
  const { isLoading } = storeToRefs(generateStore);

  function resolveImageUrl(source: ChainImageSource | null | undefined): string {
    if (!source) return '';
    if (typeof source === 'string') return source;
    return getDownloadImageUrl(source);
  }

  async function fetchImageFile(url: string, fileName: string): Promise<File> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch image (${response.status})`);
    }
    const blob = await response.blob();
    const ext = blob.type.split('/')[1]?.split('+')[0] || 'jpg';
    return new File([blob], fileName.includes('.') ? fileName : `${fileName}.${ext}`, {
      type: blob.type || 'image/jpeg',
    });
  }

  function pickReferenceCapableModel() {
    if (supportsImageInput.value) return;
    for (const key of REFERENCE_MODEL_KEYS) {
      const model = MODELS.find((m) => m.id === key);
      if (model && MODEL_REGISTRY[key]?.fields?.imageInput) {
        mode.value = model;
        return;
      }
    }
    const fallback = MODELS.find((m) => MODEL_REGISTRY[m.id as ModelKey]?.fields?.imageInput);
    if (fallback) mode.value = fallback;
  }

  function goToCreateFeature(_options?: ChainNavigateOptions) {
    void router.push(createFeatureLocation(FeatureType.IMAGE));
  }

  function findModelByName(modelName?: string) {
    if (!modelName?.trim()) return undefined;
    return MODELS.find(
      (m) => m.title.toLowerCase() === modelName.trim().toLowerCase() || m.id === modelName,
    );
  }

  function applyModelFromName(modelName?: string) {
    const match = findModelByName(modelName);
    if (match) mode.value = match;
  }

  function moreLikeThisCreditCost(item: GenerationSettingsSource | IImageObject) {
    const sourceCost = findModelByName(item.modelName)?.creditCost;
    const baseCostPerImage = sourceCost ?? mode.value.creditCost ?? 1;
    return getGenerationCreditCost(noOfOutputs.value, baseCostPerImage);
  }

  function confirmChainAction(options: ConfirmChainActionOptions): Promise<boolean> {
    return dialogStore.confirmChainAction(options);
  }

  function applyAspectFromItem(item: GenerationSettingsSource) {
    const fromImage = item.images?.[0]?.aspectRatio;
    const ratioTitle = fromImage || undefined;
    if (ratioTitle) {
      const match = ASPECT_RATIOS.find((r) => r.title === ratioTitle);
      if (match) {
        aspectRatio.value = match;
        return;
      }
    }
    if (item.imageType) {
      const byType = ASPECT_RATIOS.find((r) => r.type === item.imageType);
      if (byType) aspectRatio.value = byType;
    }
  }

  function applyGenerationSettings(item: GenerationSettingsSource) {
    const prompt = item.prompt?.trim() ?? '';
    if (prompt) typingPrompt.value = prompt;
    applyModelFromName(item.modelName);
    applyAspectFromItem(item);
  }

  async function useAsReference(
    source: ChainImageSource | null | undefined,
    options?: ChainNavigateOptions & { fileName?: string },
  ) {
    const url = resolveImageUrl(source);
    if (!url) {
      showToast('Nothing to use as reference');
      return false;
    }

    try {
      const file = await fetchImageFile(url, options?.fileName ?? 'reference');
      pickReferenceCapableModel();
      asideStore.setReferenceImage(file);
      goToCreateFeature(options);
      showToast('Reference image added');
      return true;
    } catch (error) {
      log.error('use as reference failed', { error });
      showToast('Could not use as reference');
      return false;
    }
  }

  /**
   * Confirm, then start the tool job right away and open its page, where the progress
   * card is already showing. The source is also staged in the sidebar for a re-run.
   */
  async function runChainTransform(
    source: ChainImageSource | null | undefined,
    spec: ChainTransformSpec,
  ): Promise<boolean> {
    const url = resolveImageUrl(source);
    if (!url) {
      showToast('Nothing to send');
      return false;
    }
    if (!isSignedIn.value) {
      dialogStore.showSignup();
      return false;
    }

    const confirmed = await confirmChainAction({
      action: spec.action,
      creditCost: getTransformCreditCost(spec.feature),
      sourceUrl: thumbUrl(url),
      description: spec.description,
    });
    if (!confirmed) return false;

    if (generateStore.isTransformInProgress(spec.feature)) {
      showToast(`${spec.label} is already running`);
      await router.push(createFeatureLocation(spec.feature));
      return false;
    }

    let file: File;
    try {
      file = await fetchImageFile(url, CHAIN_SOURCE_FILE_NAME);
    } catch (error) {
      log.error('chain transform could not load the source image', {
        error,
        feature: spec.feature,
      });
      showToast(`Could not start ${spec.label}`);
      return false;
    }

    void generateStore.startTransform(spec.feature, { image: file, ...spec.request });
    asideStore.stagePendingFeatureImage(file);
    await router.push(createFeatureLocation(spec.feature));
    return true;
  }

  function sendToUpscale(source: ChainImageSource | null | undefined): Promise<boolean> {
    return runChainTransform(source, UPSCALE_CHAIN);
  }

  function sendToRemoveBg(source: ChainImageSource | null | undefined): Promise<boolean> {
    return runChainTransform(source, REMOVE_BG_CHAIN);
  }

  /**
   * Re-run generation with the item’s prompt/model/settings (falling back to
   * current aside values), respecting auth, credits, and in-progress state.
   */
  async function moreLikeThis(
    item: GenerationSettingsSource | IImageObject | null | undefined,
    options?: ChainNavigateOptions,
  ) {
    if (!item) {
      showToast('Nothing to vary');
      return false;
    }

    const confirmed = await confirmChainAction({
      action: 'more-like-this',
      creditCost: moreLikeThisCreditCost(item),
      sourceUrl: thumbUrl(resolveImageUrl(item.images?.[0])),
      description: `Generates ${pluralize(noOfOutputs.value, 'new image')} from the same prompt and model.`,
    });
    if (!confirmed) return false;

    applyGenerationSettings(item);
    goToCreateFeature(options);

    const prompt = typingPrompt.value.trim();
    if (!prompt) {
      showToast('No prompt to vary');
      return false;
    }

    if (isLoading.value) {
      showToast('Generation already in progress');
      return false;
    }

    if (!isSignedIn.value) {
      dialogStore.showSignup();
      return false;
    }

    if (!userStore.canAffordOutputs(noOfOutputs.value, mode.value.creditCost ?? 1)) {
      dialogStore.showLowCredits();
      return false;
    }

    const jobId = uuidv4();
    const supportsOutputQuality = Boolean(
      MODEL_REGISTRY[mode.value.id as keyof typeof MODEL_REGISTRY]?.fields.outputQuality,
    );
    const input: ImageBody = {
      jobId,
      modelId: mode.value.id,
      imageType: aspectRatio.value.type,
      modelName: mode.value.title,
      prompt,
      noOfOutputs: noOfOutputs.value,
      ...(supportsOutputQuality ? { outputQuality: outputQuality.value === 0 ? 70 : 100 } : {}),
      aspectRatio: aspectRatio.value.title,
      outputFormat: imageFormat.value.title.toLowerCase(),
    };

    void generateStore.generateImage(input);
    progressUrl.value = `${import.meta.env.VITE_API_BASEPATH}/progress?jobId=${jobId}`;
    appStore.imageOpen();
    showToast('Generating variations…');
    return true;
  }

  return {
    resolveImageUrl,
    useAsReference,
    sendToUpscale,
    sendToRemoveBg,
    applyGenerationSettings,
    moreLikeThis,
    confirmChainAction,
  };
}
