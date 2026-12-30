<script setup lang="ts">
/**
 * Wall of prints for images and videos: a masonry of real thumbnails at their own aspect ratio.
 * Videos show their poster (never autoplay) with a duration chip. Every action is emitted; the
 * page owns favorite, menus and the viewer.
 */
import type { MediaAssetDto } from '@visual-ai/shared';

import { thumbUrl } from '@/utils/cloudinaryUrl';
import { formatTimeCode } from '@/utils/timeCode';

import SafeImage from '@/components/primitives/SafeImage.vue';

import FavoriteButton from './FavoriteButton.vue';
import InlineRename from './InlineRename.vue';
import SelectCheck from './SelectCheck.vue';
import { claimArrival, LEAVING_CLASS } from './trackRow';

/** Above-the-fold prints load eagerly so the first screen never pops in. */
const EAGER_COUNT = 6;
const SQUARE_RATIO = 1;

const props = withDefaults(
  defineProps<{
    assets: readonly MediaAssetDto[];
    /**
     * `wall`: masonry (a type tab). `strip`: one equal-height row whose prints share the width by
     * aspect ratio (a day group in All); below md both fall back to the two-column masonry.
     * `rows`: strips that wrap, for a day group of any size.
     */
    layout?: 'wall' | 'strip' | 'rows';
    /** Select mode: every print shows a checkbox (the list owns the clicks). */
    selecting?: boolean;
    selectedIds?: ReadonlySet<string>;
    /** Being deleted: these fade out (M17). */
    leavingIds?: ReadonlySet<string>;
    /** The video whose title is being edited in place. Images have no title. */
    renamingId?: string | null;
  }>(),
  {
    layout: 'wall',
    selecting: false,
    selectedIds: () => new Set<string>(),
    leavingIds: () => new Set<string>(),
    renamingId: null,
  },
);

const LIST_CLASS = {
  wall: 'md:tw-columns-[5_12.5rem] md:tw-gap-x-3',
  strip: 'md:tw-flex md:tw-columns-auto md:tw-gap-3',
  rows: 'md:tw-flex md:tw-flex-wrap md:tw-columns-auto md:tw-gap-3',
};
const STRIP_PRINT_CLASS = 'md:tw-mb-0 md:tw-h-[13.125rem] md:tw-min-w-0';
const ROWS_PRINT_CLASS = `${STRIP_PRINT_CLASS} md:tw-max-w-[var(--print-max)]`;
const PRINT_CLASS = { wall: '', strip: STRIP_PRINT_CLASS, rows: ROWS_PRINT_CLASS };
/** Matches the print height above. */
const ROW_HEIGHT_REM = 13.125;
/** How far a print may stretch past its own shape to fill a row. */
const ROW_MAX_STRETCH = 1.4;

const emit = defineEmits<{
  open: [asset: MediaAssetDto];
  favorite: [asset: MediaAssetDto, next: boolean];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
  rename: [asset: MediaAssetDto, title: string];
  'rename-cancel': [asset: MediaAssetDto];
}>();

/** Arrival is decided on a print's first render and kept, so re-renders never replay it (M20). */
const arrivals = new Map<string, boolean>();

function isArriving(asset: MediaAssetDto): boolean {
  const known = arrivals.get(asset.id);
  if (known !== undefined) return known;
  const arriving = claimArrival(asset.id, asset.createdAt);
  arrivals.set(asset.id, arriving);
  return arriving;
}

function aspectRatio(asset: MediaAssetDto): number {
  if (!asset.width || !asset.height) return SQUARE_RATIO;
  return asset.width / asset.height;
}

/** In a strip each print grows by its aspect ratio, so every print keeps its shape at one height. */
function printStyle(asset: MediaAssetDto): Record<string, string> | undefined {
  if (props.layout === 'wall') return undefined;
  const ratio = aspectRatio(asset);
  if (props.layout === 'strip') return { flex: `${ratio} 1 0` };
  const width = ratio * ROW_HEIGHT_REM;
  return { flex: `${ratio} 1 ${width}rem`, '--print-max': `${width * ROW_MAX_STRETCH}rem` };
}

function thumbOf(asset: MediaAssetDto): string {
  return thumbUrl(asset.type === 'video' ? asset.posterUrl : asset.url);
}

