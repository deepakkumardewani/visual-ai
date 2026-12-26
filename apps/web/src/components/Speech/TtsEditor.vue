<script setup lang="ts">
import type { SpeechModelKey } from '@visual-ai/shared';
import { EditorContent } from '@tiptap/vue-3';
import { watch } from 'vue';

import SlashMenu, { slashOptionId } from '@/components/Speech/SlashMenu.vue';
import TagToolbar from '@/components/Speech/TagToolbar.vue';

import type { TtsEditorApi } from '@/composables/useTtsEditor';

defineSlots<{
  /** Notes and the footer, kept in view under the scrolling script. */
  default?: () => unknown;
}>();

const props = withDefaults(
  defineProps<{
    tts: TtsEditorApi;
    modelKey: SpeechModelKey;
    /** Lifts the height cap, so a long script reads without its own scrollbar. */
    expanded?: boolean;
  }>(),
  { expanded: false },
);

/**
 * The script is about 300px, and less on a short screen: the voice strip has to stay in view above
 * Generate. The cap covers the notes and footer in the slot too, so when a warning appears it is the
 * script that gives up the room. The 35.95rem is everything else in the column, page header included.
 */
const SURFACE_CAP_CLASS =
  'lg:tw-max-h-[clamp(12.5rem,calc(100dvh-var(--tw-player-offset)-35.95rem),21.05rem)]';
const PHONE_SCRIPT_CAP_CLASS = 'max-lg:tw-max-h-[18.75rem]';

// The menu is announced through the script, which keeps focus while it is open.
watch(
  () => props.tts.slashMenu.value?.index,
  (index) => {
    const script = props.tts.editor.view.dom;
    if (index === undefined) script.removeAttribute('aria-activedescendant');
    else script.setAttribute('aria-activedescendant', slashOptionId(index));
  },
);
</script>

<template>
  <div class="tw-relative" data-testid="tts-editor">
    <TagToolbar
      class="tw-border-0 tw-border-b tw-border-solid tw-border-hairline"
      :model-key="modelKey"
      @insert="tts.insertTag($event.node)"
    />
    <div class="tw-flex tw-flex-col" :class="{ [SURFACE_CAP_CLASS]: !expanded }">
      <div class="tw-relative tw-flex tw-min-h-0 tw-flex-col">
        <!-- The margin rule of a manuscript page. It stays put while the script scrolls. -->
        <span
          class="tw-absolute tw-inset-y-0 tw-left-10 tw-w-px tw-bg-hairline max-md:tw-hidden"
          aria-hidden="true"
        />
        <EditorContent
          :editor="tts.editor"
          class="editor-content tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain tw-px-4 tw-py-3.5 md:tw-pl-[3.25rem] md:tw-pr-[1.375rem]"
          :class="{ [PHONE_SCRIPT_CAP_CLASS]: !expanded }"
          data-testid="tts-editor-content"
        />
      </div>
      <slot />
    </div>
    <SlashMenu :menu="tts.slashMenu.value" :model-key="modelKey" />
  </div>
</template>

<style scoped lang="scss">
.editor-content :deep(.ProseMirror) {
  min-height: 9.375rem;
  color: rgb(var(--tw-ink-primary));
  caret-color: rgb(var(--tw-accent));
  font-size: 1rem;
  line-height: 1.7;
  outline: none;
  white-space: pre-wrap;
  overflow-wrap: anywhere;

  p {
    margin: 0;
  }

  p + p {
    margin-top: 0.375rem;
  }

  p.is-editor-empty:first-child::before {
    content: attr(data-placeholder);
    float: left;
    height: 0;
    color: rgb(var(--tw-ink-muted));
    pointer-events: none;
  }
}

/* Chips are built as plain DOM by the node view, so their styles reach in through :deep. */
.editor-content :deep(.tts-chip) {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.125rem;
  min-height: 1.375rem;
  margin-inline: 0.125rem;
  padding: 0 0.125rem 0 0.5rem;
  border-radius: 0.375rem;
  background: var(--chip-fill);
  color: rgb(var(--tw-ink-primary));
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.02em;
  vertical-align: 0.0625rem;
  white-space: nowrap;
  user-select: none;
  --chip-fill: color-mix(in srgb, rgb(var(--tw-accent)) 18%, rgb(var(--tw-canvas)));

  &.ProseMirror-selectednode {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

/* Timing and directions shape the read; tinted chips are sounds and moods. */
.editor-content :deep(.tts-chip--pause),
.editor-content :deep(.tts-chip--direction) {
  --chip-fill: rgb(var(--tw-surface-2));
}

.editor-content :deep(.tts-chip__value) {
  /* Fits four characters such as 10.1 plus the padding, so a bad value is never cut to a valid one. */
  width: 5ch;
  height: 1.125rem;
  padding: 0 0.125rem;
  border: 0;
  border-radius: 0.25rem;
  background: rgb(var(--tw-canvas));
  color: inherit;
  font: inherit;
  text-align: center;

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 1px;
  }

  /* After the focus ring on purpose: blur resets a bad value, so an invalid field is always focused. */
  &[aria-invalid='true'] {
    outline: 2px solid rgb(var(--tw-danger));
    outline-offset: 1px;
  }
}

.editor-content :deep(.tts-chip--direction .tts-chip__value) {
  width: auto;
  min-width: 8ch;
  margin-left: 0.25rem;
  max-width: 100%;
  text-align: left;
}

.editor-content :deep(.tts-chip__error) {
  position: absolute;
  top: calc(100% + 0.25rem);
  left: 0;
  z-index: 1;
  padding: 0.375rem 0.5rem;
  border-radius: 0.375rem;
  background: rgb(var(--tw-ink-primary));
  color: rgb(var(--tw-canvas));
  font-weight: 500;
}

.editor-content :deep(.tts-chip__remove) {
  position: relative;
  display: grid;
  width: 1.125rem;
  height: 1.125rem;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 0.25rem;
  background: transparent;
  color: rgb(var(--tw-ink-muted));
  font-size: 0.875rem;
  line-height: 1;
  cursor: pointer;

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
  }
}

/* M23: a cue settles into the line once, when it is inserted. */
.editor-content :deep(.tts-chip--new) {
  animation: cue-arrive 260ms var(--tw-ease-out-expo) both;
}

@keyframes cue-arrive {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@keyframes cue-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .editor-content :deep(.tts-chip--new) {
    animation: cue-fade 150ms linear both;
  }
}

/* Touch: the chip stays a word in the line; its remove control reaches past its own box. */
@media (max-width: 640px) {
  .editor-content :deep(.tts-chip) {
    min-height: 1.625rem;
  }

  .editor-content :deep(.tts-chip__value) {
    height: 1.5rem;
  }

  .editor-content :deep(.tts-chip__remove) {
    width: 1.5rem;
    height: 1.5rem;

    &::after {
      position: absolute;
      inset: -0.625rem;
      content: '';
    }
  }
}
</style>
