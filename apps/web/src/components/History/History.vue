<script setup lang="ts">
import { faCircleCheck, faDownload, faTrashAlt, faXmark } from '@/plugins/icons';
import { storeToRefs } from 'pinia';

import type { IImage, IImageObject, MediaAssetDto } from '@visual-ai/shared';

import { useAuthStore } from '@/stores/auth';
import { useCollectionsStore } from '@/stores/collections';
import { useFlagsStore } from '@/stores/flags';
import {
  getHistoryItemFeature,
  getHistoryItemId,
  groupHistoryItems,
  mergeHistoryItems,
  useHistoryStore,
  type HistoryGroup,
  type HistoryItem,
} from '@/stores/history';
import type { PlayerTrack } from '@/stores/player';
import { useUserStore } from '@/stores/user';

import TrackCard from '@/components/Audio/TrackCard.vue';
import ImageDialog from '@/components/Dialogs/ImageDialog.vue';
import CollectionsStrip from '@/components/History/CollectionsStrip.vue';
import FeatureIcon from '@/components/History/FeatureIcon.vue';
import Filter from '@/components/History/Filter.vue';
import ImageActionButtons from '@/components/History/ImageActionButtons.vue';
import NoResults from '@/components/History/NoResults.vue';
import SelectActionButtons from '@/components/History/SelectActionButtons.vue';
import HandoffMenu from '@/components/Studio/HandoffMenu.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import LibraryEmpty from '@/components/Library/LibraryEmpty.vue';
import { LIBRARY_LOAD_ERROR } from '@/components/Library/libraryEmpty';
import AppModal from '@/components/AppModal.vue';
import SafeImage from '@/components/primitives/SafeImage.vue';
import { useDeleteDialog } from '@/composables/useDeleteDialog';
import { useDashboardMotion } from '@/composables/useDashboardMotion';
import { useImageDialogItem } from '@/composables/useImageDialogItem';

import { isFocusLost } from '@/utils/focus';
import { thumbUrl } from '@/utils/cloudinaryUrl';
import { getStoredImageUrl } from '@/utils/storedImageUrl';
import { isFeatureEnabled } from '@/utils/featureFlags';
import { matchesTypeFilter } from '@/utils/historyTypeFilter';
import { SIZE_CLASSES } from '@/utils/constants';

/** Alt text stays short; the full prompt lives in the viewer. */
const ALT_PROMPT_LENGTH = 80;
/** Tiles past this index share the last stagger step so long grids do not trail. */
const ARRIVAL_STAGGER_CAP = 12;

const props = withDefaults(defineProps<{ isFavorites?: boolean; embedded?: boolean }>(), {
  isFavorites: false,
  embedded: false,
});
const { imageCard, imageCardZoom, imageCardOverlay, imageCardActions } = useDashboardMotion();
const userStore = useUserStore();
const authStore = useAuthStore();
const collectionsStore = useCollectionsStore();
const historyStore = useHistoryStore();
const flagsStore = useFlagsStore();

const {
  isBulkDeleting,
  isBulkFavoriting,
  isBulkDownloading,
  selectedSize,
  selectedFeatureTypes,
  searchQuery,
  mediaAssets,
  isMediaLoading,
  mediaLoadFailed,
} = storeToRefs(historyStore);
const { selectedCollectionId, collections } = storeToRefs(collectionsStore);
const { history } = storeToRefs(userStore);

/** Favorites has no collection picker, so a collection left open in Assets must not narrow it. */
const activeCollectionId = computed(() => (props.isFavorites ? null : selectedCollectionId.value));

const groupedHistory = ref<HistoryGroup[]>([]);
const { dialogItem: imageDialogItem, openDialog } = useImageDialogItem(history);
const sizeClasses = SIZE_CLASSES;

const selectedImages = ref<IImageObject[]>([]);

const isBulkBusy = computed(
  () => isBulkDeleting.value || isBulkFavoriting.value || isBulkDownloading.value,
);
const isSelecting = computed(() => selectedImages.value.length > 0);

