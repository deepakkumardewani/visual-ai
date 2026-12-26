<script setup lang="ts">
/** The cast voice beside the model, so it can be read and changed without going back to the strip. */
import { getModelDefinition, TTS_VOICES, type SpeechModelKey } from '@visual-ai/shared';
import { computed } from 'vue';

import PillPopover from '@/components/Studio/PillPopover.vue';

import { voiceDisplayName, voiceTraitsFor } from '@/utils/voiceTraits';

const props = defineProps<{ modelKey: SpeechModelKey }>();
const voice = defineModel<string>({ required: true });

const catalog = computed(() => getModelDefinition(props.modelKey).media?.voices);
const options = computed(() => {
  const key = catalog.value;
  if (!key) return [];
  return TTS_VOICES[key].map(({ id }) => ({
    id,
    name: voiceDisplayName(id),
    traits: voiceTraitsFor(key, id),
  }));
});

function choose(voiceId: string, close: () => void) {
  voice.value = voiceId;
  close();
}
</script>

<template>
  <PillPopover v-if="catalog" name="Voice" :label="voiceDisplayName(voice)">
    <template #icon>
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
        <rect x="9" y="3.5" width="6" height="11" rx="3" />
        <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
      </svg>
    </template>
    <template #default="{ close }">
      <div class="tw-overflow-y-auto tw-overscroll-contain md:tw-max-h-72 md:tw-w-64">
        <button
          v-for="option in options"
          :key="option.id"
          type="button"
          :aria-pressed="option.id === voice"
          class="tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-py-1.5 tw-text-left tw-text-body-sm tw-font-medium tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.985] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
          data-testid="voice-pill-option"
          @click="choose(option.id, close)"
        >
          <span class="tw-min-w-0 tw-flex-1 tw-truncate">
            {{ option.name }}
            <span
              v-if="option.traits"
              class="tw-block tw-text-xs tw-font-normal tw-text-ink-muted"
              >{{ option.traits }}</span
            >
          </span>
          <svg
            v-if="option.id === voice"
            class="tw-size-4 tw-shrink-0 tw-text-accent-text"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </button>
      </div>
    </template>
  </PillPopover>
</template>
