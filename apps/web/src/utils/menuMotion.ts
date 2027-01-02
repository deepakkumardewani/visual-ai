/** M15: menus rise 8px to rest; 260ms in, 160ms out; opacity only at 150ms when reduced. */
export const MENU_RISE_TRANSITION = {
  enterActiveClass:
    'tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:tw-ease-studio-out-expo',
  leaveActiveClass:
    'tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:tw-ease-studio-out-expo',
  enterFromClass: 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0',
  leaveToClass: 'tw-translate-y-2 tw-opacity-0 motion-reduce:tw-translate-y-0',
} as const;

/** Header panels: drop 4px to rest in 150ms, both ways; opacity only when reduced. */
export const HEADER_PANEL_TRANSITION = {
  enterActiveClass:
    'tw-transition-[transform,opacity] tw-duration-fast tw-ease-out motion-reduce:tw-transition-opacity',
  leaveActiveClass:
    'tw-transition-[transform,opacity] tw-duration-fast tw-ease-out motion-reduce:tw-transition-opacity',
  enterFromClass: '-tw-translate-y-1 tw-opacity-0 motion-reduce:tw-translate-y-0',
  leaveToClass: '-tw-translate-y-1 tw-opacity-0 motion-reduce:tw-translate-y-0',
} as const;