const showImage = (item: IImageObject) => {
  if (isBulkBusy.value) return;
  openDialog(item);
};

const getImageUrl = (item: IImageObject, image: IImage) =>
  getStoredImageUrl(image, item.featureType);

const assetAlt = (item: IImageObject) =>
  item.prompt?.slice(0, ALT_PROMPT_LENGTH) || item.featureType;

const toggleImageSelection = async (event: Event, image: IImageObject) => {
  if (isBulkBusy.value) return;
  event.stopPropagation();
  if (selectedImages.value.some((item) => item._id === image._id)) {
    selectedImages.value = selectedImages.value.filter((item) => item._id !== image._id);
  } else {
    selectedImages.value.push(image);
  }
};

const isImageSelected = (imageId: string) => {
  return selectedImages.value.some((item) => item._id === imageId);
};

/** Bulk actions are image-only; media items are managed one at a time. */
const imagesInGroup = (group: HistoryGroup): IImageObject[] =>
  group.data.flatMap((entry) => (entry.kind === 'image' ? [entry.item] : []));

const selectAllInGroup = (groupData: IImageObject[]) => {
  groupData.forEach((item) => {
    selectedImages.value.push(item);
  });
};

const areAllSelectedInGroup = (groupData: IImageObject[]): boolean => {
  return groupData.every((item) =>
    selectedImages.value.some((selected) => selected._id === item._id),
  );
};

const toggleGroupSelection = (groupData: IImageObject[]) => {
  if (isBulkBusy.value) return;
  if (areAllSelectedInGroup(groupData)) {
    groupData.forEach((item) => {
      selectedImages.value = selectedImages.value.filter((selected) => selected._id !== item._id);
    });
  } else {
    selectAllInGroup(groupData);
  }
};

const toPlayerTrack = (asset: MediaAssetDto): PlayerTrack => ({
  id: asset.id,
  title: asset.title,
  src: asset.url,
  artworkUrl: asset.posterUrl,
});

const historyScroller = ref<HTMLElement | null>(null);

/** Always on screen, unlike the toolbar, so it can take focus from a control that goes away. */
const focusAssets = () => historyScroller.value?.focus();

const {
  pendingDelete: mediaPendingDelete,
  isDeleting: isDeletingMedia,
  closeDelete: closeMediaDelete,
  confirmDelete: confirmMediaDelete,
} = useDeleteDialog({
  remove: (asset) => historyStore.deleteMedia(asset.id),
  planFocus: () => focusAssets,
});

/** "Try again" leaves with the error. */
const retryLoad = () => {
  focusAssets();
  void historyStore.loadMedia();
};

/** The clear button leaves with the selection. */
const clearSelection = () => {
  focusAssets();
  selectedImages.value = [];
};

/** The fields the visibility checks below search, worded for the no-results message. */
const ASSET_SEARCH_FIELDS = 'titles or prompts';

const isImageVisible = (item: IImageObject, searchTerm: string) => {
  if (searchTerm && !item.prompt?.toLowerCase().includes(searchTerm)) return false;
  if (props.isFavorites && !item.isFavorite) return false;
  if (!activeCollectionId.value) return true;
  const active = collections.value.find((c) => c.id === activeCollectionId.value);
  return item._id != null && new Set(active?.imageIds ?? []).has(item._id);
};

const isMediaVisible = (asset: MediaAssetDto, searchTerm: string) => {
  // Favorites and collections only hold images.
  if (props.isFavorites || activeCollectionId.value) return false;
  if (!searchTerm) return true;
  return [asset.prompt, asset.title].some((text) => text?.toLowerCase().includes(searchTerm));
};

const isEntryVisible = (entry: HistoryItem, searchTerm: string, featureTypes: string[]) => {
  if (!matchesTypeFilter(getHistoryItemFeature(entry), featureTypes)) return false;
  return entry.kind === 'image'
    ? isImageVisible(entry.item, searchTerm)
    : isMediaVisible(entry.item, searchTerm);
};

