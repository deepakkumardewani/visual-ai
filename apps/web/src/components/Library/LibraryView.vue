<script setup lang="ts">
/**
 * The Library pane engine: the full Library page and every studio's compact pane (type tabs
 * hidden, search and sort kept). Owns the states (quiet loading, per-tab empty, inline error with
 * Try again, no-results), the M2 cross-fade, the track detail panel and the row menu.
 */
import type { MediaAssetDto } from '@visual-ai/shared';
import type { HistoryChipId } from '@/pages/utils';
import { storeToRefs } from 'pinia';
import { useIntersectionObserver } from '@vueuse/core';
import { computed, nextTick, ref, useId, watch } from 'vue';

import { useDeleteDialog } from '@/composables/useDeleteDialog';
import { useLibraryBulk } from '@/composables/useLibraryBulk';
import {
  DEFAULT_LIBRARY_SORT,
  parseLibraryQuery,
  useLibraryFilters,
  type LibraryPreset,
  type LibraryQuery,
} from '@/composables/useLibraryFilters';
import { useLibrarySelection } from '@/composables/useLibrarySelection';
import { useOutputDownload } from '@/composables/useOutputDownload';
import { useStudioHandoff, type HandoffTarget } from '@/composables/useStudioHandoff';

import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { useFlagsStore } from '@/stores/flags';
import {
  getHistoryItemFeature,
  getHistoryItemId,
  mergeHistoryItems,
  useHistoryStore,
} from '@/stores/history';
import { usePlayerStore } from '@/stores/player';
import { useUserStore } from '@/stores/user';

import { isFeatureEnabled } from '@/utils/featureFlags';
import { isFocusLost } from '@/utils/focus';
import { deleteImageObject, toggleImageFavorite } from '@/utils/helpers';
import { createLogger } from '@/utils/logger';

import AppModal from '@/components/AppModal.vue';
import CollectionPicker from '@/components/History/CollectionPicker.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';

import BulkBar from './BulkBar.vue';
import ConfirmBulkDelete from './ConfirmBulkDelete.vue';
import LibraryEmpty from './LibraryEmpty.vue';
import { LIBRARY_LOADING_LABEL, LIBRARY_LOAD_ERROR, LIBRARY_MORE_ERROR } from './libraryEmpty';
import LibraryLoadingLabel from './LibraryLoadingLabel.vue';
import LibraryPageHeader from './LibraryPageHeader.vue';
import LibrarySearch from './LibrarySearch.vue';
import {
  flatGroup,
  libraryGroups,
  presetChipOf,
  toVisualAsset,
  type LibraryViewState,
} from './libraryView';
import RowMenu from './RowMenu.vue';
import type { RowMenuAction } from './rowMenu';
import SortMenu from './SortMenu.vue';
import TrackList from './TrackList.vue';
import TrackListPending from './TrackListPending.vue';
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
    /** The full Library page: tabs, day headings, favorites filter, select mode and paging. */
    page?: boolean;
    /** Tab, search and sort from the URL (R53); later changes are applied too. */
    query?: LibraryQuery;
    /** The open album's image ids: only those images are listed. */
    albumImageIds?: ReadonlySet<string> | null;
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
    page: false,
    query: () => ({}),
    albumImageIds: null,
  },
);

const emit = defineEmits<{
  /** A print was opened (the host owns the viewer). */
  open: [asset: MediaAssetDto];
  /** "Reuse in studio": the host loads the prompt into its composer. */
  reuse: [asset: MediaAssetDto];
  /** Gone from the server and the list, so a host still showing it has to let go. */
  deleted: [asset: MediaAssetDto];
  /** Tab, search or sort changed; defaults are left out so the URL stays short. */
  'update:query': [query: LibraryQuery];
}>();

