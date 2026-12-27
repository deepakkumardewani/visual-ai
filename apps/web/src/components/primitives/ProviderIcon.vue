<script setup lang="ts">
import { computed, ref } from 'vue';

import { getProviderLettermark, getProviderLogo, isKnownProvider } from '@/utils/providerLogos';

const props = defineProps<{
  provider: string;
  size?: 'sm' | 'md';
  /** Drawn instead of the provider's initial when there is no brand mark. */
  glyph?: 'voice' | 'video';
}>();

/** A waveform for speech, a frame with a play mark for video: neutral, never an imitation logo. */
const GLYPH_PATH = {
  voice: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3',
  video:
    'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 9.5v5l4.5-2.5z',
} as const;

const imageFailed = ref(false);

const logoSrc = computed(() =>
  isKnownProvider(props.provider) ? getProviderLogo(props.provider) : undefined,
);
const hasLogo = computed(() => Boolean(logoSrc.value) && !imageFailed.value);
const lettermark = computed(() => getProviderLettermark(props.provider));

const sizeClass = computed(() =>
  props.size === 'sm' ? 'tw-h-6 tw-w-6 tw-text-[10px]' : 'tw-h-8 tw-w-8 tw-text-xs',
);

const onImageError = () => {
  imageFailed.value = true;
};
</script>

<template>
  <span
    class="tw-inline-flex tw-shrink-0 tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-chip"
    :class="sizeClass"
    role="img"
    :aria-label="`${provider} provider icon`"
  >
    <img
      v-if="hasLogo"
      :src="logoSrc"
      :alt="`${provider} logo`"
      class="tw-h-full tw-w-full tw-object-cover"
      @error="onImageError"
    />
    <span
      v-else-if="glyph"
      class="tw-grid tw-h-full tw-w-full tw-place-items-center tw-rounded-chip tw-bg-ink-primary tw-text-canvas"
      data-testid="provider-glyph"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-[62%]"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path :d="GLYPH_PATH[glyph]" />
      </svg>
    </span>
    <span
      v-else
      class="tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center tw-rounded-chip tw-bg-gradient-to-br tw-from-accent tw-to-gold tw-font-bold tw-text-canvas"
    >
      {{ lettermark }}
    </span>
  </span>
</template>
