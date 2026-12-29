<script setup lang="ts">
/** The Upload side of the sketch stage: a drop area, then the picture on the paper with its file. */
import { computed, ref, useTemplateRef } from 'vue';

import StudioErrorState from '@/components/Studio/StudioErrorState.vue';

import type { useSketchInput } from '@/composables/useSketchInput';
import { useStageFocus } from '@/composables/useStageFocus';
import { VIDEO_UPLOAD_RULES } from '@/composables/useToolVideoUpload';

import { UNREADABLE_IMAGE_COPY } from '@/utils/downscaleImage';
import { formatFileSize } from '@/utils/helpers';

import { SKETCH_PAPER_CLASS, UPLOAD_BLEND_CLASS } from './sketchPaper';
import ToolDropZone from './ToolDropZone.vue';
import ToolUploadCard from './ToolUploadCard.vue';

const RULES = VIDEO_UPLOAD_RULES['tool-image'];
const REFUSED_FILE_HEADING = "This file can't be used";
const DAMAGED_FILE_COPY = 'The file may be damaged. Try another one.';

const props = defineProps<{
  input: Pick<
    ReturnType<typeof useSketchInput>,
    'upload' | 'error' | 'isPreparing' | 'select' | 'remove'
  >;
}>();

const isDragging = ref(false);
/** The file being read, for the progress card. */
const reading = ref<{ name: string; size: number } | null>(null);

const upload = computed(() => props.input.upload.value);
const error = computed(() => props.input.error.value);
const isPreparing = computed(() => props.input.isPreparing.value);
const isUnreadable = computed(() => error.value === UNREADABLE_IMAGE_COPY);
const errorHeading = computed(() =>
  isUnreadable.value ? UNREADABLE_IMAGE_COPY : REFUSED_FILE_HEADING,
);
const errorMessage = computed(() => (isUnreadable.value ? DAMAGED_FILE_COPY : error.value));

// The chip, the card and the drop area all swap out under the button that was pressed.
const root = useTemplateRef<HTMLElement>('root');
useStageFocus({
  stage: root,
  changes: [upload, isPreparing, errorMessage],
  preferred: () => (upload.value || isPreparing.value ? null : root.value?.querySelector('button')),
});

async function take(file: File | undefined) {
  if (!file) return;
  reading.value = { name: file.name, size: file.size };
  await props.input.select(file);
}

function onPick(event: Event) {
  const field = event.target as HTMLInputElement;
  void take(field.files?.[0]);
  // Picking the same file again must still fire a change.
  field.value = '';
}

function onDragOver(event: DragEvent) {
  event.preventDefault();
  isDragging.value = true;
}

function onDrop(event: DragEvent) {
  event.preventDefault();
  isDragging.value = false;
  void take(event.dataTransfer?.files[0]);
}

function dismissError() {
  props.input.error.value = '';
}
</script>

<template>
  <div
    ref="root"
    role="group"
    tabindex="-1"
    aria-label="Uploaded sketch"
    class="tw-relative tw-h-full tw-w-full tw-rounded-card-lg focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent"
    data-testid="sketch-upload-stage"
  >
    <div
      v-if="upload"
      class="tw-relative tw-h-full tw-w-full tw-px-4 tw-pb-16 tw-pt-4 sm:tw-px-20 sm:tw-pt-16"
      :class="SKETCH_PAPER_CLASS"
      @dragover="onDragOver"
      @dragleave="isDragging = false"
      @drop="onDrop"
    >
      <img
        :src="upload.previewUrl"
        :alt="`Your sketch: ${upload.name}`"
        class="tw-block tw-h-full tw-w-full tw-object-contain"
        :class="UPLOAD_BLEND_CLASS"
        draggable="false"
        data-testid="sketch-upload-preview"
      />
      <span
        class="tw-pointer-events-none tw-absolute tw-inset-0 tw-bg-accent/15 tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-150"
        :class="isDragging ? 'tw-opacity-100' : 'tw-opacity-0'"
        aria-hidden="true"
      />
    </div>
    <!-- Clears the Draw / Upload switch that floats on top from 640px and, after a refusal, the card below. -->
    <div
      v-else
      class="tw-h-full tw-w-full tw-bg-surface-2 sm:tw-pt-12"
      :class="
        errorMessage &&
        'tw-pb-40 sm:tw-pb-32 [@media(max-width:639.98px)_and_(max-height:799px)]:tw-pb-[7.25rem]'
      "
    >
      <ToolDropZone
        heading="Drop a sketch"
        hint="A photo or scan of a drawing works. A new file replaces it."
        limits="JPG, PNG or WEBP, up to 5 MB"
        :accept="RULES.accept"
        button-label="Choose a file"
        :dragging="isDragging"
        :busy="isPreparing"
        error=""
        notice=""
        test-id="sketch-upload"
        :condensed="Boolean(errorMessage)"
        @pick="onPick"
        @dragover="onDragOver"
        @dragleave="isDragging = false"
        @drop="onDrop"
      />
    </div>

    <Transition
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-150"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-150"
      enter-from-class="tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0"
      leave-to-class="tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0"
    >
      <div
        v-if="upload && !isPreparing"
        class="tw-absolute tw-bottom-3 tw-left-3 tw-flex tw-h-11 tw-max-w-[calc(100%-1.5rem)] tw-items-center tw-gap-2 tw-rounded-full tw-bg-canvas tw-pl-3.5 tw-text-[0.8125rem] tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline"
        data-testid="sketch-file-chip"
      >
        <svg
          viewBox="0 0 24 24"
          class="tw-size-4 tw-shrink-0 tw-text-ink-muted"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="3.5" y="5" width="17" height="14" rx="2" />
          <circle cx="8.5" cy="9.8" r="1.5" />
          <path d="M4 16.5l4.5-4 3.5 3 3-2.5 5 4" />
        </svg>
        <span class="tw-truncate tw-font-semibold tw-text-ink-primary">{{ upload.name }}</span>
        <span class="tw-shrink-0 tw-text-xs tw-tabular-nums tw-text-ink-muted">
          {{ formatFileSize(upload.file.size) }}
        </span>
        <button
          type="button"
          aria-label="Remove image"
          title="Remove image"
          data-testid="sketch-upload-remove"
          class="tw-grid tw-size-11 tw-shrink-0 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
          @click="input.remove()"
        >
          <svg
            viewBox="0 0 24 24"
            class="tw-size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </Transition>

    <div
      v-if="isPreparing && reading"
      class="tw-absolute tw-inset-x-0 tw-bottom-0 tw-flex tw-justify-center tw-p-4"
    >
      <ToolUploadCard :name="reading.name" :size-bytes="reading.size" :max-bytes="RULES.maxBytes" />
    </div>
    <!-- Over an earlier upload the card can be closed; over the drop area the button is the way on. -->
    <div
      v-else-if="errorMessage"
      class="tw-absolute tw-inset-x-0 tw-bottom-0 tw-flex tw-justify-center tw-p-3 sm:tw-p-5"
      data-testid="sketch-upload-error"
    >
      <StudioErrorState
        class="tw-w-full tw-max-w-[28.75rem]"
        :heading="errorHeading"
        :message="errorMessage"
        :action-label="upload ? 'Dismiss' : ''"
        @action="dismissError"
      />
    </div>
  </div>
</template>
