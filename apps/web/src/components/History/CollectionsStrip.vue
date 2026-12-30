<script setup lang="ts">
import { faImages, faPlus } from '@/plugins/icons';
import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';

import type { CollectionListItem } from '@visual-ai/shared';
import type { IImage, IImageObject } from '@/types';

import { useAppStore } from '@/stores/app';
import { useCollectionsStore } from '@/stores/collections';
import { useUserStore } from '@/stores/user';

import Popover from '@/components/primitives/Popover.vue';

import { thumbUrl } from '@/utils/cloudinaryUrl';
import { getStoredImageUrl } from '@/utils/storedImageUrl';
import { ENABLE_COLLECTION_ALL, ENABLE_COLLECTION_CREATE } from '@/utils/history-collection-ui';

const collectionsStore = useCollectionsStore();
const userStore = useUserStore();
const appStore = useAppStore();

const { collections, selectedCollectionId, isMutating } = storeToRefs(collectionsStore);
const { history } = storeToRefs(userStore);
const { snackbar, snackbarText } = storeToRefs(appStore);

const CHIP_CLASS =
  'tw-flex tw-min-h-[4.25rem] tw-flex-none tw-items-center tw-gap-3 tw-rounded-2xl tw-border-0 tw-bg-canvas tw-py-2 tw-pl-2 tw-pr-4 tw-text-left tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-ring-ink-muted active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent';
const CHIP_ACTIVE_CLASS = 'collection-chip--active !tw-bg-surface-2 !tw-ring-2 !tw-ring-accent';
/** The two covers of an album, fanned like prints on a table. */
const COVER_CLASS = [
  'tw-left-2.5 tw-top-0 tw-rotate-6',
  'tw-left-0 tw-top-2.5 -tw-rotate-[5deg]',
] as const;

const imageCount = (count: number) => `${count} ${count === 1 ? 'image' : 'images'}`;

const createOpen = ref(false);
const newName = ref('');

const showStrip = computed(
  () => ENABLE_COLLECTION_CREATE || ENABLE_COLLECTION_ALL || collections.value.length > 0,
);

const historyById = computed(() => {
  const map = new Map<string, IImageObject>();
  for (const item of history.value) {
    if (item._id) map.set(item._id, item);
  }
  return map;
});

onMounted(() => {
  void collectionsStore.fetchCollections();
});

function getThumbUrl(image: IImage | undefined) {
  return thumbUrl(getStoredImageUrl(image));
}

function coverUrls(collection: CollectionListItem): string[] {
  return collection.coverImageIds
    .map((id) => {
      const item = historyById.value.get(id);
      return getThumbUrl(item?.images?.[0]);
    })
    .filter(Boolean)
    .slice(0, 4);
}

function selectAll() {
  collectionsStore.selectCollection(null);
}

function selectCollection(id: string) {
  collectionsStore.selectCollection(selectedCollectionId.value === id ? null : id);
}

async function submitCreate() {
  const name = newName.value.trim();
  if (!name || isMutating.value) return;
  const created = await collectionsStore.createCollection(name);
  if (created) {
    newName.value = '';
    createOpen.value = false;
    snackbarText.value = `Created “${created.name}”. Select images, then add them to it.`;
    snackbar.value = true;
  }
}
</script>

