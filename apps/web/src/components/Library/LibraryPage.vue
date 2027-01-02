<script setup lang="ts">
/** The /library surface: keeps the URL in step with the list, and opens and reuses its items. */
import type { MediaAssetDto } from '@visual-ai/shared';
import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter, type LocationQueryValue } from 'vue-router';

import { useImageDialogItem } from '@/composables/useImageDialogItem';
import type { LibraryQuery } from '@/composables/useLibraryFilters';
import { useMediaDraft } from '@/composables/useMediaDraft';

import { useAsideStore } from '@/stores/aside';
import { useAuthStore } from '@/stores/auth';
import { useCollectionsStore } from '@/stores/collections';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

import { APP_SURFACE, createFeatureLocation, type AppSurfaceName } from '@/utils/dashboardRoutes';

import AppModal from '@/components/AppModal.vue';
import CollectionsStrip from '@/components/History/CollectionsStrip.vue';
import ImageDialog from '@/components/Dialogs/ImageDialog.vue';
import NoResults from '@/components/History/NoResults.vue';

import LibraryView from './LibraryView.vue';

/** Where "Reuse" starts a new take; anything not listed is an image prompt. */
const REUSE_SURFACE: Record<string, AppSurfaceName> = {
  song: APP_SURFACE.AUDIO_SONG,
  music: APP_SURFACE.AUDIO_MUSIC,
  speech: APP_SURFACE.AUDIO_SPEECH,
  video: APP_SURFACE.VIDEO,
  watermark_image: APP_SURFACE.TOOLS_IMAGE_WATERMARK,
  watermark_video: APP_SURFACE.TOOLS_VIDEO_WATERMARK,
};

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const collectionsStore = useCollectionsStore();
const { history } = storeToRefs(userStore);
const { collections, selectedCollectionId } = storeToRefs(collectionsStore);
const { draft } = useMediaDraft();

// ---- deep links (R53) ------------------------------------------------------------------------
function firstValue(value: LocationQueryValue | LocationQueryValue[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? undefined;
}

const query = computed<LibraryQuery>(() => ({
  tab: firstValue(route.query.tab),
  q: firstValue(route.query.q),
  sort: firstValue(route.query.sort),
}));

function updateUrl(next: LibraryQuery) {
  // A debounced search can land after the user has already moved on.
  if (route.name !== APP_SURFACE.LIBRARY) return;
  const { tab: _tab, q: _q, sort: _sort, ...others } = route.query;
  void router.replace({ name: APP_SURFACE.LIBRARY, query: { ...others, ...next } });
}

// ---- albums (R50) ----------------------------------------------------------------------------
const albumImageIds = computed(() => {
  if (!selectedCollectionId.value) return null;
  const album = collections.value.find(({ id }) => id === selectedCollectionId.value);
  return new Set(album?.imageIds ?? []);
});

onMounted(() => {
  // An album picked on an earlier visit would silently hide most of the library.
  collectionsStore.selectCollection(null);
  // A job left running elsewhere may have finished since the list was loaded. Signed-out visitors
  // get a 401 from the assets endpoint.
  if (useAuthStore().isSignedIn) void useHistoryStore().loadMedia();
});

// ---- open and reuse --------------------------------------------------------------------------
const { dialogItem, openDialog } = useImageDialogItem(history);
const openedMedia = ref<MediaAssetDto | null>(null);

function open(asset: MediaAssetDto) {
  const image = history.value.find((item) => item._id && item._id === asset.id);
  if (image) openDialog(image);
  else openedMedia.value = asset;
}

function reuse(asset: MediaAssetDto) {
  const prompt = asset.prompt ?? '';
  const surface = REUSE_SURFACE[asset.feature];
  if (!surface) {
    useAsideStore().typingPrompt = prompt;
    useGenerateStore().promptText = prompt;
    void router.push(createFeatureLocation());
    return;
  }
  if (surface === APP_SURFACE.AUDIO_SPEECH) draft.text = prompt;
  else draft.prompt = prompt;
  if (asset.lyrics) draft.lyrics = asset.lyrics;
  void router.push({ name: surface });
}
</script>

<template>
  <div class="tw-mx-auto tw-w-full tw-max-w-[100rem] tw-px-4 tw-pb-28 sm:tw-px-6 lg:tw-px-10">
    <LibraryView
      page
      preset="all"
      title="Library"
      search-placeholder="Search titles, prompts, lyrics"
      :query="query"
      :album-image-ids="albumImageIds"
      @update:query="updateUrl"
      @open="open"
      @reuse="reuse"
    >
      <template #albums>
        <CollectionsStrip v-if="history.length > 0" />
      </template>
      <template #album-empty>
        <NoResults class="tw-py-16" :total-count="history.length" />
      </template>
    </LibraryView>

    <ImageDialog :item="dialogItem" />
    <AppModal
      :open="openedMedia !== null"
      max-width="60rem"
      labelled-by="library-media-title"
      trap-focus
      @close="openedMedia = null"
    >
      <template #title>{{ openedMedia?.title }}</template>
      <template v-if="openedMedia">
        <video
          v-if="openedMedia.type === 'video'"
          :src="openedMedia.url"
          :poster="openedMedia.posterUrl"
          :aria-label="openedMedia.title"
          controls
          playsinline
          class="tw-max-h-[70vh] tw-w-full tw-rounded-card tw-bg-surface-2 tw-object-contain"
          data-testid="library-video-viewer"
        />
        <img
          v-else
          :src="openedMedia.url"
          :alt="openedMedia.title"
          class="tw-max-h-[70vh] tw-w-full tw-rounded-card tw-bg-surface-2 tw-object-contain"
        />
      </template>
    </AppModal>
  </div>
</template>
