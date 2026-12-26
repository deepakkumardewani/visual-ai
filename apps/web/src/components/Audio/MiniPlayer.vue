<script setup lang="ts">
import { createReusableTemplate, useMediaQuery, useResizeObserver } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { usePlayerStore } from '@/stores/player';

import PlayButton from '@/components/Audio/PlayButton.vue';
import TimeCode, { formatTimeCodeOf } from '@/components/Audio/TimeCode.vue';
import WaveformStrip from '@/components/Audio/WaveformStrip.vue';

/** The single layout offset (R17): page content and fixed bars pad by the player's measured height. */
const PLAYER_OFFSET_VAR = '--tw-player-offset';
/** Legacy name still read by StudioActionBar; always mirrors the offset. */
const LEGACY_HEIGHT_VAR = '--mini-player-h';
const SEEK_STEP_SEC = 5;
const SEEK_FINE_STEP_SEC = 1;
const VOLUME_STEP = 0.05;
const PERCENT = 100;
/** Two-row compact layout below this width (mockup breakpoint, Tailwind md). */
const WIDE_QUERY = '(min-width: 768px)';
const WAVE_BARS_WIDE = 160;
const WAVE_BARS_NARROW = 72;

/** Square icon control with an opacity wash on hover and a scale press (mockup .ib.w). */
const [DefineIconButton, IconButton] = createReusableTemplate<{
  label: string;
  testid: string;
  disabled?: boolean;
  /** Hidden in the two-row compact layout. */
  wideOnly?: boolean;
  action: () => void;
}>();

const player = usePlayerStore();
const { track, artwork, status, currentTime, duration, volume, muted, queue } = storeToRefs(player);

const isWide = useMediaQuery(WIDE_QUERY);
const waveBars = computed(() => (isWide.value ? WAVE_BARS_WIDE : WAVE_BARS_NARROW));

const isPlaying = computed(() => status.value === 'playing' || status.value === 'loading');
const isBlocked = computed(() => status.value === 'blocked');
const progress = computed(() => (duration.value > 0 ? currentTime.value / duration.value : 0));
const seekValueText = computed(() => formatTimeCodeOf(currentTime.value, duration.value));

const queueIndex = computed(() => (track.value ? queue.value.indexOf(track.value.id) : -1));
const hasPrevious = computed(() => queueIndex.value > 0);
const hasNext = computed(
  () => queueIndex.value !== -1 && queueIndex.value < queue.value.length - 1,
);

const effectiveVolume = computed(() => (muted.value ? 0 : volume.value));
const volumePercent = computed(() => Math.round(effectiveVolume.value * PERCENT));
const isSilent = computed(() => effectiveVolume.value === 0);

const regionEl = ref<HTMLElement | null>(null);
const volumeEl = ref<HTMLInputElement | null>(null);

function publishOffset(heightPx: number) {
  const root = document.documentElement.style;
  const value = `${Math.round(heightPx)}px`;
  root.setProperty(PLAYER_OFFSET_VAR, value);
  root.setProperty(LEGACY_HEIGHT_VAR, value);
}

function clearOffset() {
  const root = document.documentElement.style;
  root.removeProperty(PLAYER_OFFSET_VAR);
  root.removeProperty(LEGACY_HEIGHT_VAR);
}

// The two-row 375 layout and the safe-area inset change the height, so it is measured, not assumed.
useResizeObserver(regionEl, ([entry]) => {
  if (!track.value || !entry) return;
  publishOffset(entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height);
});

function publishFrom(el: HTMLElement | null) {
  if (el && track.value) publishOffset(el.getBoundingClientRect().height);
}

// Mounted covers a track already loaded at first render; the watch covers the bar appearing later.
onMounted(() => publishFrom(regionEl.value));
watch(regionEl, publishFrom, { flush: 'post' });

// Cleared the moment the track goes, not after the leave transition, so content reflows with it.
watch(track, (next) => {
  if (!next) clearOffset();
});

onBeforeUnmount(clearOffset);

function onScrub(event: Event) {
  player.seek(Number((event.target as HTMLInputElement).value));
}

function onVolume(event: Event) {
  const next = Number((event.target as HTMLInputElement).value) / PERCENT;
  player.setVolume(next);
  if (muted.value && next > 0) player.setMuted(false);
}

