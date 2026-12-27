<script lang="ts">
import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

/** Mockup .pop: 16px radius, canvas surface, 8px padding, 260px minimum. */
const POPOVER_PANEL_CLASS =
  'tw-min-w-[16.25rem] tw-rounded-2xl tw-border tw-border-border tw-bg-canvas tw-p-2 tw-text-ink-primary tw-shadow-elevated focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent';

let sheetSequence = 0;
</script>

<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';

import Popover from '@/components/primitives/Popover.vue';
import BottomSheet from '@/components/Studio/BottomSheet.vue';
import PillButton from '@/components/Studio/PillButton.vue';

withDefaults(
  defineProps<{
    /** What the pill sets ("Duration"); also the panel's eyebrow heading and the sheet's name. */
    name: string;
    /** Current value on the pill. */
    label: string;
    auto?: boolean;
    disabledReason?: string;
    placement?: 'bottom-start' | 'bottom-end' | 'top-start';
    /** Control to focus when the popover opens, for panels whose main control is not a button. */
    autofocusSelector?: string;
  }>(),
  {
    auto: false,
    disabledReason: undefined,
    placement: 'top-start',
    autofocusSelector: undefined,
  },
);

defineSlots<{
  icon?: () => unknown;
  default: (props: { close: () => void }) => unknown;
}>();

const open = defineModel<boolean>('open', { default: false });

const isTouchWidth = useMediaQuery(TOUCH_WIDTH_QUERY);

sheetSequence += 1;
const sheetId = `pill-sheet-${sheetSequence}`;

function close() {
  open.value = false;
}

function toggleSheet() {
  open.value = !open.value;
}
</script>

<template>
  <template v-if="isTouchWidth">
    <PillButton
      :name="name"
      :label="label"
      :auto="auto"
      :expanded="open"
      :disabled-reason="disabledReason"
      :aria-controls="sheetId"
      @click="toggleSheet"
    >
      <template v-if="$slots.icon" #icon><slot name="icon" /></template>
    </PillButton>
    <BottomSheet v-model:open="open" :label="name" :panel-id="sheetId" motion="pill">
      <p
        class="tw-m-0 tw-px-2.5 tw-pb-1.5 tw-pt-1 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-faint"
      >
        {{ name }}
      </p>
      <slot :close="close" />
    </BottomSheet>
  </template>

  <Popover
    v-else
    v-model:open="open"
    unstyled-trigger
    animated
    :trap-focus="false"
    :placement="placement"
    :autofocus-selector="autofocusSelector"
    :panel-class="POPOVER_PANEL_CLASS"
  >
    <template #trigger="{ triggerProps }">
      <PillButton
        v-bind="triggerProps"
        :name="name"
        :label="label"
        :auto="auto"
        :expanded="open"
        :disabled-reason="disabledReason"
      >
        <template v-if="$slots.icon" #icon><slot name="icon" /></template>
      </PillButton>
    </template>
    <p
      class="tw-m-0 tw-px-2.5 tw-pb-1.5 tw-pt-2 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-faint"
    >
      {{ name }}
    </p>
    <slot :close="close" />
  </Popover>
</template>
