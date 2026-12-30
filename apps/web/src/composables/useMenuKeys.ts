import type { Ref } from 'vue';

const ENABLED_ITEM_SELECTOR = '[role="menuitem"]:not([disabled])';

type MenuStep = 'first' | 'last' | 'next' | 'previous';

const STEP_BY_KEY: Record<string, MenuStep> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
};

/** Keyboard behaviour of a `role="menu"` panel: arrows, Home and End move, Tab closes. */
export function useMenuKeys(panel: Ref<HTMLElement | null>, close: () => void) {
  function focusStep(step: MenuStep, options?: FocusOptions) {
    const items = Array.from(
      panel.value?.querySelectorAll<HTMLElement>(ENABLED_ITEM_SELECTOR) ?? [],
    );
    if (!items.length) return;
    const last = items.length - 1;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const index = {
      first: 0,
      last,
      next: current === last ? 0 : current + 1,
      previous: current <= 0 ? last : current - 1,
    }[step];
    items[index]?.focus(options);
  }

  function onMenuKeydown(event: KeyboardEvent) {
    // Tab leaves the menu; the host returns focus to the trigger, so it continues from a known place.
    if (event.key === 'Tab') {
      event.preventDefault();
      close();
      return;
    }
    const step = STEP_BY_KEY[event.key];
    if (!step) return;
    event.preventDefault();
    focusStep(step);
  }

  return {
    // On open the panel may not be in place yet, so the page must not scroll to it. Later steps do
    // scroll: a panel taller than the screen has to bring the focused item into view.
    focusFirst: () => focusStep('first', { preventScroll: true }),
    onMenuKeydown,
  };
}