defineSlots<{
  tabs?: () => unknown;
  /** Above the list, outside its cross-fade: a studio's running or failed job. */
  top?: (actions: { openMenu: typeof openMenu; setFavorite: typeof setFavorite }) => unknown;
  /** Above the heading: a studio's preview stage. */
  lead?: (actions: { openMenu: typeof openMenu }) => unknown;
  /** Between the header and the list, on the tabs that show images (R50). */
  albums?: () => unknown;
  /** The open album has nothing in it. */
  'album-empty'?: () => unknown;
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

const { mediaAssets, isMediaLoading, mediaLoadFailed, hasMoreMedia, mediaNextCursor } =
  storeToRefs(historyStore);
const { history } = storeToRefs(userStore);
const outputDownload = useOutputDownload();

/** Items from a switched-off surface are hidden like the surface. */
const entries = computed(() =>
  mergeHistoryItems(history.value, mediaAssets.value).filter((entry) =>
    isFeatureEnabled(getHistoryItemFeature(entry), flagsStore.isEnabled),
  ),
);

const filters = useLibraryFilters({ entries, preset: props.preset, initialQuery: props.query });
const { search, debouncedSearch, sort, availableSorts, favoritesOnly, tab, tabs, selectedIds } =
  filters;

const root = ref<HTMLElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const searchField = ref<InstanceType<typeof LibrarySearch> | null>(null);
const pageHeader = ref<InstanceType<typeof LibraryPageHeader> | null>(null);
const list = ref<HTMLElement | null>(null);
const panelId = useId();
const tabIdBase = useId();
const showTabs = computed(() => filters.showTabs.value && !props.hideTypeTabs);
/** A studio pane names its own type; the full page names whichever tab is open (R50). */
const emptyTab = computed<HistoryChipId>(() => {
  const pinned = presetChipOf(props.preset);
  return pinned && pinned !== 'all' ? pinned : tab.value;
});
const currentTabCount = computed(
  () => tabs.value.find((chip) => chip.id === tab.value)?.count ?? 0,
);

const showsAlbums = computed(() => props.page && (tab.value === 'all' || tab.value === 'images'));
const visibleEntries = computed(() => {
  const albumIds = showsAlbums.value ? props.albumImageIds : null;
  if (!albumIds) return filters.visibleEntries.value;
  return filters.visibleEntries.value.filter(
    (entry) => entry.kind === 'image' && albumIds.has(getHistoryItemId(entry)),
  );
});
const isAlbumEmpty = computed(
  () => showsAlbums.value && props.albumImageIds?.size === 0 && !debouncedSearch.value.trim(),
);

/** The last page request failed: stop waiting and leave "Load more" to the user. */
const didLoadMoreFail = ref(false);
/**
 * Images come with the profile and media in pages, so the page's list can still be partial.
 * Sign-in is undefined until Clerk has loaded, so only `false` means there is nothing to wait for.
 */
const isStillLoading = computed(
  () =>
    isMediaLoading.value ||
    (props.page &&
      authStore.isSignedIn !== false &&
      (!userStore.isReady || (hasMoreMedia.value && !didLoadMoreFail.value))),
);
const isPartialList = computed(() => props.page && hasMoreMedia.value && didLoadMoreFail.value);
/** Null until everything is loaded: a partial number would be a wrong one (AC1). */
const total = computed(() =>
  isStillLoading.value || hasMoreMedia.value || mediaLoadFailed.value
    ? null
    : (tabs.value.find((chip) => chip.id === 'all')?.count ?? 0),
);

const state = computed<LibraryViewState>(() => {
  // Never a list or counts after a failed load: the server's answer is unknown (AC2).
  if (mediaLoadFailed.value) return 'error';
  if (isMediaLoading.value && entries.value.length === 0) return 'loading';
  if (props.page && isStillLoading.value && visibleEntries.value.length === 0) return 'loading';
  // Neither "nothing here" nor "no match" is known while pages are missing.
  if (isPartialList.value && visibleEntries.value.length === 0 && !isAlbumEmpty.value) {
    return 'more-failed';
  }
  if (currentTabCount.value === 0) return 'empty';
  if (visibleEntries.value.length === 0) return 'no-results';
  return 'list';
});

/**
 * The profile's images are listed while the first load of audio and video still runs, so the page
 * has to say more is coming. Later pages have "Load more" for that.
 */
const isAwaitingMedia = computed(
  () =>
    props.page && state.value === 'list' && isStillLoading.value && mediaAssets.value.length === 0,
);

/** M2 cross-fades on tab, sort, search and state changes only; new arrivals never trigger it. */
const panelKey = computed(
  () =>
    `${state.value}|${tab.value}|${sort.value}|${debouncedSearch.value.trim()}|${favoritesOnly.value}`,
);

const groups = computed(() =>
  props.page
    ? libraryGroups(visibleEntries.value, { tab: tab.value, sort: sort.value })
    : [flatGroup(visibleEntries.value)],
);
/** Audio only joins All, and an open album lists images alone. */
const hasPendingRows = computed(
  () => isAwaitingMedia.value && tab.value === 'all' && !props.albumImageIds,
);
/** True for the one render that swaps the placeholders out, so the days it adds fade in too. */
const isMediaArriving = ref(false);
watch(isAwaitingMedia, async (isAwaiting) => {
  if (isAwaiting) return;
  isMediaArriving.value = true;
  await nextTick();
  isMediaArriving.value = false;
});
/** A day of the page leads with its prints; a studio pane leads with its tracks. */
const BLOCK_ORDER = props.page ? (['visuals', 'audio'] as const) : (['audio', 'visuals'] as const);
/** Late rows fade in where the placeholders were, which leave at once: both would double the height. */
const ARRIVAL_FADE = {
  enterActiveClass:
    'tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast',
  enterFromClass: 'tw-opacity-0',
} as const;
/** All mixes few prints with tracks, where a sparse masonry leaves holes; type tabs fill the wall. */
const pageLayout = computed(() => (tab.value === 'all' ? 'rows' : 'wall'));

const audioAssets = computed(() => groups.value.flatMap((group) => group.audio));
const shownAssets = computed(() =>
  groups.value.flatMap((group) => BLOCK_ORDER.flatMap((block) => group[block])),
);

function focusHeading() {
  if (props.page) pageHeader.value?.focusHeading();
  else heading.value?.focus();
}

function focusSearch() {
  if (props.page) pageHeader.value?.focusSearch();
  else searchField.value?.focus();
}

// ---- track detail panel ------------------------------------------------------------------
const openId = ref<string | null>(null);
const panelOpener = ref<HTMLElement | null>(null);
const trackLists = ref<InstanceType<typeof TrackList>[] | null>(null);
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
  const image = legacyImageOf(asset);
  // Images go through the plan-aware endpoint; their asset url is always the original.
  if (image) {
    void outputDownload.downloadItem(image);
    return;
  }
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
  // Only the list holding the open track has a panel to act on.
  trackLists.value?.forEach((trackList) => trackList.openEditor());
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
    if (await historyStore.favoriteMedia(asset.id, next)) announceFavorite(asset, next);
    return;
  }
  // The image endpoint toggles, so only call it when the state actually changes.
  if ((image.isFavorite === true) === next) return;
  if (await toggleImageFavorite(asset.id)) announceFavorite(asset, next);
  else toast('Could not update favorite. Please try again.');
}

