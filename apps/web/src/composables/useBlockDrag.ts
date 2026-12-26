import { onScopeDispose, ref, type Ref } from 'vue';

const BLOCK_SELECTOR = '[data-block-id]';

interface Drag {
  id: string;
  el: HTMLElement;
  startY: number;
  /** Middle of every block at pickup, in document order. */
  middles: number[];
  from: number;
  /** Untagged opening lines stay first, so nothing may be dropped above them. */
  first: number;
  to: number;
}

export interface BlockDragOptions {
  list: Readonly<Ref<HTMLElement | null>>;
  firstMovable: () => number;
  /** Runs while the block still sits under the pointer, so it can settle from there. */
  onDrop: (id: string, offset: number, release: () => void) => void;
}

/** Pointer reordering for lyric blocks: mouse, pen and touch share one path. */
export function useBlockDrag({ list, firstMovable, onDrop }: BlockDragOptions) {
  const draggingId = ref<string | null>(null);
  /** Slot the block would take if dropped now. */
  const dropIndex = ref<number | null>(null);
  let drag: Drag | null = null;

  function start(event: PointerEvent, id: string) {
    if (event.button !== 0 || !list.value) return;
    const blocks = Array.from(list.value.querySelectorAll<HTMLElement>(BLOCK_SELECTOR));
    const from = blocks.findIndex((el) => el.dataset.blockId === id);
    if (from === -1) return;
    const middles = blocks.map((el) => {
      const { top, height } = el.getBoundingClientRect();
      return top + height / 2;
    });
    drag = {
      id,
      el: blocks[from],
      startY: event.clientY,
      middles,
      from,
      first: firstMovable(),
      to: from,
    };
    window.addEventListener('pointermove', track);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', cancel);
  }

  function track(event: PointerEvent) {
    if (!drag) return;
    event.preventDefault();
    const { el, startY, middles, from, first } = drag;
    const distance = event.clientY - startY;
    draggingId.value = drag.id;
    // Written straight to the element: a render per pointer move would lag behind the finger.
    el.style.transform = `translateY(${distance}px)`;
    const middle = middles[from] + distance;
    const passed = middles.filter((other, index) => index !== from && other < middle).length;
    drag.to = Math.max(passed, first);
    dropIndex.value = drag.to === from ? null : drag.to;
  }

  function stop() {
    window.removeEventListener('pointermove', track);
    window.removeEventListener('pointerup', drop);
    window.removeEventListener('pointercancel', cancel);
    drag = null;
    draggingId.value = null;
    dropIndex.value = null;
  }

  function drop() {
    if (!drag) return;
    const { id, el, from, to } = drag;
    stop();
    onDrop(id, to - from, () => {
      el.style.transform = '';
    });
  }

  function cancel() {
    if (drag) drag.el.style.transform = '';
    stop();
  }

  onScopeDispose(cancel);

  return { draggingId, dropIndex, start };
}
