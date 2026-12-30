import { onLongPress, useEventListener } from '@vueuse/core';
import { computed, ref, type ComputedRef, type Ref } from 'vue';

const ITEM_SELECTOR = '[data-asset-id]';
/** Controls that keep their own job in select mode: favorite, more, and the title editor. */
const PASS_THROUGH_SELECTOR = '[aria-haspopup="menu"], [aria-pressed], input';
const LONG_PRESS_MS = 500;

interface LibrarySelectionOptions {
  /** False on a studio pane, which has no select mode. */
  enabled: () => boolean;
  /** The element around the list; its clicks become selections while selecting. */
  list: Ref<HTMLElement | null>;
  /** Ids in the order they are drawn, so a Shift range matches what the eye sees. */
  shownIds: ComputedRef<readonly string[]>;
  selectedIds: Ref<ReadonlySet<string>>;
  /** A dialog, menu or editor is open: Esc belongs to it. */
  isOverlayOpen: () => boolean;
  onStart?: () => void;
  /** Replaces the plain exit on Esc, for a host that also has to place focus. */
  onEscape?: () => void;
}

function itemIdOf(target: EventTarget | null): string | null {
  if (!(target instanceof Element) || target.closest(PASS_THROUGH_SELECTOR)) return null;
  return target.closest<HTMLElement>(ITEM_SELECTOR)?.dataset.assetId || null;
}

/** Select mode of the library: checkbox, long-press, Shift-click range and Esc (R47). */
export function useLibrarySelection(options: LibrarySelectionOptions) {
  const { enabled, list, shownIds, selectedIds, isOverlayOpen, onStart } = options;
  const isSelecting = ref(false);
  let anchorId: string | null = null;
  /** The release after a long-press also clicks, which would undo the selection. */
  let shouldSkipClick = false;

  /** A search or filter can hide a selected item; a hidden item is never acted on. */
  const activeIds = computed<ReadonlySet<string>>(
    () => new Set(shownIds.value.filter((id) => selectedIds.value.has(id))),
  );

  function start() {
    isSelecting.value = true;
    onStart?.();
  }

  function exit() {
    isSelecting.value = false;
    selectedIds.value = new Set();
    anchorId = null;
  }

  function toggle(id: string) {
    const next = new Set(activeIds.value);
    if (!next.delete(id)) next.add(id);
    selectedIds.value = next;
    anchorId = id;
  }

  function selectRange(id: string) {
    const from = anchorId ? shownIds.value.indexOf(anchorId) : -1;
    const to = shownIds.value.indexOf(id);
    if (from === -1 || to === -1) {
      toggle(id);
      return;
    }
    const range = shownIds.value.slice(Math.min(from, to), Math.max(from, to) + 1);
    selectedIds.value = new Set([...activeIds.value, ...range]);
  }

  /** Bound in the capture phase, so a row neither plays nor opens while selecting. */
  function onListClick(event: MouseEvent) {
    if (!enabled()) return;
    if (shouldSkipClick) {
      shouldSkipClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!isSelecting.value && !event.shiftKey) return;
    const id = itemIdOf(event.target);
    if (!id || !shownIds.value.includes(id)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!isSelecting.value) start();
    if (event.shiftKey) selectRange(id);
    else toggle(id);
  }

  onLongPress(
    list,
    (event) => {
      const id = itemIdOf(event.target);
      if (!enabled() || isSelecting.value || !id || !shownIds.value.includes(id)) return;
      shouldSkipClick = true;
      start();
      toggle(id);
    },
    { delay: LONG_PRESS_MS },
  );
  useEventListener(list, 'pointerdown', () => {
    shouldSkipClick = false;
  });

  // Read before the overlay's own Esc handler closes it, acted on after.
  let didOverlayOwnEscape = false;
  useEventListener(
    window,
    'keydown',
    (event) => {
      if (event.key === 'Escape') didOverlayOwnEscape = isOverlayOpen();
    },
    { capture: true },
  );
  useEventListener(window, 'keydown', (event) => {
    if (event.key !== 'Escape' || !isSelecting.value) return;
    if (!didOverlayOwnEscape && !event.defaultPrevented) (options.onEscape ?? exit)();
  });

  return { isSelecting, activeIds, start, exit, onListClick };
}
