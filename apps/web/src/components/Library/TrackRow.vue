<script setup lang="ts">
/**
 * Record-sleeve row for one audio asset (library list, and `compact` in a studio pane). Playing
 * goes through the shared player; the row holding the loaded track is tinted with aria-current.
 */
import type { MediaAssetDto } from '@visual-ai/shared';
import { coverSeedOf } from '@/utils/coverArt';
import {
  claimArrival,
  failedAudioIds,
  TYPE_LABEL,
  coverKindOf,
  coverTrackOf,
  modelLabelOf,
  relativeDay,
  toPlayerTrack,
  TRACK_ROW_COLUMNS_CLASS,
  COMPACT_COLUMNS_CLASS,
} from './trackRow';
import { computed, ref } from 'vue';

import { usePlayerStore } from '@/stores/player';

import { createLogger } from '@/utils/logger';
import { formatTimeCode } from '@/utils/timeCode';

import CoverArt from '@/components/Audio/CoverArt.vue';
import EqualiserBars from '@/components/Audio/EqualiserBars.vue';
import WaveformStrip from '@/components/Audio/WaveformStrip.vue';

import FavoriteButton from './FavoriteButton.vue';
import InlineRename from './InlineRename.vue';
import SelectCheck from './SelectCheck.vue';

const log = createLogger('track-row');

const MADE_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
};
const props = withDefaults(
  defineProps<{
    asset: MediaAssetDto;
    /** The list this row belongs to; becomes the player's previous / next order. */
    queue?: readonly MediaAssetDto[];
    /** Studio pane variant: the sleeve is the play control; no model or date columns. */
    compact?: boolean;
    /** Root element; `div` when the row is nested inside another list item (PendingRow). */
    tag?: 'li' | 'div';
    /** The detail panel for this row is open (the title reports it as expanded). */
    expanded?: boolean;
    /** Select mode: the play control becomes a checkbox (the list owns the clicks). */
    selecting?: boolean;
    selected?: boolean;
    /** The title is being edited in place. */
    renaming?: boolean;
  }>(),
  {
    queue: () => [],
    compact: false,
    tag: 'li',
    expanded: false,
    selecting: false,
    selected: false,
    renaming: false,
  },
);

const emit = defineEmits<{
  favorite: [asset: MediaAssetDto, next: boolean];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
  /** Title activated (click or Enter): open the track detail panel. */
  open: [asset: MediaAssetDto, opener: HTMLElement];
  /** Title double-clicked: edit it in place. */
  'rename-start': [asset: MediaAssetDto];
  rename: [asset: MediaAssetDto, title: string];
  'rename-cancel': [asset: MediaAssetDto];
}>();

const player = usePlayerStore();

/** Read once at mount: a later re-render (filter, sort) must not restart the reveal. */
const isArriving = claimArrival(props.asset.id, props.asset.createdAt);
const playButton = ref<HTMLButtonElement | null>(null);

const coverTrack = computed(() => coverTrackOf(props.asset));
const coverSeed = computed(() => coverSeedOf(coverTrack.value));
const kind = computed(() => coverKindOf(props.asset));
const subtitle = computed(() => {
  const detail = props.asset.prompt ?? props.asset.lyrics ?? '';
  if (props.compact) return detail;
  return detail ? `${TYPE_LABEL[kind.value]} · ${detail}` : TYPE_LABEL[kind.value];
});
const isCurrent = computed(() => player.nowPlayingId === props.asset.id);
const isPlaying = computed(() => isCurrent.value && player.status === 'playing');
const hasFailed = computed(() => failedAudioIds.has(props.asset.id));
const isFavorite = computed(() => props.asset.favorite === true);
const progress = computed(() => (player.duration ? player.currentTime / player.duration : 0));
const playLabel = computed(() => `${isPlaying.value ? 'Pause' : 'Play'} ${props.asset.title}`);
const columnsClass = computed(() =>
  props.compact ? COMPACT_COLUMNS_CLASS : TRACK_ROW_COLUMNS_CLASS,
);

function madeLabel(createdAt?: string): string {
  if (!createdAt) return '';
  return (
    relativeDay(createdAt) ?? new Date(createdAt).toLocaleDateString(undefined, MADE_DATE_FORMAT)
  );
}

