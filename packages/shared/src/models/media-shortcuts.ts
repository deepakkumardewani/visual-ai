/** Single source of truth for media keyboard shortcuts; the help popover renders this list. */

/** Named keys the UI renders per platform; any other token is shown as the literal character. */
export const SHORTCUT_KEY_TOKENS = [
  'mod',
  'shift',
  'enter',
  'escape',
  'left',
  'right',
  'space',
] as const;
export type ShortcutKeyToken = (typeof SHORTCUT_KEY_TOKENS)[number];

export const SHORTCUT_GROUPS = ['Playback', 'Region', 'Editing', 'General'] as const;
export type ShortcutGroup = (typeof SHORTCUT_GROUPS)[number];

export interface MediaShortcut {
  id: string;
  /** Value of `KeyboardEvent.key` (letters lower-case); `Mod` means Cmd on macOS, Ctrl elsewhere. */
  key: string;
  /** Structured key parts for display: a `ShortcutKeyToken` or a literal character such as "Z". */
  keys: readonly string[];
  group: ShortcutGroup;
  description: string;
  /** Modifier shortcuts stay active while typing; single keys do not. */
  modifier: boolean;
}

export const MEDIA_SHORTCUTS: readonly MediaShortcut[] = [
  {
    id: 'play-pause',
    key: ' ',
    keys: ['space'],
    group: 'Playback',
    description: 'Play or pause',
    modifier: false,
  },
  {
    id: 'seek-back',
    key: 'ArrowLeft',
    keys: ['left'],
    group: 'Playback',
    description: 'Seek back 5 seconds',
    modifier: false,
  },
  {
    id: 'seek-forward',
    key: 'ArrowRight',
    keys: ['right'],
    group: 'Playback',
    description: 'Seek forward 5 seconds',
    modifier: false,
  },
  {
    id: 'mute',
    key: 'm',
    keys: ['M'],
    group: 'Playback',
    description: 'Mute or unmute',
    modifier: false,
  },
  {
    id: 'loop',
    key: 'l',
    keys: ['L'],
    group: 'Playback',
    description: 'Turn loop on or off',
    modifier: false,
  },
  {
    id: 'region-start',
    key: '[',
    keys: ['['],
    group: 'Region',
    description: 'Set region start',
    modifier: false,
  },
  {
    id: 'region-end',
    key: ']',
    keys: [']'],
    group: 'Region',
    description: 'Set region end',
    modifier: false,
  },
  {
    id: 'generate',
    key: 'Mod+Enter',
    keys: ['mod', 'enter'],
    group: 'Editing',
    description: 'Generate',
    modifier: true,
  },
  {
    id: 'undo',
    key: 'Mod+z',
    keys: ['mod', 'Z'],
    group: 'Editing',
    description: 'Undo',
    modifier: true,
  },
  {
    id: 'redo',
    key: 'Mod+Shift+z',
    keys: ['mod', 'shift', 'Z'],
    group: 'Editing',
    description: 'Redo',
    modifier: true,
  },
  {
    id: 'close',
    key: 'Escape',
    keys: ['escape'],
    group: 'General',
    description: 'Close the open panel',
    modifier: false,
  },
  {
    id: 'help',
    key: '?',
    keys: ['?'],
    group: 'General',
    description: 'Show keyboard shortcuts',
    modifier: false,
  },
];

/** The slice of an element this check reads, so it works without DOM typings. */
export interface TypingTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
}

const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT'];
const TYPING_SELECTOR = '[contenteditable="true"], .ProseMirror';

export interface TypingContextInput {
  target: TypingTargetLike | null;
  /** True while an AppModal is open; it owns the keyboard. */
  modalOpen: boolean;
  /** Mod+Enter keeps working inside fields and modals. */
  isModEnter?: boolean;
}

/** True when a single-key shortcut must be ignored. Mod+Enter is always exempt. */
export function isTypingContext({
  target,
  modalOpen,
  isModEnter = false,
}: TypingContextInput): boolean {
  if (isModEnter) return false;
  if (modalOpen) return true;
  if (!target) return false;
  if (target.tagName && TYPING_TAGS.includes(target.tagName.toUpperCase())) return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest?.(TYPING_SELECTOR));
}
