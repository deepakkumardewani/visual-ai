<script setup lang="ts">
/**
 * The waveform editor for one library track (M23): a centred sheet on desktop, docked to the
 * bottom at 375. Mounted only while open, so the audio is decoded on demand and never on a
 * panel open. Editing behaviour and copy are the existing editor's (WaveformEditor,
 * EditorToolbar, ExportDialog).
 */
import { onKeyStroke } from '@vueuse/core';
import { computed, nextTick, onMounted, ref } from 'vue';

import type { MediaAssetDto } from '@visual-ai/shared';

import EditValueTiles from '@/components/Audio/EditValueTiles.vue';
import EditorToolbar from '@/components/Audio/EditorToolbar.vue';
import EditorTransport from '@/components/Audio/EditorTransport.vue';
import ExportDialog from '@/components/Audio/ExportDialog.vue';
import WaveformEditor from '@/components/Audio/WaveformEditor.vue';
import CoverArt from '@/components/Audio/CoverArt.vue';

import { useAudioEditor } from '@/composables/useAudioEditor';
import { useFocusTrap } from '@/composables/useFocusTrap';

import { coverKindOf, coverTrackOf, toPlayerTrack } from './trackRow';

const props = defineProps<{ asset: MediaAssetDto }>();
const emit = defineEmits<{ close: [] }>();

const track = computed(() => toPlayerTrack(props.asset));
const editor = useAudioEditor(track);

const isVisible = ref(false);
const isExportOpen = ref(false);
const sheet = ref<HTMLElement | null>(null);

const TOOL_ACTIONS = {
  trim: editor.trimToRegion,
  cut: editor.cutRegion,
  'fade-in': () => editor.fade('in'),
  'fade-out': () => editor.fade('out'),
  normalize: editor.toggleNormalize,
  undo: editor.undo,
  redo: editor.redo,
  reset: editor.reset,
} as const;

const TILE_ACTIONS = {
  'fade-in': (seconds: number) => editor.setFade('in', seconds),
  'fade-out': (seconds: number) => editor.setFade('out', seconds),
  volume: editor.setVolume,
  speed: editor.setPlaybackSpeed,
} as const;

function onTileChange(id: keyof typeof TILE_ACTIONS, value: number) {
  TILE_ACTIONS[id](value);
}

function onAction(id: keyof typeof TOOL_ACTIONS) {
  TOOL_ACTIONS[id]();
}

/** Leaves through the transition; the panel unmounts the sheet once it has gone (after-leave). */
function close() {
  isVisible.value = false;
}

/** "Try again" leaves with the error; focus on the sheet keeps Tab inside the dialog. */
function retry() {
  sheet.value?.focus();
  void editor.load();
}

useFocusTrap(sheet, isVisible);

onKeyStroke('Escape', (event) => {
  // The export dialog owns Escape while it is open.
  if (!isVisible.value || isExportOpen.value) return;
  event.preventDefault();
  close();
});

onMounted(async () => {
  isVisible.value = true;
  await nextTick();
  sheet.value?.focus();
});
</script>

