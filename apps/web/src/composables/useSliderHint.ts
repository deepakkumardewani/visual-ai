import { gsap } from 'gsap';
import { onBeforeUnmount, onMounted, type Ref } from 'vue';

import { useReducedMotion } from '@/composables/useReducedMotion';

/** Handle travel of the one-time nudge: rest, left, right, rest. */
const HINT_STOPS = [38, 62, 50] as const;
const HINT_START = 50;
const HINT_SEGMENT_SECONDS = [0.3, 0.5, 0.4] as const;
const HINT_EASE = 'expo.out';
const VISIBLE_RATIO = 0.6;
const STORAGE_PREFIX = 'visual-ai:slider-hint:';

interface SliderHintOptions {
  /** Element observed for first visibility; pointer and key input on it cancel the hint. */
  target: Ref<HTMLElement | null>;
  /** Moves the handle to a percentage; a no-op when no slider is mounted. */
  setValue: (percent: number) => void;
  /** One hint per key (the feature) per session. */
  key: string;
  /** Hint only makes sense for compare samples. */
  enabled: () => boolean;
}

function alreadyPlayed(key: string): boolean {
  try {
    return sessionStorage.getItem(STORAGE_PREFIX + key) === '1';
  } catch {
    return false;
  }
}

function markPlayed(key: string): void {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, '1');
  } catch {
    // Storage can be blocked; the in-memory flag in the closure still prevents a replay.
  }
}

/**
 * One nudge of the compare handle (50, 38, 62, 50 over about 1.2s) the first time the stage is
 * visible. Never replays, cancels on the first pointer or key input, and is skipped entirely
 * under reduced motion.
 */
export function useSliderHint({ target, setValue, key, enabled }: SliderHintOptions): void {
  const reduced = useReducedMotion();
  let observer: IntersectionObserver | null = null;
  let timeline: gsap.core.Timeline | null = null;
  let done = false;

  function finish() {
    done = true;
    observer?.disconnect();
    observer = null;
    markPlayed(key);
  }

  function cancel() {
    if (!timeline) return;
    timeline.kill();
    timeline = null;
    setValue(HINT_START);
  }

  function play() {
    if (done || !enabled()) return;
    finish();
    if (reduced.value) return;

    const proxy = { value: HINT_START };
    timeline = gsap.timeline({ onComplete: () => (timeline = null) });
    HINT_STOPS.forEach((stop, i) => {
      timeline?.to(proxy, {
        value: stop,
        duration: HINT_SEGMENT_SECONDS[i],
        ease: HINT_EASE,
        onUpdate: () => setValue(proxy.value),
      });
    });
  }

  onMounted(() => {
    const el = target.value;
    if (!el || alreadyPlayed(key)) {
      done = true;
      return;
    }
    el.addEventListener('pointerdown', cancel);
    el.addEventListener('keydown', cancel);
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) play();
      },
      { threshold: VISIBLE_RATIO },
    );
    observer.observe(el);
  });

  onBeforeUnmount(() => {
    timeline?.kill();
    observer?.disconnect();
    target.value?.removeEventListener('pointerdown', cancel);
    target.value?.removeEventListener('keydown', cancel);
  });
}
