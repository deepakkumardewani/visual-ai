import { storeToRefs } from 'pinia';

import type { IImage, IImageObject } from '@/types';

import { useAppStore } from '@/stores/app';
import { useDialogStore } from '@/stores/dialog';
import { useFeedbackStore } from '@/stores/feedback';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore, type HistoryItem } from '@/stores/history';
import { useUserStore } from '@/stores/user';

import { useFetch } from '@/composables/useFetch';
import { createLogger } from '@/utils/logger';

const log = createLogger('helpers');

const DELETE_FAILED_MESSAGE = 'Could not delete. Please try again.';

/** Clears the detail too: an earlier toast's button would act on the wrong thing. */
const showMessage = (text: string) => {
  const appStore = useAppStore();
  appStore.snackbarText = text;
  appStore.snackbarDetail = null;
  appStore.snackbar = true;
};

/** Deletes from a tile or the preview, and says so when it fails; resolves like deleteImageObject. */
export const deleteImage = async (event: Event, image: IImageObject): Promise<boolean> => {
  event.stopPropagation();
  const isDeleted = await deleteImageObject(image);
  if (!isDeleted) showMessage(DELETE_FAILED_MESSAGE);
  return isDeleted;
};

/** Deletes one legacy image generation; resolves to whether the server removed it. */
export const deleteImageObject = async (image: IImageObject): Promise<boolean> => {
  const generateStore = useGenerateStore();
  const { isDeleting, deletingImageIds } = storeToRefs(generateStore);
  const dialogStore = useDialogStore();
  const userStore = useUserStore();

  isDeleting.value = true;
  if (image._id) {
    deletingImageIds.value.push(image._id);
  }

  const { userId, history } = storeToRefs(userStore);
  const url = `/image/delete`;
  const { error, data } = await useFetch(url, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      mode: 'cors',
    },
    body: JSON.stringify({
      image,
      userId: userId.value,
    }),
  }).json();
  if (error.value) {
    log.error('deleteImage failed', { error: error.value, imageId: image._id });
    isDeleting.value = false;
    deletingImageIds.value = deletingImageIds.value.filter((id) => id !== image._id);
    return false;
  }
  isDeleting.value = false;
  deletingImageIds.value = deletingImageIds.value.filter((id) => id !== image._id);
  if (!data.value) return false;
  dialogStore.hideImage();
  history.value = history.value.filter((item: IImageObject) => item._id !== image._id);
  return true;
};

export const favoriteImage = async (event: Event, imageId: string) => {
  event.stopPropagation();
  return toggleImageFavorite(imageId);
};

