<script setup lang="ts">
import { faDownload, faImages, fasHeart, faTrashAlt } from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { computed } from 'vue';

import type { IImageObject } from '@/types';

import { useAppStore } from '@/stores/app';
import { useCollectionsStore } from '@/stores/collections';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore } from '@/stores/history';

import { bulkDelete, bulkDownload, bulkFavorite } from '@/utils/helpers';

import CollectionPicker from '@/components/History/CollectionPicker.vue';

const appStore = useAppStore();
const generateStore = useGenerateStore();
const collectionsStore = useCollectionsStore();
const { isDeleting, isFavoriting } = storeToRefs(generateStore);
const { isMutating } = storeToRefs(collectionsStore);
const { isBulkFavoriting } = storeToRefs(useHistoryStore());

const props = defineProps<{
  selectedImages: IImageObject[];
}>();

const isBusy = computed(
  () => isDeleting.value || isFavoriting.value || isBulkFavoriting.value || isMutating.value,
);

const selectedIds = computed(
  () => props.selectedImages.map((item) => item._id).filter(Boolean) as string[],
);

const handleBulkDelete = async () => {
  await bulkDelete(props.selectedImages);
};
const handleBulkFavorite = async () => {
  const failed = await bulkFavorite(props.selectedImages);
  if (failed > 0) {
    appStore.snackbarText = `${failed} ${failed === 1 ? 'image' : 'images'} could not be favorited. Please try again.`;
    appStore.snackbarDetail = null;
    appStore.snackbar = true;
  }
};
const handleBulkDownload = async () => {
  await bulkDownload(props.selectedImages);
};
</script>

<template>
  <div class="tw-flex tw-items-center tw-gap-2">
    <button type="button" class="bulk-btn" :disabled="isBusy" @click="handleBulkDownload">
      <font-awesome-icon :icon="faDownload" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
      <span class="tw-sr-only sm:tw-not-sr-only">Download</span>
    </button>

    <button type="button" class="bulk-btn" :disabled="isBusy" @click="handleBulkFavorite">
      <font-awesome-icon :icon="fasHeart" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
      <span class="tw-sr-only sm:tw-not-sr-only">Favorite</span>
    </button>

    <CollectionPicker :image-ids="selectedIds" :is-busy="isBusy">
      <template #trigger="{ isOpen, toggle }">
        <button
          type="button"
          class="bulk-btn"
          :disabled="isBusy"
          :aria-expanded="isOpen"
          aria-haspopup="menu"
          @click="toggle"
        >
          <font-awesome-icon :icon="faImages" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
          <span class="tw-sr-only sm:tw-not-sr-only">Add to album</span>
        </button>
      </template>
    </CollectionPicker>

    <button
      type="button"
      class="bulk-btn bulk-btn--danger"
      :disabled="isBusy"
      @click="handleBulkDelete"
    >
      <font-awesome-icon :icon="faTrashAlt" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
      <span class="tw-sr-only sm:tw-not-sr-only">Delete</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
.bulk-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  padding: 0 0.875rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 9999px;
  background: rgb(var(--tw-surface-2));
  font-size: 0.875rem;
  font-weight: 500;
  color: rgb(var(--tw-ink));
  transition: transform var(--tw-duration-fast) var(--tw-ease-out-expo);

  &:hover:not(:disabled) {
    background: rgb(var(--tw-surface-3));
    border-color: rgb(var(--tw-accent) / 0.4);
  }

  &:active:not(:disabled) {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.bulk-btn--danger:hover:not(:disabled) {
  color: rgb(var(--tw-danger));
  border-color: rgb(var(--tw-danger) / 0.4);
}

@media (prefers-reduced-motion: reduce) {
  .bulk-btn {
    transition: none;

    &:active:not(:disabled) {
      transform: none;
      opacity: 0.8;
    }
  }
}
</style>