/** Items from a switched-off surface (media assets, sketch images) are hidden like the surface. */
const flaggedEntries = computed(() =>
  mergeHistoryItems(history.value, mediaAssets.value).filter((entry) =>
    isFeatureEnabled(getHistoryItemFeature(entry), flagsStore.isEnabled),
  ),
);
const totalCount = computed(() => flaggedEntries.value.length);

/** Favorites only ever hold images, so emptiness follows the favorited images, not all history. */
const favoriteCount = computed(() => history.value.filter((item) => item.isFavorite).length);

/** Library empty and no-results treatment; null means the list, or a NoResults message, shows. */
const libraryEmptyState = computed<'empty' | 'no-results' | null>(() => {
  if (props.isFavorites && favoriteCount.value === 0) return 'empty';
  // A collection left selected after its last image went keeps its own message.
  if (totalCount.value === 0) return activeCollectionId.value ? null : 'empty';
  if (groupedHistory.value.length > 0) return null;
  // An empty collection is not a failed search; NoResults says how to fill it.
  const isFiltering = searchQuery.value.trim() !== '' || selectedFeatureTypes.value.length > 0;
  return activeCollectionId.value && !isFiltering ? null : 'no-results';
});

const filterBar = ref<InstanceType<typeof Filter> | null>(null);

/** The button that clears the search leaves with it, so focus moves to the search field. */
function clearSearch() {
  searchQuery.value = '';
  filterBar.value?.focusSearch();
}

/**
 * Quiet placeholder only while there is nothing to show yet; a later page load keeps the list on
 * screen. Images arrive with the user profile and media on its own, so both must have answered
 * before the library can be called empty.
 */
const isFirstLoad = computed(() => {
  const isPending = isMediaLoading.value || !userStore.isReady;
  return isPending && (props.isFavorites ? favoriteCount.value : totalCount.value) === 0;
});

type PanelState = 'error' | 'loading' | 'empty' | 'no-results' | 'message' | 'list';

/** Keys the cross-fade: only a change of state fades, not new items or typing. */
const panelState = computed<PanelState>(() => {
  if (mediaLoadFailed.value) return 'error';
  if (isFirstLoad.value) return 'loading';
  if (libraryEmptyState.value) return libraryEmptyState.value;
  return groupedHistory.value.length === 0 ? 'message' : 'list';
});

watch(
  [flaggedEntries, mediaAssets, selectedFeatureTypes, searchQuery, activeCollectionId, collections],
  () => {
    const searchTerm = searchQuery.value.toLowerCase().trim();
    const visible = flaggedEntries.value.filter((entry) =>
      isEntryVisible(entry, searchTerm, selectedFeatureTypes.value),
    );
    groupedHistory.value = groupHistoryItems(visible);
  },
  { immediate: true, deep: true },
);

// Signed-out visitors also render this panel; the assets endpoint would answer them with a 401.
watch(
  () => authStore.isSignedIn,
  (isSignedIn) => {
    if (isSignedIn) void historyStore.loadMedia();
  },
  { immediate: true },
);

watch(
  [isBulkDeleting, isBulkFavoriting, isBulkDownloading],
  async ([deleting, favoriting, downloading]) => {
    if (!deleting && !favoriting && !downloading) return;
    const wasSelecting = isSelecting.value;
    selectedImages.value = [];
    await nextTick();
    if (wasSelecting && isFocusLost()) focusAssets();
  },
);
</script>

