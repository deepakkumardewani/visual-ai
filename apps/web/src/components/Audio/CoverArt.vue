<script setup lang="ts">
/**
 * Procedural record sleeve for audio tracks (R98): renders coverArtFor at list, card or player
 * size. Decorative only (aria-hidden): the owning row's title supplies the accessible name and the
 * row owns every click and focus. The host adds `tw-group/cover` so row hover and keyboard focus
 * drive the tilt (M5) and the play overlay. Images and videos use their real poster, not this.
 */
import { computed } from 'vue';

import { artworkDataUrl, coverSeedOf, type CoverKind } from '@/utils/coverArt';

export type CoverArtSize = 'list' | 'card' | 'player';

const props = withDefaults(
  defineProps<{
    /** Seed source: asset id plus prompt. Titles never reach the seed (R80). */
    track: { id: string; prompt: string };
    kind: CoverKind;
    size: CoverArtSize;
    /** Small kind chip in the corner (library row sleeve). */
    showKind?: boolean;
    /** Show the play overlay on host hover / focus-visible. */
    playable?: boolean;
    /** Keeps the play overlay visible (the now-playing row). */
    active?: boolean;
    /** Sound is coming out: the overlay shows a pause mark, matching what a press does. */
    playing?: boolean;
  }>(),
  { showKind: false, playable: false, active: false, playing: false },
);

/** Every size is a token class; the vector artwork scales, so the sleeve is identical at each. */
interface SizeClasses {
  box: string;
  disc: string;
  glyph: string;
  badge: string;
  badgeIcon: string;
}

const SIZE_CLASSES: Record<CoverArtSize, SizeClasses> = {
  list: {
    box: 'tw-size-10 tw-rounded-chip tw-shadow-sm',
    disc: 'tw-size-6',
    glyph: 'tw-size-3',
    badge: 'tw-bottom-0.5 tw-right-0.5 tw-size-4 tw-rounded',
    badgeIcon: 'tw-size-2.5',
  },
  player: {
    box: 'tw-size-12 tw-rounded-chip tw-shadow-sm',
    disc: 'tw-size-7',
    glyph: 'tw-size-3.5',
    badge: 'tw-bottom-0.5 tw-right-0.5 tw-size-5 tw-rounded',
    badgeIcon: 'tw-size-3',
  },
  card: {
    box: 'tw-size-40 tw-rounded-md tw-shadow-md',
    disc: 'tw-size-12',
    glyph: 'tw-size-5',
    badge: 'tw-bottom-2 tw-right-2 tw-size-7 tw-rounded-chip',
    badgeIcon: 'tw-size-4',
  },
};

const KIND_ICON_PATHS: Record<CoverKind, string[]> = {
  song: ['M9 6.5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z', 'M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5'],
  music: [
    'M9 18V6.5l10-2V16',
    'M4 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
    'M14 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  ],
  speech: ['M3.5 12h2M7.5 8v8M11.5 5v14M15.5 9v6M19.5 11v2'],
};

/** Both stay mounted so play and pause crossfade. */
const OVERLAY_GLYPHS = [
  { name: 'play', path: 'M8 5.5v13l10.5-6.5z' },
  { name: 'pause', path: 'M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z' },
] as const;

const shownGlyph = computed(() => (props.playing ? 'pause' : 'play'));

/** The same data URL the player and Media Session show, so a track has one sleeve everywhere. */
const artwork = computed(() => artworkDataUrl(coverSeedOf(props.track), props.kind));
const sizeClasses = computed(() => SIZE_CLASSES[props.size]);
</script>

<template>
  <span
    class="tw-relative tw-block tw-flex-none tw-overflow-hidden tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo group-hover/cover:-tw-rotate-3 group-hover/cover:tw-scale-[1.04] motion-reduce:tw-transition-none motion-reduce:group-hover/cover:tw-transform-none"
    :class="sizeClasses.box"
    aria-hidden="true"
    data-testid="cover-art"
  >
    <img
      :src="artwork"
      alt=""
      draggable="false"
      class="tw-absolute tw-inset-0 tw-block tw-size-full tw-select-none"
    />

    <span
      v-if="showKind"
      class="tw-absolute tw-grid tw-place-items-center tw-bg-[rgb(var(--tw-scrim)/0.6)] tw-text-[rgb(var(--tw-on-scrim))]"
      :class="sizeClasses.badge"
    >
      <svg
        :class="sizeClasses.badgeIcon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path v-for="d in KIND_ICON_PATHS[kind]" :key="d" :d="d" />
      </svg>
    </span>

    <span
      v-if="playable"
      class="tw-absolute tw-inset-0 tw-grid tw-place-items-center tw-bg-[rgb(var(--tw-scrim)/0.5)] tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo group-hover/cover:tw-opacity-100 group-focus-visible/cover:tw-opacity-100 motion-reduce:tw-duration-fast"
      :class="active ? 'tw-opacity-100' : 'tw-opacity-0'"
      data-testid="cover-art-play"
    >
      <span
        class="tw-grid tw-place-items-center tw-rounded-full tw-bg-[rgb(var(--tw-on-scrim))] tw-text-[rgb(var(--tw-scrim))] tw-shadow-md tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-hover/cover:tw-scale-100 group-focus-visible/cover:tw-scale-100 motion-reduce:tw-scale-100 motion-reduce:tw-transition-none"
        :class="[sizeClasses.disc, active ? 'tw-scale-100' : 'tw-scale-[0.85]']"
      >
        <svg :class="sizeClasses.glyph" viewBox="0 0 24 24">
          <path
            v-for="glyph in OVERLAY_GLYPHS"
            :key="glyph.name"
            :d="glyph.path"
            :data-glyph="glyph.name"
            :data-shown="glyph.name === shownGlyph"
            fill="currentColor"
            class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
            :class="glyph.name === shownGlyph ? 'tw-opacity-100' : 'tw-opacity-0'"
          />
        </svg>
      </span>
    </span>
  </span>
</template>
