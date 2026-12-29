<script setup lang="ts">
/** An earlier output on the stage. Its original is not kept, so there is nothing to compare. */
import type { MediaAssetDto } from '@visual-ai/shared';

defineProps<{ asset: MediaAssetDto; closeLabel: string }>();
defineEmits<{ close: [] }>();
</script>

<template>
  <div class="tw-relative tw-h-full tw-w-full" data-testid="tool-output-view">
    <img
      :src="asset.url"
      :alt="asset.title"
      class="tw-block tw-h-full tw-w-full tw-object-contain"
    />
    <button
      type="button"
      data-testid="tool-output-close"
      class="tw-absolute tw-right-3 tw-top-3 tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-4 tw-text-[0.8125rem] tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))] tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-[rgb(var(--tw-scrim)/0.75)] active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
      @click="$emit('close')"
    >
      {{ closeLabel }}
    </button>
  </div>
</template>
