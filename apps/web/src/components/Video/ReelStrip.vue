<script setup lang="ts">
/**
 * Every take as a reel of posters under the stage. Picking one puts it on stage; the staged one is
 * ringed. Posters stay the real ones (R98) and nothing here plays.
 */
import type { MediaAssetDto } from '@visual-ai/shared';

import { claimArrival } from '@/components/Library/trackRow';
import SafeImage from '@/components/primitives/SafeImage.vue';

import { thumbUrl } from '@/utils/cloudinaryUrl';
import { formatTimeCode } from '@/utils/timeCode';

import { reelMetaOf } from './videoMeta';

/** The first rows load eagerly so the reel never pops in under the stage. */
const EAGER_COUNT = 8;

defineProps<{
  assets: readonly MediaAssetDto[];
  /** The take on stage. */
  selectedId?: string;
}>();

const emit = defineEmits<{
  select: [asset: MediaAssetDto];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
}>();

/** Arrival is decided on a card's first render and kept, so re-renders never replay it (M20). */
const arrivals = new Map<string, boolean>();

function isNew(asset: MediaAssetDto): boolean {
  const known = arrivals.get(asset.id);
  if (known !== undefined) return known;
  const arriving = claimArrival(asset.id, asset.createdAt);
  arrivals.set(asset.id, arriving);
  return arriving;
}
</script>

<template>
  <ul
    class="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-3 tw-p-0 md:tw-grid-cols-3 xl:tw-grid-cols-4"
    aria-label="Your videos"
    data-testid="reel-strip"
  >
    <li
      v-for="(asset, index) in assets"
      :key="asset.id"
      class="reel-card tw-group/reel tw-relative tw-min-w-0"
      :class="{ 'reel-card-arrive': isNew(asset) }"
      data-testid="reel-card"
      :data-asset-id="asset.id"
    >
      <button
        type="button"
        class="tw-relative tw-isolate tw-block tw-w-full tw-rounded-2xl tw-border-0 tw-bg-transparent tw-p-1.5 tw-text-left tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.98] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:before:tw-duration-fast motion-reduce:active:tw-scale-100 motion-reduce:active:tw-opacity-80"
        :aria-label="`Put ${asset.title} on stage`"
        :aria-pressed="asset.id === selectedId"
        :title="asset.title"
        @click="emit('select', asset)"
      >
        <!-- The ring fades between cards instead of jumping (opacity only). -->
        <span
          class="tw-pointer-events-none tw-absolute tw-inset-0 tw-rounded-[inherit] tw-ring-2 tw-ring-inset tw-ring-accent tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
          :class="asset.id === selectedId ? 'tw-opacity-100' : 'tw-opacity-0'"
          aria-hidden="true"
        />
        <span
          class="tw-relative tw-block tw-aspect-video tw-overflow-hidden tw-rounded-[0.625rem] tw-bg-surface-2"
        >
          <span
            class="tw-block tw-size-full tw-transition-transform tw-duration-studio-slow tw-ease-studio-out-expo group-hover/reel:tw-scale-[1.04] motion-reduce:tw-transition-none motion-reduce:group-hover/reel:tw-scale-100"
          >
            <SafeImage
              :src="thumbUrl(asset.posterUrl)"
              alt=""
              :loading="index < EAGER_COUNT ? 'eager' : 'lazy'"
              :draggable="false"
              placeholder-label="Video"
            />
          </span>
          <span
            v-if="asset.id === selectedId"
            class="tw-absolute tw-left-1.5 tw-top-1.5 tw-rounded-chip tw-bg-accent tw-px-2 tw-py-0.5 tw-text-[0.6875rem] tw-font-semibold tw-text-on-accent"
            data-testid="reel-on-stage"
            >On stage</span
          >
          <span
            v-if="asset.durationSec"
            class="tw-absolute tw-bottom-1.5 tw-right-1.5 tw-rounded-chip tw-bg-[rgb(var(--tw-scrim)/0.65)] tw-px-1.5 tw-py-0.5 tw-text-[0.71875rem] tw-font-semibold tw-tabular-nums tw-text-[rgb(var(--tw-on-scrim))]"
            >{{ formatTimeCode(asset.durationSec) }}</span
          >
        </span>
        <span class="tw-mt-2 tw-flex tw-items-center tw-gap-1.5 tw-px-1">
          <span
            v-if="isNew(asset)"
            class="tw-shrink-0 tw-rounded-chip tw-bg-accent/20 tw-px-1.5 tw-text-[0.6875rem] tw-font-semibold tw-text-accent-text"
            >New</span
          >
          <span class="tw-truncate tw-text-[0.8125rem] tw-font-semibold tw-text-ink-primary">{{
            asset.title
          }}</span>
        </span>
        <span class="tw-block tw-truncate tw-px-1 tw-pb-1 tw-text-[0.78125rem] tw-text-ink-muted">{{
          reelMetaOf(asset)
        }}</span>
      </button>
      <!-- Favorite, rename and delete need a stored asset. -->
      <button
        v-if="asset.saved"
        type="button"
        class="reel-more tw-absolute tw-right-3 tw-top-3 tw-grid tw-size-[1.875rem] tw-place-items-center tw-rounded-[0.5625rem] tw-border-0 tw-bg-[rgb(var(--tw-scrim)/0.6)] tw-p-0 tw-text-[rgb(var(--tw-on-scrim))] tw-opacity-0 tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-90 group-focus-within/reel:tw-opacity-100 group-hover/reel:tw-opacity-100 aria-expanded:tw-opacity-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:active:tw-scale-100"
        :aria-label="`More actions for ${asset.title}`"
        aria-haspopup="menu"
        data-testid="reel-more"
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
/* Touch has no hover, so the more button rests on the poster with a 44px target. */
@media (hover: none), (pointer: coarse) {
  .reel-more {
    opacity: 1;
  }

  .reel-more::before {
    content: '';
    position: absolute;
    inset: -0.4375rem;
  }
}

/* M20: a new take joins the reel once; reduced motion shows it at once. */
.reel-card-arrive {
  animation: reel-card-arrive var(--tw-duration-slow) var(--tw-ease-out-expo) both;
}

@keyframes reel-card-arrive {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@media (prefers-reduced-motion: reduce) {
  .reel-card-arrive {
    animation: none;
  }
}
</style>
