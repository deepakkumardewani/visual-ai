<script setup lang="ts">
/** The video a tool works on, with a way to swap it. */
import { computed, useId, useTemplateRef } from 'vue';

import type { ToolVideoUpload } from '@/composables/useToolVideoUpload';

import { formatFileSize } from '@/utils/helpers';
import { formatTimeCode } from '@/utils/timeCode';

const props = defineProps<{
  label: string;
  upload: ToolVideoUpload;
  testId: string;
  /** The file is in use by a run. */
  disabled?: boolean;
}>();

/** Stays focusable, so the button does not lose keyboard focus to the upload it starts. */
const isLocked = computed(() => props.disabled || props.upload.isUploading.value);
const file = computed(() => props.upload.uploaded.value);
/** Without a file the drop zone is showing, and it says this itself. */
const refusal = computed(() => (file.value ? props.upload.error.value : ''));
const errorId = useId();
const picker = useTemplateRef<HTMLInputElement>('picker');
const name = computed(() => props.upload.pending.value?.name ?? file.value?.name);
const detail = computed(() => {
  if (props.upload.pending.value || !file.value) return '';
  const { durationSec, file: source } = file.value;
  const length = durationSec ? formatTimeCode(durationSec) : '';
  const weight = source ? formatFileSize(source.size) : '';
  return [length, weight].filter(Boolean).join(', ');
});

function choose() {
  if (!isLocked.value) picker.value?.click();
}
</script>

<template>
  <div class="tw-min-w-0">
    <!-- On the label's line, so the row of controls does not grow under the pointer. -->
    <div
      class="tw-mb-1.5 tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-text-[0.78125rem]"
    >
      <p class="tw-m-0 tw-shrink-0 tw-font-semibold tw-text-ink-muted">{{ label }}</p>
      <p
        v-if="refusal"
        :id="errorId"
        role="alert"
        class="tw-m-0 tw-min-w-0 tw-text-right tw-text-accent-text"
        :data-testid="`${testId}-error`"
      >
        {{ refusal }}
      </p>
    </div>
    <div
      class="tw-flex tw-h-11 tw-items-center tw-gap-2.5 tw-rounded-xl tw-border tw-border-solid tw-bg-canvas tw-pl-3.5 tw-text-sm"
      :class="refusal ? 'tw-border-accent' : 'tw-border-border'"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-4 tw-shrink-0 tw-text-ink-muted"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="3.5" y="5" width="17" height="14" rx="2" />
        <path d="M8 5v14M16 5v14M3.5 9.7H8M3.5 14.3H8M16 9.7h4.5M16 14.3h4.5" />
      </svg>
      <span v-if="name" class="tw-min-w-0 tw-truncate tw-font-semibold tw-text-ink-primary">{{
        name
      }}</span>
      <span v-else class="tw-pr-3.5 tw-text-ink-muted">No video yet</span>
      <span
        v-if="detail"
        class="tw-shrink-0 tw-text-xs tw-tabular-nums tw-text-ink-muted"
        :data-testid="`${testId}-detail`"
        >{{ detail }}</span
      >
      <button
        v-if="file"
        type="button"
        aria-label="Replace video"
        title="Replace video"
        :aria-disabled="isLocked || undefined"
        :aria-describedby="refusal ? errorId : undefined"
        :data-testid="`${testId}-replace`"
        class="tw-ml-auto tw-grid tw-size-11 tw-shrink-0 tw-place-items-center tw-rounded-xl tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 aria-disabled:tw-cursor-not-allowed aria-disabled:hover:tw-text-ink-muted aria-disabled:active:tw-scale-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
        @click="choose"
      >
        <svg
          viewBox="0 0 24 24"
          class="tw-size-4"
          :class="isLocked && 'tw-opacity-40'"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12a7 7 0 1 0 2.3-5.2M5 4.5v3.6h3.6" />
        </svg>
      </button>
      <input
        ref="picker"
        type="file"
        class="tw-hidden"
        tabindex="-1"
        aria-hidden="true"
        :accept="upload.rules.accept"
        @change="upload.onPick"
      />
    </div>
  </div>
</template>
