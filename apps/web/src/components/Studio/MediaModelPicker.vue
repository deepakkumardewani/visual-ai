<script lang="ts">
import type { DraftNoteTone } from '@/components/Studio/mediaModelOptions';

const FOCUS_RING =
  'focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent';

/** M17: press scales the row; the selected wash fades in on a pseudo-element (opacity only). */
const ROW_CLASS = `tw-relative tw-isolate tw-grid tw-w-full tw-grid-cols-[2rem_minmax(0,1fr)_auto] tw-items-center tw-gap-3 tw-rounded-[0.875rem] tw-border-0 tw-bg-transparent tw-p-3 tw-text-left tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-60 active:tw-scale-[0.985] aria-selected:tw-ring-2 aria-selected:tw-ring-inset aria-selected:tw-ring-accent/80 aria-selected:before:tw-opacity-100 aria-disabled:tw-opacity-50 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast ${FOCUS_RING}`;

/** Wash behind the selected row: canvas on the tinted desktop list, surface on the sheet. */
const ROW_WASH = { modal: 'before:tw-bg-canvas', sheet: 'before:tw-bg-surface-2' } as const;

const BUTTON_CLASS = `tw-inline-flex tw-h-11 tw-min-w-max tw-shrink-0 tw-items-center tw-justify-center tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-px-5 tw-text-body-sm tw-font-semibold tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo active:tw-scale-[0.97] motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:active:tw-scale-100 ${FOCUS_RING}`;
const QUIET_BUTTON_CLASS = `${BUTTON_CLASS} tw-bg-canvas tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-border hover:tw-opacity-80`;
const PRIMARY_BUTTON_CLASS = `${BUTTON_CLASS} tw-bg-ink-primary tw-text-canvas hover:tw-opacity-90 aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-40 aria-disabled:active:tw-scale-100`;

const CLOSE_CLASS = `tw-absolute tw-right-3 tw-top-3 tw-grid tw-size-11 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 ${FOCUS_RING}`;

const BADGE_FRAME_CLASS =
  'tw-inline-flex tw-rounded-full tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline [&_svg]:tw-text-accent';

type PickerSurface = keyof typeof ROW_WASH;

const NOTE_TONE_CLASS: Record<DraftNoteTone, string> = {
  carry: 'tw-text-ink',
  unused: 'tw-text-ink-muted',
  over: 'tw-text-accent',
  empty: 'tw-text-ink-muted',
};
/** Check for carried fields, a dash for unused ones, an alert for over-limit ones, a ring for unwritten ones. */
const NOTE_TONE_ICON: Record<DraftNoteTone, string> = {
  carry: 'M5 12.5l4.5 4.5L19 7.5',
  unused: 'M6 12h12',
  over: 'M12 7v6M12 17h.01',
  empty: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
};

/** A list this short leaves the pane half empty, so its rows also carry comparison facts (R86). */
const SHORT_LIST_MAX = 2;

const ROW_STEP: Record<string, (index: number, last: number) => number> = {
  ArrowDown: (index, last) => Math.min(last, index + 1),
  ArrowUp: (index) => Math.max(0, index - 1),
  Home: () => 0,
  End: (_index, last) => last,
};
</script>

<script setup lang="ts">
import { MODEL_IDS, MODEL_REGISTRY, type MediaModelKey } from '@visual-ai/shared';
import { createReusableTemplate, onKeyStroke, useMediaQuery } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';

import CreditCostBadge from '@/components/primitives/CreditCostBadge.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import BottomSheet from '@/components/Studio/BottomSheet.vue';
import MediaModelDetails from '@/components/Studio/MediaModelDetails.vue';
import {
  AUTO_LENGTH,
  draftLines,
  draftNotes,
  lengthFor,
  mediaGlyph,
  quoteModel,
  rowFacts,
  type CostInputFor,
  type LengthChoice,
  type MediaDraftSummary,
  type MediaModelChoice,
  type MediaModelUnavailable,
} from '@/components/Studio/mediaModelOptions';

import { useFocusTrap } from '@/composables/useFocusTrap';

import type { Model } from '@/types/model';

import { MEDIA_MODELS } from '@/utils/models';
import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

const props = withDefaults(
  defineProps<{
    /** Models this studio offers, in display order. */
    models: readonly MediaModelKey[];
    /** The model the composer uses now. */
    selected: MediaModelKey;
    /** Dialog name ("Choose a music model"). */
    label: string;
    /** List heading ("Music models"). */
    sectionLabel: string;
    draft?: MediaDraftSummary;
    /** Builds the input the studio prices Generate with, so both show the same credits. */
    costInput: CostInputFor;
    unavailable?: Partial<Record<MediaModelKey, MediaModelUnavailable>>;
    /** id on the dialog, for the opening pill's aria-controls. */
    dialogId?: string;
  }>(),
  { draft: () => ({}), unavailable: () => ({}), dialogId: undefined },
);