function altOf(asset: MediaAssetDto): string {
  return asset.prompt || asset.title;
}

function onMore(asset: MediaAssetDto, event: MouseEvent) {
  emit('more', asset, event.currentTarget as HTMLElement);
}

/** Buttons ignore the pointer until the overlay shows them, so an unseen one never takes a tap. */
const overlayButtonClass =
  'tw-pointer-events-none tw-relative tw-grid group-focus-within/print:tw-pointer-events-auto group-hover/print:tw-pointer-events-auto aria-expanded:tw-pointer-events-auto tw-size-[1.875rem] tw-place-items-center tw-rounded-[0.5625rem] tw-border-0 tw-bg-[rgb(var(--tw-scrim)/0.55)] tw-text-[rgb(var(--tw-on-scrim))] tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-[rgb(var(--tw-scrim)/0.75)] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100';
</script>

<template>
  <ul
    class="tw-m-0 tw-list-none tw-columns-2 tw-gap-x-2 tw-p-0"
    :class="LIST_CLASS[layout]"
    data-testid="visual-grid"
  >
    <li
      v-for="(asset, index) in props.assets"
      :key="asset.id"
      class="print tw-group/print tw-relative tw-mb-2 tw-break-inside-avoid tw-overflow-hidden tw-rounded-card tw-bg-surface-2 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-[0.985] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 md:tw-mb-3"
      :class="[
        { 'visual-grid-arrive': isArriving(asset) },
        PRINT_CLASS[layout],
        leavingIds.has(asset.id) && LEAVING_CLASS,
        selectedIds.has(asset.id) && 'print-selected',
      ]"
      :style="printStyle(asset)"
      data-testid="visual-grid-print"
      :data-asset-id="asset.id"
    >
      <button
        type="button"
        class="tw-block tw-h-full tw-w-full tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-0.125rem] focus-visible:tw-outline-accent"
        :aria-label="`Open ${asset.title}`"
        :title="asset.title"
        @click="emit('open', asset)"
      >
        <span
          class="tw-block tw-h-full tw-w-full tw-transition-transform tw-ease-studio-out-expo motion-reduce:tw-transition-none"
          :class="
            selectedIds.has(asset.id)
              ? 'tw-scale-[0.94] tw-duration-studio-base tw-overflow-hidden tw-rounded-chip'
              : 'tw-duration-[380ms] group-hover/print:tw-scale-[1.04] motion-reduce:group-hover/print:tw-scale-100'
          "
          :style="{ aspectRatio: aspectRatio(asset) }"
        >
          <SafeImage
            :src="thumbOf(asset)"
            :alt="altOf(asset)"
            :loading="index < EAGER_COUNT ? 'eager' : 'lazy'"
            :draggable="false"
            :placeholder-label="asset.type === 'video' ? 'Video' : 'Image'"
          />
        </span>
      </button>

      <!-- Hover / focus overlay (M9): opacity only; the buttons stay reachable by keyboard, and it
           stays up while its menu is open so the menu never floats free of its trigger. Touch has
           no hover, so there it rests as just the more button (see the style block). -->
      <div
        v-if="renamingId !== asset.id"
        class="print-overlay tw-pointer-events-none tw-absolute tw-inset-0 tw-flex tw-flex-col tw-justify-between tw-bg-gradient-to-b tw-from-transparent tw-from-50% tw-to-[rgb(var(--tw-scrim)/0.6)] tw-p-2 tw-opacity-0 tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo group-focus-within/print:tw-opacity-100 group-hover/print:tw-opacity-100 has-[[aria-expanded=true]]:tw-opacity-100 motion-reduce:tw-duration-fast"
      >
        <div class="tw-flex tw-justify-end tw-gap-1">
          <FavoriteButton
            class="print-favorite"
            :class="overlayButtonClass"
            :title="asset.title"
            :favorite="asset.favorite === true"
            data-testid="visual-grid-favorite"
            @toggle="emit('favorite', asset, $event)"
          />
          <button
            type="button"
            class="print-more"
            :class="overlayButtonClass"
            :aria-label="`More actions for ${asset.title}`"
            aria-haspopup="menu"
            data-testid="visual-grid-more"
            @click="onMore(asset, $event)"
          >
            <svg viewBox="0 0 24 24" class="tw-size-4" fill="currentColor" aria-hidden="true">
              <circle cx="5.5" cy="12" r="1.4" />
              <circle cx="12" cy="12" r="1.4" />
              <circle cx="18.5" cy="12" r="1.4" />
            </svg>
          </button>
        </div>
        <p
          v-if="asset.prompt"
          class="print-prompt tw-m-0 tw-line-clamp-2 tw-text-[0.78125rem] tw-leading-snug tw-text-[rgb(var(--tw-on-scrim))]"
        >
          {{ asset.prompt }}
        </p>
      </div>

      <div
        v-if="renamingId === asset.id"
        class="tw-absolute tw-inset-x-2 tw-bottom-2 tw-z-10 tw-rounded-card tw-bg-canvas tw-p-1.5 tw-shadow-md"
      >
        <InlineRename
          :title="asset.title"
          @save="emit('rename', asset, $event)"
          @cancel="emit('rename-cancel', asset)"
        />
      </div>

      <span v-if="selecting" class="tw-absolute tw-left-2 tw-top-2 tw-z-10">
        <SelectCheck :title="asset.title" :selected="selectedIds.has(asset.id)" on-image />
      </span>

      <span
        v-if="asset.type === 'video'"
        class="print-marker tw-pointer-events-none tw-absolute tw-bottom-2 tw-left-2 tw-inline-flex tw-h-[1.375rem] tw-items-center tw-gap-1 tw-rounded-[0.4375rem] tw-bg-[rgb(var(--tw-scrim)/0.55)] tw-pl-1 tw-pr-[0.4375rem] tw-text-[0.71875rem] tw-font-semibold tw-tabular-nums tw-text-[rgb(var(--tw-on-scrim))] tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      >
        <svg viewBox="0 0 24 24" class="tw-size-3" fill="currentColor" aria-hidden="true">
          <path d="M8 5.5v13l10.5-6.5z" />
        </svg>
        {{ formatTimeCode(asset.durationSec ?? 0) }}
        <span class="tw-sr-only">video</span>
      </span>
      <span
        v-if="asset.favorite"
        class="print-marker tw-pointer-events-none tw-absolute tw-bottom-2 tw-right-2 tw-text-[rgb(var(--tw-on-scrim))] tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" class="tw-size-4 tw-drop-shadow" fill="currentColor">
          <path
            d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z"
          />
        </svg>
      </span>
    </li>
  </ul>
