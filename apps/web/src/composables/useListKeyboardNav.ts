import { onBeforeUnmount, onMounted } from 'vue';

/** Gmail-style j/k, plus the vertical arrows. */
const STEP_BY_KEY: Record<string, number> = { j: 1, k: -1, ArrowDown: 1, ArrowUp: -1 };

const TYPING_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';
/** Widgets that use the arrows themselves (the status radiogroup); stepping the list would steal them. */
const ARROW_WIDGET_SELECTOR =
  '[role="radiogroup"], [role="tablist"], [role="listbox"], [role="menu"]';

function closestMatch(target: EventTarget | null, selector: string): boolean {
  return target instanceof HTMLElement && target.closest(selector) !== null;
}

function shouldIgnore(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) return true;
  if (closestMatch(event.target, TYPING_SELECTOR)) return true;
  return event.key.startsWith('Arrow') && closestMatch(event.target, ARROW_WIDGET_SELECTOR);
}

/** Calls `onStep(+1 | -1)` for j/k and ArrowDown/ArrowUp anywhere on the page, except while typing. */
export function useListKeyboardNav(onStep: (step: number) => void) {
  function onKeydown(event: KeyboardEvent) {
    const step = STEP_BY_KEY[event.key];
    if (!step || shouldIgnore(event)) return;
    event.preventDefault();
    onStep(step);
  }

  onMounted(() => window.addEventListener('keydown', onKeydown));
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
}
