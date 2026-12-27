<script setup lang="ts">
import { computed } from 'vue';

import AttachedFile from '@/components/Video/AttachedFile.vue';
import UploadDropZone from '@/components/Video/UploadDropZone.vue';

import type { ToolVideoUpload } from '@/composables/useToolVideoUpload';

const LABEL = 'Start image';
const HINT = 'Optional. Drop an image here to animate it.';

/** Owned by the page: the first-run and docked composers mount this input in turn. */
const props = defineProps<{ upload: ToolVideoUpload }>();
const uploaded = computed(() => props.upload.uploaded.value);
</script>

<template>
  <AttachedFile
    v-if="uploaded"
    :label="LABEL"
    :name="uploaded.name"
    detail="First frame"
    :preview-url="uploaded.previewUrl"
    test-id="video-image"
    @remove="upload.clear()"
  />
  <UploadDropZone
    v-else
    :label="LABEL"
    :hint="HINT"
    :accept="upload.rules.accept"
    button-label="Choose image"
    :dragging="upload.isDragging.value"
    :busy="upload.isUploading.value"
    :error="upload.error.value"
    :notice="upload.ignoredNotice.value"
    test-id="video-image"
    @pick="upload.onPick"
    @dragover="upload.onDragOver"
    @dragleave="upload.onDragLeave"
    @drop="upload.onDrop"
  />
</template>
