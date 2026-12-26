import { SONG_LYRICS_LIMITS } from '@visual-ai/shared';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';

import { SECTION_TAG_LINE } from '@/composables/useLyricsAssist';
import { createLogger } from '@/utils/logger';

export const LYRICS_UNDO_DEPTH = 100;
/** Keystrokes in one section closer together than this undo as one step. */
export const TYPING_COALESCE_MS = 1000;

const SECTION_SEPARATOR = '\n\n';
const COLLAPSE_STORAGE_PREFIX = 'visual-ai-song-collapsed:';
const COLLAPSED_VALUE = '1';
const UNTAGGED_LABEL = 'Lyrics';

export const SECTION_NAMES = {
  intro: 'Intro',
  verse: 'Verse',
  chorus: 'Chorus',
  bridge: 'Bridge',
  outro: 'Outro',
} as const;

export type LyricsSectionType = keyof typeof SECTION_NAMES;

const KNOWN_TAG = /^\[\s*(intro|verse|chorus|bridge|outro)(?:\s+\d+)?\s*\]/i;

const log = createLogger('useLyricsSections');

/** One slice of the lyrics; `header + lead + body + gap` is its exact source text. */
interface Block {
  id: string;
  /** Tag line without its line ending; '' for text before the first tag. */
  header: string;
  lead: string;
  body: string;
  /** Line endings up to the next section. Belongs to the position, not the content. */
  gap: string;
}

export interface LyricsSection {
  id: string;
  /** Null for untagged text and for tags other than the five known ones. */
  type: LyricsSectionType | null;
  label: string;
  body: string;
}

let blockCount = 0;
const nextId = () => `lyrics-section-${++blockCount}`;

function toBlock(chunk: string): Block {
  const gap = /(?:\r?\n)*$/.exec(chunk)?.[0] ?? '';
  const content = chunk.slice(0, chunk.length - gap.length);
  const header = SECTION_TAG_LINE.test(content.split('\n')[0]) ? /^[^\r\n]*/.exec(content)![0] : '';
  const rest = content.slice(header.length);
  const lead = header ? (/^\r?\n/.exec(rest)?.[0] ?? '') : '';
  return { id: nextId(), header, lead, body: rest.slice(lead.length), gap };
}

/** Always returns at least one block, so there is somewhere to write. */
function parse(text: string): Block[] {
  const chunks: string[] = [];
  for (const line of text.split(/(?<=\n)/)) {
    if (chunks.length === 0 || SECTION_TAG_LINE.test(line)) chunks.push(line);
    else chunks[chunks.length - 1] += line;
  }
  return chunks.map(toBlock);
}

const serialise = (blocks: readonly Block[]) =>
  blocks.map(({ header, lead, body, gap }) => header + lead + body + gap).join('');

/** Carries ids over to a re-parse from both ends, so only the parts that changed get new ones. */
function reuseIds(previous: readonly Block[], next: readonly Block[]): Block[] {
  const shared = Math.min(previous.length, next.length);
  const fromEnd = previous.length - next.length;
  let head = 0;
  while (head < shared && previous[head].header === next[head].header) head++;
  let tail = next.length;
  while (
    next.length - tail < shared - head &&
    previous[tail - 1 + fromEnd].header === next[tail - 1].header
  )
    tail--;
  return next.map((block, index) => {
    if (index < head) return { ...block, id: previous[index].id };
    return index < tail ? block : { ...block, id: previous[index + fromEnd].id };
  });
}

/** A text field that is not part of the lyrics, such as the song idea, keeps its own undo. */
function isOtherTextField(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.matches('input, textarea') &&
    !target.closest('[data-block-id]')
  );
}

function typeOf(header: string): LyricsSectionType | null {
  return (KNOWN_TAG.exec(header)?.[1].toLowerCase() as LyricsSectionType | undefined) ?? null;
}

