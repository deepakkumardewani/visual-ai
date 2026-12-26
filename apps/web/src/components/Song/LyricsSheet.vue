<script setup lang="ts">
/** The lyrics on a page of their own (M24): the song's structure beside the words. */
import { onKeyStroke, useMediaQuery } from '@vueuse/core';
import { nextTick, useTemplateRef, watch } from 'vue';

import AddSectionMenu from '@/components/Song/AddSectionMenu.vue';
import LyricsBlocks from '@/components/Song/LyricsBlocks.vue';
import LyricsToolButton from '@/components/Song/LyricsToolButton.vue';
import { CLOSE_ICON, REDO_ICON, UNDO_ICON } from '@/components/Song/lyricsIcons';
import { SECTION_RULE_CLASS, UNTYPED_RULE_CLASS } from '@/components/Song/songPresets';
import StructureStrip from '@/components/Song/StructureStrip.vue';

import { useFocusTrap } from '@/composables/useFocusTrap';
import type { LyricsSectionsEditor, LyricsSectionType } from '@/composables/useLyricsSections';

import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

const props = defineProps<{
  editor: LyricsSectionsEditor;
  activeId?: string;
}>();
const emit = defineEmits<{ caret: [id: string, offset: number] }>();
const open = defineModel<boolean>('open', { required: true });

const sheet = useTemplateRef<HTMLElement>('sheet');
const blocks = useTemplateRef<InstanceType<typeof LyricsBlocks>>('blocks');
const isTouchWidth = useMediaQuery(TOUCH_WIDTH_QUERY);
let opener: HTMLElement | null = null;

useFocusTrap(sheet, open);

/** A menu open on top of the sheet takes Escape first. */
const hasOpenMenu = () => Boolean(sheet.value?.querySelector('[aria-expanded="true"]'));

onKeyStroke('Escape', (event) => {
  if (!open.value || event.defaultPrevented || hasOpenMenu()) return;
  event.preventDefault();
  open.value = false;
});

watch(open, async (isOpen) => {
  if (!isOpen) {
    await nextTick();
    opener?.focus();
    opener = null;
    return;
  }
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  await nextTick();
  const target = props.activeId ?? props.editor.sections.value[0].id;
  blocks.value?.focusSection(target);
});

function add(type: LyricsSectionType) {
  void blocks.value?.add(type);
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="open"
        aria-hidden="true"
        class="tw-fixed tw-inset-0 tw-z-50 tw-bg-[rgb(var(--tw-scrim)/0.45)]"
        @click="open = false"
      />
    </Transition>
    <Transition
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      enter-from-class="tw-translate-y-3.5 tw-scale-[0.985] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
      leave-to-class="tw-translate-y-3.5 tw-scale-[0.985] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
    >
      <section
        v-if="open"
        ref="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Lyrics, expanded"
        tabindex="-1"
        data-studio="song"
        data-testid="lyrics-sheet"
        class="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-50 tw-flex tw-h-[92dvh] tw-flex-col tw-overflow-hidden tw-rounded-t-card-lg tw-bg-canvas tw-font-body tw-text-ink-primary tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline focus:tw-outline-none md:tw-inset-6 md:tw-h-auto md:tw-flex-row md:tw-rounded-card-lg"
        @keydown="editor.onKeydown"
      >
        <div
          class="tw-shrink-0 tw-bg-surface-1 max-md:tw-px-4 max-md:tw-py-3 md:tw-w-56 md:tw-overflow-y-auto md:tw-p-4"
        >
          <StructureStrip
            v-if="isTouchWidth"
            :sections="editor.sections.value"
            :active-id="activeId"
            @select="blocks?.focusSection($event)"
            @add="add"
          />
          <nav v-else aria-label="Song structure" class="tw-flex tw-flex-col tw-gap-0.5">
            <h2
              class="tw-m-0 tw-px-1 tw-pb-3 tw-pt-1 tw-font-display tw-text-xl tw-font-normal tw-text-ink-primary"
            >
              Structure
            </h2>
            <button
              v-for="(section, index) in editor.sections.value"
              :key="section.id"
              type="button"
              :aria-current="section.id === activeId ? 'true' : undefined"
              :aria-label="`${section.label}, part ${index + 1} of ${editor.sections.value.length}`"
              class="tw-relative tw-isolate tw-flex tw-min-h-9 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-left tw-text-body-sm tw-text-ink tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent aria-[current=true]:tw-font-semibold aria-[current=true]:tw-text-ink-primary aria-[current=true]:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-transition-none"
              @click="blocks?.focusSection(section.id)"
            >
              <span
                class="tw-h-4 tw-w-0.5 tw-shrink-0 tw-rounded-full"
                :class="section.type ? SECTION_RULE_CLASS[section.type] : UNTYPED_RULE_CLASS"
                aria-hidden="true"
              />
              <span class="tw-truncate">{{ section.label }}</span>
            </button>
            <AddSectionMenu class="tw-ml-2.5 tw-mt-2" show-label @add="add" />
          </nav>
        </div>

        <div class="tw-flex tw-min-h-0 tw-min-w-0 tw-flex-1 tw-flex-col">
          <header
            class="tw-flex tw-items-center tw-gap-2 tw-px-5 tw-pb-2 tw-pt-4 md:tw-max-w-[57rem] md:tw-px-12 md:tw-pt-6"
          >
            <span
              class="tw-text-xs tw-tabular-nums"
              :class="
                editor.isAtLimit.value ? 'tw-font-semibold tw-text-error' : 'tw-text-ink-muted'
              "
            >
              {{ editor.length.value }} / {{ editor.limit }}
            </span>
            <span class="tw-flex-1" />
            <LyricsToolButton
              label="Undo"
              :path="UNDO_ICON"
              :disabled="!editor.canUndo.value"
              @click="editor.undo"
            />
            <LyricsToolButton
              label="Redo"
              :path="REDO_ICON"
              :disabled="!editor.canRedo.value"
              @click="editor.redo"
            />
            <button
              type="button"
              class="tw-relative tw-isolate tw-ml-2 tw-inline-flex tw-min-h-9 tw-items-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-transparent tw-pl-3 tw-pr-4 tw-text-body-sm tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:-tw-inset-y-1 after:tw-inset-x-0 after:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
              data-testid="lyrics-sheet-done"
              @click="open = false"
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
                <path :d="CLOSE_ICON" />
              </svg>
              Done
            </button>
          </header>
          <div
            class="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overscroll-contain tw-px-3 tw-pb-8 tw-pt-2 md:tw-px-10"
          >
            <LyricsBlocks
              ref="blocks"
              class="tw-max-w-[51rem]"
              :editor="editor"
              :active-id="activeId"
              page
              @caret="(id, offset) => emit('caret', id, offset)"
            />
          </div>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>
