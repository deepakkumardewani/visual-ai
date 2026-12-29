import {
  MAX_IMAGE_BYTES,
  MAX_TOOL_VIDEO_BYTES,
  MAX_TOOL_VIDEO_SECONDS,
  MAX_VIDEO_AUDIO_BYTES,
  WAN_FIRST_FRAME_MAX_BYTES,
} from '@visual-ai/shared';
import { computed, onBeforeUnmount, ref, type Ref } from 'vue';

import { useFetch } from '@/composables/useFetch';
import { createLogger } from '@/utils/logger';

const log = createLogger('toolVideoUpload');

export type VideoUploadPurpose = 'video-image' | 'video-audio' | 'tool-image' | 'tool-video';

/** Purposes that keep a local object URL: a thumbnail for images, a frame source for video. */
const PREVIEW_PURPOSES: readonly VideoUploadPurpose[] = ['video-image', 'tool-image', 'tool-video'];

/** An attachment the server has stored; only `uploadId` is ever sent with a video request. */
export interface UploadedFile {
  uploadId: string;
  name: string;
  durationSec?: number;
  /** Local object URL for the thumbnail; revoked when the file is removed. */
  previewUrl?: string;
  /** The picked file itself, kept so it can be sent again once the server has used its copy. */
  file?: File;
}

/** The file on its way to the server; its preview can be shown before the upload is done. */
export interface PendingUpload {
  name: string;
  sizeBytes: number;
  previewUrl?: string;
}

interface UploadResponse {
  uploadId: string;
  durationSec?: number;
}

interface UploadErrorBody {
  error?: string;
  message?: string;
}

interface PurposeRules {
  accept: string;
  maxBytes: number;
  /** Mime prefix the browser reports; the server still sniffs the real content. */
  mimePrefix: string;
  tooLargeCopy: string;
  wrongTypeCopy: string;
  /** Longest accepted playback length; the server reports it after the upload. */
  maxDurationSec?: number;
  tooLongCopy?: string;
}

const BYTES_PER_MB = 1024 * 1024;
const mb = (bytes: number) => Math.round(bytes / BYTES_PER_MB);

/** One sentence for both caps, as the spec words it. */
export const TOOL_VIDEO_LIMIT_COPY = 'Videos up to 2 minutes and 100 MB';

export const VIDEO_UPLOAD_RULES: Record<VideoUploadPurpose, PurposeRules> = {
  'video-image': {
    accept: 'image/jpeg,image/png,image/webp,image/bmp',
    maxBytes: WAN_FIRST_FRAME_MAX_BYTES,
    mimePrefix: 'image/',
    tooLargeCopy: `Image must be ${mb(WAN_FIRST_FRAME_MAX_BYTES)} MB or smaller.`,
    wrongTypeCopy: 'Choose a JPG, PNG, WEBP or BMP image.',
  },
  'video-audio': {
    accept: 'audio/flac,audio/mpeg,audio/wav,.flac,.mp3,.wav',
    maxBytes: MAX_VIDEO_AUDIO_BYTES,
    mimePrefix: 'audio/',
    tooLargeCopy: `Audio must be ${mb(MAX_VIDEO_AUDIO_BYTES)} MB or smaller.`,
    wrongTypeCopy: 'Choose an MP3, WAV or FLAC file.',
  },
  'tool-image': {
    accept: 'image/jpeg,image/png,image/webp',
    maxBytes: MAX_IMAGE_BYTES,
    mimePrefix: 'image/',
    tooLargeCopy: `Image must be ${mb(MAX_IMAGE_BYTES)} MB or smaller.`,
    wrongTypeCopy: 'Choose a JPG, PNG or WEBP image.',
  },
  'tool-video': {
    accept: 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm',
    maxBytes: MAX_TOOL_VIDEO_BYTES,
    mimePrefix: 'video/',
    tooLargeCopy: TOOL_VIDEO_LIMIT_COPY,
    wrongTypeCopy: 'Choose an MP4, MOV or WEBM video.',
    maxDurationSec: MAX_TOOL_VIDEO_SECONDS,
    tooLongCopy: TOOL_VIDEO_LIMIT_COPY,
  },
};

const UPLOAD_FAILED_COPY = 'The upload failed. Try again.';
const IGNORED_COPY = 'Not added. Wait for this upload.';
const NETWORK_COPY = 'Could not reach the server. Try again.';
const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

export type UploadStatus = 'idle' | 'uploading' | 'ready' | 'error';

/** The server's own message for a rejected file (it names the real problem, e.g. a renamed file). */
function rejectionCopy(status: number | null, body: UploadErrorBody | null): string {
  if (status === null) return NETWORK_COPY;
  const isClientError = status >= HTTP_CLIENT_ERROR_MIN && status < HTTP_SERVER_ERROR_MIN;
  return (isClientError && (body?.error ?? body?.message)) || UPLOAD_FAILED_COPY;
}

/**
 * Validates, uploads and tracks one video attachment. The server decides what the file really
 * is (magic bytes); the checks here only spare the user a pointless upload.
 */
