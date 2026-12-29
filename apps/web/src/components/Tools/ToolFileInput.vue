<script setup lang="ts">
import { computed } from 'vue';

import AttachedFile from '@/components/Video/AttachedFile.vue';
import UploadDropZone from '@/components/Video/UploadDropZone.vue';

import {
  type ToolVideoUpload,
  type UploadedFile,
  useToolVideoUpload,
  type VideoUploadPurpose,
} from '@/composables/useToolVideoUpload';

import ToolDropZone from './ToolDropZone.vue';

const props = withDefaults(
  defineProps<{
    purpose: Extract<VideoUploadPurpose, 'tool-image' | 'tool-video'>;
    label: string;
    hint: string;
    buttonLabel: string;
    testId: string;
    /** `stage` fills a tool's stage and leaves showing the attached file to the host. */
    variant?: 'field' | 'stage';
    /** Stage variant: the accepted types and size. */
    limits?: string;
    /** Stage variant: the drop zone's picture. */
    icon?: 'image' | 'video' | 'captions';
    /** Held by the host when the upload has to outlive this input. */
    upload?: ToolVideoUpload;
  }>(),
  { variant: 'field', limits: '', icon: 'image', upload: undefined },
);

const uploaded = defineModel<UploadedFile | null>({ required: true });
const upload = props.upload ?? useToolVideoUpload(props.purpose, uploaded);

const detail = computed(() =>
  uploaded.value?.durationSec ? `${Math.round(uploaded.value.durationSec)} s` : undefined,
);
</script>

<template>
  <ToolDropZone
    v-if="variant === 'stage'"
    :heading="label"
    :hint="hint"
    :limits="limits"
    :icon="icon"
    :accept="upload.rules.accept"
    :button-label="buttonLabel"
    :dragging="upload.isDragging.value"
    :busy="upload.isUploading.value"
    :error="upload.error.value"
    :notice="upload.ignoredNotice.value"
    :test-id="testId"
    @pick="upload.onPick"
    @dragover="upload.onDragOver"
    @dragleave="upload.onDragLeave"
    @drop="upload.onDrop"
  />
  <AttachedFile
    v-else-if="uploaded"
    :label="label"
    :name="uploaded.name"
    :detail="detail"
    :preview-url="purpose === 'tool-image' ? uploaded.previewUrl : undefined"
    :test-id="testId"
    @remove="upload.clear()"
  />
  <UploadDropZone
    v-else
    :label="label"
    :hint="hint"
    :accept="upload.rules.accept"
    :button-label="buttonLabel"
    :dragging="upload.isDragging.value"
    :busy="upload.isUploading.value"
    :error="upload.error.value"
    :notice="upload.ignoredNotice.value"
    :test-id="testId"
    @pick="upload.onPick"
    @dragover="upload.onDragOver"
    @dragleave="upload.onDragLeave"
    @drop="upload.onDrop"
  />
</template>
