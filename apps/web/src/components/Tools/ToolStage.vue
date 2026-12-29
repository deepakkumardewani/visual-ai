<script lang="ts">
/** Layers cross-fade on top of each other, so the photo never blinks out between states (M2). */
const FADE_CLASS =
  'tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast';
/** Cards over the photo rise as they fade (M6, M11). */
const CARD_CLASS =
  'tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast';
</script>

<script setup lang="ts">
/**
 * The shared tool scaffold: heading, a drop stage that becomes the photo, whatever is happening to
 * it (uploading, running, failed), and the controls: an inspector bar from 1024px, a pill bar below.
 */
import { useMediaQuery } from '@vueuse/core';
import { computed, useTemplateRef } from 'vue';

import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import { DOCK_SOURCE_ATTR, FOCUS_TARGET_ATTR } from '@/components/Studio/studioFrameTokens';

import type { MediaJobState } from '@/composables/useMediaJob';
import { useStageFocus } from '@/composables/useStageFocus';
import type { PendingUpload } from '@/composables/useToolVideoUpload';

import { BREAKPOINT } from '@/utils/layout';

import ToolJobCard from './ToolJobCard.vue';
import ToolUploadCard from './ToolUploadCard.vue';

const props = withDefaults(
  defineProps<{
    title: string;
    lede: string;
    /** The stage has something to show; otherwise it is the drop zone. */
    hasMedia: boolean;
    /** Which file is on the stage; swapping it replaces the media's own buttons. */
    mediaKey?: string;
    state: MediaJobState;
    pending?: PendingUpload | null;
    maxUploadBytes: number;
    /** e.g. "Placing your watermark". */
    jobHeading: string;
    /** e.g. "Stamping". */
    jobWorkLabel: string;
    /** e.g. "The watermark couldn’t be applied." */
    errorHeading: string;
    /** Leaves the error and goes back to the controls. */
    editLabel: string;
    /** Height the `below` slot needs from 1024px, so the controls still fit on screen. */
    belowHeight?: string;
    /** `paper` is drawn on, not looked at: a wash covers it instead of dimming it. */
    surface?: 'photo' | 'paper';
  }>(),
  { mediaKey: undefined, pending: null, belowHeight: '0rem', surface: 'photo' },
);

defineEmits<{ retry: []; edit: [] }>();

defineSlots<{
  drop?: () => unknown;
  media: () => unknown;
  /** Beside the heading: a control that would cover the media on a phone. Leaves like `overlay`. */
  aside?: () => unknown;
  /** Tools that float over the media; they leave while a job or an error is on the stage. */
  overlay?: () => unknown;
  /** Between the stage and the controls: a transport, a filmstrip. */
  below?: () => unknown;
  /** From 1024px: every control in one bar. */
  inspector: () => unknown;
  /** Below 1024px: the pills that open the settings sheet, and the action. */
  pills: () => unknown;
  /** Why the action is blocked. */
  hint?: () => unknown;
  /** Above the stage: page-level notices. */
  notice?: () => unknown;
}>();

const isBelowDesktop = useMediaQuery(`(max-width: ${BREAKPOINT.DESKTOP_MIN - 1}px)`);

const job = computed(() => {
  const { state } = props;
  if (state.phase === 'running') return { stage: state.stage, elapsedMs: state.elapsedMs };
  if (state.phase === 'submitting' || state.phase === 'queued')
    return { stage: 'queued' as const, elapsedMs: 0 };
  return null;
});
const failure = computed(() => {
  const { state } = props;
  if (state.phase === 'failed') return { message: state.message, noCharge: state.noCharge };
  // Refused before it ran, so it cannot have cost anything; the message already says so.
  if (state.phase === 'rejected') return { message: state.message, noCharge: true };
  return null;
});

const isPaper = computed(() => props.surface === 'paper');
const isCovered = computed(() => Boolean(job.value || failure.value));

const mediaOpacity = computed(() => {
  // Any opacity below 1 would isolate the sketch's blend from the paper under it.
  if (isPaper.value) return 'tw-opacity-100';
  if (isCovered.value) return 'tw-opacity-20';
  return props.pending ? 'tw-opacity-50' : 'tw-opacity-100';
});

