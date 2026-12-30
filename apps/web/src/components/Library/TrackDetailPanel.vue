<script setup lang="ts">
/**
 * The shared track detail panel: an inline expansion under the row (music M22, song M25) with the
 * same seeded sleeve as the row and player, prompt, style tags, lyrics (songs) and the actions.
 * Trim and fade opens the waveform editor sheet; the overflow opens the row menu (owned by the list).
 */
import type { MediaAssetDto } from '@visual-ai/shared';
import { styleTagsOf, lyricSectionsOf, madeAgo } from './trackDetail';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

import { useReducedMotion } from '@/composables/useReducedMotion';

import { usePlayerStore } from '@/stores/player';

import { artworkDataUrl, coverSeedOf } from '@/utils/coverArt';
import { formatTimeCode } from '@/utils/timeCode';

import WaveformStrip from '@/components/Audio/WaveformStrip.vue';

import TrackEditorSheet from './TrackEditorSheet.vue';
import type { RowMenuAction } from './rowMenu';
import { coverKindOf, coverTrackOf, modelLabelOf, toPlayerTrack } from './trackRow';

const props = withDefaults(
  defineProps<{
    asset: MediaAssetDto;
    /** The list the row belongs to; Play hands it to the player as the queue. */
    queue?: readonly MediaAssetDto[];
  }>(),
  { queue: () => [] },
);

const emit = defineEmits<{
  close: [];
  action: [action: RowMenuAction, asset: MediaAssetDto];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
}>();

/** A second click later than this no longer counts as a double-click. */
const DOUBLE_CLICK_WINDOW_MS = 350;
const KIND_LABEL = { song: 'Song', music: 'Music', speech: 'Speech' } as const;

const player = usePlayerStore();
const prefersReducedMotion = useReducedMotion();
const heading = ref<HTMLElement | null>(null);
const editButton = ref<HTMLElement | null>(null);
const isEditorOpen = ref(false);

const kind = computed(() => coverKindOf(props.asset));
const isSong = computed(() => kind.value === 'song');
const coverSeed = computed(() => coverSeedOf(coverTrackOf(props.asset)));
/** Same data URL CoverArt renders, so the large sleeve is the row's and the player's (R98). */
const artwork = computed(() => artworkDataUrl(coverSeed.value, kind.value));
const meta = computed(() =>
  [
    KIND_LABEL[kind.value],
    modelLabelOf(props.asset),
    props.asset.durationSec ? formatTimeCode(props.asset.durationSec) : '',
    madeAgo(props.asset.createdAt),
  ]
    .filter(Boolean)
    .join(' · '),
);
const tags = computed(() => styleTagsOf(props.asset.prompt));
const lyricSections = computed(() => (isSong.value ? lyricSectionsOf(props.asset.lyrics) : []));
/** A song without saved lyrics drops the column rather than leaving half the panel blank. */
const hasLyricsColumn = computed(() => lyricSections.value.length > 0);
const isCurrent = computed(() => player.nowPlayingId === props.asset.id);
const isPlaying = computed(() => isCurrent.value && player.status === 'playing');
const progress = computed(() => (player.duration ? player.currentTime / player.duration : 0));
const editLabel = computed(() => (isSong.value ? 'Edit' : 'Trim and fade'));
const headingId = computed(() => `track-detail-${props.asset.id}`);

function togglePlay() {
  if (isPlaying.value) {
    player.pause();
    return;
  }
  const from = props.queue.filter((item) => item.type === 'audio').map(toPlayerTrack);
  void player.play(toPlayerTrack(props.asset), from.length > 0 ? from : undefined);
}

function onSeek(ratio: number) {
  player.seek(ratio * player.duration);
}

function onMore(event: MouseEvent) {
  emit('more', props.asset, event.currentTarget as HTMLElement);
}

async function closeEditor() {
  isEditorOpen.value = false;
  await nextTick();
  editButton.value?.focus();
}

/** The parent can open the editor from the row menu ("Open in editor"). */
function openEditor() {
  isEditorOpen.value = true;
}

defineExpose({ openEditor });

let revealTimer: ReturnType<typeof setTimeout> | undefined;

