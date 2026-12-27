<script setup lang="ts">
/**
 * One finished video on the stage. It rests on its real poster and never autoplays; pressing play
 * cross-fades the poster into the video, which then shows its native controls.
 */
import { computed, nextTick, ref, watch } from 'vue';

import type { MediaAssetDto } from '@visual-ai/shared';

import SafeImage from '@/components/primitives/SafeImage.vue';

import { usePlayerStore } from '@/stores/player';

import { createLogger } from '@/utils/logger';
import { formatTimeCode } from '@/utils/timeCode';

type PlaybackPhase = 'poster' | 'starting' | 'started' | 'failed';

const log = createLogger('video-result');

const props = defineProps<{
  asset: MediaAssetDto;
  /** A job covers the stage: the video stops and cannot be started from under it. */
  covered?: boolean;
}>();

const player = usePlayerStore();
const videoEl = ref<HTMLVideoElement | null>(null);
const phase = ref<PlaybackPhase>('poster');
const isPosterUp = computed(() => phase.value !== 'started');

async function start() {
  const video = videoEl.value;
  if (!video || phase.value === 'starting') return;
  phase.value = 'starting';
  try {
    await video.play();
  } catch (error) {
    // Pausing before the first frame also rejects; only a real load error is a failure.
    phase.value = video.error ? 'failed' : 'poster';
    log.warn('video could not start', { error, assetId: props.asset.id });
  }
}

/** The play button leaves with the poster, so focus moves on to the native controls. */
async function onPlaying() {
  if (phase.value === 'started') return;
  phase.value = 'started';
  await nextTick();
  videoEl.value?.focus({ preventScroll: true });
}

// The reverse direction: audio starting stops the video, so the two never overlap.
watch(
  () => player.status,
  (status) => {
    if (status === 'playing') videoEl.value?.pause();
  },
);
watch(
  () => props.covered,
  (covered) => {
    if (covered) videoEl.value?.pause();
  },
);
</script>

<template>
  <div class="tw-relative tw-size-full" data-testid="video-result" :inert="covered">
    <video
      ref="videoEl"
      :src="asset.url"
      :poster="asset.posterUrl"
      :aria-label="asset.title"
      :controls="phase === 'started'"
      preload="metadata"
      playsinline
      class="tw-block tw-size-full tw-object-contain tw-accent-accent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent"
      @play="player.pause()"
      @playing="onPlaying"
      @error="phase = 'failed'"
    />
    <Transition
      leave-active-class="tw-pointer-events-none tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-to-class="tw-opacity-0"
    >
      <div v-if="isPosterUp" class="tw-absolute tw-inset-0">
        <!-- Without a poster the video's own first frame shows through. -->
        <SafeImage
          v-if="asset.posterUrl"
          :src="asset.posterUrl"
          :alt="asset.prompt || asset.title"
          fit="contain"
          loading="eager"
          placeholder-label="Video"
        />
        <div
          class="tw-absolute tw-inset-x-0 tw-bottom-0 tw-flex tw-items-center tw-gap-3 tw-bg-gradient-to-t tw-from-[rgb(var(--tw-scrim)/0.7)] tw-to-transparent tw-px-4 tw-pb-3.5 tw-pt-14 tw-text-[0.8125rem] tw-text-[rgb(var(--tw-on-scrim))]"
        >
          <p v-if="phase === 'failed'" role="alert" class="tw-m-0">
            This video could not be loaded. Refresh the page or download it.
          </p>
          <template v-else>
            <button
              type="button"
              data-testid="video-play"
              class="tw-relative tw-isolate tw-grid tw-size-11 tw-shrink-0 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-[rgb(var(--tw-on-scrim))] tw-p-0 tw-text-[rgb(var(--tw-scrim))] tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-scale-105 active:tw-scale-[0.94] aria-busy:tw-cursor-progress aria-busy:tw-opacity-60 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:hover:tw-scale-100 motion-reduce:hover:tw-opacity-90 motion-reduce:active:tw-scale-100"
              :aria-label="`Play ${asset.title}`"
              :aria-busy="phase === 'starting' || undefined"
              @click="start"
            >
              <svg viewBox="0 0 24 24" class="tw-size-5" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13l10.5-6.5z" />
              </svg>
            </button>
            <span v-if="asset.durationSec" class="tw-tabular-nums">
              <span class="tw-sr-only">Length </span>{{ formatTimeCode(asset.durationSec) }}
            </span>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>
