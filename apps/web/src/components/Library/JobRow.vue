<script setup lang="ts">
/**
 * A studio's current job at the top of its library: the pending row, the error card, or a finished
 * track that could not be saved. A saved track needs nothing here: its own row arrives in the list
 * while the pending row fades out over it.
 */
import type { MediaAssetDto, MediaJobStage } from '@visual-ai/shared';
import { computed, ref, watch } from 'vue';

import type { IImageObject } from '@/types';

import UnsavedResultNotice from '@/components/Dashboard/Canvas/UnsavedResultNotice.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';

import type { MediaJobState } from '@/composables/useMediaJob';
import type { CoverKind } from '@/utils/coverArt';

import PendingRow from './PendingRow.vue';

const props = defineProps<{
  state: MediaJobState;
  kind: CoverKind;
  /** Seeds the placeholder sleeve; one per run. */
  jobId: string;
  prompt: string;
  modelLabel: string;
}>();

const emit = defineEmits<{
  retry: [];
  dismiss: [];
  edit: [];
  play: [asset: MediaAssetDto];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
  favorite: [asset: MediaAssetDto, next: boolean];
}>();

const progress = computed<{ stage: MediaJobStage; elapsedMs: number } | null>(() => {
  const { state } = props;
  if (state.phase === 'submitting' || state.phase === 'queued') {
    return { stage: 'queued', elapsedMs: 0 };
  }
  return state.phase === 'running' ? { stage: state.stage, elapsedMs: state.elapsedMs } : null;
});

const unsavedAsset = computed(() =>
  props.state.phase === 'succeeded' && !props.state.asset.saved ? props.state.asset : null,
);
const isNoticeDismissed = ref(false);
watch(
  () => unsavedAsset.value?.id,
  () => {
    isNoticeDismissed.value = false;
  },
);

// UnsavedResultNotice only reads the result's url, for its download link.
const unsavedResult = computed<IImageObject | null>(() => {
  const asset = unsavedAsset.value;
  if (!asset) return null;
  return {
    userId: '',
    prompt: asset.prompt ?? asset.title,
    featureType: asset.feature,
    images: [
      {
        name: asset.title,
        aiImageUrl: asset.url,
        resolution: '',
        aspectRatio: '',
        width: 0,
        height: 0,
        format: asset.format ?? '',
        bytes: asset.bytes ?? 0,
      },
    ],
  };
});
</script>

<template>
  <div class="tw-relative">
    <Transition
      leave-active-class="tw-pointer-events-none tw-absolute tw-inset-x-0 tw-top-0 tw-z-10 tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-to-class="tw-opacity-0"
    >
      <ul
        v-if="progress || unsavedAsset"
        class="tw-m-0 tw-list-none tw-p-0 tw-pb-2"
        aria-label="Current job"
      >
        <PendingRow
          :key="jobId"
          :job-id="jobId"
          :stage="progress?.stage ?? 'saving'"
          :elapsed-ms="progress?.elapsedMs ?? 0"
          :kind="kind"
          :prompt="prompt"
          :asset="unsavedAsset"
          @open="emit('play', $event)"
          @more="(asset, anchor) => emit('more', asset, anchor)"
          @favorite="(asset, next) => emit('favorite', asset, next)"
        />
      </ul>
    </Transition>

    <div v-if="unsavedResult && !isNoticeDismissed" class="tw-pb-4">
      <UnsavedResultNotice :result="unsavedResult" @dismiss="isNoticeDismissed = true" />
    </div>

    <div v-if="state.phase === 'failed'" class="tw-pb-4">
      <StudioErrorState
        :heading="`${modelLabel} couldn’t finish this one.`"
        :message="state.message"
        :no-charge="state.noCharge"
        secondary-label="Edit prompt"
        @action="emit('retry')"
        @secondary="emit('edit')"
      />
    </div>
    <div v-else-if="state.phase === 'rejected'" class="tw-pb-4">
      <StudioErrorState
        :message="state.message"
        action-label="Dismiss"
        secondary-label="Edit prompt"
        @action="emit('dismiss')"
        @secondary="emit('edit')"
      />
    </div>
  </div>
</template>