export function useToolVideoUpload(
  purpose: VideoUploadPurpose,
  uploaded: Ref<UploadedFile | null>,
) {
  const rules = VIDEO_UPLOAD_RULES[purpose];
  const status = ref<UploadStatus>(uploaded.value ? 'ready' : 'idle');
  const error = ref('');
  const isDragging = ref(false);
  const isUploading = computed(() => status.value === 'uploading');
  const pending = ref<PendingUpload | null>(null);
  /** Goes up with each upload and removal, so a response that was overtaken is ignored. */
  let latestRun = 0;
  const wasFileIgnored = ref(false);
  /** Kept apart from `error`: the upload it interrupts is still fine. */
  const ignoredNotice = computed(() =>
    isUploading.value && wasFileIgnored.value ? IGNORED_COPY : '',
  );

  function revokePreview() {
    if (uploaded.value?.previewUrl) URL.revokeObjectURL(uploaded.value.previewUrl);
  }

  /** The new file's preview is dropped with it, unless it became the attachment's own. */
  function dropPending() {
    const url = pending.value?.previewUrl;
    if (url && url !== uploaded.value?.previewUrl) URL.revokeObjectURL(url);
    pending.value = null;
  }

  function fail(message: string) {
    dropPending();
    status.value = 'error';
    error.value = message;
  }

  function validate(file: File): string {
    if (!file.type.startsWith(rules.mimePrefix)) return rules.wrongTypeCopy;
    return file.size > rules.maxBytes ? rules.tooLargeCopy : '';
  }

  /** Sends the file; null when it was refused (the error is set) or overtaken by a later run. */
  async function send(file: File, previewUrl?: string): Promise<UploadResponse | null> {
    latestRun += 1;
    const run = latestRun;
    status.value = 'uploading';
    error.value = '';
    pending.value = { name: file.name, sizeBytes: file.size, previewUrl };
    const form = new FormData();
    form.append('file', file, file.name);
    const { data, statusCode } = await useFetch(
      `/media/uploads?purpose=${purpose}`,
      { method: 'POST', body: form },
      { updateDataOnError: true },
    ).json<UploadResponse & UploadErrorBody>();
    if (run !== latestRun) return null;
    const code = statusCode.value;
    if (!data.value?.uploadId || code === null || code >= HTTP_CLIENT_ERROR_MIN) {
      log.warn('video upload rejected', { purpose, status: code });
      fail(rejectionCopy(code, data.value));
      return null;
    }
    const { maxDurationSec, tooLongCopy } = rules;
    if (
      maxDurationSec &&
      !((data.value.durationSec ?? 0) > 0 && data.value.durationSec! <= maxDurationSec)
    ) {
      fail(tooLongCopy ?? UPLOAD_FAILED_COPY);
      return null;
    }
    return data.value;
  }

  async function upload(file: File) {
    // Before validation: a bad second file must not end the upload that is still running.
    if (isUploading.value) {
      wasFileIgnored.value = true;
      return;
    }
    wasFileIgnored.value = false;
    const problem = validate(file);
    if (problem) {
      fail(problem);
      return;
    }
    const previewUrl = PREVIEW_PURPOSES.includes(purpose) ? URL.createObjectURL(file) : undefined;
    const stored = await send(file, previewUrl);
    if (!stored) return;
    revokePreview();
    uploaded.value = {
      uploadId: stored.uploadId,
      name: file.name,
      durationSec: stored.durationSec,
      previewUrl,
      file,
    };
    // The attachment owns the preview now. `uploaded` may be a component model, which still reads
    // its old value here, so `dropPending` would revoke a URL that is in use.
    pending.value = null;
    status.value = 'ready';
  }

  /**
   * Stores the attached file again under a new id. The server deletes its copy once a job has
   * delivered, so running a tool a second time on the same file needs a fresh one.
   */
  async function renew(): Promise<boolean> {
    const current = uploaded.value;
    if (!current?.file || isUploading.value) return false;
    const stored = await send(current.file, current.previewUrl);
    if (!stored) return false;
    uploaded.value = { ...current, uploadId: stored.uploadId };
    pending.value = null;
    status.value = 'ready';
    return true;
  }

  /** Forgets the attachment; the stored file expires on its own if it is never used. */
  function clear() {
    latestRun += 1;
    dropPending();
    revokePreview();
    uploaded.value = null;
    status.value = 'idle';
    error.value = '';
  }

  function onPick(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Reset so choosing the same file again after removing it still fires `change`.
    input.value = '';
    if (file) void upload(file);
  }

  function onDragOver(event: DragEvent) {
    event.preventDefault();
    isDragging.value = !isUploading.value;
  }

  function onDragLeave() {
    isDragging.value = false;
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    isDragging.value = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) void upload(file);
  }

  onBeforeUnmount(() => {
    latestRun += 1;
    dropPending();
    revokePreview();
  });

  return {
    uploaded,
    rules,
    status,
    error,
    ignoredNotice,
    isDragging,
    isUploading,
    pending,
    upload,
    renew,
    clear,
    onPick,
    onDragOver,
    onDragLeave,
    onDrop,
  };
}

/** One attachment's upload, as handed to the input that draws it. */
export type ToolVideoUpload = ReturnType<typeof useToolVideoUpload>;