const emit = defineEmits<{ choose: [choice: MediaModelChoice] }>();

const open = defineModel<boolean>('open', { required: true });

interface CatalogEntry {
  key: MediaModelKey;
  model: Model;
}

const [DefineListPane, ListPane] = createReusableTemplate<{ surface: PickerSurface }>();
const [DefineDetailsPane, DetailsPane] = createReusableTemplate<{ surface: PickerSurface }>();
const [DefineFooter, Footer] = createReusableTemplate();

const isTouchWidth = useMediaQuery(TOUCH_WIDTH_QUERY);
const desktopPanelRef = ref<HTMLElement | null>(null);
const listRef = ref<HTMLElement | null>(null);
const query = ref('');
const highlighted = ref<MediaModelKey>(props.selected);
const length = ref<LengthChoice>(AUTO_LENGTH);
const desktopTrapActive = computed(() => open.value && !isTouchWidth.value);
let opener: HTMLElement | null = null;

const catalog = computed<CatalogEntry[]>(() =>
  props.models.flatMap((key) => {
    const model = MEDIA_MODELS.find((entry) => entry.id === MODEL_IDS[key]);
    return model ? [{ key, model }] : [];
  }),
);

const visibleEntries = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (!needle) return catalog.value;
  return catalog.value.filter(({ model }) =>
    [model.title, model.companyName, model.description].join(' ').toLowerCase().includes(needle),
  );
});

const highlightedEntry = computed(
  () => catalog.value.find((entry) => entry.key === highlighted.value) ?? catalog.value[0],
);
const highlightedUnavailable = computed(() =>
  highlightedEntry.value ? props.unavailable[highlightedEntry.value.key] : undefined,
);

const hasVoices = (key: MediaModelKey) => Boolean(MODEL_REGISTRY[key].media?.voices);

const showsRowFacts = computed(() => catalog.value.length <= SHORT_LIST_MAX);

function joinFields(fields: string[]): string {
  if (fields.length < 2) return fields.join('');
  return `${fields.slice(0, -1).join(', ')} and ${fields[fields.length - 1]}`;
}

const highlightedNotes = computed(() =>
  highlightedEntry.value ? draftNotes(highlightedEntry.value.key, props.draft) : [],
);

const highlightedLines = computed(() =>
  highlightedEntry.value ? draftLines(highlightedEntry.value.key, props.draft) : [],
);

const carryNote = computed(() => {
  const carried = highlightedNotes.value
    .filter((note) => note.tone === 'carry')
    .map((note) => note.field.toLowerCase());
  if (!carried.length) return '';
  const isSingular = carried.length === 1 && carried[0] !== 'lyrics';
  return `Your ${joinFields(carried)} ${isSingular ? 'carries' : 'carry'} over.`;
});

/** One quote per model, at the length it would be chosen with; its row and its details share it. */
const quotes = computed(
  () =>
    new Map(
      catalog.value.map(({ key }) => [
        key,
        quoteModel(key, lengthFor(key, length.value), props.costInput),
      ]),
    ),
);

function initialLength(): LengthChoice {
  const key = highlightedEntry.value?.key ?? props.selected;
  return lengthFor(key, props.draft.durationSec ?? AUTO_LENGTH);
}

function close() {
  open.value = false;
}

function useHighlighted() {
  const entry = highlightedEntry.value;
  if (!entry || highlightedUnavailable.value) return;
  emit('choose', { modelKey: entry.key, length: length.value });
  close();
}

function onRowKeydown(event: KeyboardEvent, index: number) {
  const step = ROW_STEP[event.key];
  if (!step) return;
  event.preventDefault();
  const entries = visibleEntries.value;
  const next = entries[step(index, entries.length - 1)];
  if (!next) return;
  highlighted.value = next.key;
  void nextTick(() =>
    listRef.value?.querySelector<HTMLElement>(`[data-model-key="${next.key}"]`)?.focus(),
  );
}

useFocusTrap(desktopPanelRef, desktopTrapActive);

onKeyStroke('Escape', (event) => {
  if (!desktopTrapActive.value) return;
  event.preventDefault();
  close();
});

// Length is per model: keep it only while the highlighted model offers it, so the control always
// shows a selection and Use model never emits a length the model rejects.
watch(
  () => highlightedEntry.value?.key,
  (key) => {
    if (key) length.value = lengthFor(key, length.value);
  },
);

