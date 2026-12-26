<script setup lang="ts">
/** The writing page: lyrics as labelled parts, their structure, and help with the words. */
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue';

import LyricsAiMenu from '@/components/Song/LyricsAiMenu.vue';
import LyricsBlocks from '@/components/Song/LyricsBlocks.vue';
import { CHEVRON_ICON, EXPAND_ICON, REDO_ICON, UNDO_ICON } from '@/components/Song/lyricsIcons';
import { LYRICS_MODE, type LyricsMode } from '@/components/Song/lyricsMode';
import LyricsModePill from '@/components/Song/LyricsModePill.vue';
import LyricsSheet from '@/components/Song/LyricsSheet.vue';
import LyricsToolButton from '@/components/Song/LyricsToolButton.vue';
import StructureStrip from '@/components/Song/StructureStrip.vue';

import { useLyricsSections, type LyricsSectionType } from '@/composables/useLyricsSections';

defineProps<{
  /** Start screen: a short page that scrolls, so Generate and the examples stay above the player. */
  hero?: boolean;
}>();

const lyrics = defineModel<string>({ required: true });
const mode = defineModel<LyricsMode>('mode', { default: LYRICS_MODE.write });

/** What the start screen needs around the words: header, heading, style, Generate and examples. */
const HERO_PAGE_CLASS =
  '[--lyrics-blank-height:3.5rem] lg:tw-max-h-[max(7rem,calc(100dvh-var(--app-header-h,4rem)-var(--tw-player-offset,0px)-41rem))]';

const bodyId = useId();
const editor = useLyricsSections(lyrics);
const { sections, isCollapsed, canUndo, canRedo, isAtLimit } = editor;
const blocks = useTemplateRef<InstanceType<typeof LyricsBlocks>>('blocks');
const body = useTemplateRef<HTMLElement>('body');
const isSheetOpen = ref(false);

/** Last caret position; it outlives focus, which moves to the AI menu before the caret is read. */
const caret = ref<{ id: string; offset: number } | null>(null);
const activeId = computed(() => {
  const id = caret.value?.id;
  return sections.value.some((section) => section.id === id) ? id : undefined;
});

const isBrief = computed(() => mode.value === LYRICS_MODE.auto);
/** Existing words stay in sight in Auto lyrics: they are what Generate would sing. */
const showWords = computed(() => !isBrief.value || Boolean(lyrics.value.trim()));

function setCaret(id: string, offset: number) {
  caret.value = { id, offset };
}

function caretOffset(): number {
  const start = caret.value ? editor.offsetOf(caret.value.id) : -1;
  return start === -1 ? lyrics.value.length : start + (caret.value?.offset ?? 0);
}

function add(type: LyricsSectionType) {
  void blocks.value?.add(type);
}

/** Opens the panel first: a field inside a collapsed one cannot take focus. */
async function focus() {
  isCollapsed.value = false;
  await nextTick();
  body.value?.querySelector('textarea')?.focus();
}

defineExpose({ focus });
</script>

<template>
  <section
    class="tw-rounded-[1.25rem] tw-bg-canvas tw-text-left tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-border"
    data-testid="lyrics-editor"
    @keydown="editor.onKeydown"
  >
    <header
      class="tw-flex tw-items-center tw-gap-0.5 tw-border-0 tw-border-b tw-border-solid tw-border-hairline tw-py-3 tw-pl-[1.125rem] tw-pr-2.5 max-sm:tw-gap-0 max-sm:tw-pl-4 max-sm:tw-pr-1.5"
    >
      <h2
        class="tw-m-0 tw-mr-2.5 max-sm:tw-mr-2 tw-font-display tw-text-[1.1875rem] tw-font-normal tw-text-ink-primary"
      >
        Lyrics
      </h2>
      <LyricsModePill v-model="mode" />
      <span class="tw-flex-1" />
      <LyricsToolButton label="Undo" :path="UNDO_ICON" :disabled="!canUndo" @click="editor.undo" />
      <LyricsToolButton label="Redo" :path="REDO_ICON" :disabled="!canRedo" @click="editor.redo" />
      <LyricsToolButton
        label="Expand lyrics"
        :path="EXPAND_ICON"
        aria-haspopup="dialog"
        data-testid="lyrics-expand"
        @click="isSheetOpen = true"
      />
      <LyricsToolButton
        :label="isCollapsed ? 'Show lyrics' : 'Collapse lyrics'"
        :path="CHEVRON_ICON"
        :turned="!isCollapsed"
        :aria-expanded="!isCollapsed"
        :aria-controls="bodyId"
        data-testid="lyrics-collapse"
        @click="isCollapsed = !isCollapsed"
      />
    </header>

    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
    >
      <div v-show="!isCollapsed" :id="bodyId" ref="body">
        <template v-if="showWords">
          <StructureStrip
            class="tw-px-[1.125rem] tw-pb-1 tw-pt-3"
            :sections="sections"
            :active-id="activeId"
            @select="blocks?.focusSection($event)"
            @add="add"
          />
          <LyricsBlocks
            ref="blocks"
            class="tw-overflow-y-auto tw-overscroll-contain tw-px-2 tw-py-2 max-lg:tw-max-h-none"
            :class="hero ? HERO_PAGE_CLASS : 'tw-max-h-[27rem]'"
            :editor="editor"
            :active-id="activeId"
            @caret="setCaret"
          />
        </template>
        <LyricsAiMenu
          v-model="lyrics"
          :get-caret="caretOffset"
          :brief="isBrief"
          @accepted="mode = LYRICS_MODE.write"
        >
          <span
            class="tw-text-xs tw-tabular-nums"
            :class="isAtLimit ? 'tw-font-semibold tw-text-error' : 'tw-text-ink-muted'"
            data-testid="lyrics-counter"
            >{{ lyrics.length }} / {{ editor.limit }}</span
          >
        </LyricsAiMenu>
      </div>
    </Transition>
    <LyricsSheet
      v-model:open="isSheetOpen"
      :editor="editor"
      :active-id="activeId"
      @caret="setCaret"
    />
  </section>
</template>