const stageBox = useTemplateRef<HTMLElement>('stageBox');
const noticeSlot = useTemplateRef<HTMLElement>('noticeSlot');
const dropLayer = useTemplateRef<HTMLElement>('dropLayer');
const aside = useTemplateRef<HTMLElement>('aside');
useStageFocus({
  stage: stageBox,
  notices: noticeSlot,
  aside,
  changes: [
    () => props.hasMedia,
    () => props.mediaKey,
    () => Boolean(props.pending),
    () => Boolean(job.value),
    () => Boolean(failure.value),
  ],
  // An empty stage has one thing to do: choose a file.
  preferred: () =>
    props.hasMedia || isCovered.value ? null : dropLayer.value?.querySelector('button'),
});
</script>

<template>
  <div
    v-bind="{ [DOCK_SOURCE_ATTR]: '' }"
    class="tw-flex tw-min-w-0 tw-flex-col tw-gap-3.5"
    :style="{ '--stage-below': belowHeight }"
    data-testid="tool-stage"
  >
    <header class="tw-relative">
      <p
        class="tw-m-0 tw-text-[0.71875rem] tw-font-semibold tw-uppercase tw-tracking-[0.14em] tw-text-accent-text"
      >
        Tools
      </p>
      <h1
        class="tw-m-0 tw-font-display tw-text-[1.75rem] tw-font-normal tw-leading-tight tw-text-ink-primary"
      >
        {{ title }}
      </h1>
      <p class="tw-m-0 tw-mt-1 tw-text-sm tw-text-ink-muted" :class="isPaper && 'paper-lede'">
        {{ lede }}
      </p>
      <div
        v-if="$slots.aside"
        ref="aside"
        class="tw-absolute tw-right-0 tw-top-0"
        :class="[FADE_CLASS, isCovered ? 'tw-opacity-0' : 'tw-opacity-100']"
        :inert="isCovered"
      >
        <slot name="aside" />
      </div>
    </header>

    <div ref="noticeSlot" class="stage-notice empty:tw-hidden"><slot name="notice" /></div>

    <div
      ref="stageBox"
      v-bind="{ [FOCUS_TARGET_ATTR]: '' }"
      role="group"
      tabindex="-1"
      :aria-label="`${title} stage`"
      class="stage-box focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent tw-relative tw-aspect-video tw-w-full tw-shrink-0 tw-overflow-hidden tw-rounded-card-lg tw-bg-surface-2"
      :class="isPaper && 'stage-box--paper'"
      data-testid="tool-stage-box"
    >
      <Transition
        :enter-active-class="FADE_CLASS"
        :leave-active-class="FADE_CLASS"
        enter-from-class="tw-opacity-0"
        leave-to-class="tw-opacity-0"
      >
        <div v-if="hasMedia" key="media" class="tw-absolute tw-inset-0">
          <div
            class="tw-h-full tw-w-full"
            :class="[FADE_CLASS, mediaOpacity]"
            :inert="isCovered || Boolean(pending)"
          >
            <slot name="media" />
          </div>
        </div>
        <div v-else key="drop" ref="dropLayer" class="tw-absolute tw-inset-0">
          <slot name="drop" />
        </div>
      </Transition>

      <template v-if="isPaper">
        <span
          class="tw-pointer-events-none tw-absolute tw-inset-0 tw-bg-[rgb(var(--tw-scrim)/0.28)]"
          :class="[FADE_CLASS, isCovered ? 'tw-opacity-100' : 'tw-opacity-0']"
          aria-hidden="true"
        />
        <div
          class="tw-pointer-events-none tw-absolute tw-inset-0"
          :class="[FADE_CLASS, isCovered ? 'tw-opacity-0' : 'tw-opacity-100']"
          :inert="isCovered"
        >
          <slot name="overlay" />
        </div>
      </template>

      <Transition
        :enter-active-class="CARD_CLASS"
        :leave-active-class="FADE_CLASS"
        enter-from-class="tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0"
        leave-to-class="tw-opacity-0"
      >
        <div
          v-if="job"
          key="job"
          class="tw-absolute tw-inset-0 tw-grid tw-place-items-center tw-p-4 sm:tw-p-6"
        >
          <ToolJobCard
            :stage="job.stage"
            :elapsed-ms="job.elapsedMs"
            :heading="jobHeading"
            :work-label="jobWorkLabel"
          />
        </div>
        <div
          v-else-if="pending"
          key="upload"
          class="tw-absolute tw-inset-x-0 tw-bottom-0 tw-flex tw-justify-center tw-p-4 sm:tw-pb-6"
        >
          <ToolUploadCard
            :name="pending.name"
            :size-bytes="pending.sizeBytes"
            :max-bytes="maxUploadBytes"
          />
        </div>
      </Transition>

      <!-- StudioErrorState brings its own arrival (M11). -->
      <div
        v-if="failure"
        class="tw-absolute tw-inset-0 tw-grid tw-place-items-center tw-overflow-y-auto tw-p-2 sm:tw-p-6"
      >
        <StudioErrorState
          class="tw-w-full tw-max-w-[28.75rem]"
          :heading="errorHeading"
          :message="failure.message"
          :no-charge="failure.noCharge"
          :secondary-label="editLabel"
          @action="$emit('retry')"
          @secondary="$emit('edit')"
        />
      </div>
    </div>

    <slot name="below" />

    <div v-if="isBelowDesktop" data-testid="tool-pills" class="tw-flex tw-flex-col tw-gap-3">
      <slot name="pills" />
    </div>
    <div
      v-else
      data-testid="tool-inspector"
      :class="
        !isPaper &&
        'tw-flex tw-flex-wrap tw-items-end tw-gap-x-5 tw-gap-y-4 tw-rounded-card-lg tw-bg-canvas tw-px-4 tw-py-3.5 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-hairline'
      "
    >
      <slot name="inspector" />
    </div>
    <slot name="hint" />
  </div>
