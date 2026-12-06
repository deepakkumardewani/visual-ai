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
const { reviveInProgress } = storeToRefs(generateStore);

const imageUpload = ref<InstanceType<typeof ImageUpload> | null>(null);
const canSubmit = computed(() => Boolean(imageUpload.value?.image) && !reviveInProgress.value);
const creditCost = getTransformCreditCost('revive');

async function reviveImage() {
  if (!isSignedIn.value) {
    dialogStore.showSignup();
    return;
  }
  if (credits.value < creditCost) {
    dialogStore.showLowCredits();
    return;
  }
  if (!imageUpload.value?.image) return;

  void generateStore.startTransform(FeatureType.REVIVE, { image: imageUpload.value.image });
}

useFeatureSubmit(FeatureType.REVIVE, {
  canSubmit: () => canSubmit.value,
  submit: () => reviveImage(),
});

onMounted(() => generateStore.resumeTransform(FeatureType.REVIVE));
</script>

<template>
  <div
    data-testid="revive-aside"
    class="tw-flex tw-flex-col tw-gap-6"
    aria-label="Revive photo settings"
  >
    <ImageUpload ref="imageUpload" />

    <FeatureCta
      label="Revive"
      busy-label="Reviving…"
      test-id="revive-cta"
      :cost="creditCost"
      :loading="reviveInProgress"
      :disabled="!canSubmit"
      full-width
      @click="reviveImage"
    />
  </div>
</template>