/** Plays the asset and reports whether anything (this row, the mini player) paused it meanwhile. */
async function playUntilSettled(): Promise<boolean> {
  let wasPaused = false;
  const stopListening = player.$onAction(({ name }) => {
    if (name === 'pause' || name === 'toggle') wasPaused = true;
  });
  const from = props.queue.filter((item) => item.type === 'audio').map(toPlayerTrack);
  try {
    await player.play(toPlayerTrack(props.asset), from.length > 0 ? from : undefined);
  } finally {
    stopListening();
  }
  return wasPaused;
}

/**
 * The player has no error state: a dead URL rejects play() and leaves the loaded track paused at
 * zero. That is the failure signal; the player is closed so it never sits on a broken track.
 */
function didFailToLoad(): boolean {
  return (
    player.track?.id === props.asset.id && player.status === 'paused' && player.currentTime === 0
  );
}

async function startPlayback() {
  failedAudioIds.delete(props.asset.id);
  // Pausing a track that is still loading leaves the same state as a dead URL, but is not a failure.
  const wasPaused = await playUntilSettled();
  if (wasPaused || !didFailToLoad()) return;
  log.warn('audio failed to load', { assetId: props.asset.id });
  failedAudioIds.add(props.asset.id);
  player.closeIfPlaying(props.asset.id);
}

/** Pausing goes straight to the player; every start (fresh or resume) runs the failure check. */
function togglePlay() {
  if (isCurrent.value && (player.status === 'playing' || player.status === 'loading')) {
    player.pause();
    return;
  }
  void startPlayback();
}

/** Starting playback removes the error line, so focus leaves Retry first or it would drop to body. */
function retry() {
  playButton.value?.focus();
  // The line stays clickable while it fades out; a double click must not start playback twice.
  if (hasFailed.value) void startPlayback();
}

function onSeek(ratio: number) {
  player.seek(ratio * player.duration);
}

function onFavorite(next: boolean) {
  emit('favorite', props.asset, next);
}

function onOpen(event: MouseEvent) {
  // The second click of a double-click starts a rename; it must not close the panel again.
  if (event.detail > 1) return;
  emit('open', props.asset, event.currentTarget as HTMLElement);
}

function onMore(event: MouseEvent) {
  emit('more', props.asset, event.currentTarget as HTMLElement);
}
</script>

