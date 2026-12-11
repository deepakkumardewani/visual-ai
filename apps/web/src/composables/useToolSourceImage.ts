import { onBeforeUnmount, ref } from 'vue';

import { useAsideStore } from '@/stores/aside';

import { useImageDrop, validateImageFile } from '@/composables/useImageDrop';

const SAMPLE_LOAD_ERROR = 'Could not load that sample. Try another or upload your own.';
const FALLBACK_SAMPLE_MIME = 'image/webp';

function fileNameFromUrl(src: string): string {
  return src.split('/').pop() || 'sample.webp';
}

/**
 * Hands a picked, dropped or sample photo to the tool's sidebar ImageUpload, which applies it
 * exactly like its own picker (it consumes the staged file on mount and whenever one arrives).
 * Staging never starts a generation; the user still presses Generate.
 */
export function useToolSourceImage() {
  const asideStore = useAsideStore();
  const errorMsg = ref('');
  const loadingSample = ref<string | null>(null);
  const stagedName = ref('');
  /** Sample the user picked, so its thumbnail can show as chosen; null for uploads and drops. */
  const stagedSampleSrc = ref<string | null>(null);
  /** Object URL of whatever is staged, so the empty state can show the photo that will run. */
  const stagedPreviewUrl = ref('');

  function releasePreview() {
    if (stagedPreviewUrl.value) URL.revokeObjectURL(stagedPreviewUrl.value);
    stagedPreviewUrl.value = '';
  }

  onBeforeUnmount(releasePreview);

  function stage(file: File, sampleSrc: string | null = null) {
    errorMsg.value = '';
    stagedName.value = file.name;
    stagedSampleSrc.value = sampleSrc;
    releasePreview();
    stagedPreviewUrl.value = URL.createObjectURL(file);
    asideStore.stagePendingFeatureImage(file);
  }

  const drop = useImageDrop({
    onImage: stage,
    onError: (message) => {
      errorMsg.value = message;
    },
  });

  function handleFileInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) drop.acceptFile(file);
    // Lets the same file be picked again after it was replaced elsewhere.
    input.value = '';
  }

  async function stageSample(src: string) {
    if (loadingSample.value) return;
    loadingSample.value = src;
    errorMsg.value = '';
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`Sample request failed with ${response.status}`);
      const blob = await response.blob();
      const file = new File([blob], fileNameFromUrl(src), {
        type: blob.type || FALLBACK_SAMPLE_MIME,
      });
      const result = validateImageFile(file);
      if (!result.ok) throw new Error(result.error);
      stage(result.file, src);
    } catch (error) {
      console.error('Loading tool sample failed', { src, error });
      errorMsg.value = SAMPLE_LOAD_ERROR;
    } finally {
      loadingSample.value = null;
    }
  }

  return {
    isDragging: drop.isDragging,
    errorMsg,
    loadingSample,
    stagedName,
    stagedSampleSrc,
    stagedPreviewUrl,
    handleDragOver: drop.handleDragOver,
    handleDragLeave: drop.handleDragLeave,
    handleDrop: drop.handleDrop,
    handleFileInput,
    stageSample,
  };
}