<template>
  <div
    class="history-container tw-flex tw-flex-col"
    :class="{ 'history-container--embedded': props.embedded }"
  >
    <div
      v-if="totalCount > 0"
      class="history-toolbar tw-relative tw-flex tw-flex-none tw-items-center tw-pb-2 tw-pt-5"
    >
      <!-- Default chrome always occupies space so selection mode cannot shift layout -->
      <div
        class="history-toolbar__row tw-flex tw-w-full tw-flex-col tw-gap-3 sm:tw-flex-row sm:tw-items-center sm:tw-gap-4"
        :class="{ 'tw-invisible tw-pointer-events-none': isSelecting }"
        :aria-hidden="isSelecting"
        :inert="isSelecting"
      >
        <h2 class="history-toolbar__title">
          {{ props.isFavorites ? 'Favorites' : 'Library' }}
        </h2>
        <div class="tw-flex tw-min-w-0 tw-w-full tw-justify-end sm:tw-ml-auto sm:tw-w-auto">
          <Filter ref="filterBar" />
        </div>
      </div>

      <div
        v-if="isSelecting"
        class="history-toolbar__selection tw-absolute tw-inset-y-0 tw-left-0 tw-right-0 tw-flex tw-items-center tw-gap-3"
      >
        <button
          type="button"
          aria-label="Clear selection"
          class="tw-flex tw-h-11 tw-w-11 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-text-ink-muted tw-transition-colors tw-duration-fast hover:tw-bg-surface-2 hover:tw-text-ink focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
          @click="clearSelection"
        >
          <font-awesome-icon :icon="faXmark" class="tw-h-4 tw-w-4" aria-hidden="true" />
        </button>
        <span class="tw-text-sm tw-font-medium tw-tabular-nums tw-text-ink">
          {{ selectedImages.length }} selected
        </span>
        <div class="tw-ml-auto">
          <SelectActionButtons :selectedImages="selectedImages" />
        </div>
      </div>
    </div>

    <CollectionsStrip v-if="history.length > 0 && !props.isFavorites" />

    <div
      ref="historyScroller"
      data-focus-home
      tabindex="-1"
      class="history-scroll tw-flex-1 tw-overflow-y-auto tw-pb-16 tw-pt-6 focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent no-scrollbar"
    >
      <Transition
        mode="out-in"
        enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        leave-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        enter-from-class="tw-opacity-0"
        leave-to-class="tw-opacity-0"
      >
        <div
          :key="panelState"
          :class="{ 'tw-h-full': panelState === 'message' }"
          data-testid="history-panel"
          :data-state="panelState"
        >
          <!-- A failed load never shows a partial list or counts (it could be wrong). -->
          <div v-if="panelState === 'error'" class="tw-mx-auto tw-max-w-[35rem]">
            <StudioErrorState
              :heading="LIBRARY_LOAD_ERROR.heading"
              :message="LIBRARY_LOAD_ERROR.message"
              :no-charge="false"
              @action="retryLoad"
            />
          </div>
          <LibraryEmpty v-else-if="panelState === 'loading'" state="loading" tab="all" />
          <LibraryEmpty
            v-else-if="libraryEmptyState"
            :state="libraryEmptyState"
            :tab="props.isFavorites ? 'favorites' : 'all'"
            :query="searchQuery"
            :searched-fields="props.isFavorites ? undefined : ASSET_SEARCH_FIELDS"
            @clear-search="clearSearch"
          />
          <template v-else>
            <NoResults v-if="panelState === 'message'" :totalCount="totalCount" />

            <div
              v-for="(item, groupIndex) in groupedHistory"
              :key="item.title"
              class="history-date-group"
              :class="{ 'history-date-group--divided': groupIndex > 0 }"
            >
              <div class="group-header tw-mb-3 tw-flex tw-items-center tw-gap-2.5">
                <h3 class="history-date-group__title">{{ item.title }}</h3>
                <span class="history-date-group__count" aria-hidden="true">{{
                  item.data.length
                }}</span>
                <button
                  v-if="imagesInGroup(item).length > 0"
                  type="button"
                  class="select-check group-check"
                  :class="{
                    'group-check--visible': isSelecting,
                    'tw-cursor-not-allowed': isBulkBusy,
                    'tw-text-accent': areAllSelectedInGroup(imagesInGroup(item)),
                    'tw-text-ink-faint': !areAllSelectedInGroup(imagesInGroup(item)),
                  }"
                  :aria-disabled="isBulkBusy"
                  :aria-label="`Select all in ${item.title}`"
                  @click="toggleGroupSelection(imagesInGroup(item))"
                >
                  <font-awesome-icon
                    :icon="faCircleCheck"
                    class="tw-h-4 tw-w-4"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div :class="['asset-grid', sizeClasses[selectedSize as keyof typeof sizeClasses]]">
                <template v-for="(entry, entryIndex) in item.data" :key="getHistoryItemId(entry)">
                  <div
                    v-if="entry.kind === 'image'"
                    class="asset-tile tw-group tw-relative tw-aspect-square tw-cursor-pointer tw-overflow-hidden tw-rounded-card tw-bg-surface-2"
                    :class="[
                      imageCard,
                      {
                        'asset-tile--selecting': isSelecting,
                        'asset-tile--selected': isImageSelected(entry.item._id ?? ''),
                        'asset-tile--idle': !isImageSelected(entry.item._id ?? ''),
                        'tw-opacity-50':
                          isBulkDeleting || isBulkFavoriting || (isBulkDownloading && isSelecting),
                      },
                    ]"
                    :style="{
                      '--tile-index': Math.min(entryIndex, ARRIVAL_STAGGER_CAP),
                    }"
                    @click="showImage(entry.item)"
                  >
                    <SafeImage
                      v-if="entry.item.images.length === 1"
                      :src="thumbUrl(getImageUrl(entry.item, entry.item.images[0]))"
                      :alt="assetAlt(entry.item)"
                      :img-class="imageCardZoom"
                    />

                    <div
                      v-else
                      class="multi-image-stack tw-h-full"
                      :class="`multi-image-stack--${Math.min(entry.item.images.length, 4)}`"
                    >
                      <div
                        v-for="(img, index) in entry.item.images.slice(0, 4)"
                        :key="index"
                        class="multi-image-stack__cell"
                      >
                        <SafeImage
                          :src="thumbUrl(getImageUrl(entry.item, img))"
                          :alt="assetAlt(entry.item)"
                          :img-class="imageCardZoom"
                        />
                      </div>
                    </div>

                    <div
                      class="tw-pointer-events-none tw-absolute tw-inset-0"
                      :class="[imageCardOverlay, { '!tw-opacity-100': isSelecting }]"
                    >
                      <div
                        class="tw-absolute tw-inset-x-0 tw-top-0 tw-h-16 tw-bg-gradient-to-b tw-from-black/45 tw-to-transparent"
                      />
                      <div
                        class="tw-relative tw-z-10 tw-flex tw-items-start tw-justify-between tw-p-2"
                      >
                        <div class="tw-flex tw-items-center tw-gap-1.5">
                          <button
                            type="button"
                            class="select-check tw-pointer-events-auto tw-flex tw-h-7 tw-w-7 tw-items-center tw-justify-center"
                            :class="isBulkBusy ? 'tw-cursor-not-allowed' : 'tw-cursor-pointer'"
                            :aria-disabled="isBulkBusy"
                            :aria-label="
                              isImageSelected(entry.item._id ?? '')
                                ? 'Deselect image'
                                : 'Select image'
                            "
                            @click.stop="toggleImageSelection($event, entry.item)"
                          >
                            <font-awesome-icon
                              :icon="faCircleCheck"
                              class="tw-h-[18px] tw-w-[18px] tw-drop-shadow"
                              :class="
                                isImageSelected(entry.item._id ?? '')
                                  ? 'tw-text-accent'
                                  : 'tw-text-white/80'
                              "
                              aria-hidden="true"
                            />
                          </button>
                          <FeatureIcon :item="entry.item" />
                        </div>

                        <div
                          class="tw-pointer-events-auto tw-flex tw-flex-col tw-gap-1.5"
                          :class="imageCardActions"
                        >
                          <ImageActionButtons :item="entry.item" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <article
                    v-else
                    class="tw-flex tw-flex-col tw-gap-2"
                    :data-testid="`history-${entry.item.type}-item`"
                  >
                    <TrackCard
                      v-if="entry.item.type === 'audio'"
                      :track="toPlayerTrack(entry.item)"
                    />
                    <div
                      v-else-if="entry.item.type === 'image'"
                      class="tw-aspect-video tw-w-full tw-overflow-hidden tw-rounded-card"
                    >
                      <SafeImage :src="entry.item.url" :alt="entry.item.title" fit="contain" />
                    </div>
                    <video
                      v-else
                      :src="entry.item.url"
                      :poster="entry.item.posterUrl"
                      :aria-label="entry.item.title"
                      controls
                      preload="none"
                      playsinline
                      class="tw-aspect-video tw-w-full tw-rounded-card tw-bg-surface-2 tw-object-cover"
                    />
                    <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                      <FeatureIcon :feature="entry.item.feature" />
                      <HandoffMenu :asset="entry.item" />
                      <div class="tw-ml-auto tw-flex tw-items-center tw-gap-1">
                        <a
                          :href="entry.item.url"
                          download
                          target="_blank"
                          rel="noopener"
                          class="media-action"
                          :aria-label="`Download ${entry.item.title}`"
                        >
                          <font-awesome-icon
                            :icon="faDownload"
                            class="tw-h-3.5 tw-w-3.5"
                            aria-hidden="true"
                          />
                        </a>
                        <button
                          type="button"
                          class="media-action"
                          :aria-label="`Delete ${entry.item.title}`"
                          @click="mediaPendingDelete = entry.item"
                        >
                          <font-awesome-icon
                            :icon="faTrashAlt"
                            class="tw-h-3.5 tw-w-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>
                  </article>
                </template>
              </div>
            </div>
          </template>
        </div>
      </Transition>
    </div>
  </div>
  <ImageDialog :item="imageDialogItem" />
  <AppModal
    :open="mediaPendingDelete !== null"
    max-width="28rem"
    labelled-by="delete-media-title"
    described-by="delete-media-desc"
    trap-focus
    @close="closeMediaDelete"
  >
    <template #title>
      <span id="delete-media-title">Delete {{ mediaPendingDelete?.type ?? 'item' }}</span>
    </template>
    <p id="delete-media-desc" class="tw-m-0 tw-text-sm tw-text-ink-muted">
      Are you sure you want to delete "{{ mediaPendingDelete?.title }}"? This action cannot be
      undone.
    </p>
    <template #actions>
      <button
        type="button"
        class="media-confirm-btn"
        :disabled="isDeletingMedia"
        @click="closeMediaDelete"
      >
        Keep
      </button>
      <button
        type="button"
        class="media-confirm-btn media-confirm-btn--danger"
        :disabled="isDeletingMedia"
        @click="confirmMediaDelete"
      >
        {{ isDeletingMedia ? 'Deleting…' : 'Delete' }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped lang="scss">
.history-container {
  height: calc(100vh - 64px);
  overflow: hidden;
}

/*
  Padding lives on the children — not the overflow:hidden parent.
  Parent padding + overflow:hidden clips selection rings so the orange
  border looks flush against the viewport edge when an item is selected.
*/
.history-toolbar,
.history-scroll {
  min-width: 0;
  padding-inline: 1rem;

  @media (min-width: 640px) {
    padding-inline: 2.5rem;
  }
}

/* Embedded in the Profile panel the panel already supplies the gutter. */
.history-container--embedded {
  .history-toolbar,
  .history-scroll,
  .history-toolbar__selection {
    padding-inline: 0;
  }

  .asset-tile {
    animation: tile-arrive 300ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
    animation-delay: calc(var(--tile-index, 0) * 40ms);
  }
}

@keyframes tile-arrive {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

.history-toolbar__title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: rgb(var(--tw-ink));
}

.history-toolbar__selection {
  /* Match parent horizontal padding so overlay aligns with the reserved row */
  padding-inline: 1rem;

  @media (min-width: 640px) {
    padding-inline: 2.5rem;
  }
}

.history-date-group {
  margin-bottom: 2rem;
}

.history-date-group--divided {
  margin-top: 2rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgb(var(--tw-hairline) / 0.7);
}

.history-date-group__title {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: rgb(var(--tw-ink-muted));
}

.history-date-group__count {
  font-size: 0.75rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--tw-ink-faint));
}

