<script setup lang="ts">
/** A voice a model offers, to look at and hear. Casting happens in the composer, not here. */
import type { VoiceCatalogKey } from '@visual-ai/shared';
import { computed } from 'vue';

import { NO_PREVIEW_HINT, useVoicePreview } from '@/composables/useVoicePreview';

import { voiceTraitsFor } from '@/utils/voiceTraits';

import EqualiserBars from '@/components/Audio/EqualiserBars.vue';

const props = defineProps<{
  catalog: VoiceCatalogKey;
  voiceId: string;
  name: string;
  modelName: string;
}>();

const { key, sample, face, isPlaying, label, toggle } = useVoicePreview(props);
const traits = computed(() => voiceTraitsFor(props.catalog, props.voiceId));
</script>

<template>
  <div
    class="tw-flex tw-min-w-0 tw-items-center tw-gap-2.5 tw-rounded-xl tw-p-2 tw-ring-1 tw-ring-inset tw-ring-hairline"
    data-testid="voice-mini"
    :data-voice="voiceId"
  >
    <img
      :src="face"
      alt=""
      draggable="false"
      class="tw-block tw-size-8 tw-shrink-0 tw-rounded-full"
    />
    <div class="tw-min-w-0 tw-flex-1">
      <p
        class="tw-m-0 tw-truncate tw-text-body-sm tw-font-semibold tw-leading-snug tw-text-ink-primary"
        :title="name"
      >
        {{ name }}
      </p>
      <p v-if="traits" class="tw-m-0 tw-truncate tw-text-xs tw-text-ink-muted">{{ traits }}</p>
    </div>
    <button
      v-if="sample"
      type="button"
      :aria-label="label"
      class="tw-relative tw-grid tw-size-8 tw-shrink-0 tw-place-items-center tw-rounded-full tw-border-0 tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo after:tw-absolute after:-tw-inset-1.5 after:tw-content-[''] hover:tw-scale-[1.06] active:tw-scale-[0.92] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:tw-scale-100 motion-reduce:active:tw-scale-100"
      :class="
        isPlaying
          ? 'tw-bg-ink-primary tw-text-canvas'
          : 'tw-bg-transparent tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-border'
      "
      @click="toggle"
    >
      <EqualiserBars v-if="isPlaying" :url="sample" :seed="key" />
      <svg v-else viewBox="0 0 24 24" class="tw-size-3.5" aria-hidden="true">
        <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
      </svg>
    </button>
    <span v-else class="tw-sr-only">{{ NO_PREVIEW_HINT }}</span>
  </div>
</template>