<template>
  <section v-if="showStrip" class="tw-min-w-0 tw-pt-5" data-testid="collections-strip">
    <h2
      class="tw-m-0 tw-flex tw-items-baseline tw-gap-2.5 tw-pb-3 tw-font-display tw-text-[1.375rem] tw-text-ink-primary"
    >
      Albums
      <span class="tw-font-body tw-text-sm tw-text-ink-muted">Images only</span>
    </h2>
    <div class="tw-flex tw-gap-3 tw-overflow-x-auto tw-p-0.5 no-scrollbar">
      <button
        v-if="ENABLE_COLLECTION_ALL"
        type="button"
        class="collection-chip"
        :class="[CHIP_CLASS, selectedCollectionId === null && CHIP_ACTIVE_CLASS]"
        :aria-pressed="selectedCollectionId === null"
        @click="selectAll"
      >
        <span
          class="tw-grid tw-size-[3.25rem] tw-place-items-center tw-rounded-chip tw-bg-surface-2 tw-text-ink-muted"
          aria-hidden="true"
        >
          <font-awesome-icon :icon="faImages" class="tw-size-4" />
        </span>
        <span class="tw-text-sm tw-font-semibold">All</span>
      </button>

      <button
        v-for="collection in collections"
        :key="collection.id"
        type="button"
        class="collection-chip"
        :class="[CHIP_CLASS, selectedCollectionId === collection.id && CHIP_ACTIVE_CLASS]"
        :aria-pressed="selectedCollectionId === collection.id"
        :aria-label="`${collection.name}, ${imageCount(collection.count)}`"
        @click="selectCollection(collection.id)"
      >
        <span class="tw-relative tw-size-[3.25rem] tw-flex-none" aria-hidden="true">
          <template v-if="coverUrls(collection).length">
            <img
              v-for="(url, index) in coverUrls(collection).slice(0, COVER_CLASS.length)"
              :key="`${collection.id}-${index}`"
              :src="url"
              alt=""
              class="tw-absolute tw-size-[2.625rem] tw-rounded-chip tw-object-cover tw-ring-2 tw-ring-canvas"
              :class="COVER_CLASS[index]"
            />
          </template>
          <span
            v-else
            class="tw-grid tw-size-full tw-place-items-center tw-rounded-chip tw-bg-surface-2 tw-text-ink-muted"
          >
            <font-awesome-icon :icon="faImages" class="tw-size-4" />
          </span>
        </span>
        <span class="tw-min-w-0">
          <span class="tw-block tw-max-w-40 tw-truncate tw-text-sm tw-font-semibold">{{
            collection.name
          }}</span>
          <span class="tw-block tw-text-[0.78125rem] tw-tabular-nums tw-text-ink-muted">{{
            imageCount(collection.count)
          }}</span>
        </span>
      </button>

      <Popover
        v-if="ENABLE_COLLECTION_CREATE"
        v-model:open="createOpen"
        placement="bottom-start"
        unstyled-trigger
      >
        <template #trigger="{ triggerProps }">
          <button v-bind="triggerProps" type="button" :class="[CHIP_CLASS, '!tw-pl-4']">
            <font-awesome-icon :icon="faPlus" class="tw-size-3.5" aria-hidden="true" />
            <span class="tw-text-sm">New album</span>
          </button>
        </template>
        <form class="create-form" @submit.prevent="submitCreate">
          <p class="create-form__title">New album</p>
          <p class="create-form__hint">
            It stays empty until you select images and add them to it.
          </p>
          <label class="create-form__label" for="new-collection-name">Name</label>
          <input
            id="new-collection-name"
            v-model="newName"
            type="text"
            maxlength="60"
            placeholder="e.g. Product shots"
            class="create-form__input"
            autocomplete="off"
          />
          <button
            type="submit"
            class="create-form__submit"
            :disabled="!newName.trim() || isMutating"
          >
            Create
          </button>
        </form>
      </Popover>
    </div>
  </section>
</template>

<style scoped lang="scss">
.create-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 16rem;
  max-width: 18rem;
  padding: 0.25rem;
}

.create-form__title {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  color: rgb(var(--tw-ink));
}

.create-form__hint {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.4;
  color: rgb(var(--tw-ink-muted));
}

.create-form__label {
  font-size: 0.75rem;
  color: rgb(var(--tw-ink-faint));
}

.create-form__input {
  min-height: 2.25rem;
  padding: 0 0.75rem;
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 0.5rem;
  background: rgb(var(--tw-surface-1));
  color: rgb(var(--tw-ink));
  font-size: 0.875rem;

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 1px;
  }
}

.create-form__submit {
  min-height: 2.25rem;
  border-radius: 9999px;
  background: rgb(var(--tw-surface-3));
  border: 1px solid rgb(var(--tw-accent) / 0.4);
  color: rgb(var(--tw-ink));
  font-size: 0.8125rem;
  font-weight: 500;

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
</style>