</template>

<style scoped>
/* Selected (M13): a ring drawn inside the clipped print, over the image that shrinks from it. */
.print-selected::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 0.15625rem rgb(var(--tw-accent));
  pointer-events: none;
}

/* The duration chip and heart make way for the overlay's prompt; touch never shows it. */
@media (hover: hover) and (pointer: fine) {
  .print:hover .print-marker,
  .print:focus-within .print-marker,
  .print:has([aria-expanded='true']) .print-marker {
    opacity: 0;
  }
}

/* Touch: only the more button rests on the print. Favorite is in its menu, and two 44px targets
   would cover half of a two-column print. */
@media (hover: none), (pointer: coarse) {
  .print-overlay {
    background: none;
    opacity: 1;
  }

  .print-favorite,
  .print-prompt {
    display: none;
  }

  .print-more {
    pointer-events: auto;
  }

  /* 30px chip plus this on each side is a 44px target, inside the overlay's 8px padding. */
  .print-more::before {
    content: '';
    position: absolute;
    inset: -0.4375rem;
  }
}

/* New print from a studio (library M20): scale .9 to 1 once; reduced motion shows it at once. */
.visual-grid-arrive {
  --print-arrive-duration: 380ms;
  animation: visual-grid-arrive var(--print-arrive-duration) var(--tw-ease-out-expo) both;
}

@keyframes visual-grid-arrive {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

/* A thumbnail that fails to load fades to its placeholder instead of popping. */
.print :deep(.image-placeholder) {
  --print-fade-duration: 260ms;
  animation: print-placeholder-fade var(--print-fade-duration) var(--tw-ease-out-expo) both;
}

@keyframes print-placeholder-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .visual-grid-arrive {
    animation: none;
  }

  .print :deep(.image-placeholder) {
    --print-fade-duration: 150ms;
  }
}
</style>
