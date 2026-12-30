/** True when the focused control left the page or became disabled, so focus fell to the body. */
export function isFocusLost(): boolean {
  return !document.activeElement || document.activeElement === document.body;
}

/** Moves focus to the dialog around a control that is about to be disabled, keeping its Tab trap. */
export function focusDialogOf(event: Event): void {
  const control = event.currentTarget;
  if (!(control instanceof HTMLElement)) return;
  control.closest<HTMLElement>('[role="dialog"]')?.focus();
}

/** Marks a tile's trigger with the id of the generation it belongs to. */
const TILE_TRIGGER_SELECTOR = '[data-generation-id]';
/** Marks the focusable region around the tiles; it outlives the last tile. */
const FOCUS_HOME_SELECTOR = '[data-focus-home]';

/**
 * Call while the tile is still listed. The returned function moves lost focus to the next tile,
 * else the previous one, else the region around them. One generation can fill several tiles, and
 * they all go together, so tiles with the same id are not targets.
 */
export function planFocusAfterTileRemoval(trigger: HTMLElement): () => void {
  const home = trigger.closest<HTMLElement>(FOCUS_HOME_SELECTOR);
  const triggers = Array.from(home?.querySelectorAll<HTMLElement>(TILE_TRIGGER_SELECTOR) ?? []);
  const position = triggers.indexOf(trigger);
  const neighbours = [
    ...triggers.slice(position + 1),
    ...triggers.slice(0, Math.max(position, 0)).reverse(),
  ].filter((other) => other.dataset.generationId !== trigger.dataset.generationId);

  return () => {
    // A tile that is still fading out keeps focus, and drops it to the body once it is gone.
    if (!isFocusLost() && document.activeElement !== trigger) return;
    const target = neighbours.find((neighbour) => neighbour.isConnected) ?? home;
    target?.focus();
  };
}
