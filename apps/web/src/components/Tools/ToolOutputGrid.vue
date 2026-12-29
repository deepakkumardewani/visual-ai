<script setup lang="ts">
/** A tool's finished files as cards beside the stage: square images, 16:9 videos (M9, M10). */
import type { MediaAssetDto } from '@visual-ai/shared';

import { claimArrival } from '@/components/Library/trackRow';
import SafeImage from '@/components/primitives/SafeImage.vue';

import { thumbUrl } from '@/utils/cloudinaryUrl';
import { formatTimeCode } from '@/utils/timeCode';

const EAGER_COUNT = 6;

defineProps<{
  assets: readonly MediaAssetDto[];
  /** The one on the stage. */
  selectedId?: string;
  /** Made by the last run. */
  newId?: string;
}>();

const emit = defineEmits<{
  open: [asset: MediaAssetDto];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
}>();

/** Decided on a card's first render and kept, so re-renders never replay the arrival. */
const arrivals = new Map<string, boolean>();

function isArriving({ id, createdAt }: MediaAssetDto): boolean {
  const known = arrivals.get(id);
  if (known !== undefined) return known;
  const arriving = claimArrival(id, createdAt);
  arrivals.set(id, arriving);
  return arriving;
}
</script>

<template>
  <ul
    class="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-2.5 tw-p-0 sm:max-lg:tw-grid-cols-4"
    data-testid="tool-outputs"
  >
    <li
      v-for="(asset, index) in assets"
      :key="asset.id"
      :data-asset-id="asset.id"
      data-testid="tool-output"
      class="tw-group/card tw-relative"
      :class="{ 'card-arrive': isArriving(asset) }"
    >
      <button
        type="button"
        :aria-label="`Open ${asset.title}`"
        :aria-current="asset.id === selectedId || undefined"
        :class="asset.type === 'video' ? 'tw-aspect-video' : 'tw-aspect-square'"
        class="tw-block tw-w-full tw-overflow-hidden tw-rounded-xl tw-border-0 tw-bg-surface-2 tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-[0.98] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-[current=true]:tw-ring-2 aria-[current=true]:tw-ring-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
        @click="emit('open', asset)"
      >
        <span
          class="card-image tw-block tw-h-full tw-w-full tw-transition-transform tw-duration-studio-slow tw-ease-studio-out-expo group-hover/card:tw-scale-[1.04] motion-reduce:tw-transition-none motion-reduce:group-hover/card:tw-scale-100"
        >
          <SafeImage
            :src="thumbUrl(asset.type === 'video' ? asset.posterUrl : asset.url)"
            :alt="asset.title"
            :loading="index < EAGER_COUNT ? 'eager' : 'lazy'"
            :draggable="false"
            :placeholder-label="asset.type === 'video' ? 'Video' : 'Image'"
          />
        </span>
      </button>
      <span
        v-if="asset.id === newId"
        class="tw-pointer-events-none tw-absolute tw-left-1.5 tw-top-1.5 tw-rounded-full tw-bg-accent tw-px-2 tw-py-0.5 tw-text-[0.65625rem] tw-font-bold tw-uppercase tw-tracking-[0.08em] tw-text-on-accent"
        >New</span
      >
      <span
        v-if="asset.type === 'video' && asset.durationSec"
        class="tw-pointer-events-none tw-absolute tw-bottom-1.5 tw-right-1.5 tw-rounded-chip tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-1.5 tw-py-0.5 tw-text-[0.6875rem] tw-font-semibold tw-tabular-nums tw-text-[rgb(var(--tw-on-scrim))]"
        >{{ formatTimeCode(asset.durationSec) }}</span
      >
      <button
        type="button"
        class="card-more tw-absolute tw-right-1.5 tw-top-1.5 tw-grid tw-size-[1.875rem] tw-place-items-center tw-rounded-[0.5625rem] tw-border-0 tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-p-0 tw-text-[rgb(var(--tw-on-scrim))] tw-opacity-0 tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo after:tw-absolute after:-tw-inset-1.5 after:tw-content-[''] focus-visible:tw-opacity-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 group-focus-within/card:tw-opacity-100 group-hover/card:tw-opacity-100 aria-expanded:tw-opacity-100 motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:active:tw-scale-100"
        :aria-label="`More actions for ${asset.title}`"
        aria-haspopup="menu"
        data-testid="tool-output-more"
        @click="emit('more', asset, $event.currentTarget as HTMLElement)"
      >
        <svg viewBox="0 0 24 24" class="tw-size-4" fill="currentColor" aria-hidden="true">
          <circle cx="5.5" cy="12" r="1.4" />
          <circle cx="12" cy="12" r="1.4" />
          <circle cx="18.5" cy="12" r="1.4" />
        </svg>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.card-image :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Touch has no hover, so the menu button rests on the card. */
@media (hover: none), (pointer: coarse) {
  .card-more {
    opacity: 1;
  }
}

/* The stage shows the result first; the card follows one beat later. */
.card-arrive {
  animation: card-arrive var(--tw-duration-slow) var(--tw-ease-out-expo) 60ms both;
}

@keyframes card-arrive {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@media (prefers-reduced-motion: reduce) {
  .card-arrive {
    animation: none;
  }
}
</style>
