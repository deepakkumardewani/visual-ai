<script setup lang="ts">
/** AI help with the words: draft from an idea, rewrite the current part, or condense to fit. */
import { SCISSORS_ICON } from '@/components/Song/lyricsIcons';
import { computed, ref, useId, watch } from 'vue';

import { SONG_LYRICS_LIMITS } from '@visual-ai/shared';

import Popover from '@/components/primitives/Popover.vue';

import { useLyricsAssist } from '@/composables/useLyricsAssist';

const THEME_MAX_CHARS = 300;
const WITHIN_LIMIT_REASON = `Condense is only needed over ${SONG_LYRICS_LIMITS.max} characters.`;

const TEXT_BUTTON_CLASS =
  "tw-relative tw-isolate tw-inline-flex tw-min-h-9 max-md:tw-min-h-11 tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-px-3 tw-text-body-sm tw-font-medium tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-full before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:tw-inset-x-0 after:tw-inset-y-0 after:tw-content-[''] max-md:after:-tw-inset-y-1 hover:before:tw-opacity-100 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent disabled:tw-cursor-not-allowed disabled:tw-opacity-60 aria-disabled:tw-cursor-not-allowed aria-disabled:tw-text-ink-muted aria-disabled:before:tw-opacity-0 aria-disabled:active:tw-scale-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100";
const PILL_RING_CLASS = 'tw-ring-1 tw-ring-inset tw-ring-hairline';
const SOLID_BUTTON_CLASS =
  'tw-min-h-11 tw-rounded-full tw-border-0 tw-bg-ink-primary tw-px-4 tw-text-body-sm tw-font-semibold tw-text-canvas tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-opacity-90 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent disabled:tw-cursor-not-allowed disabled:tw-opacity-50 motion-reduce:tw-transition-opacity motion-reduce:active:tw-scale-100';
const ITEM_CLASS =
  "tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-left tw-text-body-sm tw-font-medium tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.985] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100";
const FIELD_CLASS =
  'tw-min-h-11 tw-w-full tw-rounded-xl tw-border tw-border-solid tw-border-hairline tw-bg-surface-1 tw-px-3 tw-py-2.5 tw-text-body-sm tw-text-ink-primary placeholder:tw-text-ink-muted';
const PANEL_CLASS =
  'tw-w-72 tw-rounded-2xl tw-border tw-border-border tw-bg-canvas tw-p-2 tw-text-ink-primary tw-shadow-elevated';
const RISE_ENTER_CLASS =
  'tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast';
const RISE_FROM_CLASS = 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0';

const props = defineProps<{
  /** Caret offset in the lyrics, read when the user asks to rewrite a section. */
  getCaret: () => number;
  /** Auto lyrics: the idea field is the main surface instead of a menu item. */
  brief?: boolean;
}>();
const emit = defineEmits<{ accepted: [] }>();
defineSlots<{ default?: () => unknown }>();

const lyrics = defineModel<string>({ required: true });

const assist = useLyricsAssist({ lyrics, getCaret: () => props.getCaret() });

const id = useId();
const isOpen = ref(false);
const themeFormOpen = ref(false);
const theme = ref('');

const overLimit = computed(() => lyrics.value.length > SONG_LYRICS_LIMITS.max);
const showSuggestion = computed(() => assist.phase.value === 'suggested');
const showUndo = computed(() => assist.phase.value === 'applied');
/** Touch has no tooltip, so using the unavailable button spells out why. */
const showLimitReason = ref(false);
watch(lyrics, () => (showLimitReason.value = false));

function closeMenu() {
  isOpen.value = false;
  themeFormOpen.value = false;
}

function onWriteFromTheme() {
  const text = theme.value;
  closeMenu();
  void assist.writeFromTheme(text);
}

function onRewriteSection() {
  closeMenu();
  void assist.rewriteSection();
}

function onCondense() {
  if (!overLimit.value) {
    showLimitReason.value = true;
    return;
  }
  void assist.fitToLimit();
}

function onAccept() {
  assist.accept();
  if (assist.phase.value === 'applied') emit('accepted');
}
</script>