<template>
  <component
    :is="tag"
    :aria-current="isCurrent ? 'true' : undefined"
    data-testid="track-row"
    :data-asset-id="asset.id"
    class="tw-group/cover tw-relative tw-isolate tw-grid tw-cursor-pointer tw-items-center tw-rounded-[0.875rem]"
    :class="[columnsClass, renaming ? 'tw-h-[4.875rem]' : 'tw-h-[4.25rem]']"
    @click="togglePlay"
  >
    <!-- Hover wash (M4) and now-playing tint share one layer: opacity only, never an outline. -->
    <span
      aria-hidden="true"
      class="-tw-z-10 tw-absolute tw-inset-0 tw-rounded-[inherit] tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      :class="
        renaming
          ? 'tw-bg-canvas tw-opacity-100 tw-shadow-md tw-ring-1 tw-ring-inset tw-ring-hairline'
          : isCurrent || selected
            ? 'tw-bg-accent/15 tw-opacity-100'
            : 'tw-bg-ink-muted/10 tw-opacity-0 group-hover/cover:tw-opacity-100'
      "
    />

    <!-- Phones have no play column in the first cell, so there the check lies on the sleeve. -->
    <span
      v-if="selecting"
      class="tw-z-10 max-md:tw-absolute max-md:tw-left-1 max-md:tw-top-2"
      :class="
        compact
          ? 'tw-absolute tw-left-1 tw-top-2 md:tw-left-2'
          : 'md:tw-grid md:tw-place-items-center'
      "
    >
      <SelectCheck :title="asset.title" :selected="selected" :on-image="false" />
    </span>
    <!-- The button is the 44 px target (R74); negative margins keep the 34 px column and circle. -->
    <button
      v-if="!compact"
      ref="playButton"
      type="button"
      data-testid="track-row-play"
      :aria-label="playLabel"
      class="tw-group/play -tw-m-[0.3125rem] tw-order-4 tw-grid tw-size-11 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-scale-105 focus-visible:tw-outline-none active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:hover:tw-scale-100 motion-reduce:active:tw-scale-100 md:tw-order-none"
      :class="selecting && 'tw-invisible md:!tw-hidden'"
      @click.stop="togglePlay"
    >
      <span
        class="tw-grid tw-size-[2.125rem] tw-place-items-center tw-rounded-full group-focus-visible/play:tw-outline group-focus-visible/play:tw-outline-2 group-focus-visible/play:tw-outline-offset-2 group-focus-visible/play:tw-outline-accent"
        :class="
          isCurrent
            ? 'tw-bg-accent tw-text-on-accent'
            : 'tw-text-ink-muted tw-ring-1 tw-ring-inset tw-ring-hairline group-hover/cover:tw-bg-ink group-hover/cover:tw-text-canvas group-hover/cover:tw-ring-0'
        "
      >
        <EqualiserBars
          v-if="isPlaying"
          :url="asset.url"
          :seed="coverSeed"
          data-testid="track-row-eq"
        />
        <svg v-else viewBox="0 0 24 24" class="tw-size-3.5" aria-hidden="true">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </span>
    </button>

    <button
      v-if="compact"
      ref="playButton"
      type="button"
      data-testid="track-row-play"
      :aria-label="playLabel"
      class="tw-group/cover -tw-m-0.5 tw-grid tw-size-11 tw-place-items-center tw-rounded-chip tw-border-0 tw-bg-transparent tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-95 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
      :class="{ 'track-row-arrive-cover': isArriving, 'tw-scale-90': selected }"
      @click.stop="togglePlay"
    >
      <CoverArt
        :track="coverTrack"
        :kind="kind"
        size="list"
        playable
        :active="isCurrent"
        :playing="isPlaying"
      />
    </button>
    <span
      v-else
      class="tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      :class="{ 'track-row-arrive-cover': isArriving, 'tw-scale-90': selected }"
    >
      <CoverArt :track="coverTrack" :kind="kind" size="player" show-kind />
    </span>

    <InlineRename
      v-if="renaming"
      :title="asset.title"
      @save="emit('rename', asset, $event)"
      @cancel="emit('rename-cancel', asset)"
    />
    <div v-else class="tw-min-w-0" :class="{ 'track-row-arrive-text': isArriving }">
      <p class="tw-m-0 tw-flex tw-min-w-0 tw-items-center tw-gap-2">
        <span
          v-if="compact && isArriving"
          class="tw-flex-none tw-rounded tw-bg-accent tw-px-1.5 tw-text-[0.625rem] tw-font-bold tw-uppercase tw-leading-4 tw-tracking-wider tw-text-on-accent"
          >New</span
        >
        <span
          v-if="compact && isCurrent"
          class="tw-flex-none tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-tracking-widest tw-text-accent-text"
          >{{ isPlaying ? 'Playing' : 'Paused' }}</span
        >
        <button
          type="button"
          class="tw-min-w-0 tw-touch-manipulation tw-truncate tw-rounded tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-[0.9375rem] tw-font-semibold tw-underline-offset-4 tw-decoration-hairline hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-opacity-70"
          :class="isCurrent ? 'tw-text-accent-text' : 'tw-text-ink-primary'"
          :title="asset.title"
          :aria-expanded="expanded"
          data-testid="track-row-title"
          @click.stop="onOpen"
          @dblclick.stop="emit('rename-start', asset)"
        >
          {{ asset.title }}
        </button>
      </p>
      <Transition
        mode="out-in"
        enter-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        enter-from-class="tw-opacity-0"
        leave-to-class="tw-opacity-0"
      >
        <p
          v-if="hasFailed"
          class="tw-m-0 tw-flex tw-min-w-0 tw-items-center tw-gap-1.5 tw-text-xs tw-text-[rgb(var(--tw-danger))] md:tw-gap-2 md:tw-text-[0.8125rem]"
          data-testid="track-row-error"
        >
          <span class="tw-truncate" role="alert">Couldn't load audio</span>
          <button
            type="button"
            class="tw-flex-none tw-rounded tw-border-0 tw-bg-transparent tw-p-0 tw-font-semibold tw-text-ink-primary tw-underline tw-decoration-hairline tw-underline-offset-2 tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-opacity-70 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-opacity-50 motion-reduce:tw-duration-fast"
            data-testid="track-row-retry"
            @click.stop="retry"
          >
            Retry
          </button>
        </p>
        <p
          v-else
          class="tw-m-0 tw-truncate tw-text-[0.8125rem] tw-text-ink-muted"
          :title="subtitle"
        >
          {{ subtitle }}
        </p>
      </Transition>
    </div>

    <div class="tw-hidden tw-min-w-0 md:tw-block" :class="{ 'track-row-arrive-text': isArriving }">
      <WaveformStrip
        :src="hasFailed ? null : asset.url"
        :seed="coverSeed"
        :progress="progress"
        :loaded="isCurrent"
        @seek="onSeek"
      />
    </div>

    <span
      class="tw-order-3 tw-text-right tw-text-[0.8125rem] tw-tabular-nums tw-text-ink-muted md:tw-order-none"
      :class="{ 'track-row-arrive-meta': isArriving }"
      >{{ formatTimeCode(asset.durationSec ?? 0) }}</span
    >

    <template v-if="!compact">
      <span class="tw-hidden tw-truncate tw-text-[0.8125rem] tw-text-ink-primary md:tw-block">{{
        modelLabelOf(asset)
      }}</span>
      <span class="tw-hidden tw-text-[0.8125rem] tw-tabular-nums tw-text-ink-muted md:tw-block">{{
        madeLabel(asset.createdAt)
      }}</span>
    </template>

    <FavoriteButton
      :title="asset.title"
      :favorite="isFavorite"
      data-testid="track-row-favorite"
      class="tw-hidden tw-size-[2.125rem] tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 md:tw-grid"
      :class="[
        isFavorite ? 'tw-text-accent' : 'tw-text-ink-muted',
        { 'track-row-arrive-meta': isArriving },
      ]"
      @toggle="onFavorite"
    />

    <button
      type="button"
      data-testid="track-row-more"
      :aria-label="`More actions for ${asset.title}`"
      aria-haspopup="menu"
      class="tw-order-5 tw-grid tw-size-[2.125rem] tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 md:tw-order-none"
      :class="{ 'track-row-arrive-meta': isArriving }"
      @click.stop="onMore"
    >
      <svg viewBox="0 0 24 24" class="tw-size-4" fill="currentColor" aria-hidden="true">
        <circle cx="5.5" cy="12" r="1.4" />
        <circle cx="12" cy="12" r="1.4" />
        <circle cx="18.5" cy="12" r="1.4" />
      </svg>
    </button>
  </component>