.asset-grid {
  display: grid;
  gap: 0.75rem;
}

/* Inset selection ring — never clipped by overflow ancestors */
.asset-tile--selected {
  box-shadow: inset 0 0 0 2px rgb(201 138 90);
}

/* Hover ring is inset too (the shared card spec's outer ring/shadow would be overridden here). */
.asset-tile--idle {
  box-shadow: inset 0 0 0 1px rgb(var(--tw-hairline) / 0.55);
  transition:
    transform 300ms ease-out,
    box-shadow 300ms ease-out;

  &:hover {
    box-shadow: inset 0 0 0 1px rgb(var(--tw-accent) / 0.4);
  }
}

/* Shared by the tile and group select buttons. */
.select-check {
  border-radius: 9999px;
  transition:
    opacity 0.15s ease,
    color 0.15s ease,
    transform 0.15s ease;

  /* The wash carries the response on its own when reduced motion drops the scale. */
  &:hover:not([aria-disabled='true']) {
    background-color: rgb(var(--tw-accent) / 0.25);
    transform: scale(1.12);
  }

  &:active:not([aria-disabled='true']) {
    background-color: rgb(var(--tw-accent) / 0.4);
    transform: scale(0.9);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

/* Group select-all: revealed by header hover, selection mode, or touch */
.group-check {
  opacity: 0;
  margin-left: 0.15rem;
}

.group-header:hover .group-check,
.group-check:focus-visible,
.group-check--visible {
  opacity: 1;
}

@media (hover: none) {
  .group-check {
    opacity: 1;
  }
}

.select-check[aria-disabled='true'] {
  opacity: 0.5;
}

/* Quad-stack preview for multi-image generations — every image visible at a glance */
.multi-image-stack {
  display: grid;
  gap: 2px;

  &--2 {
    grid-template-columns: 1fr 1fr;
  }

  &--3 {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;

    .multi-image-stack__cell:first-child {
      grid-row: span 2;
    }
  }

  &--4 {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
  }
}

.multi-image-stack__cell {
  overflow: hidden;
  height: 100%;
  width: 100%;
}

/* 44px tap target on every pointer; the visible glyph stays small. */
.media-action,
.media-confirm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border-radius: 9999px;
  color: rgb(var(--tw-ink-muted));
  transition:
    color 0.15s ease,
    transform 0.15s ease;

  &:hover:not(:disabled) {
    color: rgb(var(--tw-ink));
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &:active:not(:disabled) {
    transform: scale(0.96);
  }

  &:focus-visible {
    outline: 2px solid #c98a5a;
    outline-offset: 2px;
  }
}

.media-action {
  min-width: 44px;
}

.media-confirm-btn {
  padding: 0 1.15rem;
  border: 1px solid rgb(var(--tw-border));
  font-size: 0.875rem;
  font-weight: 600;
}

.media-confirm-btn--danger {
  border-color: rgba(176, 60, 60, 0.45);
  color: #e08585;

  /* Stays red on hover, so it still reads as destructive. */
  &:hover:not(:disabled) {
    border-color: rgba(176, 60, 60, 0.9);
    color: #e08585;
  }
}

@media (prefers-reduced-motion: reduce) {
  .select-check,
  .media-action,
  .media-confirm-btn {
    transition: none;

    &:hover:not([aria-disabled='true']),
    &:active:not([aria-disabled='true'], :disabled) {
      transform: none;
    }
  }

  .media-action,
  .media-confirm-btn,
  .history-container--embedded .asset-tile {
    animation: none;
  }
}
</style>
