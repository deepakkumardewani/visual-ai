<script setup lang="ts">
/**
 * The Library pane engine: the full Library page and every studio's compact pane (type tabs
 * hidden, search and sort kept). Owns the states (quiet loading, per-tab empty, inline error with
 * Try again, no-results), the M2 cross-fade, the track detail panel and the row menu.
 */
import type { MediaAssetDto, MediaListSort } from '@visual-ai/shared';
import type { HistoryChipId } from '@/pages/utils';
import type { LibraryPreset } from '@/composables/useLibraryFilters';
import { LibraryViewState, SORT_LABEL, presetChipOf, toVisualAsset } from './libraryView';
import { storeToRefs } from 'pinia';
import { computed, nextTick, ref, useId, watch } from 'vue';

import { useDeleteDialog } from '@/composables/useDeleteDialog';
import { useLibraryFilters } from '@/composables/useLibraryFilters';
import { useStudioHandoff, type HandoffTarget } from '@/composables/useStudioHandoff';

import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { useFlagsStore } from '@/stores/flags';
import { getHistoryItemFeature, mergeHistoryItems, useHistoryStore } from '@/stores/history';
import { usePlayerStore } from '@/stores/player';
import { useUserStore } from '@/stores/user';

import { isFeatureEnabled } from '@/utils/featureFlags';
import { isFocusLost } from '@/utils/focus';
import { deleteImageObject, toggleImageFavorite } from '@/utils/helpers';
import { createLogger } from '@/utils/logger';

import AppModal from '@/components/AppModal.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';

import LibraryEmpty from './LibraryEmpty.vue';
import { LIBRARY_LOAD_ERROR } from './libraryEmpty';
import RowMenu from './RowMenu.vue';
import type { RowMenuAction } from './rowMenu';
import TrackDetailPanel from './TrackDetailPanel.vue';
import TrackRow from './TrackRow.vue';
import { toPlayerTrack } from './trackRow';
import VisualGrid from './VisualGrid.vue';

const log = createLogger('library-view');

const props = withDefaults(
  defineProps<{
    preset?: LibraryPreset;
    /** Studio pane: narrower, rows compact, type tabs hidden. */
    compact?: boolean;
    /** Print layout for images and videos. */
    layout?: 'wall' | 'strip';
    hideTypeTabs?: boolean;
    /** Pane heading, e.g. "Your music". */
    title?: string;
    /** Names what this library's items are searched by. */
    searchPlaceholder?: string;
    /** The host shows a job in `top`, so "nothing here yet" would contradict it. */
    hideEmpty?: boolean;
    /** A narrow pane showing one tool's outputs: heading and list only. */
    hideControls?: boolean;
    /** Where "Reuse" loads the prompt, when that is not the studio that made the item. */
    reuseStudio?: string;
  }>(),
  {
    preset: 'all',
    compact: false,
    layout: 'wall',
    hideTypeTabs: false,
    title: 'Library',
    searchPlaceholder: 'Search titles, prompts, lyrics',
    hideEmpty: false,
    hideControls: false,
    reuseStudio: undefined,
  },
);

const emit = defineEmits<{
  /** A print was opened (the host owns the viewer). */
  open: [asset: MediaAssetDto];
  /** Rename asked for; the host's inline editor (T6.3) takes the new title. */
  rename: [asset: MediaAssetDto];
  /** "Reuse in studio": the host loads the prompt into its composer. */
  reuse: [asset: MediaAssetDto];
  /** Gone from the server and the list, so a host still showing it has to let go. */
  deleted: [asset: MediaAssetDto];
}>();

defineSlots<{
  tabs?: () => unknown;
  /** Above the list, outside its cross-fade: a studio's running or failed job. */
  top?: (actions: { openMenu: typeof openMenu; setFavorite: typeof setFavorite }) => unknown;
  /** Above the heading: a studio's preview stage. */
  lead?: (actions: { openMenu: typeof openMenu }) => unknown;
  /** Replaces the standard "nothing here yet" copy. */
  empty?: () => unknown;
  /** Replaces the wall of prints for images and videos. */
  visuals?: (list: { assets: MediaAssetDto[]; openMenu: typeof openMenu }) => unknown;
}>();

const historyStore = useHistoryStore();
const userStore = useUserStore();
const authStore = useAuthStore();
const flagsStore = useFlagsStore();
const appStore = useAppStore();
const player = usePlayerStore();
const handoff = useStudioHandoff();

