<script setup lang="ts">
/** Dev-only library stage for /dev/studio-frame: header, an optional top slot and fixture rows. */
import { computed } from 'vue';

import CoverArt from '@/components/Audio/CoverArt.vue';

import { usePlayerStore } from '@/stores/player';

import { MEDIA_FIXTURE_TRACKS } from '@/utils/mediaFixtures';

const SECONDS_PER_MINUTE = 60;
const TODAY_COUNT = 3;
const GROUPS = [
  { label: 'Today', tracks: MEDIA_FIXTURE_TRACKS.slice(0, TODAY_COUNT) },
  { label: 'Earlier this week', tracks: MEDIA_FIXTURE_TRACKS.slice(TODAY_COUNT) },
];

const FIRST_TAKE_PLACEHOLDERS = 3;

const props = withDefaults(
  defineProps<{
    highlightFirst?: boolean;
    /** First job of a new user: no tracks yet, the stage shows where the take will land. */
    firstTake?: boolean;
  }>(),
  { highlightFirst: false, firstTake: false },
);

const player = usePlayerStore();

const groups = computed(() => (props.firstTake ? [] : GROUPS));

/** The row holding the player's loaded track is the current one (R84). */
function isCurrent(id: string) {
  return player.track?.id === id;
}
const count = computed(() => (props.firstTake ? 1 : MEDIA_FIXTURE_TRACKS.length));

function clock(totalSec: number) {
  const minutes = Math.floor(totalSec / SECONDS_PER_MINUTE);
  const seconds = String(totalSec % SECONDS_PER_MINUTE).padStart(2, '0');
  return `${minutes}:${seconds}`;
}
</script>

<template>
  <div>
    <div class="tw-mb-4 tw-flex tw-items-baseline tw-gap-2">
      <h2 class="tw-m-0 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary">
        Your music
      </h2>
      <span class="tw-text-[0.8125rem] tw-tabular-nums tw-text-ink-faint">
        {{ count }}
      </span>
    </div>
    <div class="tw-mb-4 tw-grid tw-gap-3 empty:tw-hidden">
      <slot name="top" />
    </div>
    <template v-if="firstTake">
      <div class="tw-grid tw-gap-2.5" aria-hidden="true">
        <div
          v-for="row in FIRST_TAKE_PLACEHOLDERS"
          :key="row"
          class="tw-flex tw-h-16 tw-items-center tw-gap-3.5 tw-rounded-card tw-px-3 tw-ring-1 tw-ring-inset tw-ring-hairline"
        >
          <span class="tw-size-10 tw-rounded-lg tw-bg-surface-2" />
          <span v-if="row === 1" class="tw-text-sm tw-text-ink-faint"
            >Your next take lands here</span
          >
        </div>
      </div>
      <p
        class="tw-m-0 tw-mt-5 tw-rounded-card tw-bg-canvas tw-px-4 tw-py-3.5 tw-text-sm tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline"
      >
        Tracks land here, newest first. Press play on any row and it keeps playing in the bar below
        while you move around the app.
      </p>
    </template>
    <section v-for="group in groups" :key="group.label" class="tw-mb-5">
      <p class="tw-m-0 tw-mb-1 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-faint">
        {{ group.label }}
      </p>
      <ul class="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-1 tw-p-0">
        <li
          v-for="track in group.tracks"
          :key="track.id"
          :aria-current="isCurrent(track.id) ? 'true' : undefined"
          class="tw-flex tw-items-center tw-gap-3.5 tw-rounded-xl tw-px-2 tw-py-2"
          :class="{ 'tw-bg-accent-subtle': highlightFirst && track === MEDIA_FIXTURE_TRACKS[0] }"
        >
          <CoverArt :track="track" :kind="track.kind" size="list" />
          <div class="tw-min-w-0 tw-flex-1">
            <p class="tw-m-0 tw-truncate tw-text-[0.9375rem] tw-font-semibold tw-text-ink-primary">
              {{ track.title }}
            </p>
            <p class="tw-m-0 tw-truncate tw-text-[0.8125rem] tw-text-ink-muted">
              {{ track.prompt }}
            </p>
          </div>
          <span class="tw-text-[0.8125rem] tw-tabular-nums tw-text-ink-muted">
            {{ clock(track.durationSec) }}
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>