/** Toggles a legacy image generation's favorite; resolves to whether the server accepted it. */
export const toggleImageFavorite = async (imageId: string): Promise<boolean> => {
  const generateStore = useGenerateStore();
  const { isFavoriting } = storeToRefs(generateStore);
  const userStore = useUserStore();
  const { userId, history } = storeToRefs(userStore);
  isFavoriting.value = true;
  const url = `/image/favorite`;
  const { error, data } = await useFetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      mode: 'cors',
    },
    body: JSON.stringify({
      imageId,
      userId: userId.value,
    }),
  }).json();
  isFavoriting.value = false;
  if (error.value) {
    log.error('favoriteImage failed', { error: error.value, imageId });
    return false;
  }
  if (!data.value) return false;
  history.value = history.value.map((item: IImageObject) =>
    item._id === imageId ? { ...item, isFavorite: data.value.isFavorite } : item,
  );
  return true;
};
export const downloadImage = async (event?: Event, image?: string) => {
  event?.stopPropagation();

  if (!image) return false;

  try {
    const response = await fetch(image);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const mimeExt = blob.type.split('/')[1]?.replace('jpeg', 'jpg');
    const pathExt = image.split('?')[0]?.split('.').pop();
    const ext = mimeExt || pathExt || 'png';
    const kind = blob.type.startsWith('video/') ? 'video' : 'image';
    a.download = `${kind}-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
    return true;
  } catch (error) {
    log.error('downloadImage failed', { error, image });
    return false;
  }
};

/**
 * Asks the server for the download URL of one image of a history entry: Pro users get the
 * original, free users an optimized derivative. Returns undefined on failure.
 */
export const fetchDownloadUrl = async (imageId: string, imageIndex = 0) => {
  const { error, data } = await useFetch(`/images/${imageId}/download?index=${imageIndex}`).json<{
    url: string;
  }>();
  if (error.value || !data.value?.url) {
    log.error('fetchDownloadUrl failed', {
      error: error.value,
      imageId,
      imageIndex,
    });
    return undefined;
  }
  return data.value.url;
};

export const downloadHistoryImage = async (
  event: Event | undefined,
  imageId: string | undefined,
  imageIndex = 0,
) => {
  event?.stopPropagation();
  if (!imageId) return false;

  const url = await fetchDownloadUrl(imageId, imageIndex);
  return downloadImage(undefined, url);
};

/**
 * Downloads one image of a result. Saved entries (with an `_id`) go through the plan-aware
 * endpoint; unsaved results (e.g. history is full) only have a provider URL.
 */
export const downloadItemImage = async (
  event: Event | undefined,
  item: IImageObject,
  imageIndex = 0,
) => {
  event?.stopPropagation();
  const resolvedIndex = item.images?.[imageIndex] ? imageIndex : 0;
  const image = item.images?.[resolvedIndex];
  if (!image) return false;

  const downloaded = item._id
    ? await downloadHistoryImage(undefined, item._id, resolvedIndex)
    : await downloadImage(undefined, getDownloadImageUrl(image));
  if (downloaded) void useFeedbackStore().maybePrompt('download');
  return downloaded;
};

/**
 * Favorites each image that is not a favorite yet; resolves to how many could not be. The endpoint
 * toggles one image at a time, so a current favorite must be skipped or it would be turned off.
 */
export const bulkFavorite = async (images: IImageObject[]): Promise<number> => {
  const { history } = storeToRefs(useUserStore());
  const { isBulkFavoriting } = storeToRefs(useHistoryStore());
  isBulkFavoriting.value = true;
  let failed = 0;
  try {
    for (const image of images) {
      const saved = image._id ? history.value.find((item) => item._id === image._id) : undefined;
      if ((saved ?? image).isFavorite) continue;
      if (!image._id || !(await toggleImageFavorite(image._id))) failed += 1;
    }
  } finally {
    isBulkFavoriting.value = false;
  }
  return failed;
};

/** Resolves to how many of `images` could not be deleted. */
export const bulkDelete = async (images: IImageObject[]): Promise<number> => {
  const userStore = useUserStore();
  const { userId, history } = storeToRefs(userStore);
  const historyStore = useHistoryStore();
  const { isBulkDeleting } = storeToRefs(historyStore);
  const publicIds = getPublicIds(images);
  isBulkDeleting.value = true;
  const url = `/image/delete/bulk`;
  const { error, data } = await useFetch(url, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      mode: 'cors',
    },
    body: JSON.stringify({
      publicIds,
      imageIds: images.map((img) => img._id),
      userId: userId.value,
    }),
  }).json();
  if (error.value) {
    log.error('bulkDelete failed', {
      error: error.value,
      count: images.length,
    });
    isBulkDeleting.value = false;
    return images.length;
  }
  if (data.value) {
    history.value = history.value.filter(
      (item: IImageObject) => !images.some((img) => img._id === item._id),
    );
    isBulkDeleting.value = false;
  }
  return 0;
};

/**
 * Deletes a mixed selection: media through the bulk endpoint, images through the image bulk
 * delete. Both always run; the failed count of both is returned and toasted (R47).
 */
export const bulkDeleteHistoryItems = async (entries: HistoryItem[]): Promise<number> => {
  const historyStore = useHistoryStore();
  const mediaIds = entries.flatMap((entry) => (entry.kind === 'media' ? [entry.item.id] : []));
  const images = entries.flatMap((entry) => (entry.kind === 'image' ? [entry.item] : []));
  historyStore.isBulkDeleting = true;
  const mediaResult = mediaIds.length
    ? await historyStore.bulkDeleteMedia(mediaIds)
    : { deleted: 0, failed: 0 };
  const failedImages = images.length ? await bulkDelete(images) : 0;
  historyStore.isBulkDeleting = false;
  const failed = mediaResult.failed + failedImages;
  if (failed > 0) {
    showMessage(`${failed} ${failed === 1 ? 'item' : 'items'} could not be deleted.`);
  }
  return failed;
};
/** Saves every image of a selection; resolves to how many entries could not be saved. */
export const bulkDownload = async (images: IImageObject[]): Promise<number> => {
  const results = await Promise.all(images.map(downloadEntryImages));
  // Bulk bypasses downloadItemImage, so it asks once for the whole batch.
  if (results.includes(true)) void useFeedbackStore().maybePrompt('download');
  return results.filter((isSaved) => !isSaved).length;
};

async function downloadEntryImages(image: IImageObject): Promise<boolean> {
  if (!image?._id) return false;
  const publicIdKey = image.featureType === 'image' ? 'aiImagePublicId' : 'enhancedPublicId';
  let isSaved = false;
  try {
    for (const [index, img] of image.images.entries()) {
      if (!img[publicIdKey]) continue;
      if (await downloadHistoryImage(undefined, image._id, index)) isSaved = true;
    }
  } catch (error) {
    log.error('bulkDownload failed', { error, imageId: image._id });
  }
  return isSaved;
}

export const applyReferralCode = async (code: string) => {
  const userStore = useUserStore();
  const dialogStore = useDialogStore();
  const { userId, userDetails } = storeToRefs(userStore);
  const url = `/users/apply-referral`;
  const { error, data, response } = await useFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      mode: 'cors',
    },
    body: JSON.stringify({
      userId: userId.value,
      userEmail: userDetails.value?.email,
      userName: userDetails.value?.userName,
      referralCode: code,
    }),
  }).json();
  if (data.value) {
    userStore.setCredits(data.value.credits);
    dialogStore.hideReferral();
  }

  if (error.value) {
    // Check response status and parse error message from response
    if (response.value?.status === 400) {
      const errorData = await response.value.json();
      throw new Error(errorData.message);
    }
    // Handle other types of errors
    log.error('applyReferralCode failed', { error: error.value, code });
    throw new Error('Something went wrong');
  }
};
export const contactForm = async (formData: any) => {
  const url = `/users/contact`;
  const { error, data, response } = await useFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      mode: 'cors',
    },
    body: JSON.stringify({
      name: formData.name,
      email: formData.email,
      subject: formData.subject,
      message: formData.message,
    }),
  }).json();

  if (error.value) {
    // Check response status and parse error message from response
    if (response.value?.status === 400) {
      const errorData = await response.value.json();
      throw new Error(errorData.message);
    }
    // Handle other types of errors
    log.error('contactForm failed', { error: error.value });
    throw new Error('Something went wrong');
  }
  if (response.value && !response.value.ok) {
    log.error('contactForm failed', { status: response.value.status });
    throw new Error('Something went wrong');
  }
  if (data.value) {
    log.debug('contactForm submitted', { data: data.value });
  }
};
export const formatFileSize = (bytes: number | undefined): string => {
  if (!bytes) return '';

  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${Math.round(kb)} KB`;
  }

  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
};

export function getPublicIds(images: IImageObject[]): string[] {
  const publicIdsToDelete: string[] = [];

  images.forEach((image) => {
    if (image.featureType === 'image') {
      // For image type, only collect aiImagePublicId
      image.images.forEach((img: IImage) => {
        if (img.aiImagePublicId) {
          publicIdsToDelete.push(img.aiImagePublicId);
        }
      });
    } else {
      // For other types (enhance), collect both original and enhanced public IDs
      image.images.forEach((img: IImage) => {
        if (img.originalPublicId) {
          publicIdsToDelete.push(img.originalPublicId);
        }
        if (img.enhancedPublicId) {
          publicIdsToDelete.push(img.enhancedPublicId);
        }
      });
    }
  });
  return publicIdsToDelete;
}

/** Display/share fallback only; downloads must go through `downloadHistoryImage`. */
export const getDownloadImageUrl = (image: IImage) =>
  image.aiImageUrl ?? image.enhancedImageUrl ?? image.originalImageUrl ?? '';
