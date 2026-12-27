<script setup lang="ts">
/** The last few shots under the composer: one press brings a prompt back. */
import type { MediaAssetDto } from '@visual-ai/shared';

import { modelLabelOf } from '@/components/Library/trackRow';
import SafeImage from '@/components/primitives/SafeImage.vue';

import { thumbUrl } from '@/utils/cloudinaryUrl';

import { joinMeta } from './videoMeta';

defineProps<{ assets: readonly MediaAssetDto[] }>();

const emit = defineEmits<{ reuse: [asset: MediaAssetDto] }>();

function metaOf(asset: MediaAssetDto): string {
  const length = asset.durationSec ? `${Math.round(asset.durationSec)}s` : '';
  return joinMeta([modelLabelOf(asset), length, 'Reuse prompt']);
}
</script>

<template>
  <ul
    v-if="assets.length"
    class="tw-m-0 tw-grid tw-list-none tw-gap-1 tw-p-0"
    aria-label="Recent prompts"
    data-testid="recent-prompts"
  >
    <li v-for="asset in assets" :key="asset.id" class="tw-min-w-0">
      <button
        type="button"
        class="tw-relative tw-isolate tw-flex tw-w-full tw-items-center tw-gap-3 tw-rounded-xl tw-border-0 tw-bg-transparent tw-p-2 tw-text-left tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.985] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:before:tw-duration-fast motion-reduce:active:tw-scale-100 motion-reduce:active:tw-opacity-80"
        :title="asset.prompt"
        @click="emit('reuse', asset)"
      >
        <span
          class="tw-h-10 tw-w-16 tw-shrink-0 tw-overflow-hidden tw-rounded-[0.625rem] tw-bg-surface-2"
        >
          <SafeImage :src="thumbUrl(asset.posterUrl)" alt="" placeholder-label="Video" />
        </span>
        <span class="tw-min-w-0 tw-flex-1">
          <span class="tw-block tw-truncate tw-text-sm tw-font-medium tw-text-ink-primary">{{
            asset.prompt
          }}</span>
          <span class="tw-block tw-truncate tw-text-[0.78125rem] tw-text-ink-muted">{{
            metaOf(asset)
          }}</span>
        </span>
        <svg
          viewBox="0 0 24 24"
          class="tw-size-4 tw-shrink-0 tw-text-ink-muted"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
    </li>
  </ul>
</template>
