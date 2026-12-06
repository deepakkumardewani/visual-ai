import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import { FeatureType, type IImageObject } from '@/types';

import { useAppStore } from '@/stores/app';
import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';

import { isTransformFeature, type TransformFeature } from '@/utils/transformFeatures';

/** Records missing a timestamp sort last rather than throwing off the order. */
function createdTime(item: IImageObject): number {
  return item.createdAt ? new Date(item.createdAt).getTime() : 0;
}

function newestFirst(a: IImageObject, b: IImageObject): number {
  return createdTime(b) - createdTime(a);
}

/**
 * Which results the "Your creations" feed shows on the current Create page: an image tool
 * shows its own results, every other page shows text-to-image generations.
 */
export function useCreationsFeed() {
  const appStore = useAppStore();
  const generateStore = useGenerateStore();
  const { feature } = storeToRefs(appStore);
  const { history } = storeToRefs(useUserStore());
  const { isLoading, pendingTransforms } = storeToRefs(generateStore);

  const transformFeature = computed<TransformFeature | null>(() =>
    isTransformFeature(feature.value) ? feature.value : null,
  );
  const feedFeature = computed<string>(() => transformFeature.value ?? FeatureType.IMAGE);

  const feedHistory = computed(() =>
    history.value.filter((item) => item.featureType === feedFeature.value).sort(newestFirst),
  );

  const isPending = computed(() => {
    const tool = transformFeature.value;
    return tool ? generateStore.isTransformInProgress(tool) : isLoading.value;
  });

  const pendingTransform = computed(() =>
    transformFeature.value ? (pendingTransforms.value[transformFeature.value] ?? null) : null,
  );

  return { transformFeature, feedFeature, feedHistory, isPending, pendingTransform };
}
