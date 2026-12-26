<script setup lang="ts">
import { getModelDefinition, type SpeechModelKey } from '@visual-ai/shared';
import { computed, ref, useId } from 'vue';

import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import { EXPAND_ICON, REDO_ICON, UNDO_ICON } from '@/components/Song/lyricsIcons';
import LyricsToolButton from '@/components/Song/LyricsToolButton.vue';
import ConvertTagsDialog from '@/components/Speech/ConvertTagsDialog.vue';
import TextAdvisor from '@/components/Speech/TextAdvisor.vue';
import TtsEditor from '@/components/Speech/TtsEditor.vue';
import VoicePill from '@/components/Speech/VoicePill.vue';
import VoiceStrip from '@/components/Speech/VoiceStrip.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import { DOCK_TARGET_ATTR, DOCKED_ACTION_ROW_CLASS } from '@/components/Studio/studioFrameTokens';

import type { TtsEditorApi } from '@/composables/useTtsEditor';

/** Controls scrolled to by keyboard focus stop above the pinned row instead of behind it. */
const CLEAR_OF_ACTION_ROW_CLASS = '[&_:is(a,input,button)]:tw-scroll-mb-32';

const props = withDefaults(
  defineProps<{
    tts: TtsEditorApi;
    modelKey: SpeechModelKey;
    provider: string;
    cost: number;
    estimated: boolean;
    /** Centered first-run composer: keeps its own pills and Generate below 1024px. */
    hero?: boolean;
    busy?: boolean;
    /** Why Generate is blocked; empty means it can run. */
    disabledReason?: string;
    /** The page's model picker is open. */
    modelExpanded?: boolean;
  }>(),
  { hero: false, busy: false, disabledReason: '', modelExpanded: false },
);

const emit = defineEmits<{ generate: []; 'open-model': [] }>();

const voice = defineModel<string>('voice', { required: true });

const id = useId();
const isExpanded = ref(false);

const model = computed(() => getModelDefinition(props.modelKey));
const limit = computed(() => model.value.media?.textLimit ?? 0);
const chars = computed(() => props.tts.text.value.length);
const isOver = computed(() => chars.value > limit.value);
/** An empty script explains itself, and the advisor already shows an over-limit one in the script card. */
const isReasonVisible = computed(() => Boolean(props.tts.text.value.trim()) && !isOver.value);
</script>

<template>
  <div
    :[DOCK_TARGET_ATTR]="hero ? undefined : ''"
    class="tw-flex tw-flex-col tw-gap-3.5 tw-text-left"
    :class="{ [CLEAR_OF_ACTION_ROW_CLASS]: !hero }"
    data-testid="speech-composer"
  >
    <section
      :aria-labelledby="`${id}-script`"
      class="tw-rounded-[1.25rem] tw-bg-canvas tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-border"
    >
      <header
        class="tw-flex tw-items-center tw-gap-0.5 tw-border-0 tw-border-b tw-border-solid tw-border-hairline tw-py-1.5 tw-pl-[1.125rem] tw-pr-2.5"
      >
        <h2
          :id="`${id}-script`"
          class="tw-m-0 tw-mr-auto tw-font-display tw-text-[1.1875rem] tw-font-normal tw-leading-tight tw-text-ink-primary"
        >
          Script
        </h2>
        <LyricsToolButton
          label="Undo"
          :path="UNDO_ICON"
          :disabled="!tts.canUndo.value"
          @click="tts.undo()"
        />
        <LyricsToolButton
          label="Redo"
          :path="REDO_ICON"
          :disabled="!tts.canRedo.value"
          @click="tts.redo()"
        />
        <LyricsToolButton
          :label="isExpanded ? 'Collapse script' : 'Expand script'"
          :aria-expanded="isExpanded"
          :path="EXPAND_ICON"
          :turned="isExpanded"
          data-testid="script-expand"
          @click="isExpanded = !isExpanded"
        />
      </header>

      <TtsEditor :tts="tts" :model-key="modelKey" :expanded="isExpanded">
        <TextAdvisor
          class="tw-shrink-0"
          :doc="tts.doc.value"
          :chars="chars"
          :limit="limit"
          :estimated="estimated"
          :model-label="model.label"
        >
          <template #counter>
            <span
              class="tw-tabular-nums"
              :class="{ 'counter--over tw-font-semibold tw-text-error': isOver }"
              aria-live="polite"
              data-testid="speech-counter"
              >{{ chars.toLocaleString() }}/{{ limit.toLocaleString() }}</span
            >
          </template>
        </TextAdvisor>
      </TtsEditor>
    </section>

    <div
      v-if="tts.canUndoConversion.value"
      class="tw-flex tw-min-h-11 tw-items-center tw-justify-between tw-gap-3 tw-rounded-xl tw-bg-surface-2 tw-px-3.5 tw-text-body-sm tw-text-ink-primary"
      role="status"
      data-testid="converted-banner"
    >
      <span>Tags converted for {{ model.label }}.</span>
      <button
        type="button"
        class="tw-min-h-11 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2 tw-font-semibold tw-text-ink-primary tw-underline tw-underline-offset-4 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-decoration-2 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
        @click="tts.undoConversion()"
      >
        Undo
      </button>
    </div>

    <VoiceStrip v-model="voice" :model-key="modelKey" />

    <!-- Below 1024px the split composer's reason, model pill and Generate live in MobileGenerateBar (R87). -->
    <div :class="{ [DOCKED_ACTION_ROW_CLASS]: !hero }" data-testid="speech-action-row">
      <p
        v-if="disabledReason"
        :id="`${id}-reason`"
        :class="
          isReasonVisible
            ? 'tw-m-0 tw-pb-2.5 tw-text-right tw-text-body-sm tw-text-error'
            : 'tw-sr-only'
        "
        data-testid="speech-disabled-reason"
      >
        {{ disabledReason }}
      </p>
      <div class="tw-flex tw-items-center tw-gap-2" :class="{ 'max-lg:tw-flex-wrap': hero }">
        <PillButton
          name="Model"
          :label="model.label"
          :expanded="modelExpanded"
          @click="emit('open-model')"
        >
          <template #icon
            ><ProviderIcon :provider="provider" glyph="voice" size="sm" class="!tw-size-4"
          /></template>
        </PillButton>
        <VoicePill v-model="voice" :model-key="modelKey" />
        <GenerateButton
          class="tw-ml-auto"
          :class="{ 'max-lg:tw-w-full max-lg:tw-justify-between': hero }"
          :cost="cost"
          :busy="busy"
          :disabled="Boolean(disabledReason)"
          :described-by="disabledReason ? `${id}-reason` : undefined"
          @generate="emit('generate')"
        />
      </div>
    </div>

    <ConvertTagsDialog
      :pending="tts.pendingSwitch.value"
      @convert="tts.confirmSwitch()"
      @keep="tts.cancelSwitch()"
    />
  </div>
</template>
