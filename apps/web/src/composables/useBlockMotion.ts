import { nextTick, type Ref } from 'vue';

import { useMotion } from '@/composables/useDashboardMotion';

import { MOTION_EASE } from '@/utils/motionTokens';

const BLOCK_SELECTOR = '[data-block-id]';
const ARRIVAL_SHIFT_PX = 8;

/** Lyric blocks slide to their new slot (M20) and arrive with a short rise (M21). */
export function useBlockMotion(list: Readonly<Ref<HTMLElement | null>>) {
  const motion = useMotion();

  const blocks = () => Array.from(list.value?.querySelectorAll<HTMLElement>(BLOCK_SELECTOR) ?? []);
  const topOf = (el: HTMLElement) => el.getBoundingClientRect().top;

  function slide(el: HTMLElement, fromTop: number) {
    const distance = fromTop - topOf(el);
    if (!distance || !motion.allowTransforms.value) return;
    el.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }], {
      duration: motion.duration('base'),
      easing: MOTION_EASE,
    });
  }

  function arrive(el: HTMLElement) {
    const transform = motion.allowTransforms.value ? `translateY(${ARRIVAL_SHIFT_PX}px)` : 'none';
    el.animate(
      [
        { opacity: 0, transform },
        { opacity: 1, transform: 'none' },
      ],
      { duration: motion.duration('base'), easing: MOTION_EASE },
    );
  }

  /** Runs a change to the blocks, then animates every block from where it was. */
  async function animateChange(change: () => void) {
    const tops = new Map(blocks().map((el) => [el.dataset.blockId, topOf(el)]));
    change();
    await nextTick();
    for (const el of blocks()) {
      const previousTop = tops.get(el.dataset.blockId);
      if (previousTop === undefined) arrive(el);
      else slide(el, previousTop);
    }
  }

  return { animateChange };
}
