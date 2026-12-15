import { computed, reactive } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const reducedMotionRef = reactive({ value: false });

vi.mock('@/composables/useReducedMotion', () => ({
  useReducedMotion: () => computed(() => reducedMotionRef.value),
}));

import { useDashboardMotion, useMotion } from '@/composables/useDashboardMotion';

describe('useDashboardMotion', () => {
  beforeEach(() => {
    reducedMotionRef.value = false;
  });

  it('returns transform-based press feedback when motion is allowed', () => {
    const motion = useDashboardMotion();

    expect(motion.pressable.value).toContain('active:tw-scale-[0.98]');
    expect(motion.chevronTransition.value).toContain('tw-transition-transform');
    expect(motion.imageHoverZoom.value).toContain('group-hover:tw-scale-[1.02]');
  });

  it('falls back to static feedback when reduced motion is preferred', () => {
    reducedMotionRef.value = true;
    const motion = useDashboardMotion();

    expect(motion.reducedMotion.value).toBe(true);
    expect(motion.pressable.value).toContain('active:tw-opacity-90');
    expect(motion.pressable.value).not.toContain('active:tw-scale');
    expect(motion.chevronTransition.value).toBe('');
    expect(motion.imageHoverZoom.value).toBe('');
    expect(motion.cardHover.value).toBe('');
  });

  it('always keeps fast color transitions with motion-reduce guard', () => {
    const motion = useDashboardMotion();

    expect(motion.interactiveTransition.value).toContain('tw-duration-fast');
    expect(motion.interactiveTransition.value).toContain('motion-reduce:tw-transition-none');
  });
});

describe('useDashboardMotion image-card classes', () => {
  beforeEach(() => {
    reducedMotionRef.value = false;
  });

  it('adds hover, zoom, overlay and action motion when motion is allowed', () => {
    const motion = useDashboardMotion();

    expect(motion.cardHover.value).toContain('hover:tw-shadow-elevated');
    expect(motion.imageCard.value).toContain('active:tw-scale-[0.985]');
    expect(motion.imageCardZoom.value).toContain('group-hover:tw-scale-[1.03]');
    expect(motion.imageCardOverlay.value).toContain('tw-transition-opacity');
    expect(motion.imageCardActions.value).toContain('tw-transition-transform');
  });

  it('keeps only the static reveal classes under reduced motion', () => {
    reducedMotionRef.value = true;
    const motion = useDashboardMotion();

    expect(motion.imageCard.value).toContain('hover:tw-shadow-elevated');
    expect(motion.imageCard.value).not.toContain('tw-transition');
    expect(motion.imageCardZoom.value).toBe('');
    expect(motion.imageCardOverlay.value).toContain('group-hover:tw-opacity-100');
    expect(motion.imageCardOverlay.value).not.toContain('tw-transition');
    expect(motion.imageCardActions.value).toContain('group-hover:[&>*]:tw-opacity-100');
    expect(motion.imageCardActions.value).not.toContain('tw-transition');
  });
});

describe('useMotion', () => {
  beforeEach(() => {
    reducedMotionRef.value = false;
  });

  it('allows transforms and staggers and returns the named durations when motion is on', () => {
    const motion = useMotion();

    expect(motion.allowTransforms.value).toBe(true);
    expect(motion.allowStagger.value).toBe(true);
    expect(motion.duration('fast')).toBe(160);
    expect(motion.duration('base')).toBe(260);
    expect(motion.duration('slow')).toBe(380);
  });

  it('disallows transforms and staggers and caps duration at 150ms under reduced motion', () => {
    reducedMotionRef.value = true;
    const motion = useMotion();

    expect(motion.allowTransforms.value).toBe(false);
    expect(motion.allowStagger.value).toBe(false);
    expect(motion.duration('fast')).toBe(150);
    expect(motion.duration('base')).toBe(150);
    expect(motion.duration('slow')).toBe(150);
  });

  it('reacts when the preference changes after creation', () => {
    const motion = useMotion();
    expect(motion.allowTransforms.value).toBe(true);
    reducedMotionRef.value = true;
    expect(motion.allowTransforms.value).toBe(false);
  });

  it('staggers at 80ms per item for small lists', () => {
    const motion = useMotion();

    expect([0, 1, 2].map((i) => motion.staggerDelay(i, 3))).toEqual([0, 80, 160]);
  });

  it('shrinks the step so the whole sequence stays within 400ms', () => {
    const motion = useMotion();

    expect(motion.staggerDelay(10, 11)).toBe(400);
    expect(motion.staggerDelay(19, 20)).toBeLessThanOrEqual(400);
    expect(motion.staggerDelay(0, 20)).toBe(0);
  });

  it('returns no delay for a single item or an empty list', () => {
    const motion = useMotion();

    expect(motion.staggerDelay(0, 1)).toBe(0);
    expect(motion.staggerDelay(0, 0)).toBe(0);
  });

  it('returns no delay under reduced motion', () => {
    reducedMotionRef.value = true;
    const motion = useMotion();

    expect(motion.staggerDelay(3, 6)).toBe(0);
  });
});
