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
