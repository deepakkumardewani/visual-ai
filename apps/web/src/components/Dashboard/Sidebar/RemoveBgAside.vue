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

import { getTransformCreditCost } from '@/utils/generationCredits';

const userStore = useUserStore();
const dialogStore = useDialogStore();
const generateStore = useGenerateStore();

const { isSignedIn } = useUser();
const { credits } = storeToRefs(userStore);
const { removeBgInProgress } = storeToRefs(generateStore);

const imageUpload = ref<InstanceType<typeof ImageUpload> | null>(null);
const canSubmit = computed(() => Boolean(imageUpload.value?.image) && !removeBgInProgress.value);
const creditCost = getTransformCreditCost('remove_bg');

async function removeBackground() {
  if (!isSignedIn.value) {
    dialogStore.showSignup();
    return;
  }
  if (credits.value < creditCost) {
    dialogStore.showLowCredits();
    return;
  }
  if (!imageUpload.value?.image) return;

  void generateStore.startTransform(FeatureType.REMOVE_BG, { image: imageUpload.value.image });
}

useFeatureSubmit(FeatureType.REMOVE_BG, {
  canSubmit: () => canSubmit.value,
  submit: () => removeBackground(),
});

onMounted(() => generateStore.resumeTransform(FeatureType.REMOVE_BG));
</script>

<template>
  <div
    data-testid="remove-bg-aside"
    class="tw-flex tw-flex-col tw-gap-6"
    aria-label="Remove background settings"
  >
    <ImageUpload ref="imageUpload" />

    <FeatureCta
      label="Remove background"
      busy-label="Removing…"
      test-id="remove-bg-cta"
      :cost="creditCost"
      :loading="removeBgInProgress"
      :disabled="!canSubmit"
      full-width
      @click="removeBackground"
    />
  </div>
</template>