const { mediaAssets, isMediaLoading, mediaLoadFailed } = storeToRefs(historyStore);
const { history } = storeToRefs(userStore);

/** Items from a switched-off surface are hidden like the surface. */
const entries = computed(() =>
  mergeHistoryItems(history.value, mediaAssets.value).filter((entry) =>
    isFeatureEnabled(getHistoryItemFeature(entry), flagsStore.isEnabled),
  ),
);

const filters = useLibraryFilters({ entries, preset: props.preset });
const { search, debouncedSearch, sort, availableSorts, visibleEntries, tab, tabs } = filters;

const root = ref<HTMLElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);
const searchId = useId();
const sortId = useId();
const showTabs = computed(() => filters.showTabs.value && !props.hideTypeTabs);
const emptyTab = computed<HistoryChipId>(() => presetChipOf(props.preset) ?? tab.value);
const currentTabCount = computed(
  () => tabs.value.find((chip) => chip.id === tab.value)?.count ?? 0,
);

const state = computed<LibraryViewState>(() => {
  // Never a list or counts after a failed load: the server's answer is unknown (AC2).
  if (mediaLoadFailed.value) return 'error';
  if (isMediaLoading.value && entries.value.length === 0) return 'loading';
  if (currentTabCount.value === 0) return 'empty';
  if (visibleEntries.value.length === 0) return 'no-results';
  return 'list';
});

/** M2 cross-fades on tab, sort, search and state changes only; new arrivals never trigger it. */
const panelKey = computed(
  () => `${state.value}|${tab.value}|${sort.value}|${debouncedSearch.value.trim()}`,
);

const audioAssets = computed(() =>
  visibleEntries.value.flatMap((entry) =>
    entry.kind === 'media' && entry.item.type === 'audio' ? [entry.item] : [],
  ),
);
const visualAssets = computed(() =>
  visibleEntries.value
    .filter((entry) => entry.kind === 'image' || entry.item.type !== 'audio')
    .map(toVisualAsset),
);

// ---- track detail panel ------------------------------------------------------------------
const openId = ref<string | null>(null);
const panelOpener = ref<HTMLElement | null>(null);
const detailPanel = ref<InstanceType<typeof TrackDetailPanel>[] | null>(null);
const isSongPanel = computed(
  () => audioAssets.value.find((asset) => asset.id === openId.value)?.feature === 'song',
);

function openPanel(asset: MediaAssetDto, opener: HTMLElement) {
  if (openId.value === asset.id) {
    closePanel();
    return;
  }
  openId.value = asset.id;
  panelOpener.value = opener;
}

async function closePanel() {
  const opener = panelOpener.value;
  const assetId = openId.value;
  openId.value = null;
  panelOpener.value = null;
  await nextTick();
  opener?.focus();
  // Sorting or filtering while the panel was open re-renders the row, opener included.
  if (document.activeElement !== opener) focusItemOrHeading(assetId);
}

/** A filter that hides the open track also closes its panel. */
watch(audioAssets, (assets) => {
  if (openId.value && !assets.some((asset) => asset.id === openId.value)) openId.value = null;
});

// ---- row menu ------------------------------------------------------------------------------
const menuAsset = ref<MediaAssetDto | null>(null);
const menuAnchor = ref<HTMLElement | null>(null);
const isMenuOpen = ref(false);

function openMenu(asset: MediaAssetDto, anchor: HTMLElement) {
  menuAsset.value = asset;
  menuAnchor.value = anchor;
  isMenuOpen.value = true;
}

function toast(text: string) {
  appStore.snackbarText = text;
  appStore.snackbarDetail = null;
  appStore.snackbar = true;
}

function download(asset: MediaAssetDto) {
  const link = document.createElement('a');
  link.href = asset.url;
  link.download = asset.title;
  link.target = '_blank';
  link.rel = 'noopener';
  link.click();
}

async function copyPrompt(asset: MediaAssetDto) {
  const text = [asset.prompt, asset.lyrics].filter(Boolean).join('\n\n');
  try {
    await navigator.clipboard.writeText(text);
    toast('Prompt copied');
  } catch (error) {
    log.warn('copy prompt failed', { error, assetId: asset.id });
    toast('Could not copy. Please try again.');
  }
}