<template>
  <div data-testid="lyrics-ai-menu">
    <form
      v-if="brief"
      class="tw-flex tw-flex-col tw-gap-3 tw-px-[1.125rem] tw-pb-3 tw-pt-1"
      data-testid="lyrics-ai-brief"
      @submit.prevent="onWriteFromTheme"
    >
      <label :for="`${id}-brief`" class="tw-text-body-sm tw-font-semibold tw-text-ink-primary">
        What is the song about?
      </label>
      <textarea
        :id="`${id}-brief`"
        v-model="theme"
        rows="3"
        :maxlength="THEME_MAX_CHARS"
        placeholder="Two friends driving home at dawn, not ready for the trip to end"
        class="tw-resize-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="FIELD_CLASS"
        data-testid="lyrics-ai-brief-theme"
      />
      <button
        type="submit"
        class="tw-self-start"
        :class="SOLID_BUTTON_CLASS"
        :disabled="!theme.trim() || assist.isLoading.value"
      >
        {{ assist.isLoading.value ? 'Writing…' : 'Draft lyrics' }}
      </button>
    </form>

    <div aria-live="polite">
      <Transition :enter-active-class="RISE_ENTER_CLASS" :enter-from-class="RISE_FROM_CLASS">
        <section
          v-if="showSuggestion"
          class="tw-mx-3 tw-mb-2 tw-flex tw-flex-col tw-gap-3 tw-rounded-2xl tw-bg-surface-1 tw-p-4 tw-ring-1 tw-ring-inset tw-ring-hairline"
          aria-label="Suggested lyrics"
          data-testid="lyrics-ai-suggestion"
        >
          <p
            class="tw-m-0 tw-max-h-48 tw-overflow-y-auto tw-whitespace-pre-wrap tw-text-base tw-leading-relaxed tw-text-ink-primary"
          >
            {{ assist.suggestion.value }}
          </p>
          <div class="tw-flex tw-gap-2">
            <button
              type="button"
              :class="SOLID_BUTTON_CLASS"
              data-testid="lyrics-ai-accept"
              @click="onAccept"
            >
              Accept
            </button>
            <button
              type="button"
              class="tw-min-h-11"
              :class="TEXT_BUTTON_CLASS"
              data-testid="lyrics-ai-discard"
              @click="assist.discard()"
            >
              Discard
            </button>
          </div>
        </section>
        <div
          v-else-if="showUndo"
          class="tw-flex tw-items-center tw-gap-1 tw-px-[1.125rem] tw-text-body-sm tw-text-ink-muted"
        >
          Lyrics replaced.
          <button
            type="button"
            class="tw-min-h-11 tw-underline tw-underline-offset-4"
            :class="TEXT_BUTTON_CLASS"
            data-testid="lyrics-ai-undo"
            @click="assist.undo()"
          >
            Undo
          </button>
        </div>
        <p
          v-else-if="showLimitReason"
          class="tw-m-0 tw-px-[1.125rem] tw-pb-2 tw-text-body-sm tw-text-ink-muted"
          data-testid="lyrics-ai-limit-reason"
        >
          {{ WITHIN_LIMIT_REASON }}
        </p>
      </Transition>
    </div>

    <div
      class="tw-flex tw-items-center tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-px-3 tw-py-2.5"
    >
      <Popover
        v-if="!brief"
        v-model:open="isOpen"
        unstyled-trigger
        animated
        placement="bottom-start"
        :panel-class="PANEL_CLASS"
      >
        <template #trigger="{ triggerProps }">
          <button
            v-bind="triggerProps as Record<string, unknown>"
            :class="[TEXT_BUTTON_CLASS, PILL_RING_CLASS]"
            :disabled="assist.isLoading.value"
            data-testid="lyrics-ai-trigger"
          >
            <svg
              class="tw-size-4 tw-text-accent"
              :class="{
                'tw-animate-pulse motion-reduce:tw-animate-none': assist.isLoading.value,
              }"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path
                d="M12 3l1.9 5.6a2.4 2.4 0 0 0 1.5 1.5L21 12l-5.6 1.9a2.4 2.4 0 0 0-1.5 1.5L12 21l-1.9-5.6a2.4 2.4 0 0 0-1.5-1.5L3 12l5.6-1.9a2.4 2.4 0 0 0 1.5-1.5z"
              />
            </svg>
            {{ assist.isLoading.value ? 'Writing…' : 'Write with AI' }}
          </button>
        </template>

        <div class="tw-flex tw-flex-col tw-gap-1" data-testid="lyrics-ai-panel">
          <button
            v-if="!themeFormOpen"
            type="button"
            :class="ITEM_CLASS"
            data-testid="lyrics-ai-write"
            @click="themeFormOpen = true"
          >
            Write from a theme
          </button>
          <form
            v-else
            class="tw-flex tw-flex-col tw-gap-2 tw-p-2"
            data-testid="lyrics-ai-theme-form"
            @submit.prevent="onWriteFromTheme"
          >
            <label :for="`${id}-theme`" class="tw-text-xs tw-font-semibold tw-text-ink-muted">
              Theme
            </label>
            <input
              :id="`${id}-theme`"
              v-model="theme"
              type="text"
              class="focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
              :class="FIELD_CLASS"
              :maxlength="THEME_MAX_CHARS"
              placeholder="A road trip at dawn"
              data-testid="lyrics-ai-theme"
            />
            <button type="submit" :class="SOLID_BUTTON_CLASS" :disabled="!theme.trim()">
              Write
            </button>
          </form>
          <button
            type="button"
            :class="ITEM_CLASS"
            data-testid="lyrics-ai-rewrite"
            @click="onRewriteSection"
          >
            Rewrite this section
          </button>
        </div>
      </Popover>
      <button
        type="button"
        :class="[TEXT_BUTTON_CLASS, PILL_RING_CLASS]"
        :aria-disabled="!overLimit || undefined"
        :disabled="assist.isLoading.value"
        :title="overLimit ? undefined : WITHIN_LIMIT_REASON"
        :aria-describedby="overLimit ? undefined : `${id}-condense`"
        data-testid="lyrics-ai-fit"
        @click="onCondense"
      >
        <svg
          class="tw-size-4 tw-text-accent"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path :d="SCISSORS_ICON" />
        </svg>
        Condense
      </button>
      <span v-if="!overLimit" :id="`${id}-condense`" hidden>{{ WITHIN_LIMIT_REASON }}</span>
      <span class="tw-ml-auto tw-pr-2.5"><slot /></span>
    </div>
  </div>
</template>
