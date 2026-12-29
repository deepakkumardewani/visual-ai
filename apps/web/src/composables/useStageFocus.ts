import { onBeforeUpdate, onUpdated, type Ref, watch, type WatchSource } from 'vue';

interface StageFocusOptions {
  /** The stage itself; it needs `tabindex="-1"` to take focus. */
  stage: Readonly<Ref<HTMLElement | null>>;
  /** Everything that can take the focused control off the stage. */
  changes: WatchSource[];
  /** Controls outside the stage that leave with it, so their focus goes to the stage too. */
  aside?: Readonly<Ref<HTMLElement | null>>;
  /** Holds messages beside the stage whose own buttons dismiss them. */
  notices?: Readonly<Ref<HTMLElement | null>>;
  /** Where to go instead of the stage itself, if there is somewhere better. */
  preferred?: () => HTMLElement | null | undefined;
}

/**
 * Buttons on a stage often remove themselves ("Try again", "Remove photo"), which would drop
 * keyboard focus to the top of the page. Focus that was on the stage stays on it.
 */
export function useStageFocus({ stage, changes, aside, notices, preferred }: StageFocusOptions) {
  let hadFocus = false;
  let noticeControl: Element | null = null;

  function focusStage() {
    const target = preferred?.() ?? stage.value;
    target?.focus({ preventScroll: true });
  }

  // Before the DOM changes, while the pressed button still exists.
  watch(changes, () => {
    const focused = document.activeElement;
    hadFocus = [stage, aside].some((area) => area?.value?.contains(focused));
  });

  // In the same flush, so a page that awaits `nextTick` can still send focus somewhere else.
  watch(
    changes,
    () => {
      if (hadFocus) focusStage();
    },
    { flush: 'post' },
  );

  // Notices are slot content with no state of their own here, so follow the control itself.
  onBeforeUpdate(() => {
    const focused = document.activeElement;
    noticeControl = notices?.value?.contains(focused) ? focused : null;
  });
  onUpdated(() => {
    if (noticeControl && !noticeControl.isConnected) focusStage();
    noticeControl = null;
  });
}