async function openInEditor(asset: MediaAssetDto) {
  // From the panel's own menu the anchor closes with the panel, so the first opener stays.
  if (openId.value !== asset.id) panelOpener.value = menuAnchor.value;
  openId.value = asset.id;
  await nextTick();
  detailPanel.value?.[0]?.openEditor();
}

/** Legacy image prints carry the image generation's `_id`; they use the image endpoints. */
function legacyImageOf(asset: MediaAssetDto) {
  return history.value.find((item) => item._id === asset.id);
}

/** The favorites sort moves the item, and a moved element drops focus. */
async function setFavorite(asset: MediaAssetDto, next: boolean) {
  const control = document.activeElement;
  await saveFavorite(asset, next);
  await nextTick();
  if (isFocusLost() && control instanceof HTMLElement && control.isConnected) control.focus();
}

async function saveFavorite(asset: MediaAssetDto, next: boolean) {
  const image = legacyImageOf(asset);
  if (!image) {
    await historyStore.favoriteMedia(asset.id, next);
    return;
  }
  // The image endpoint toggles, so only call it when the state actually changes.
  if ((image.isFavorite === true) === next) return;
  if (!(await toggleImageFavorite(asset.id))) toast('Could not update favorite. Please try again.');
}

/** Set before the delete: the item that takes the deleted one's place, else the one before it. */
function neighbourIdOf(asset: MediaAssetDto): string | undefined {
  const ids = [...audioAssets.value, ...visualAssets.value].map((item) => item.id);
  const index = ids.indexOf(asset.id);
  return index === -1 ? undefined : (ids[index + 1] ?? ids[index - 1]);
}

function focusItemOrHeading(id: string | null | undefined) {
  const items = root.value?.querySelectorAll<HTMLElement>('[data-asset-id]') ?? [];
  const item = Array.from(items).find((element) => element.dataset.assetId === id);
  const trigger = item?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
  (trigger ?? heading.value)?.focus();
}

/** The detail panel swaps its more button at md, so prefer the one showing now, else the row's. */
function onMenuAnchorLost(asset: MediaAssetDto) {
  const container = menuAnchor.value?.closest('[data-asset-id]');
  const triggers = container?.querySelectorAll<HTMLElement>('[aria-haspopup="menu"]') ?? [];
  const visible = Array.from(triggers).find((trigger) => trigger.getClientRects().length > 0);
  if (visible) visible.focus();
  else focusItemOrHeading(asset.id);
}

function deleteAsset(asset: MediaAssetDto): Promise<boolean> {
  const image = legacyImageOf(asset);
  return image ? deleteImageObject(image) : historyStore.deleteMedia(asset.id);
}

const { pendingDelete, isDeleting, closeDelete, confirmDelete } = useDeleteDialog({
  remove: deleteAsset,
  planFocus: (asset) => {
    const neighbourId = neighbourIdOf(asset);
    return () => focusItemOrHeading(neighbourId);
  },
  onDeleted: (asset) => {
    if (openId.value === asset.id) openId.value = null;
    emit('deleted', asset);
  },
});

const MENU_ACTIONS: Record<RowMenuAction, (asset: MediaAssetDto) => void> = {
  play: (asset) => void player.play(toPlayerTrack(asset)),
  open: (asset) => emit('open', asset),
  edit: (asset) => void openInEditor(asset),
  rename: (asset) => emit('rename', asset),
  favorite: (asset) => void setFavorite(asset, !asset.favorite),
  download,
  'copy-prompt': (asset) => void copyPrompt(asset),
  reuse: (asset) => emit('reuse', asset),
  delete: (asset) => {
    pendingDelete.value = asset;
  },
};

function onMenuAction(action: RowMenuAction, asset: MediaAssetDto) {
  MENU_ACTIONS[action](asset);
}

function onHandoff(target: HandoffTarget, asset: MediaAssetDto) {
  void handoff.open(target, asset);
}

// ---- player stays in step with renames and favorites (AC3) ---------------------------------
const playingAsset = computed(() =>
  mediaAssets.value.find((asset) => asset.id === player.nowPlayingId),
);
watch(
  () => playingAsset.value?.title,
  (title) => {
    if (title && playingAsset.value) player.updateTrackMeta(playingAsset.value.id, { title });
  },
);

// ---- loading -------------------------------------------------------------------------------
// Signed-out visitors also render the pane; the assets endpoint would answer them with a 401.
watch(
  () => authStore.isSignedIn,
  (isSignedIn) => {
    if (isSignedIn && mediaAssets.value.length === 0) void historyStore.loadMedia();
  },
  { immediate: true },
);