</template>

<style scoped>
/* Result arrival (studio-frame M11-M13): cover, then title + waveform, then the trailing cells. */
.track-row-arrive-cover,
.track-row-arrive-text,
.track-row-arrive-meta {
  --arrive-cover-duration: 380ms;
  --arrive-text-duration: 320ms;
  --arrive-meta-duration: 280ms;
  --arrive-text-delay: 60ms;
  --arrive-meta-delay: 120ms;
}

.track-row-arrive-cover {
  animation: track-row-arrive-scale var(--arrive-cover-duration) var(--tw-ease-out-expo) both;
}

.track-row-arrive-text {
  animation: track-row-arrive-rise var(--arrive-text-duration) var(--tw-ease-out-expo)
    var(--arrive-text-delay) both;
}

.track-row-arrive-meta {
  animation: track-row-arrive-rise var(--arrive-meta-duration) var(--tw-ease-out-expo)
    var(--arrive-meta-delay) both;
}

@keyframes track-row-arrive-scale {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@keyframes track-row-arrive-rise {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}

/* Reduced motion: arrivals are instant (the motion spec's fallback). */
@media (prefers-reduced-motion: reduce) {
  .track-row-arrive-cover,
  .track-row-arrive-text,
  .track-row-arrive-meta {
    animation: none;
  }
}
</style>
