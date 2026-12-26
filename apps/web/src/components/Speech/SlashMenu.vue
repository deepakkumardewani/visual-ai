<script lang="ts">
const MENU_ID = 'tts-slash-menu';
const MENU_OFFSET_PX = 6;
const VIEWPORT_MARGIN_PX = 8;

export const slashOptionId = (index: number) => `${MENU_ID}-${index}`;
</script>

<script setup lang="ts">
/** The cue menu that opens at the caret when "/" is typed. Focus stays in the script. */
import { getModelDefinition, serializeTts, type SpeechModelKey } from '@visual-ai/shared';
import { useEventListener } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';

import {
  CUE_GROUP_LABELS,
  cueGroups,
  cueLabel,
  type TtsTagItem,
} from '@/components/Speech/cueLabels';

import type { SlashMenuState } from '@/composables/useTtsEditor';

const props = defineProps<{ menu: SlashMenuState | null; modelKey: SpeechModelKey }>();

const panel = ref<HTMLElement | null>(null);
const position = ref({ left: '0px', top: '0px' });

const groups = computed(() => cueGroups(props.menu?.items ?? []));
const modelLabel = computed(() => getModelDefinition(props.modelKey).label);
const isOpen = computed(() => props.menu !== null);

/** What the cue looks like in the text the model receives; a direction is already its own words. */
function syntaxOf({ node }: TtsTagItem): string {
  if (node.type === 'direction') return '';
  if (node.type === 'pause') return `${node.seconds}s`;
  return serializeTts([node], props.modelKey).trim();
}

/** Opens under the caret, or above it when the menu would run off the bottom of the screen. */
function place() {
  const caret = props.menu?.measure() ?? props.menu?.rect;
  const element = panel.value;
  if (!caret || !element) return;
  const { offsetWidth: width, offsetHeight: height } = element;
  const below = caret.bottom + MENU_OFFSET_PX;
  const above = caret.top - MENU_OFFSET_PX - height;
  const fitsBelow = below + height + VIEWPORT_MARGIN_PX <= window.innerHeight;
  const top = fitsBelow || above < VIEWPORT_MARGIN_PX ? below : above;
  const lowest = window.innerHeight - height - VIEWPORT_MARGIN_PX;
  const furthest = window.innerWidth - width - VIEWPORT_MARGIN_PX;
  position.value = {
    left: `${Math.max(VIEWPORT_MARGIN_PX, Math.min(caret.left, furthest))}px`,
    top: `${Math.max(VIEWPORT_MARGIN_PX, Math.min(top, lowest))}px`,
  };
}

watch(
  () => props.menu,
  async () => {
    await nextTick();
    place();
  },
  { immediate: true },
);
watch(
  () => props.menu?.index,
  async (index) => {
    if (index === undefined) return;
    await nextTick();
    panel.value?.querySelector(`#${slashOptionId(index)}`)?.scrollIntoView({ block: 'nearest' });
  },
);

function onScroll(event: Event) {
  if (event.target instanceof Node && panel.value?.contains(event.target)) return;
  place();
}

// Listening only while open: the capture phase sees every scroller on the page.
const openWindow = computed(() => (isOpen.value ? window : undefined));
useEventListener(openWindow, 'scroll', onScroll, { capture: true, passive: true });
useEventListener(openWindow, 'resize', place);
</script>

<template>
  <!-- Teleported: the script scrolls inside its own box, which would clip the menu. -->
  <Teleport to="body">
    <Transition
      enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-[transform,opacity] tw-duration-200 tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
      enter-from-class="-tw-translate-y-1 tw-scale-[0.98] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
      leave-to-class="-tw-translate-y-1 tw-scale-[0.98] tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-scale-100"
    >
      <div
        v-if="menu"
        :id="MENU_ID"
        ref="panel"
        role="listbox"
        aria-label="Cues"
        class="tw-fixed tw-z-50 tw-max-h-[min(22rem,60dvh)] tw-w-[17.5rem] tw-max-w-[calc(100vw-1rem)] tw-overflow-y-auto tw-overscroll-contain tw-rounded-2xl tw-border tw-border-solid tw-border-border tw-bg-canvas tw-p-2 tw-font-body tw-text-ink-primary tw-shadow-elevated"
        :style="position"
        data-testid="tts-slash-menu"
      >
        <div
          v-for="{ group, entries } in groups"
          :key="group"
          role="group"
          :aria-label="CUE_GROUP_LABELS[group]"
        >
          <p
            class="tw-m-0 tw-px-2.5 tw-pb-1.5 tw-pt-2 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
            aria-hidden="true"
          >
            {{ CUE_GROUP_LABELS[group] }}
          </p>
          <div
            v-for="{ item, index } in entries"
            :id="slashOptionId(index)"
            :key="item.key"
            role="option"
            :aria-selected="index === menu.index"
            class="tw-relative tw-isolate tw-flex tw-min-h-[2.125rem] tw-cursor-pointer tw-items-center tw-justify-between tw-gap-4 tw-rounded-lg tw-px-2.5 tw-py-1 tw-text-sm tw-text-ink before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-60 aria-selected:tw-font-semibold aria-selected:tw-text-ink-primary aria-selected:before:tw-opacity-100 motion-reduce:before:tw-duration-fast max-md:tw-min-h-11"
            data-testid="tts-slash-option"
            @mousedown.prevent="menu.choose(item)"
          >
            <span>{{ cueLabel(item) }}</span>
            <span class="tw-shrink-0 tw-text-xs tw-font-semibold tw-text-ink-muted">{{
              syntaxOf(item)
            }}</span>
          </div>
        </div>
        <p
          v-if="!menu.items.length"
          class="tw-m-0 tw-px-2.5 tw-py-2 tw-text-sm tw-text-ink-muted"
          data-testid="tts-slash-empty"
        >
          No matching tag for {{ modelLabel }}
        </p>
      </div>
    </Transition>
  </Teleport>
</template>