function toggleMute() {
  if (isSilent.value && volume.value === 0) player.setVolume(VOLUME_STEP * 10);
  player.setMuted(!isSilent.value);
}

/** Space, arrows and Escape act on the player while focus is anywhere inside the bar. */
function onKeydown(event: KeyboardEvent) {
  // The volume slider keeps its own arrow keys.
  if (event.target === volumeEl.value && event.key !== 'Escape') return;
  const step = event.shiftKey ? SEEK_FINE_STEP_SEC : SEEK_STEP_SEC;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    player.seek(currentTime.value + (event.key === 'ArrowRight' ? step : -step));
  } else if (event.key === 'Escape') {
    event.preventDefault();
    player.close();
  } else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
    // Buttons already activate on Space; handling it again would toggle twice.
    event.preventDefault();
    player.toggle();
  }
}
</script>

<template>
  <DefineIconButton v-slot="{ $slots, label, testid, disabled, wideOnly, action }">
    <button
      type="button"
      :aria-label="label"
      :data-testid="testid"
      :disabled="disabled"
      class="tw-relative tw-isolate tw-size-9 tw-shrink-0 tw-place-items-center tw-rounded-card tw-border-0 tw-bg-transparent tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-[0.92] disabled:tw-cursor-not-allowed disabled:tw-opacity-40 disabled:before:tw-opacity-0 disabled:active:tw-scale-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
      :class="wideOnly ? 'tw-hidden md:tw-inline-grid' : 'tw-inline-grid'"
      @click="action"
    >
      <component :is="$slots.default" />
    </button>
  </DefineIconButton>

  <Transition
    enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
    leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
    enter-from-class="tw-translate-y-full tw-opacity-0 motion-reduce:tw-translate-y-0"
    leave-to-class="tw-translate-y-full tw-opacity-0 motion-reduce:tw-translate-y-0"
  >
    <div
      v-if="track"
      ref="regionEl"
      role="region"
      aria-label="Audio player"
      data-testid="mini-player"
      class="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-40 tw-grid tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-3 tw-gap-y-1.5 tw-border-t tw-border-hairline tw-bg-surface-1 tw-px-3.5 tw-pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] tw-pt-2.5 tw-text-ink-primary md:tw-grid-cols-[minmax(13.75rem,18.75rem)_auto_minmax(0,1fr)_auto] md:tw-gap-6 md:tw-px-5 md:tw-pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:tw-pt-3.5"
      @keydown="onKeydown"
    >
      <div class="tw-flex tw-min-w-0 tw-items-center tw-gap-3">
        <img
          v-if="artwork"
          :src="artwork"
          alt=""
          class="tw-size-11 tw-shrink-0 tw-rounded-chip tw-object-cover tw-shadow-sm md:tw-size-12"
          data-testid="mini-player-cover"
        />
        <span
          v-else
          aria-hidden="true"
          class="tw-size-11 tw-shrink-0 tw-rounded-chip tw-bg-surface-3 tw-shadow-sm md:tw-size-12"
          data-testid="mini-player-cover"
        />
        <div class="tw-min-w-0">
          <p
            data-testid="mini-player-title"
            class="tw-m-0 tw-truncate tw-text-sm tw-font-semibold tw-leading-snug"
            :title="track.title"
          >
            {{ track.title }}
          </p>
          <p
            v-if="isBlocked"
            role="status"
            data-testid="mini-player-blocked"
            class="tw-m-0 tw-truncate tw-text-xs tw-font-semibold tw-text-accent-text"
          >
            Browser blocked autoplay
          </p>
          <p
            v-else-if="track.artist"
            data-testid="mini-player-label"
            class="tw-m-0 tw-truncate tw-text-xs tw-text-ink-muted"
          >
            {{ track.artist }}
          </p>
        </div>
      </div>

      <div class="tw-flex tw-items-center tw-gap-1">
        <IconButton
          label="Previous track"
          testid="mini-player-previous"
          :wide-only="true"
          :disabled="!hasPrevious"
          :action="player.playPrevious"
        >
          <svg
            class="tw-size-[1.125rem]"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M6 5h2v14H6zM19 5.5v13L9.5 12z" />
          </svg>
        </IconButton>
        <PlayButton
          variant="solid"
          :playing="isPlaying"
          :label="isBlocked ? 'Tap to play' : undefined"
          @toggle="player.toggle()"
        />
        <IconButton
          label="Next track"
          testid="mini-player-next"
          :wide-only="true"
          :disabled="!hasNext"
          :action="player.playNext"
        >
          <svg
            class="tw-size-[1.125rem]"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M16 5h2v14h-2zM5 5.5v13l9.5-6.5z" />
          </svg>
        </IconButton>
      </div>

      <div
        v-if="!isBlocked"
        class="tw-col-span-2 tw-grid tw-grid-cols-[auto_minmax(0,1fr)_auto] tw-items-center tw-gap-2 tw-text-xs tw-text-ink-muted md:tw-col-span-1 md:tw-gap-3"
      >
        <TimeCode :seconds="currentTime" />
        <!-- Below md the wrapper is a 44px touch target; the 32px strip sits centred inside it. -->
        <div
          class="tw-relative tw-flex tw-min-h-11 tw-min-w-0 tw-items-center tw-rounded-chip md:tw-min-h-0 has-[:focus-visible]:tw-outline has-[:focus-visible]:tw-outline-2 has-[:focus-visible]:tw-outline-offset-2 has-[:focus-visible]:tw-outline-accent"
        >
          <WaveformStrip
            class="tw-pointer-events-none"
            :src="track.src"
            :seed="track.coverSeed ?? track.id"
            :progress="progress"
            :bars="waveBars"
            loaded
          />
          <!-- The native range owns pointer and keyboard seeking; the strip only draws. -->
          <input
            type="range"
            min="0"
            :max="duration || 0"
            step="0.1"
            :value="currentTime"
            aria-label="Seek"
            :aria-valuetext="seekValueText"
            data-testid="mini-player-scrubber"
            class="tw-absolute tw-inset-0 tw-m-0 tw-size-full tw-cursor-pointer tw-appearance-none tw-bg-transparent tw-opacity-0"
            @input="onScrub"
          />
        </div>
        <TimeCode :seconds="duration" />
      </div>
      <!-- Blocked: the play button is the one affordance, so the strip stays a still, unseekable preview. -->
      <WaveformStrip
        v-else
        class="tw-pointer-events-none tw-col-span-2 tw-opacity-60 md:tw-col-span-1"
        :src="track.src"
        :seed="track.coverSeed ?? track.id"
        :bars="waveBars"
      />

      <div class="tw-hidden tw-items-center tw-gap-1 md:tw-flex">
        <IconButton
          :label="isSilent ? 'Unmute' : 'Mute'"
          testid="mini-player-mute"
          :action="toggleMute"
        >
          <svg
            class="tw-size-[1.125rem]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            <path v-if="isSilent" d="M16 9.5l5 5M21 9.5l-5 5" />
            <path v-else d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
          </svg>
        </IconButton>
        <div
          class="tw-relative tw-mr-2 tw-h-9 tw-w-20 tw-rounded-chip has-[:focus-visible]:tw-outline has-[:focus-visible]:tw-outline-2 has-[:focus-visible]:tw-outline-offset-2 has-[:focus-visible]:tw-outline-accent"
        >
          <span
            class="tw-absolute tw-inset-x-0 tw-top-1/2 tw-h-1 -tw-translate-y-1/2 tw-overflow-hidden tw-rounded-full tw-bg-surface-3"
            aria-hidden="true"
          >
            <span
              class="tw-block tw-size-full tw-origin-left tw-bg-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-none"
              :style="{ transform: `scaleX(${effectiveVolume})` }"
            />
          </span>
          <input
            ref="volumeEl"
            type="range"
            min="0"
            :max="PERCENT"
            step="1"
            :value="volumePercent"
            aria-label="Volume"
            :aria-valuetext="`${volumePercent}%`"
            data-testid="mini-player-volume"
            class="tw-absolute tw-inset-0 tw-m-0 tw-size-full tw-cursor-pointer tw-appearance-none tw-bg-transparent tw-opacity-0"
            @input="onVolume"
          />
        </div>
        <IconButton label="Close player" testid="mini-player-close" :action="player.close">
          <svg
            class="tw-size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </IconButton>
      </div>
    </div>
  </Transition>
</template>