// ---- inline rename (R46) -------------------------------------------------------------------
const announcement = ref('');
/** Outside the busy list, where a live region could be held back until loading ends. */
const statusMessage = computed(
  () => announcement.value || (isAwaitingMedia.value ? LIBRARY_LOADING_LABEL : ''),
);
const renamingId = ref<string | null>(null);

function announceFavorite(asset: MediaAssetDto, isFavorite: boolean) {
  announcement.value = isFavorite
    ? `${asset.title} added to favorites`
    : `${asset.title} removed from favorites`;
}

function startRename(asset: MediaAssetDto) {
  if (asset.type === 'image' || isSelecting.value) return;
  // Not closePanel(): handing focus back to the opener would blur, and so save, the new field.
  openId.value = null;
  panelOpener.value = null;
  renamingId.value = asset.id;
}

/** The field leaves with the edit; focus only moves when it was still in the field. */
async function endRename(asset: MediaAssetDto) {
  renamingId.value = null;
  await nextTick();
  if (isFocusLost()) focusItemOrHeading(asset.id);
}

async function saveRename(asset: MediaAssetDto, title: string) {
  const saving = historyStore.renameMedia(asset.id, title);
  await endRename(asset);
  // The store rolls back and toasts a failed save.
  if (!(await saving)) return;
  announcement.value = `Renamed to ${title}`;
  toast(`Renamed to “${title}”`);
}