</template>

<style scoped>
/* The controls below always stay on screen, however wide the window is. */
@media (min-width: 1024px) {
  .stage-box {
    max-height: max(
      16.25rem,
      calc(100dvh - 24.25rem - var(--stage-below) - var(--tw-player-offset))
    );
  }

  /* One slim bar below, and never shorter than the tool rail. */
  .stage-box--paper {
    max-height: max(24rem, calc(100dvh - 22.5rem - var(--tw-player-offset)));
  }

  .stage-notice:not(:empty) + .stage-box {
    max-height: max(16.25rem, calc(100dvh - 30rem - var(--stage-below) - var(--tw-player-offset)));
  }
}

@media (min-width: 640px) {
  .stage-box--paper {
    min-height: 24rem;
  }
}

/*
 * Portrait on a phone, but never taller than the space between the heading and the sticky action
 * bar, or the tool rail would start underneath it. svh, not dvh: the paper must not resize while
 * someone draws. SketchCanvas reads the same height to stay square; the floor leaves it 12rem.
 */
@media (max-width: 639.98px) {
  .stage-box--paper {
    --paper-heading: 6.75rem;
    --paper-max-height: max(
      16.75rem,
      calc(
        100svh - var(--app-header-h, 4rem) - var(--paper-heading) - var(--paper-notice, 0rem) -
          0.75rem - var(--tw-action-bar-offset) - var(--tw-player-offset)
      )
    );

    aspect-ratio: 3 / 4;
    max-height: var(--paper-max-height);
  }
}

/*
 * A two-line notice pushes the paper down; while there is something to draw with, the paper gives
 * that height back. A shorter phone is at the floor already, so there the rail needs a scroll.
 */
@media (max-width: 639.98px) and (min-height: 800px) {
  .stage-notice:not(:empty) + .stage-box--paper:has([data-testid='sketch-toolbar']) {
    --paper-notice: 8.5rem;
  }
}

/* On a short phone the drawing needs the line the lede takes. */
@media (max-width: 639.98px) and (max-height: 799px) {
  .paper-lede {
    display: none;
  }

  .stage-box--paper {
    --paper-heading: 5.25rem;
  }
}

.stage-box::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px rgb(var(--tw-hairline));
  content: '';
  pointer-events: none;
}

/* On a phone the error needs more height than the photo does. */
@media (max-width: 639.98px) {
  .stage-box:not(.stage-box--paper):has([data-testid='studio-error-state']) {
    aspect-ratio: auto;
    height: 15rem;
  }
}
</style>