/** Leaves the page alone when the user has already moved on to another control. */
function revealHeading() {
  if (document.activeElement !== heading.value) return;
  heading.value?.scrollIntoView({
    behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
    block: 'nearest',
  });
}

/**
 * On a phone the heading sits below the sleeve, so focusing it would scroll the row away between
 * the clicks of a double-click on its title. A rename closes the panel, which cancels the scroll.
 */
onMounted(() => {
  heading.value?.focus({ preventScroll: true });
  revealTimer = setTimeout(revealHeading, DOUBLE_CLICK_WINDOW_MS);
});
onBeforeUnmount(() => clearTimeout(revealTimer));

const BUTTON_BASE =
  'tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-px-4 tw-text-[0.9375rem] tw-font-semibold tw-no-underline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:-tw-translate-y-px active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100';
const BUTTON_PRIMARY = `${BUTTON_BASE} tw-border-0 tw-bg-ink-primary tw-text-canvas`;
const BUTTON_QUIET = `${BUTTON_BASE} tw-border-0 tw-bg-canvas tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline hover:tw-ring-ink-muted`;
const ICON_BUTTON =
  'tw-grid tw-size-11 tw-flex-none tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100';
</script>

<template>
  <section
    :aria-labelledby="headingId"
    data-testid="track-detail"
    :data-asset-id="asset.id"
    class="tw-grid tw-gap-4 tw-rounded-card-lg tw-bg-surface-1 tw-p-4 tw-ring-1 tw-ring-inset tw-ring-accent/50 md:tw-gap-6 md:tw-p-5"
    :class="
      hasLyricsColumn
        ? 'md:tw-grid-cols-[11.25rem_minmax(0,1fr)_minmax(0,0.95fr)]'
        : 'md:tw-grid-cols-[12.5rem_minmax(0,1fr)]'
    "
  >
    <img
      :src="artwork"
      alt=""
      aria-hidden="true"
      data-testid="track-detail-cover"
      class="tw-aspect-square tw-w-full tw-rounded-card tw-shadow-md"
    />

    <div class="tw-flex tw-min-w-0 tw-flex-col tw-gap-3">
      <div class="tw-flex tw-items-start tw-gap-3">
        <div class="tw-min-w-0 tw-flex-1">
          <h3
            :id="headingId"
            ref="heading"
            tabindex="-1"
            class="tw-m-0 tw-scroll-my-40 tw-break-words tw-font-display tw-text-[1.75rem] tw-leading-tight tw-text-ink-primary focus:tw-outline-none"
          >
            {{ asset.title }}
          </h3>
          <p class="tw-m-0 tw-mt-1 tw-text-[0.8125rem] tw-text-ink-muted">
            {{ meta }}
          </p>
        </div>
        <!-- Below md the actions fill their row, so the overflow sits up here beside Close. -->
        <button
          type="button"
          data-testid="track-detail-more-compact"
          :aria-label="`More actions for ${asset.title}`"
          aria-haspopup="menu"
          class="md:tw-hidden"
          :class="ICON_BUTTON"
          @click="onMore"
        >
          <svg viewBox="0 0 24 24" class="tw-size-4" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="12" r="1.4" />
            <circle cx="12" cy="12" r="1.4" />
            <circle cx="18.5" cy="12" r="1.4" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Close details"
          data-testid="track-detail-close"
          :class="[ICON_BUTTON, { 'md:tw-hidden': hasLyricsColumn }]"
          @click="emit('close')"
        >
          <svg
            class="tw-size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <p
        v-if="!isSong && asset.prompt"
        class="tw-m-0 tw-rounded-r-card tw-border-0 tw-border-l-2 tw-border-solid tw-border-accent tw-bg-surface-2 tw-px-4 tw-py-2.5 tw-text-[0.9375rem] tw-leading-relaxed tw-text-ink"
      >
        {{ asset.prompt }}
      </p>

      <ul
        v-if="isSong && tags.length"
        class="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1.5 tw-p-0"
        aria-label="Style"
      >
        <li
          v-for="tag in tags"
          :key="tag"
          class="tw-rounded-full tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-medium tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline"
        >
          {{ tag }}
        </li>
      </ul>

      <p
        v-if="isSong && !hasLyricsColumn"
        data-testid="track-detail-no-lyrics"
        class="tw-m-0 tw-text-[0.8125rem] tw-text-ink-muted"
      >
        No lyrics were saved with this song.
      </p>

      <WaveformStrip
        :src="asset.url"
        :seed="coverSeed"
        :progress="progress"
        :loaded="isCurrent"
        @seek="onSeek"
      />

      <ul
        v-if="!isSong && tags.length"
        class="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1.5 tw-p-0"
        aria-label="Style"
      >
        <li
          v-for="tag in tags"
          :key="tag"
          class="tw-rounded-chip tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline"
        >
          {{ tag }}
        </li>
      </ul>

      <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <button
          type="button"
          data-testid="track-detail-play"
          :aria-label="`${isPlaying ? 'Pause' : 'Play'} ${asset.title}`"
          :class="BUTTON_PRIMARY"
          @click="togglePlay"
        >
          <svg class="tw-size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path v-if="isPlaying" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
            <path v-else d="M8 5.5v13l10.5-6.5z" />
          </svg>
          {{ isPlaying ? 'Pause' : 'Play' }}
        </button>
        <button
          ref="editButton"
          type="button"
          data-testid="track-detail-edit"
          :class="BUTTON_QUIET"
          @click="openEditor"
        >
          <svg
            class="tw-size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path
              d="M6.5 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm0 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 7.5 20 18M8.5 16.5 20 6"
            />
          </svg>
          {{ editLabel }}
        </button>
        <a :href="asset.url" download target="_blank" rel="noopener" :class="BUTTON_QUIET">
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
            <path d="M12 4.5v11M7.5 11 12 15.5 16.5 11M5 19.5h14" />
          </svg>
          Download
        </a>
        <button
          v-if="!isSong && asset.prompt"
          type="button"
          data-testid="track-detail-reuse"
          :class="BUTTON_QUIET"
          @click="emit('action', 'reuse', asset)"
        >
          <svg
            class="tw-size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4" />
          </svg>
          Reuse prompt
        </button>
        <button
          type="button"
          data-testid="track-detail-more"
          :aria-label="`More actions for ${asset.title}`"
          aria-haspopup="menu"
          class="tw-hidden md:tw-grid"
          :class="ICON_BUTTON"
          @click="onMore"
        >
          <svg viewBox="0 0 24 24" class="tw-size-4" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="12" r="1.4" />
            <circle cx="12" cy="12" r="1.4" />
            <circle cx="18.5" cy="12" r="1.4" />
          </svg>
        </button>
      </div>
    </div>

    <div
      v-if="hasLyricsColumn"
      class="tw-min-w-0 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-pt-4 md:tw-border-t-0 md:tw-pt-0"
    >
      <div class="tw-flex tw-items-center tw-justify-between tw-gap-2">
        <p
          class="tw-m-0 tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-tracking-[0.18em] tw-text-accent-text"
        >
          Lyrics
        </p>
        <!-- Songs on desktop close from the lyrics column's corner; below md the title row's button shows. -->
        <button
          type="button"
          aria-label="Close details"
          data-testid="track-detail-close-wide"
          class="tw-hidden md:tw-grid"
          :class="ICON_BUTTON"
          @click="emit('close')"
        >
          <svg
            class="tw-size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div
        class="tw-mt-2 tw-max-h-64 tw-overflow-y-auto tw-border-0 tw-border-l-2 tw-border-solid tw-border-accent/60 tw-pl-4 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        tabindex="0"
        aria-label="Lyrics"
      >
        <section
          v-for="(section, index) in lyricSections"
          :key="index"
          class="tw-mb-3 last:tw-mb-0"
        >
          <h4
            v-if="section.label"
            class="tw-m-0 tw-mb-1 tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-tracking-[0.14em] tw-text-accent-text"
          >
            {{ section.label }}
          </h4>
          <p
            v-for="(line, lineIndex) in section.lines"
            :key="lineIndex"
            class="tw-m-0 tw-text-[0.9375rem] tw-leading-relaxed tw-text-ink"
          >
            {{ line }}
          </p>
        </section>
      </div>
    </div>

    <TrackEditorSheet v-if="isEditorOpen" :asset="asset" @close="closeEditor" />
  </section>
</template>