/** Set before the delete: the item that takes the deleted one's place, else the one before it. */
function neighbourIdOf(asset: MediaAssetDto): string | undefined {
  const ids = shownAssets.value.map((item) => item.id);
  const index = ids.indexOf(asset.id);
  return index === -1 ? undefined : (ids[index + 1] ?? ids[index - 1]);
}

function focusItemOrHeading(id: string | null | undefined) {
  const items = root.value?.querySelectorAll<HTMLElement>('[data-asset-id]') ?? [];
  const item = Array.from(items).find((element) => element.dataset.assetId === id);
  const trigger = item?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
  if (trigger) trigger.focus();
  else focusHeading();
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
  rename: startRename,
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

// ---- select mode and bulk actions (R47) ------------------------------------------------------
const shownIds = computed(() => {
  const selectable = new Set(visibleEntries.value.map(getHistoryItemId).filter(Boolean));
  return shownAssets.value.map((asset) => asset.id).filter((id) => selectable.has(id));
});
const selection = useLibrarySelection({
  enabled: () => props.page,
  list,
  shownIds,
  selectedIds,
  isOverlayOpen: () =>
    isMenuOpen.value ||
    renamingId.value !== null ||
    pendingDelete.value !== null ||
    bulk.isConfirmOpen.value,
  onStart: () => {
    openId.value = null;
    renamingId.value = null;
  },
  onEscape: () => void bulk.exit(),
});
const { isSelecting, activeIds, onListClick } = selection;
const selectedEntries = computed(() => {
  const byId = new Map(visibleEntries.value.map((entry) => [getHistoryItemId(entry), entry]));
  return [...activeIds.value].flatMap((id) => byId.get(id) ?? []);
});
const selectedAssets = computed(() => selectedEntries.value.map(toVisualAsset));
/** Collections hold images only, so a mixed selection has no collection action (R50). */
const collectionImageIds = computed(() =>
  selectedEntries.value.every((entry) => entry.kind === 'image') ? [...activeIds.value] : [],
);
const bulkBar = ref<InstanceType<typeof BulkBar> | null>(null);
const bulk = useLibraryBulk({
  entries: selectedEntries,
  shownIds,
  endSelection: selection.exit,
  isFocusInBar: () => bulkBar.value?.hasFocus() ?? false,
  focusItem: focusItemOrHeading,
});
const { isBusy, isConfirmOpen, leavingIds, allFavorite } = bulk;

function toggleSelecting() {
  if (isSelecting.value) selection.exit();
  else selection.start();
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
  focusHeading();
  void historyStore.loadMedia();
}

const loadMoreButton = ref<HTMLElement | null>(null);
const isLoadMoreVisible = ref(false);
const loadMoreLabel = computed(() => {
  if (isMediaLoading.value) return 'Loading…';
  return didLoadMoreFail.value ? 'Try again' : 'Load more';
});

async function loadMore() {
  if (isMediaLoading.value) return;
  const cursor = mediaNextCursor.value;
  await historyStore.loadMoreMedia();
  // A failed page keeps its cursor; a page of known items still moves on.
  didLoadMoreFail.value = cursor !== null && mediaNextCursor.value === cursor;
}

/** The last page takes the button with it, so focus stays by the items above it. */
async function onLoadMoreClick() {
  const lastShownId = shownAssets.value.at(-1)?.id;
  await loadMore();
  await nextTick();
  if (isFocusLost() && !hasMoreMedia.value) focusItemOrHeading(lastShownId);
}

/** "Try again" leaves with its card, so focus moves to the heading first. */
function retryLoadMore() {
  focusHeading();
  void loadMore();
}

useIntersectionObserver(loadMoreButton, ([entry]) => {
  isLoadMoreVisible.value = entry?.isIntersecting ?? false;
});
/** An empty tab may still have items on a later page, so it keeps loading until it knows. */
watch(
  () =>
    props.page &&
    hasMoreMedia.value &&
    !isMediaLoading.value &&
    !didLoadMoreFail.value &&
    (isLoadMoreVisible.value || state.value === 'loading'),
  (shouldLoad) => {
    if (shouldLoad) void loadMore();
  },
  { immediate: true },
);

// ---- deep links (R53) ------------------------------------------------------------------------
const currentQuery = computed<LibraryQuery>(() => {
  const next: LibraryQuery = {};
  if (tab.value !== 'all') next.tab = tab.value;
  const q = debouncedSearch.value.trim();
  if (q) next.q = q;
  if (sort.value !== DEFAULT_LIBRARY_SORT) next.sort = sort.value;
  return next;
});
const queryKey = ({ tab: tabId, q, sort: sortId }: LibraryQuery) =>
  [tabId ?? '', q ?? '', sortId ?? ''].join('|');
/** Our own change coming back through the URL must not overwrite newer typing. */
let lastEmittedKey = queryKey(props.query);

watch(currentQuery, (next) => {
  const key = queryKey(next);
  if (key === lastEmittedKey) return;
  lastEmittedKey = key;
  emit('update:query', next);
});
watch(
  () => props.query,
  (next) => {
    const key = queryKey(next);
    if (key === lastEmittedKey) return;
    lastEmittedKey = key;
    const parsed = parseLibraryQuery(next);
    filters.setTab(parsed.tab);
    search.value = parsed.q;
    if (parsed.sort) filters.setSort(parsed.sort);
  },
);

/** The buttons below leave the page once used, so focus moves to the search field. */
function clearSearch() {
  search.value = '';
  favoritesOnly.value = false;
  focusSearch();
}

function searchAllTypes() {
  filters.setTab('all');
  focusSearch();
}
</script>

<template>
  <div
    ref="root"
    class="tw-flex tw-min-w-0 tw-flex-col"
    data-testid="library-view"
    :data-state="state"
  >
    <slot name="lead" :open-menu="openMenu" />

    <LibraryPageHeader
      v-if="page"
      ref="pageHeader"
      v-model:search="search"
      v-model:favorites-only="favoritesOnly"
      :title="title"
      :total="total"
      :tabs="tabs"
      :tab="tab"
      :panel-id="panelId"
      :id-base="tabIdBase"
      :search-placeholder="searchPlaceholder"
      :sort="sort"
      :sorts="availableSorts"
      :is-selecting="isSelecting"
      :can-select="state === 'list'"
      @tab="filters.setTab"
      @sort="filters.setSort"
      @toggle-select="toggleSelecting"
    />
    <header
      v-else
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
        <LibrarySearch
          ref="searchField"
          v-model="search"
          class="tw-flex-1 sm:tw-w-[12.5rem] sm:tw-flex-none md:tw-w-[16rem]"
          :label="`Search ${title.toLowerCase()}`"
          :placeholder="searchPlaceholder"
        />
        <SortMenu :sort="sort" :options="availableSorts" @change="filters.setSort" />
      </div>
      <div v-if="showTabs" class="tw-w-full">
        <slot name="tabs" />
      </div>
    </header>

    <slot name="top" :open-menu="openMenu" :set-favorite="setFavorite" />

    <slot v-if="showsAlbums" name="albums" />

    <p class="tw-sr-only" role="status" data-testid="library-announcer">{{ statusMessage }}</p>

    <div
      :id="panelId"
      ref="list"
      :role="page ? 'tabpanel' : undefined"
      :aria-labelledby="page ? `${tabIdBase}-${tab}` : undefined"
      :aria-busy="isAwaitingMedia || undefined"
      class="tw-min-w-0"
      :class="isSelecting && 'tw-select-none'"
      @click.capture="onListClick"
    >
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

          <div v-else-if="state === 'more-failed'" class="tw-mx-auto tw-max-w-[35rem] tw-pt-6">
            <StudioErrorState
              :heading="LIBRARY_MORE_ERROR.heading"
              :message="LIBRARY_MORE_ERROR.message"
              :no-charge="false"
              @action="retryLoadMore"
            />
          </div>

          <slot v-else-if="state === 'empty' && $slots.empty" name="empty" />

          <slot v-else-if="state === 'no-results' && isAlbumEmpty" name="album-empty" />

          <LibraryEmpty
            v-else-if="state !== 'list' && !(hideEmpty && state === 'empty')"
            :class="page && state === 'loading' && 'tw-pt-5'"
            :state="state"
            :tab="emptyTab"
            :compact="compact"
            :query="debouncedSearch.trim()"
            :favorites-only="favoritesOnly"
            :can-search-all="showTabs && tab !== 'all'"
            @clear-search="clearSearch"
            @search-all="searchAllTypes"
          />

          <div v-else class="tw-flex tw-flex-col" :class="page ? 'tw-gap-8 tw-pt-5' : 'tw-gap-6'">
            <Transition
              v-for="(group, groupIndex) in groups"
              :key="group.key"
              :appear="isMediaArriving"
              v-bind="ARRIVAL_FADE"
            >
              <section
                class="tw-flex tw-min-w-0 tw-flex-col"
                :class="page ? 'tw-gap-4' : 'tw-gap-6'"
                :data-testid="page ? 'library-group' : undefined"
              >
                <h2
                  v-if="page"
                  class="tw-m-0 tw-flex tw-flex-wrap tw-items-baseline tw-gap-2.5 tw-font-display tw-text-[1.375rem] tw-text-ink-primary"
                >
                  {{ group.title }}
                  <Transition mode="out-in" v-bind="ARRIVAL_FADE">
                    <!-- A count of what has loaded so far would be a wrong one. -->
                    <span
                      v-if="!isAwaitingMedia"
                      class="tw-font-body tw-text-sm tw-tabular-nums tw-text-ink-muted"
                      >{{ group.detail }}</span
                    >
                    <LibraryLoadingLabel
                      v-else-if="groupIndex === 0"
                      class="tw-font-body tw-text-sm"
                      data-testid="library-pending-label"
                    />
                  </Transition>
                </h2>
                <template v-for="block in BLOCK_ORDER" :key="block">
                  <Transition
                    v-if="block === 'audio'"
                    mode="out-in"
                    :css="page"
                    v-bind="ARRIVAL_FADE"
                  >
                    <TrackList
                      v-if="group.audio.length"
                      ref="trackLists"
                      :assets="group.audio"
                      :queue="audioAssets"
                      :label="group.title || title"
                      :compact="compact"
                      :show-columns="page"
                      :open-id="openId"
                      :renaming-id="renamingId"
                      :selecting="isSelecting"
                      :selected-ids="activeIds"
                      :leaving-ids="leavingIds"
                      @open="openPanel"
                      @close-panel="closePanel"
                      @more="openMenu"
                      @favorite="setFavorite"
                      @action="onMenuAction"
                      @rename-start="startRename"
                      @rename="saveRename"
                      @rename-cancel="endRename"
                    />
                    <TrackListPending v-else-if="hasPendingRows && groupIndex === 0" />
                  </Transition>
                  <slot
                    v-else-if="block === 'visuals' && group.visuals.length"
                    name="visuals"
                    :assets="group.visuals"
                    :open-menu="openMenu"
                  >
                    <VisualGrid
                      :assets="group.visuals"
                      :layout="page ? pageLayout : layout"
                      :renaming-id="renamingId"
                      :selecting="isSelecting"
                      :selected-ids="activeIds"
                      :leaving-ids="leavingIds"
                      @open="emit('open', $event)"
                      @favorite="setFavorite"
                      @more="openMenu"
                      @rename="saveRename"
                      @rename-cancel="endRename"
                    />
                  </slot>
                </template>
              </section>
            </Transition>
            <div v-if="page && hasMoreMedia" class="tw-flex tw-flex-col tw-items-center tw-gap-3">
              <Transition
                enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
                enter-from-class="tw-opacity-0"
              >
                <!-- Keeps its line during a retry, so the button stays put and a repeat is read out. -->
                <p
                  v-if="didLoadMoreFail"
                  role="alert"
                  class="tw-m-0 tw-min-h-5 tw-text-sm tw-text-ink"
                  data-testid="library-load-more-error"
                >
                  {{ isMediaLoading ? '' : LIBRARY_MORE_ERROR.inline }}
                </p>
              </Transition>
              <!-- aria-disabled, not disabled: a disabled button would drop keyboard focus. -->
              <button
                ref="loadMoreButton"
                type="button"
                class="tw-inline-flex tw-h-11 tw-min-w-36 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-px-5 tw-text-sm tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo aria-[disabled=false]:hover:tw-ring-ink-muted aria-[disabled=false]:active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-disabled:tw-opacity-60 motion-reduce:tw-transition-none motion-reduce:aria-[disabled=false]:active:tw-scale-100"
                :aria-disabled="isMediaLoading"
                data-testid="library-load-more"
                @click="onLoadMoreClick"
              >
                {{ loadMoreLabel }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <Transition
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:tw-ease-studio-out-expo"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:tw-ease-studio-out-expo"
      enter-from-class="tw-translate-y-4 tw-opacity-0 motion-reduce:tw-translate-y-0"
      leave-to-class="tw-translate-y-4 tw-opacity-0 motion-reduce:tw-translate-y-0"
    >
      <BulkBar
        ref="bulkBar"
        v-if="isSelecting && activeIds.size > 0"
        :count="activeIds.size"
        :all-favorite="allFavorite"
        :is-busy="isBusy"
        @download="bulk.download"
        @favorite="bulk.favorite"
        @delete="isConfirmOpen = true"
        @exit="bulk.exit"
      >
        <template v-if="collectionImageIds.length" #collections="{ actionClass }">
          <CollectionPicker
            :image-ids="collectionImageIds"
            :is-busy="isBusy"
            drop-up
            @added="bulk.exit"
          >
            <template #trigger="{ isOpen, toggle }">
              <button
                type="button"
                :class="actionClass"
                aria-label="Add selected to an album"
                aria-haspopup="menu"
                :aria-expanded="isOpen"
                :disabled="isBusy"
                data-testid="library-bulk-collections"
                @click="toggle"
              >
                <svg
                  class="tw-size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 7.5h6l2 2h8v9.5H4zM12 12v4.5M9.75 14.25h4.5" />
                </svg>
                <span class="tw-hidden md:tw-inline">Album</span>
              </button>
            </template>
          </CollectionPicker>
        </template>
      </BulkBar>
    </Transition>

    <ConfirmBulkDelete
      v-if="page"
      :open="isConfirmOpen"
      :assets="selectedAssets"
      :is-deleting="isBusy"
      @close="isConfirmOpen = false"
      @confirm="bulk.confirmDelete"
    />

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