function toSections(blocks: readonly Block[]): LyricsSection[] {
  let verses = 0;
  return blocks.map(({ id, header, body }) => {
    const type = typeOf(header);
    let label = header ? header.trim().slice(1, -1).trim() : UNTAGGED_LABEL;
    if (type === 'verse') label = `${SECTION_NAMES.verse} ${++verses}`;
    else if (type) label = SECTION_NAMES[type];
    return { id, type, label, body };
  });
}

/** Untagged text must stay first: after a tag it would merge into that section. */
const firstMovableIndex = (blocks: readonly Block[]) => (blocks[0].header ? 0 : 1);

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function insertBlock(blocks: readonly Block[], header: string, atIndex: number): Block[] {
  const added: Block = { id: nextId(), header, lead: '', body: '', gap: '' };
  const isBlank = blocks.length === 1 && !blocks[0].header && !blocks[0].body.trim();
  if (isBlank) return [added];
  const index = clamp(atIndex, firstMovableIndex(blocks), blocks.length);
  const next = [...blocks];
  if (index === blocks.length) {
    const last = next[index - 1];
    next[index - 1] = { ...last, gap: last.gap || SECTION_SEPARATOR };
  } else {
    added.gap = SECTION_SEPARATOR;
  }
  next.splice(index, 0, added);
  return next;
}

function removeBlock(blocks: readonly Block[], index: number): Block[] {
  const next = blocks.filter((_, i) => i !== index);
  if (next.length === 0) return parse('');
  if (index === blocks.length - 1) {
    next[next.length - 1] = {
      ...next[next.length - 1],
      gap: blocks[index].gap,
    };
  }
  return next;
}

/** Sections trade places while the spacing stays where it was. */
function moveBlock(blocks: readonly Block[], from: number, to: number): Block[] {
  const next = [...blocks];
  next.splice(to, 0, ...next.splice(from, 1));
  return next.map((block, i) => ({ ...block, gap: blocks[i].gap }));
}

/** Snapshot history; consecutive commits sharing a `coalesceKey` form one step. */
function useHistory(initial: Block[]) {
  const present = shallowRef(initial);
  const past = shallowRef<Block[][]>([]);
  const future = shallowRef<Block[][]>([]);
  let lastKey = '';
  let lastAt = 0;

  function commit(next: Block[], coalesceKey = '') {
    const now = Date.now();
    const merges = coalesceKey && coalesceKey === lastKey && now - lastAt < TYPING_COALESCE_MS;
    if (!merges) past.value = [...past.value, present.value].slice(-LYRICS_UNDO_DEPTH);
    lastKey = coalesceKey;
    lastAt = now;
    future.value = [];
    present.value = next;
  }

  function undo() {
    const previous = past.value.at(-1);
    if (!previous) return;
    lastKey = '';
    past.value = past.value.slice(0, -1);
    future.value = [present.value, ...future.value];
    present.value = previous;
  }

  function redo() {
    const [next, ...remaining] = future.value;
    if (!next) return;
    lastKey = '';
    future.value = remaining;
    past.value = [...past.value, present.value];
    present.value = next;
  }

  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  return { present, canUndo, canRedo, commit, undo, redo };
}

function readCollapsed(key: string, startsCollapsed: boolean): boolean {
  try {
    const stored = sessionStorage.getItem(key);
    return stored === null ? startsCollapsed : stored === COLLAPSED_VALUE;
  } catch (error) {
    log.warn('collapse state read failed', { error });
    return startsCollapsed;
  }
}

/** Whether a Song panel is collapsed, remembered for the browser session. */
export function useSessionCollapsed(panel: string, startsCollapsed = false) {
  const key = `${COLLAPSE_STORAGE_PREFIX}${panel}`;
  const isCollapsed = ref(readCollapsed(key, startsCollapsed));
  watch(
    isCollapsed,
    (collapsed) => {
      try {
        sessionStorage.setItem(key, collapsed ? COLLAPSED_VALUE : '');
      } catch (error) {
        log.warn('collapse state write failed', { error });
      }
    },
    { flush: 'sync' },
  );
  return isCollapsed;
}