/** "Try again" leaves with the error, so focus moves to the heading first. */
function retry() {
  heading.value?.focus();
  void historyStore.loadMedia();
}

/** The buttons below leave the page once used, so focus moves to the search field. */
function clearSearch() {
  search.value = '';
  searchInput.value?.focus();
}

function searchAllTypes() {
  filters.setTab('all');
  searchInput.value?.focus();
}

const FIELD_CLASS =
  'tw-h-10 tw-rounded-full tw-border-0 tw-bg-canvas tw-text-sm tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline placeholder:tw-text-ink-faint hover:tw-ring-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent';
</script>

<template>
  <div
    ref="root"
    class="tw-flex tw-min-w-0 tw-flex-col"
    data-testid="library-view"
    :data-state="state"
  >
    <slot name="lead" :open-menu="openMenu" />

    <header
      class="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-3"
      :class="compact ? 'tw-pb-3' : 'tw-pb-4'"
    >
      <h2
        ref="heading"
        tabindex="-1"
        class="tw-m-0 tw-flex tw-items-baseline tw-gap-2.5 tw-rounded-chip tw-font-display tw-text-[1.625rem] tw-text-ink-primary focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
      >
        {{ title }}
        <span
          v-if="state === 'list' || state === 'no-results'"
          class="tw-font-body tw-text-sm tw-tabular-nums tw-text-ink-muted"
          data-testid="library-count"
          >{{ currentTabCount }}</span
        >
      </h2>
      <div
        v-if="!hideControls"
        class="tw-flex tw-w-full tw-min-w-0 tw-items-center tw-gap-2 sm:tw-ml-auto sm:tw-w-auto"
      >
        <label :for="searchId" class="tw-sr-only">Search {{ title.toLowerCase() }}</label>
        <span class="tw-relative tw-block tw-min-w-0 tw-flex-1 sm:tw-flex-none">
          <svg
            class="tw-pointer-events-none tw-absolute tw-left-3.5 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-ink-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            :id="searchId"
            ref="searchInput"
            v-model="search"
            type="search"
            data-testid="library-search"
            :placeholder="searchPlaceholder"
            autocomplete="off"
            class="tw-w-full tw-pl-10 tw-pr-10 sm:tw-w-[12.5rem] md:tw-w-[16rem] [&::-webkit-search-cancel-button]:tw-hidden"
            :class="FIELD_CLASS"
          />
          <button
            v-if="search"
            type="button"
            class="tw-absolute tw-right-2 tw-top-1/2 tw-grid tw-size-6 -tw-translate-y-1/2 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-surface-2 tw-p-0 tw-text-ink-muted tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-duration-fast motion-reduce:active:tw-scale-100"
            aria-label="Clear search"
            data-testid="library-search-clear"
            @click="clearSearch"
          >
            <svg
              class="tw-size-3"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </span>
        <label :for="sortId" class="tw-sr-only">Sort</label>
        <span class="tw-relative">
          <svg
            class="tw-pointer-events-none tw-absolute tw-left-3 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-ink-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M8 4.5v15M4.5 16 8 19.5 11.5 16M16 19.5v-15M12.5 8 16 4.5 19.5 8" />
          </svg>
          <select
            :id="sortId"
            :value="sort"
            data-testid="library-sort"
            class="tw-cursor-pointer tw-appearance-none tw-pl-9 tw-pr-8 tw-font-medium"
            :class="FIELD_CLASS"
            @change="filters.setSort(($event.target as HTMLSelectElement).value as MediaListSort)"
          >
            <option v-for="option in availableSorts" :key="option" :value="option">
              {{ SORT_LABEL[option] }}
            </option>
          </select>
          <svg
            class="tw-pointer-events-none tw-absolute tw-right-3 tw-top-1/2 tw-size-3.5 -tw-translate-y-1/2 tw-text-ink-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </div>
      <div v-if="showTabs" class="tw-w-full">
        <slot name="tabs" />
      </div>
    </header>

    <slot name="top" :open-menu="openMenu" :set-favorite="setFavorite" />

    <Transition
      mode="out-in"
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div :key="panelKey" class="tw-min-w-0">
        <div v-if="state === 'error'" class="tw-mx-auto tw-max-w-[35rem] tw-pt-6">
          <StudioErrorState
            :heading="LIBRARY_LOAD_ERROR.heading"
            :message="LIBRARY_LOAD_ERROR.message"
            :no-charge="false"
            @action="retry"
          />
        </div>

        <slot v-else-if="state === 'empty' && $slots.empty" name="empty" />

        <LibraryEmpty
          v-else-if="state !== 'list' && !(hideEmpty && state === 'empty')"
          :state="state"
          :tab="emptyTab"
          :compact="compact"
          :query="debouncedSearch.trim()"
          :can-search-all="showTabs && tab !== 'all'"
          @clear-search="clearSearch"
          @search-all="searchAllTypes"
        />

        <div v-else class="tw-flex tw-flex-col tw-gap-6">
          <ul
            v-if="audioAssets.length"
            class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0"
            :aria-label="title"
          >
            <template v-for="asset in audioAssets" :key="asset.id">
              <TrackRow
                :asset="asset"
                :queue="audioAssets"
                :compact="compact"
                :expanded="openId === asset.id"
                @open="openPanel"
                @more="openMenu"
                @favorite="setFavorite"
              />
              <Transition
                enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
                leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
                :enter-from-class="
                  isSongPanel
                    ? 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0'
                    : '-tw-translate-y-1.5 tw-scale-y-[0.96] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-y-100'
                "
                :leave-to-class="
                  isSongPanel
                    ? 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0'
                    : '-tw-translate-y-1.5 tw-scale-y-[0.96] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-y-100'
                "
              >
                <li v-if="openId === asset.id" class="tw-origin-top tw-py-2">
                  <TrackDetailPanel
                    ref="detailPanel"
                    :asset="asset"
                    :queue="audioAssets"
                    @close="closePanel"
                    @more="openMenu"
                    @action="onMenuAction"
                  />
                </li>
              </Transition>
            </template>
          </ul>

          <slot
            v-if="visualAssets.length"
            name="visuals"
            :assets="visualAssets"
            :open-menu="openMenu"
          >
            <VisualGrid
              :assets="visualAssets"
              :layout="layout"
              @open="emit('open', $event)"
              @favorite="setFavorite"
              @more="openMenu"
            />
          </slot>
        </div>
      </div>
    </Transition>

    <RowMenu
      v-if="menuAsset"
      v-model:open="isMenuOpen"
      :asset="menuAsset"
      :anchor="menuAnchor"
      :reuse-studio="reuseStudio"
      @action="onMenuAction"
      @handoff="onHandoff"
      @anchor-lost="onMenuAnchorLost"
    />

    <AppModal
      :open="pendingDelete !== null"
      max-width="28rem"
      labelled-by="library-delete-title"
      described-by="library-delete-desc"
      trap-focus
      @close="closeDelete"
    >
      <template #title>
        <span id="library-delete-title">Delete {{ pendingDelete?.type ?? 'item' }}</span>
      </template>
      <p id="library-delete-desc" class="tw-m-0 tw-text-sm tw-text-ink-muted">
        Are you sure you want to delete "{{ pendingDelete?.title }}"? This action cannot be undone.
      </p>
      <template #actions>
        <button
          type="button"
          class="tw-h-11 tw-rounded-full tw-border-0 tw-bg-transparent tw-px-4 tw-text-sm tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo enabled:hover:-tw-translate-y-px enabled:hover:tw-ring-ink-muted enabled:active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent disabled:tw-opacity-60 motion-reduce:tw-transition-none motion-reduce:enabled:hover:tw-translate-y-0 motion-reduce:enabled:active:tw-scale-100 motion-reduce:enabled:active:tw-opacity-80"
          :disabled="isDeleting"
          @click="closeDelete"
        >
          Keep
        </button>
        <button
          type="button"
          data-testid="library-delete-confirm"
          class="tw-h-11 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-[rgb(var(--tw-danger))] tw-px-4 tw-text-sm tw-font-semibold tw-text-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo enabled:hover:-tw-translate-y-px enabled:hover:tw-shadow-md enabled:hover:tw-ring-2 enabled:hover:tw-ring-[rgb(var(--tw-danger)/0.35)] enabled:active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent disabled:tw-opacity-60 motion-reduce:tw-transition-none motion-reduce:enabled:hover:tw-translate-y-0 motion-reduce:enabled:active:tw-scale-100 motion-reduce:enabled:active:tw-opacity-80"
          :disabled="isDeleting"
          @click="confirmDelete"
        >
          {{ isDeleting ? 'Deleting…' : 'Delete' }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
