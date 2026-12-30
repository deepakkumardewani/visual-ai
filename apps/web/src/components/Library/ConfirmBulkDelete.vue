<script setup lang="ts">
/** "Delete N items?": names the exact count and what the selection is made of (M16). */
import type { MediaAssetDto } from '@visual-ai/shared';
import { computed, ref, watch } from 'vue';

import { thumbUrl } from '@/utils/cloudinaryUrl';

import AppModal from '@/components/AppModal.vue';
import CoverArt from '@/components/Audio/CoverArt.vue';
import SafeImage from '@/components/primitives/SafeImage.vue';

import { coverKindOf, coverTrackOf } from './trackRow';

const PREVIEW_COUNT = 4;

const props = defineProps<{
  open: boolean;
  assets: readonly MediaAssetDto[];
  isDeleting: boolean;
}>();
const emit = defineEmits<{ close: []; confirm: [event: Event] }>();

/** Kept while the dialog fades out: the selection is already empty by then. */
const shown = ref<readonly MediaAssetDto[]>([]);
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) shown.value = [...props.assets];
  },
  { immediate: true },
);

const NOUNS: Record<MediaAssetDto['type'], [one: string, many: string]> = {
  audio: ['track', 'tracks'],
  image: ['image', 'images'],
  video: ['video', 'videos'],
};
const joiner = new Intl.ListFormat('en', {
  type: 'conjunction',
  style: 'long',
});

const count = computed(() => shown.value.length);
const heading = computed(() =>
  count.value === 1 ? 'Delete 1 item?' : `Delete ${count.value} items?`,
);
const makeup = computed(() => {
  const parts = (Object.keys(NOUNS) as MediaAssetDto['type'][]).flatMap((type) => {
    const total = shown.value.filter((asset) => asset.type === type).length;
    return total ? [`${total} ${NOUNS[type][total === 1 ? 0 : 1]}`] : [];
  });
  return joiner.format(parts).replace(', and ', ' and ');
});

function previewUrl(asset: MediaAssetDto): string {
  return thumbUrl(asset.type === 'video' ? asset.posterUrl : asset.url);
}

const BUTTON_CLASS =
  'confirm-action tw-inline-flex tw-h-11 tw-items-center tw-font-body tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-px-4 tw-text-sm tw-font-semibold tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo enabled:hover:-tw-translate-y-px enabled:active:tw-scale-[0.97] disabled:tw-opacity-60 motion-reduce:tw-transition-none motion-reduce:enabled:hover:tw-translate-y-0 motion-reduce:enabled:active:tw-scale-100 motion-reduce:enabled:active:tw-opacity-80';
</script>

<template>
  <AppModal
    :open="open"
    alert
    max-width="27.5rem"
    :show-close="false"
    labelled-by="library-bulk-delete-title"
    described-by="library-bulk-delete-desc"
    trap-focus
    @close="emit('close')"
  >
    <div class="tw-mb-4 tw-flex" aria-hidden="true">
      <span
        v-for="(asset, index) in shown.slice(0, PREVIEW_COUNT)"
        :key="asset.id"
        class="tw-relative tw-grid tw-size-10 tw-place-items-center tw-overflow-hidden tw-rounded-chip tw-bg-surface-2 tw-ring-[0.1875rem] tw-ring-canvas"
        :class="index > 0 && '-tw-ml-3'"
      >
        <CoverArt
          v-if="asset.type === 'audio'"
          :track="coverTrackOf(asset)"
          :kind="coverKindOf(asset)"
          size="list"
        />
        <SafeImage v-else :src="previewUrl(asset)" alt="" placeholder-label="" />
      </span>
    </div>
    <h2
      id="library-bulk-delete-title"
      class="tw-m-0 tw-font-display tw-text-[1.4375rem] tw-font-normal tw-leading-tight tw-text-ink-primary"
    >
      {{ heading }}
    </h2>
    <p
      id="library-bulk-delete-desc"
      class="tw-m-0 tw-mt-1.5 tw-font-body tw-text-[0.90625rem] tw-leading-relaxed tw-text-ink-muted"
    >
      {{ makeup }} will be removed from your library for good. Downloads you already saved stay on
      your device.
    </p>
    <template #actions>
      <button
        type="button"
        class="tw-bg-transparent tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline enabled:hover:tw-ring-ink-muted"
        :class="BUTTON_CLASS"
        :disabled="isDeleting"
        data-testid="library-bulk-delete-keep"
        @click="emit('close')"
      >
        {{ count === 1 ? 'Keep it' : 'Keep them' }}
      </button>
      <button
        type="button"
        class="tw-bg-accent tw-text-on-accent"
        :class="BUTTON_CLASS"
        :disabled="isDeleting"
        data-testid="library-bulk-delete-confirm"
        @click="emit('confirm', $event)"
      >
        <svg
          class="tw-size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7" />
        </svg>
        {{ isDeleting ? 'Deleting…' : `Delete ${count}` }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
.confirm-action:focus-visible {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 2px;
}
</style>