<template>
  <Teleport to="body">
    <Transition
      appear
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="isVisible"
        aria-hidden="true"
        class="tw-fixed tw-inset-0 tw-z-50 tw-bg-[rgb(var(--tw-scrim)/0.35)]"
        @click="close"
      />
    </Transition>
    <Transition
      appear
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      enter-from-class="tw-translate-y-3.5 tw-scale-[0.985] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
      leave-to-class="tw-translate-y-3.5 tw-scale-[0.985] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
      @after-leave="emit('close')"
    >
      <section
        v-if="isVisible"
        ref="sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="`Edit ${asset.title}`"
        tabindex="-1"
        data-testid="track-editor"
        class="track-editor tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-50 tw-flex tw-max-h-[90dvh] tw-flex-col tw-gap-4 tw-overflow-y-auto max-md:tw-scroll-pb-20 tw-rounded-t-card-lg tw-bg-canvas tw-p-4 tw-pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] tw-font-body tw-text-ink-primary tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline focus:tw-outline-none md:tw-inset-x-auto md:tw-bottom-auto md:tw-left-1/2 md:tw-top-1/2 md:tw-w-[min(61rem,calc(100vw-4rem))] md:-tw-translate-x-1/2 md:-tw-translate-y-1/2 md:tw-rounded-card-lg md:tw-p-6"
      >
        <header class="tw-flex tw-items-start tw-gap-3.5">
          <CoverArt :track="coverTrackOf(asset)" :kind="coverKindOf(asset)" size="player" />
          <div class="tw-min-w-0 tw-flex-1">
            <h2
              class="tw-m-0 tw-truncate tw-font-display tw-text-[1.5rem] tw-leading-tight"
              :title="asset.title"
            >
              {{ asset.title }}
            </h2>
            <p class="tw-m-0 tw-mt-0.5 tw-text-sm tw-text-ink-muted">
              Trim, fade and export. Saving makes a new version; the original stays.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close editor"
            data-testid="track-editor-close"
            class="tw-grid tw-size-11 tw-flex-none tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
            @click="close"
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
        </header>

        <Transition
          mode="out-in"
          enter-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
          leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
          enter-from-class="tw-opacity-0"
          leave-to-class="tw-opacity-0"
        >
          <div
            :key="editor.status.value"
            class="tw-flex tw-min-w-0 tw-flex-col tw-gap-4"
            data-testid="track-editor-panel"
            :data-state="editor.status.value"
          >
            <p
              v-if="editor.status.value === 'loading'"
              role="status"
              class="tw-m-0 tw-grid tw-h-32 tw-place-items-center tw-rounded-card tw-bg-surface-2 tw-text-sm tw-text-ink-muted"
            >
              Drawing the waveform...
            </p>
            <div
              v-else-if="editor.status.value === 'error'"
              role="alert"
              class="tw-flex tw-flex-col tw-items-start tw-gap-2"
            >
              <p class="tw-m-0 tw-text-sm tw-text-ink-primary">
                We could not draw the waveform for this track.
              </p>
              <button
                type="button"
                class="tw-min-h-11 tw-rounded-full tw-border tw-border-border tw-bg-surface-2 tw-px-4 tw-text-sm tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:-tw-translate-y-px hover:tw-border-ink-muted motion-reduce:hover:tw-translate-y-0 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
                @click="retry"
              >
                Try again
              </button>
            </div>
            <template v-else-if="editor.media.value">
              <WaveformEditor
                :media="editor.media.value"
                :peaks="editor.peaks.value"
                :source-duration="editor.sourceDuration.value"
                :edit="editor.edit.value"
                :region="editor.region.value"
                :title="asset.title"
                @update:region="editor.setRegion"
                @update:bounds="editor.setBounds"
              />
              <EditValueTiles
                :edit="editor.edit.value"
                @change="onTileChange"
                @undo="editor.undo"
                @redo="editor.redo"
              />
              <EditorTransport :title="asset.title" />
              <EditorToolbar
                :blocked-reason="editor.editBlockedReason.value"
                :has-region="Boolean(editor.region.value)"
                :can-undo="editor.canUndo.value"
                :can-redo="editor.canRedo.value"
                :is-edited="editor.isEdited.value"
                :normalized="editor.edit.value.normalize"
                @action="onAction"
              />
              <!-- Pinned on phones, where the tools are taller than the sheet, so Export stays in reach. -->
              <footer
                class="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-bg-canvas max-md:tw-sticky max-md:tw-bottom-[calc(-1rem-env(safe-area-inset-bottom,0px))] max-md:tw-z-20 max-md:-tw-mx-4 max-md:tw-border-0 max-md:tw-border-t max-md:tw-border-solid max-md:tw-border-hairline max-md:tw-px-4 max-md:tw-pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] max-md:tw-pt-3"
              >
                <p class="tw-m-0 tw-text-sm tw-text-ink-muted">
                  Export as WAV or MP3. Editing is free.
                </p>
                <button
                  type="button"
                  data-testid="track-editor-export"
                  class="tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-ink-primary tw-px-5 tw-text-sm tw-font-semibold tw-text-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:-tw-translate-y-px active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100"
                  @click="isExportOpen = true"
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
                    <path d="M12 4.5v11M7.5 11 12 15.5 16.5 11M5 19.5h14" />
                  </svg>
                  Export
                </button>
              </footer>
              <ExportDialog
                v-model:open="isExportOpen"
                :asset-id="asset.id"
                :track="track"
                :edit="editor.edit.value"
                :source-duration="editor.sourceDuration.value"
              />
            </template>
          </div>
        </Transition>
      </section>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* M24: a trim handle swells on press so the grab reads; instant (no motion) when reduced. */
.track-editor :deep(div)::part(region-handle) {
  transition: transform var(--tw-duration-fast) var(--tw-ease-out-expo);
}

.track-editor :deep(div)::part(region-handle):active {
  transform: scaleX(1.25);
}

@media (prefers-reduced-motion: reduce) {
  .track-editor :deep(div)::part(region-handle) {
    transition: none;
  }

  .track-editor :deep(div)::part(region-handle):active {
    transform: none;
  }
}
</style>
