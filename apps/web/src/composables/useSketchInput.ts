import { computed, onScopeDispose, ref, shallowRef } from 'vue';

import type { useSketchCanvas } from '@/composables/useSketchCanvas';
import { VIDEO_UPLOAD_RULES } from '@/composables/useToolVideoUpload';
import { downscaleImage, UNREADABLE_IMAGE_COPY } from '@/utils/downscaleImage';
import { createLogger } from '@/utils/logger';

const log = createLogger('sketchInput');

export type SketchInputMode = 'draw' | 'upload';

export interface SketchUploadedImage {
  /** What Generate sends: the picked file, or its downscaled copy. */
  file: File;
  /** Local object URL of `file`; revoked when it is replaced or removed. */
  previewUrl: string;
  /** Name of the file the user picked. */
  name: string;
}

type SketchSource = Pick<ReturnType<typeof useSketchCanvas>, 'hasContent' | 'toFile' | 'clear'>;

const UPLOAD_RULES = VIDEO_UPLOAD_RULES['tool-image'];
const ACCEPTED_TYPES = UPLOAD_RULES.accept.split(',');

/** The full accept list, not the `image/` prefix, so a GIF is turned away here. */
function uploadProblem(file: File): string {
  if (!ACCEPTED_TYPES.includes(file.type)) return UPLOAD_RULES.wrongTypeCopy;
  return file.size > UPLOAD_RULES.maxBytes ? UPLOAD_RULES.tooLargeCopy : '';
}

/**
 * The two inputs of the sketch tool, drawn and uploaded. Each keeps its own content when the
 * mode changes; only the active one is sent.
 */
export function useSketchInput(sketch: SketchSource) {
  const mode = ref<SketchInputMode>('draw');
  const upload = shallowRef<SketchUploadedImage | null>(null);
  const error = ref('');
  const isPreparing = ref(false);
  /** Goes up with each pick and removal, so a decode that was overtaken is ignored. */
  let latestRun = 0;

  // While a replacement is being read, the old file must not be sent in its place.
  const hasInput = computed(() => {
    if (mode.value === 'draw') return sketch.hasContent.value;
    return Boolean(upload.value) && !isPreparing.value;
  });

  function revokePreview() {
    if (upload.value) URL.revokeObjectURL(upload.value.previewUrl);
  }

  /** Takes one file, replacing the previous one; a refused file leaves the previous one. */
  async function select(picked: File): Promise<void> {
    error.value = uploadProblem(picked);
    if (error.value) return;
    latestRun += 1;
    const run = latestRun;
    isPreparing.value = true;
    try {
      const file = await downscaleImage(picked);
      if (run !== latestRun) return;
      revokePreview();
      upload.value = { file, previewUrl: URL.createObjectURL(file), name: picked.name };
    } catch (cause) {
      if (run !== latestRun) return;
      log.warn('sketch upload could not be read', { type: picked.type, error: cause });
      error.value = UNREADABLE_IMAGE_COPY;
    } finally {
      if (run === latestRun) isPreparing.value = false;
    }
  }

  function remove() {
    latestRun += 1;
    revokePreview();
    upload.value = null;
    error.value = '';
    isPreparing.value = false;
  }

  /** The active mode's image, or null when there is nothing to send. */
  async function toFile(): Promise<File | null> {
    if (!hasInput.value) return null;
    return mode.value === 'draw' ? sketch.toFile() : (upload.value?.file ?? null);
  }

  onScopeDispose(remove);

  return {
    mode,
    upload,
    error,
    isPreparing,
    hasInput,
    select,
    remove,
    clear: sketch.clear,
    toFile,
  };
}
