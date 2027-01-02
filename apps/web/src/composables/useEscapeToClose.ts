import { useEventListener } from '@vueuse/core';
import type { Ref } from 'vue';

/**
 * Closes an open panel on Escape wherever focus is. It listens on the document because a click
 * can leave focus on <body>, where a handler on the panel would never see the key.
 * `close` is expected to return focus to the trigger.
 */
export function useEscapeToClose(isOpen: Readonly<Ref<boolean>>, close: () => void) {
  useEventListener(document, 'keydown', (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !isOpen.value) return;
    event.preventDefault();
    close();
  });
}
