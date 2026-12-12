<script setup lang="ts">
import { gsap } from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useReducedMotion } from '@/composables/useReducedMotion';

import { aspectFrameSize } from '@/utils/aspectFrame';

const props = defineProps<{
  /** Ratio title being previewed ("16:9", "auto"). */
  title: string;
  /** Friendly name shown under the stage. */
  name: string;
}>();

const STAGE_BOX = { width: 240, height: 132, padding: 14 };
const MORPH_DURATION_S = 0.38;
const MORPH_EASE = 'expo.out';
const FRAME_RADIUS = 8;

const reducedMotion = useReducedMotion();
const frameRef = ref<SVGRectElement | null>(null);

const frame = computed(() => aspectFrameSize(props.title, STAGE_BOX));
const isAuto = computed(() => props.title === 'auto');

function applyFrame(animate: boolean) {
  const el = frameRef.value;
  if (!el) return;
  const { x, y, width, height } = frame.value;
  if (!animate || reducedMotion.value) {
    gsap.killTweensOf(el);
    gsap.set(el, { attr: { x, y, width, height } });
    return;
  }
  // overwrite:auto retargets the running tween so sweeping across chips never jumps.
  gsap.to(el, {
    attr: { x, y, width, height },
    duration: MORPH_DURATION_S,
    ease: MORPH_EASE,
    overwrite: 'auto',
  });
}

onMounted(() => applyFrame(false));
watch(frame, () => applyFrame(true));

onBeforeUnmount(() => {
  if (frameRef.value) gsap.killTweensOf(frameRef.value);
});
</script>

<template>
  <div class="aspect-preview" data-testid="aspect-preview">
    <svg
      class="aspect-preview__stage"
      :viewBox="`0 0 ${STAGE_BOX.width} ${STAGE_BOX.height}`"
      role="img"
      :aria-label="`${name} ${title} preview`"
    >
      <line
        class="aspect-preview__guide"
        :x1="STAGE_BOX.width / 2"
        y1="0"
        :x2="STAGE_BOX.width / 2"
        :y2="STAGE_BOX.height"
      />
      <line
        class="aspect-preview__guide"
        x1="0"
        :y1="STAGE_BOX.height / 2"
        :x2="STAGE_BOX.width"
        :y2="STAGE_BOX.height / 2"
      />
      <!-- x/y/width/height are owned by GSAP after mount; a reactive binding would jump to the end state. -->
      <rect
        ref="frameRef"
        data-testid="aspect-preview-frame"
        class="aspect-preview__frame"
        :class="{ 'aspect-preview__frame--auto': isAuto }"
        :rx="FRAME_RADIUS"
      />
    </svg>
    <Transition name="aspect-label" mode="out-in">
      <p :key="title" class="aspect-preview__label" data-testid="aspect-preview-label">
        <span class="aspect-preview__name">{{ name }}</span>
        <span v-if="!isAuto" class="aspect-preview__ratio">{{ title }}</span>
      </p>
    </Transition>
  </div>
</template>

<style scoped>
.aspect-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.aspect-preview__stage {
  width: 100%;
  height: auto;
  border-radius: 0.5rem;
  background: rgb(var(--tw-surface-2));
}

.aspect-preview__guide {
  stroke: rgb(var(--tw-ink-muted));
  stroke-width: 1;
  stroke-dasharray: 2 4;
  opacity: 0.14;
}

.aspect-preview__frame {
  fill: rgb(var(--tw-surface-3));
  stroke: rgb(var(--tw-ink));
  stroke-width: 2;
}

.aspect-preview__frame--auto {
  stroke-dasharray: 6 5;
}

.aspect-preview__label {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  min-height: 1.25rem;
  margin: 0;
  font-size: 0.8125rem;
  color: rgb(var(--tw-ink));
  line-height: 1.25rem;
}

.aspect-preview__name {
  font-weight: 600;
}

.aspect-preview__ratio {
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}

.aspect-label-enter-active {
  transition:
    opacity 200ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.aspect-label-leave-active {
  transition:
    opacity 160ms ease-in,
    transform 160ms ease-in;
}

.aspect-label-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.aspect-label-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
  .aspect-label-enter-active,
  .aspect-label-leave-active {
    transition: opacity 120ms linear;
  }

  .aspect-label-enter-from,
  .aspect-label-leave-to {
    transform: none;
  }
}
</style>
