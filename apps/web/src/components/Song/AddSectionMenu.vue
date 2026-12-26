<script setup lang="ts">
/** The "+" that ends the structure strip: a popover of section types, a bottom sheet at touch width. */
import { createReusableTemplate, useMediaQuery } from '@vueuse/core';
import { nextTick, ref, useId, useTemplateRef } from 'vue';

import Popover from '@/components/primitives/Popover.vue';
import { SECTION_RULE_CLASS } from '@/components/Song/songPresets';
import BottomSheet from '@/components/Studio/BottomSheet.vue';

import { SECTION_NAMES, type LyricsSectionType } from '@/composables/useLyricsSections';
import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

defineProps<{
  /** Spells the action out while the song has no parts yet. */
  showLabel: boolean;
}>();

const emit = defineEmits<{ add: [type: LyricsSectionType] }>();

const MENU_NAME = 'Add section';
const SECTION_TYPES = Object.keys(SECTION_NAMES) as LyricsSectionType[];
const TRIGGER_CLASS =
  "tw-relative tw-isolate tw-inline-flex tw-h-7 tw-min-w-7 tw-shrink-0 tw-items-center tw-justify-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-chip tw-border-0 tw-bg-transparent tw-px-1.5 tw-text-[0.78125rem] tw-font-semibold tw-text-ink-muted tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:-tw-inset-y-0.5 after:tw-inset-x-0 after:tw-content-[''] max-md:after:-tw-inset-2 hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-expanded:tw-text-ink-primary aria-expanded:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-transition-none";
const PANEL_CLASS =
  'tw-min-w-48 tw-rounded-2xl tw-border tw-border-border tw-bg-canvas tw-p-2 tw-text-ink-primary tw-shadow-elevated';

const [DefineTrigger, TriggerButton] = createReusableTemplate<{
  attrs: Record<string, unknown>;
}>();
const [DefineTypes, SectionTypes] = createReusableTemplate();

const root = useTemplateRef<HTMLElement>('root');
const open = ref(false);
const sheetId = useId();
const isTouchWidth = useMediaQuery(TOUCH_WIDTH_QUERY);

/** Focus settles on the "+" before `add` goes out, so an editor that focuses the new part wins. */
async function pick(type: LyricsSectionType) {
  open.value = false;
  await nextTick();
  root.value?.querySelector('button')?.focus();
  emit('add', type);
}
</script>

<template>
  <DefineTrigger v-slot="{ attrs }">
    <button
      type="button"
      v-bind="attrs"
      :class="[TRIGGER_CLASS, { 'tw-pr-2.5': showLabel }]"
      :aria-label="MENU_NAME"
      data-testid="structure-add"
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
        <path d="M12 5v14M5 12h14" />
      </svg>
      <span v-if="showLabel">{{ MENU_NAME }}</span>
    </button>
  </DefineTrigger>

  <DefineTypes>
    <p
      class="tw-m-0 tw-px-2.5 tw-pb-1.5 tw-pt-2 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
    >
      {{ MENU_NAME }}
    </p>
    <button
      v-for="type in SECTION_TYPES"
      :key="type"
      type="button"
      class="tw-relative tw-isolate tw-flex tw-min-h-9 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-left tw-text-body-sm tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.98] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent max-md:tw-min-h-11 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
      :data-testid="`structure-add-${type}`"
      @click="pick(type)"
    >
      <span
        class="tw-h-4 tw-w-0.5 tw-rounded-full"
        :class="SECTION_RULE_CLASS[type]"
        aria-hidden="true"
      />
      {{ SECTION_NAMES[type] }}
    </button>
  </DefineTypes>

  <div ref="root" class="tw-inline-flex tw-shrink-0">
    <template v-if="isTouchWidth">
      <TriggerButton
        :attrs="{
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': sheetId,
          onClick: () => (open = !open),
        }"
      />
      <BottomSheet v-model:open="open" :label="MENU_NAME" :panel-id="sheetId">
        <SectionTypes />
      </BottomSheet>
    </template>
    <Popover
      v-else
      v-model:open="open"
      unstyled-trigger
      animated
      :trap-focus="false"
      :panel-class="PANEL_CLASS"
    >
      <template #trigger="{ triggerProps }"><TriggerButton :attrs="triggerProps" /></template>
      <SectionTypes />
    </Popover>
  </div>
</template>