export type LyricsSectionsEditor = ReturnType<typeof useLyricsSections>;

/** Presents the lyrics string as editable sections with undo and redo. */
export function useLyricsSections(lyrics: Ref<string>) {
  const history = useHistory(parse(lyrics.value));
  const blocks = history.present;

  // Writes from elsewhere (AI help, example ideas) become one undo step each.
  watch(
    lyrics,
    (text) => {
      if (text === serialise(blocks.value)) return;
      history.commit(reuseIds(blocks.value, parse(text)));
    },
    { flush: 'sync' },
  );

  const publish = () => (lyrics.value = serialise(blocks.value));
  const indexOf = (id: string) => blocks.value.findIndex((block) => block.id === id);

  /** Where a section's own text starts in the full lyrics, or -1 once the section is gone. */
  function offsetOf(id: string): number {
    const index = indexOf(id);
    if (index === -1) return -1;
    const { header, lead } = blocks.value[index];
    return serialise(blocks.value.slice(0, index)).length + header.length + lead.length;
  }

  /** False only for the opening lines written before any tag. */
  const isTagged = (id: string) => Boolean(blocks.value[indexOf(id)]?.header);

  function apply(next: Block[], coalesceKey?: string) {
    history.commit(next, coalesceKey);
    publish();
  }

  /** Adds a tagged section (at the end by default) and returns its id. */
  function add(type: LyricsSectionType, atIndex = blocks.value.length): string {
    const next = insertBlock(blocks.value, `[${SECTION_NAMES[type]}]`, atIndex);
    const known = new Set(blocks.value.map((block) => block.id));
    apply(next);
    return next.find((block) => !known.has(block.id))!.id;
  }

  function remove(id: string) {
    const index = indexOf(id);
    if (index !== -1) apply(removeBlock(blocks.value, index));
  }

  /** Moves by `offset` places: -1 and 1 for the keyboard, larger for drag and drop. */
  function move(id: string, offset: number) {
    const from = indexOf(id);
    const first = firstMovableIndex(blocks.value);
    if (from < first) return;
    const to = clamp(from + offset, first, blocks.value.length - 1);
    if (to !== from) apply(moveBlock(blocks.value, from, to));
  }

  function setBody(id: string, body: string) {
    const index = indexOf(id);
    const block = blocks.value[index];
    if (!block || block.body === body) return;
    const lead = block.header && body ? block.lead || '\n' : '';
    apply(blocks.value.with(index, { ...block, lead, body }), id);
  }

  /** Turns tag lines written in a body into sections; returns whether the sections changed. */
  function resplit(): boolean {
    const next = parse(serialise(blocks.value));
    const headers = (list: Block[]) => list.map((block) => block.header).join('\n');
    if (headers(next) === headers(blocks.value)) return false;
    blocks.value = reuseIds(blocks.value, next);
    return true;
  }

  function undo() {
    history.undo();
    publish();
  }

  function redo() {
    history.redo();
    publish();
  }

  /** Bind on the editor; claims the shortcut in lyrics fields so native undo cannot diverge. */
  function onKeydown(event: KeyboardEvent) {
    const isShortcut = (event.metaKey || event.ctrlKey) && !event.altKey;
    if (!isShortcut || event.key.toLowerCase() !== 'z') return;
    if (isOtherTextField(event.target)) return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  }

  return {
    sections: computed(() => toSections(blocks.value)),
    add,
    remove,
    move,
    setBody,
    resplit,
    offsetOf,
    isTagged,
    undo,
    redo,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    onKeydown,
    length: computed(() => lyrics.value.length),
    limit: SONG_LYRICS_LIMITS.max,
    isAtLimit: computed(() => lyrics.value.length >= SONG_LYRICS_LIMITS.max),
    isCollapsed: useSessionCollapsed('lyrics'),
  };
}
