<script setup lang="ts">
/** Who writes the words. Instrumental is a way out to the Music studio, not a song setting. */
import { computed } from 'vue';

import { PENCIL_ICON } from '@/components/Song/lyricsIcons';
import { LYRICS_MODE_OPTIONS, type LyricsMode } from '@/components/Song/lyricsMode';
import PillPopover from '@/components/Studio/PillPopover.vue';

const MUSIC_STUDIO_PATH = '/audio/music';
const OPTION_CLASS =
  "tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-py-2 tw-text-left tw-text-body-sm tw-font-medium tw-text-ink-primary tw-no-underline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.985] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100";
const HINT_CLASS = 'tw-block tw-text-xs tw-font-normal tw-text-ink-muted';

const mode = defineModel<LyricsMode>({ required: true });

const label = computed(
  () => LYRICS_MODE_OPTIONS.find((option) => option.mode === mode.value)?.label ?? '',
);

function choose(next: LyricsMode, close: () => void) {
  mode.value = next;
  close();
}
</script>

<template>
  <PillPopover name="Lyrics mode" :label="label" placement="bottom-start">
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
        <path :d="PENCIL_ICON" />
      </svg>
    </template>
    <template #default="{ close }">
      <div class="md:tw-w-80">
        <button
          v-for="option in LYRICS_MODE_OPTIONS"
          :key="option.mode"
          type="button"
          :aria-pressed="option.mode === mode"
          class="focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
          :class="OPTION_CLASS"
          :data-testid="`lyrics-mode-${option.mode}`"
          @click="choose(option.mode, close)"
        >
          <span class="tw-flex-1">
            {{ option.label }}
            <span :class="HINT_CLASS">{{ option.description }}</span>
          </span>
          <svg
            v-if="option.mode === mode"
            class="tw-size-4 tw-shrink-0 tw-text-accent"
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
        <RouterLink
          :to="MUSIC_STUDIO_PATH"
          class="focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
          :class="OPTION_CLASS"
          data-testid="lyrics-mode-instrumental"
        >
          <span class="tw-flex-1">
            Instrumental
            <span :class="HINT_CLASS">No vocals. Opens the Music studio</span>
          </span>
          <svg
            class="tw-size-4 tw-shrink-0 tw-text-ink-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M7 17L17 7M9 7h8v8" />
          </svg>
        </RouterLink>
      </div>
    </template>
  </PillPopover>
</template>
