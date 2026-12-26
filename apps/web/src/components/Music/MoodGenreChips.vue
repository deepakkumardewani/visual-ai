<script setup lang="ts">
/** Mood, genre and length palette under the music prompt (R27). Auto means "let the model choose". */
import type { MusicStudioModelKey } from '@visual-ai/shared';
import { computed, ref, useId } from 'vue';

import {
  GENRES,
  INLINE_GENRE_COUNT,
  MAX_PICKS_PER_GROUP,
  MOODS,
  PICK_LIMIT_REASON,
  togglePick,
} from '@/components/Music/musicPicks';
import PickChip from '@/components/Music/PickChip.vue';
import { AUTO_LENGTH, lengthOptions } from '@/components/Studio/mediaModelOptions';
import PillPopover from '@/components/Studio/PillPopover.vue';

const props = defineProps<{ modelKey: MusicStudioModelKey }>();

const moods = defineModel<string[]>('moods', { required: true });
const genres = defineModel<string[]>('genres', { required: true });
/** Requested seconds; null is Auto. */
const durationSec = defineModel<number | null>('durationSec', { required: true });

const ROW_CLASS =
  'tw-grid tw-gap-x-3 tw-gap-y-2 sm:tw-grid-cols-[3.875rem_minmax(0,1fr)] sm:tw-items-start';
const ROW_LABEL_CLASS =
  'tw-text-xs tw-font-medium tw-uppercase tw-tracking-widest tw-text-ink-muted sm:tw-leading-[1.875rem]';
/** On phones each group is one swipeable row; the padding keeps focus rings and 44px hit areas unclipped. */
const CHIPS_CLASS =
  'no-scrollbar tw-flex tw-items-center tw-gap-1.5 max-sm:-tw-mx-1 max-sm:-tw-my-2 max-sm:tw-overflow-x-auto max-sm:tw-px-1 max-sm:tw-py-2 max-sm:[&>*]:tw-shrink-0 max-sm:[&>*]:after:!-tw-inset-y-2 sm:tw-flex-wrap';

/** The list gives up height first, so the search field and Clear stay visible; 3.125rem is the panel's own chrome. */
const GENRE_PANEL_CLASS =
  'tw-flex tw-flex-col tw-gap-3 md:tw-max-h-[calc(var(--popover-available-h,100vh)-3.125rem)] md:tw-w-96 [&>*]:tw-shrink-0';

const id = useId();
const genreOpen = ref(false);
const query = ref('');

/** Genres picked in the popover join the inline row, so every active pick stays visible. */
const inlineGenres = computed(() =>
  GENRES.filter((genre, index) => index < INLINE_GENRE_COUNT || genres.value.includes(genre.name)),
);
const moreLabel = computed(() => `${GENRES.length - inlineGenres.value.length} more`);
const matches = computed(() => {
  const needle = query.value.trim().toLowerCase();
  return needle ? GENRES.filter(({ name }) => name.toLowerCase().includes(needle)) : GENRES;
});
const lengths = computed(() => lengthOptions(props.modelKey));

function blockedReason(selected: string[], name: string): string | undefined {
  const isFull = selected.length >= MAX_PICKS_PER_GROUP;
  return isFull && !selected.includes(name) ? PICK_LIMIT_REASON : undefined;
}

function isLengthOn(value: number | typeof AUTO_LENGTH): boolean {
  return value === AUTO_LENGTH ? durationSec.value === null : durationSec.value === value;
}

function clearGenres(close: () => void) {
  genres.value = [];
  close();
}
</script>

<template>
  <div class="tw-flex tw-flex-col tw-gap-3">
    <div :class="ROW_CLASS" role="group" :aria-labelledby="`${id}-mood`" data-testid="mood-chips">
      <span :id="`${id}-mood`" :class="ROW_LABEL_CLASS">Mood</span>
      <div :class="CHIPS_CLASS">
        <PickChip label="Auto mood" :selected="!moods.length" @toggle="moods = []" />
        <PickChip
          v-for="mood in MOODS"
          :key="mood.name"
          :label="mood.name"
          :tint="mood.tint"
          :selected="moods.includes(mood.name)"
          :blocked-reason="blockedReason(moods, mood.name)"
          @toggle="moods = togglePick(moods, mood.name)"
        />
      </div>
    </div>

    <div :class="ROW_CLASS" role="group" :aria-labelledby="`${id}-genre`" data-testid="genre-chips">
      <span :id="`${id}-genre`" :class="ROW_LABEL_CLASS">Genre</span>
      <div :class="CHIPS_CLASS">
        <PickChip label="Auto genre" :selected="!genres.length" @toggle="genres = []" />
        <PickChip
          v-for="genre in inlineGenres"
          :key="genre.name"
          :label="genre.name"
          :tint="genre.tint"
          :selected="genres.includes(genre.name)"
          :blocked-reason="blockedReason(genres, genre.name)"
          @toggle="genres = togglePick(genres, genre.name)"
        />
        <PillPopover
          v-model:open="genreOpen"
          name="Genre"
          :label="moreLabel"
          placement="bottom-start"
        >
          <template #default="{ close }">
            <div :class="GENRE_PANEL_CLASS" data-testid="genre-popover">
              <input
                v-model="query"
                type="search"
                :aria-label="`Search ${GENRES.length} genres`"
                :placeholder="`Search ${GENRES.length} genres`"
                class="tw-h-11 tw-w-full tw-rounded-full tw-border tw-border-solid tw-border-hairline tw-bg-surface-1 tw-px-4 tw-text-body-sm tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent md:tw-h-9"
                data-testid="genre-search"
              />
              <p class="tw-m-0 tw-px-1 tw-text-xs tw-text-ink-muted">
                Pick up to {{ MAX_PICKS_PER_GROUP }}
              </p>
              <div
                v-if="matches.length"
                class="tw-flex tw-max-h-64 tw-min-h-0 !tw-shrink tw-flex-wrap tw-content-start tw-gap-1.5 tw-overflow-y-auto tw-p-1"
              >
                <PickChip
                  v-for="genre in matches"
                  :key="genre.name"
                  :label="genre.name"
                  :tint="genre.tint"
                  :selected="genres.includes(genre.name)"
                  :blocked-reason="blockedReason(genres, genre.name)"
                  @toggle="genres = togglePick(genres, genre.name)"
                />
              </div>
              <p v-else class="tw-m-0 tw-px-1 tw-py-3 tw-text-body-sm tw-text-ink-muted">
                No genre matches "{{ query.trim() }}". You can still write it in the prompt.
              </p>
              <button
                type="button"
                class="tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-left tw-text-body-sm tw-text-ink-primary before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent"
                data-testid="genre-clear"
                @click="clearGenres(close)"
              >
                Clear genre, let the model choose
                <span class="tw-ml-auto tw-text-ink-muted">Auto genre</span>
              </button>
            </div>
          </template>
        </PillPopover>
      </div>
    </div>

    <div
      v-if="lengths.length"
      :class="ROW_CLASS"
      role="group"
      :aria-labelledby="`${id}-length`"
      data-testid="length-chips"
    >
      <span :id="`${id}-length`" :class="ROW_LABEL_CLASS">Length</span>
      <div :class="CHIPS_CLASS">
        <PickChip
          v-for="option in lengths"
          :key="option.value"
          :label="option.value === AUTO_LENGTH ? 'Auto duration' : option.label"
          :selected="isLengthOn(option.value)"
          @toggle="durationSec = option.value === AUTO_LENGTH ? null : option.value"
        />
      </div>
    </div>
  </div>
</template>
