<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { useUser } from 'vue-clerk';

import { FeatureType } from '@/types';

import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';

import { useFeatureSubmit } from '@/composables/useFeatureSubmit';

import FeatureCta from '@/components/Dashboard/FeatureCta.vue';
import ImageUpload from '@/components/Dashboard/Sidebar/ImageUpload.vue';

import { MODEL_IDS } from '@/utils/constants';
import { getTransformCreditCost } from '@/utils/generationCredits';

const userStore = useUserStore();
const dialogStore = useDialogStore();
const generateStore = useGenerateStore();

const { isSignedIn } = useUser();
const { credits } = storeToRefs(userStore);
const { colorizeInProgress } = storeToRefs(generateStore);

const imageUpload = ref<InstanceType<typeof ImageUpload> | null>(null);
const canSubmit = computed(() => Boolean(imageUpload.value?.image) && !colorizeInProgress.value);
const creditCost = getTransformCreditCost('colorize');

async function colorizeImage() {
  if (!isSignedIn.value) {
    dialogStore.showSignup();
    return;
  }
  if (credits.value < creditCost) {
    dialogStore.showLowCredits();
    return;
  }
  if (!imageUpload.value?.image) return;

  void generateStore.startTransform(FeatureType.COLORIZE, {
    image: imageUpload.value.image,
    modelId: MODEL_IDS.COLORIZE_ADVANCED,
  });
}

useFeatureSubmit(FeatureType.COLORIZE, {
  canSubmit: () => canSubmit.value,
  submit: () => colorizeImage(),
});

onMounted(() => generateStore.resumeTransform(FeatureType.COLORIZE));
</script>

<template>
  <div
    data-testid="colorize-aside"
    class="tw-flex tw-flex-col tw-gap-6"
    aria-label="Colorize image settings"
  >
    <ImageUpload ref="imageUpload" />

    <FeatureCta
      label="Colorize"
      busy-label="Colorizing…"
      test-id="colorize-cta"
      :cost="creditCost"
      :loading="colorizeInProgress"
      :disabled="!canSubmit"
      full-width
      @click="colorizeImage"
    />
  </div>
</template>