watch(open, (isOpen) => {
  if (isOpen) {
    query.value = '';
    highlighted.value = props.selected;
    length.value = initialLength();
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return;
  }
  // The sheet restores focus itself; the desktop modal does it here.
  if (!isTouchWidth.value) opener?.focus();
  opener = null;
});
</script>

<template>
  <DefineListPane v-slot="{ surface }">
    <label class="tw-relative tw-block">
      <span class="tw-sr-only">Search models</span>
      <svg
        class="tw-pointer-events-none tw-absolute tw-left-3.5 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-ink-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="6.5" />
        <path d="M20 20l-4.2-4.2" />
      </svg>
      <input
        v-model="query"
        type="search"
        placeholder="Search models"
        class="tw-h-10 tw-w-full tw-rounded-full tw-border-0 tw-pl-10 tw-pr-4 tw-text-body-sm tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="surface === 'modal' ? 'tw-bg-canvas' : 'tw-bg-surface-1'"
      />
    </label>
    <p
      class="tw-m-0 tw-px-1 tw-pb-2 tw-pt-4 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
    >
      {{ sectionLabel }}
    </p>
    <div
      ref="listRef"
      role="listbox"
      :aria-label="sectionLabel"
      class="tw-grid tw-gap-1"
      data-testid="media-model-list"
    >
      <button
        v-for="(entry, index) in visibleEntries"
        :key="entry.key"
        type="button"
        role="option"
        :data-model-key="entry.key"
        :aria-selected="entry.key === highlightedEntry?.key"
        :aria-disabled="unavailable[entry.key] ? true : undefined"
        :title="unavailable[entry.key]?.reason"
        :tabindex="entry.key === highlightedEntry?.key ? 0 : -1"
        :class="[ROW_CLASS, ROW_WASH[surface]]"
        @click="highlighted = entry.key"
        @keydown="onRowKeydown($event, index)"
      >
        <ProviderIcon :provider="entry.model.provider" :glyph="mediaGlyph(entry.key)" />
        <span class="tw-flex tw-min-w-0 tw-flex-col">
          <span class="tw-truncate tw-text-body-sm tw-font-semibold">{{ entry.model.title }}</span>
          <span class="tw-line-clamp-2 tw-text-body-sm tw-leading-snug tw-text-ink-muted">
            {{ entry.model.description }}
          </span>
        </span>
        <span
          v-if="unavailable[entry.key]"
          class="tw-inline-flex tw-h-6 tw-items-center tw-gap-1 tw-whitespace-nowrap tw-rounded-full tw-px-2 tw-text-body-sm tw-font-semibold tw-text-ink-muted tw-ring-1 tw-ring-inset tw-ring-hairline"
        >
          <svg
            class="tw-size-3"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {{ unavailable[entry.key]?.badge }}
        </span>
        <span v-else-if="quotes.get(entry.key)?.credits != null" :class="BADGE_FRAME_CLASS">
          <CreditCostBadge :cost="quotes.get(entry.key)?.credits ?? 0" />
        </span>
        <span
          v-if="showsRowFacts && surface === 'modal'"
          class="tw-col-span-2 tw-col-start-2 tw-flex tw-flex-wrap tw-gap-x-1.5 tw-gap-y-1"
          data-testid="media-model-row-facts"
        >
          <span
            v-for="fact in rowFacts(entry.key, entry.model.bestAt)"
            :key="fact"
            class="tw-inline-flex tw-h-6 tw-items-center tw-whitespace-nowrap tw-rounded-full tw-px-2 tw-text-body-sm tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline"
          >
            {{ fact }}
          </span>
        </span>
      </button>
      <p
        v-if="!visibleEntries.length"
        class="tw-m-0 tw-px-3 tw-py-4 tw-text-body-sm tw-text-ink-muted"
      >
        No models match "{{ query }}".
      </p>
    </div>
    <section
      v-if="surface === 'modal'"
      class="tw-mt-auto tw-flex tw-flex-col tw-gap-2 tw-px-1 tw-pt-3"
      aria-label="Your draft"
      data-testid="media-model-draft"
    >
      <p class="tw-m-0 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted">
        Your draft
      </p>
      <ul
        v-if="highlightedLines.length"
        class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-1.5 tw-p-0"
      >
        <li
          v-for="note in highlightedLines"
          :key="note.field"
          class="tw-flex tw-items-start tw-gap-2 tw-text-body-sm tw-leading-snug"
          :class="NOTE_TONE_CLASS[note.tone]"
        >
          <svg
            class="tw-mt-0.5 tw-size-3.5 tw-shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path :d="NOTE_TONE_ICON[note.tone]" />
          </svg>
          {{ note.text }}
        </li>
      </ul>
      <p v-else class="tw-m-0 tw-text-body-sm tw-leading-snug tw-text-ink-muted">
        Nothing written yet. What you write carries over when you switch models.
      </p>
    </section>
  </DefineListPane>

  <DefineDetailsPane v-slot="{ surface }">
    <button type="button" :aria-label="`Close ${label}`" :class="CLOSE_CLASS" @click="close">
      <svg
        class="tw-size-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
    <MediaModelDetails
      v-if="highlightedEntry"
      v-model:length="length"
      :model="highlightedEntry.model"
      :model-key="highlightedEntry.key"
      :current="highlightedEntry.key === selected"
      :draft="draft"
      :quote="quotes.get(highlightedEntry.key)!"
      :unavailable="highlightedUnavailable"
      :show-draft-notes="surface !== 'modal'"
    />
  </DefineDetailsPane>

  <DefineFooter>
    <p v-if="carryNote" class="tw-m-0 tw-mr-auto tw-text-body-sm tw-text-ink-muted">
      {{ carryNote }}
    </p>
    <span v-else class="tw-mr-auto" />
    <button type="button" :class="QUIET_BUTTON_CLASS" @click="close">Cancel</button>
    <button
      type="button"
      :class="PRIMARY_BUTTON_CLASS"
      :aria-disabled="highlightedUnavailable ? true : undefined"
      :title="highlightedUnavailable?.reason"
      data-testid="media-model-use"
      @click="useHighlighted"
    >
      Use model
    </button>
  </DefineFooter>

  <BottomSheet
    v-if="isTouchWidth"
    v-model:open="open"
    :label="label"
    :panel-id="dialogId"
    motion="picker"
    body-class=""
  >
    <div class="tw-border-0 tw-border-b tw-border-solid tw-border-hairline tw-px-4 tw-pb-4">
      <ListPane surface="sheet" />
    </div>
    <div class="tw-relative tw-px-5 tw-pt-5">
      <DetailsPane surface="sheet" />
    </div>
    <div
      class="tw-sticky tw-bottom-0 tw-mt-4 tw-flex tw-items-center tw-gap-2.5 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-bg-canvas tw-px-5 tw-py-4"
    >
      <Footer />
    </div>
  </BottomSheet>

  <Teleport v-else to="body">
    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="open"
        class="tw-fixed tw-inset-0 tw-z-50 tw-bg-[rgb(var(--tw-scrim)/0.45)]"
        aria-hidden="true"
        data-testid="media-model-scrim"
        @click="close"
      />
    </Transition>
    <!-- M16: the sheet lifts 14px and scales from .985; reduced motion keeps the fade only. -->
    <Transition
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      enter-from-class="tw-translate-y-3.5 tw-scale-[0.985] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
      leave-to-class="tw-translate-y-3.5 tw-scale-[0.985] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
    >
      <div
        v-if="open"
        class="tw-pointer-events-none tw-fixed tw-inset-0 tw-z-50 tw-grid tw-place-items-center tw-p-6"
      >
        <div
          :id="dialogId"
          ref="desktopPanelRef"
          role="dialog"
          aria-modal="true"
          :aria-label="label"
          data-testid="media-model-picker"
          class="tw-pointer-events-auto tw-grid tw-max-h-[calc(100dvh-6rem)] tw-w-[min(57.5rem,100%)] tw-grid-cols-[21.25rem_minmax(0,1fr)] tw-grid-rows-[minmax(0,1fr)_auto] tw-overflow-hidden tw-rounded-[1.375rem] tw-border tw-border-solid tw-border-border tw-bg-canvas tw-font-body tw-text-ink-primary tw-shadow-elevated"
        >
          <div
            class="tw-flex tw-min-h-0 tw-flex-col tw-overflow-y-auto tw-border-0 tw-border-r tw-border-solid tw-border-hairline tw-bg-surface-1 tw-p-4"
          >
            <ListPane surface="modal" />
          </div>
          <!-- Voice and cue lists vary a lot in length: the model list sets the height and this
               pane scrolls, so stepping through models never resizes the dialog. -->
          <div
            class="tw-relative tw-overflow-y-auto tw-px-8 tw-pb-2 tw-pt-7"
            :class="
              highlightedEntry && hasVoices(highlightedEntry.key)
                ? 'tw-h-0 tw-min-h-full'
                : 'tw-min-h-0'
            "
          >
            <DetailsPane surface="modal" />
          </div>
          <div
            class="tw-col-span-2 tw-flex tw-items-center tw-gap-2.5 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-px-8 tw-py-4"
          >
            <Footer />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
