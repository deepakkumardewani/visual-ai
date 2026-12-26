import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref, type EffectScope } from 'vue';

import {
  LYRICS_UNDO_DEPTH,
  TYPING_COALESCE_MS,
  useLyricsSections,
  useSessionCollapsed,
  type LyricsSectionsEditor,
} from '@/composables/useLyricsSections';

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('@/utils/logger', () => ({
  createLogger: () => ({ error: vi.fn(), warn, info: vi.fn(), debug: vi.fn() }),
}));

const SONG = '[Verse]\none\n\n[Chorus]\ntwo\n\n[Bridge]\nthree';
const WITH_INTRO_TEXT = 'hum\n\n[Verse]\none';
const START = new Date('2026-01-01T00:00:00Z');

let scope: EffectScope;

function setup(text: string) {
  const lyrics = ref(text);
  const editor = scope.run(() => useLyricsSections(lyrics))!;
  return { lyrics, editor };
}

const idAt = (editor: LyricsSectionsEditor, index: number) => editor.sections.value[index].id;
const labels = (editor: LyricsSectionsEditor) => editor.sections.value.map((s) => s.label);

function undoTimes(editor: LyricsSectionsEditor, times: number) {
  for (let i = 0; i < times; i++) editor.undo();
}

function redoTimes(editor: LyricsSectionsEditor, times: number) {
  for (let i = 0; i < times; i++) editor.redo();
}

function addTimes(editor: LyricsSectionsEditor, times: number) {
  for (let i = 0; i < times; i++) editor.add('verse');
}

/** Each round is three history steps: add, move, remove. */
function editRounds(editor: LyricsSectionsEditor, rounds: number) {
  for (let i = 0; i < rounds; i++) {
    const added = editor.add('outro');
    editor.move(added, -1);
    editor.remove(idAt(editor, 0));
  }
}

function press(editor: LyricsSectionsEditor, init: KeyboardEventInit) {
  const event = new KeyboardEvent('keydown', { cancelable: true, ...init });
  editor.onKeydown(event);
  return event;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  sessionStorage.clear();
  warn.mockClear();
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('lossless round trip', () => {
  it.each([
    ['empty text', ''],
    ['CRLF line endings', '[Verse]\r\none\r\n\r\n[Chorus]\r\ntwo\r\n'],
    ['leading blank lines', '\n\n[Verse]\none'],
    ['untagged intro text', WITH_INTRO_TEXT],
    ['irregular gaps', '[Verse]\none\n\n\n\n[Chorus]\ntwo\n[Outro]\nbye'],
    ['trailing newlines', '[Verse]\none\n\n\n'],
    ['spaces after a tag', '[Verse]   \none'],
    ['blank line under a tag', '[Verse]\n\none'],
    ['an unknown tag', '[Guitar Solo]\nwah'],
    ['a tag with no body', '[Chorus]'],
  ])('undoing an added section restores %s byte for byte', (_name, original) => {
    const { lyrics, editor } = setup(original);

    editor.add('bridge', 0);
    expect(lyrics.value).not.toBe(original);
    editor.undo();

    expect(lyrics.value).toBe(original);
  });
});

describe('sections', () => {
  it('labels the five known tags and numbers verses by position', () => {
    const { editor } = setup('[intro]\n[Verse 3]\n[CHORUS]\n[ Bridge ]\n[Verse]\n[Outro 2]');

    expect(editor.sections.value.map(({ type, label }) => [type, label])).toEqual([
      ['intro', 'Intro'],
      ['verse', 'Verse 1'],
      ['chorus', 'Chorus'],
      ['bridge', 'Bridge'],
      ['verse', 'Verse 2'],
      ['outro', 'Outro'],
    ]);
  });

  it('keeps unknown tags and untagged text as untyped sections', () => {
    const { editor } = setup('hum\n[ Guitar Solo ]\nwah');

    expect(editor.sections.value.map(({ type, label, body }) => [type, label, body])).toEqual([
      [null, 'Lyrics', 'hum'],
      [null, 'Guitar Solo', 'wah'],
    ]);
  });

  it('gives empty lyrics one blank section to write in', () => {
    const { editor } = setup('');

    expect(editor.sections.value).toMatchObject([{ type: null, label: 'Lyrics', body: '' }]);
  });
});

describe('add', () => {
  it('replaces the blank section and returns the new id', () => {
    const { lyrics, editor } = setup('  \n');

    const id = editor.add('chorus');

    expect(lyrics.value).toBe('[Chorus]');
    expect(editor.sections.value.map((s) => s.id)).toEqual([id]);
  });

  it('appends after a blank line by default', () => {
    const { lyrics, editor } = setup('[Verse]\none');

    const id = editor.add('outro');

    expect(lyrics.value).toBe('[Verse]\none\n\n[Outro]');
    expect(idAt(editor, 1)).toBe(id);
  });

  it('keeps an existing trailing gap when appending', () => {
    const { lyrics, editor } = setup('[Verse]\none\n');

    editor.add('outro');

    expect(lyrics.value).toBe('[Verse]\none\n[Outro]');
  });

  it('inserts between two sections', () => {
    const { lyrics, editor } = setup(SONG);

    const id = editor.add('intro', 1);

    expect(lyrics.value).toBe('[Verse]\none\n\n[Intro]\n\n[Chorus]\ntwo\n\n[Bridge]\nthree');
    expect(idAt(editor, 1)).toBe(id);
  });

  it.each([
    [-5, '[Intro]\n\n[Verse]\none'],
    [99, '[Verse]\none\n\n[Intro]'],
  ])('clamps index %i into the song', (index, expected) => {
    const { lyrics, editor } = setup('[Verse]\none');

    editor.add('intro', index);

    expect(lyrics.value).toBe(expected);
  });

  it('never inserts before untagged opening text', () => {
    const { lyrics, editor } = setup(WITH_INTRO_TEXT);

    editor.add('intro', 0);

    expect(lyrics.value).toBe('hum\n\n[Intro]\n\n[Verse]\none');
  });
});

describe('move', () => {
  it.each([
    [0, 1, '[Chorus]\ntwo\n\n[Verse]\none\n\n[Bridge]\nthree'],
    [2, -1, '[Verse]\none\n\n[Bridge]\nthree\n\n[Chorus]\ntwo'],
    [0, 99, '[Chorus]\ntwo\n\n[Bridge]\nthree\n\n[Verse]\none'],
    [2, -99, '[Bridge]\nthree\n\n[Verse]\none\n\n[Chorus]\ntwo'],
  ])('moves section %i by %i while gaps stay in place', (index, offset, expected) => {
    const { lyrics, editor } = setup(SONG);

    editor.move(idAt(editor, index), offset);

    expect(lyrics.value).toBe(expected);
  });

  it.each([
    [0, -1],
    [2, 1],
  ])('ignores moving section %i past the edge (%i)', (index, offset) => {
    const { lyrics, editor } = setup(SONG);

    editor.move(idAt(editor, index), offset);

    expect(lyrics.value).toBe(SONG);
    expect(editor.canUndo.value).toBe(false);
  });

  it('ignores an unknown id', () => {
    const { editor } = setup(SONG);

    editor.move('missing', 1);

    expect(editor.canUndo.value).toBe(false);
  });

  it('keeps untagged opening text first', () => {
    const { lyrics, editor } = setup('hum\n\n[Verse]\none\n\n[Chorus]\ntwo');

    editor.move(idAt(editor, 0), 1);
    editor.move(idAt(editor, 2), -99);

    expect(lyrics.value).toBe('hum\n\n[Chorus]\ntwo\n\n[Verse]\none');
  });
});

describe('remove', () => {
  it.each([
    [0, '[Chorus]\ntwo\n\n[Bridge]\nthree'],
    [1, '[Verse]\none\n\n[Bridge]\nthree'],
    [2, '[Verse]\none\n\n[Chorus]\ntwo'],
  ])('deletes section %i cleanly', (index, expected) => {
    const { lyrics, editor } = setup(SONG);

    editor.remove(idAt(editor, index));

    expect(lyrics.value).toBe(expected);
  });

  it('leaves one blank section after deleting the only one', () => {
    const { lyrics, editor } = setup('[Verse]\none');

    editor.remove(idAt(editor, 0));

    expect(lyrics.value).toBe('');
    expect(labels(editor)).toEqual(['Lyrics']);
  });

  it('ignores an unknown id', () => {
    const { lyrics, editor } = setup(SONG);

    editor.remove('missing');

    expect(lyrics.value).toBe(SONG);
    expect(editor.canUndo.value).toBe(false);
  });
});

describe('setBody', () => {
  it('adds the line break under a tag when text is first written', () => {
    const { lyrics, editor } = setup('[Verse]');

    editor.setBody(idAt(editor, 0), 'one');

    expect(lyrics.value).toBe('[Verse]\none');
  });

  it('drops the line break when the body is cleared', () => {
    const { lyrics, editor } = setup('[Verse]\none');

    editor.setBody(idAt(editor, 0), '');

    expect(lyrics.value).toBe('[Verse]');
  });

  it('keeps the existing CRLF under a tag', () => {
    const { lyrics, editor } = setup('[Verse]\r\none');

    editor.setBody(idAt(editor, 0), 'uno');

    expect(lyrics.value).toBe('[Verse]\r\nuno');
  });

  it('writes untagged text without a leading line break', () => {
    const { lyrics, editor } = setup('');

    editor.setBody(idAt(editor, 0), 'hum');

    expect(lyrics.value).toBe('hum');
  });

  it.each([
    ['an unchanged body', 0, 'one'],
    ['an unknown id', -1, 'new'],
  ])('records nothing for %s', (_name, index, body) => {
    const { lyrics, editor } = setup('[Verse]\none');

    editor.setBody(index === 0 ? idAt(editor, 0) : 'missing', body);

    expect(lyrics.value).toBe('[Verse]\none');
    expect(editor.canUndo.value).toBe(false);
  });
});

describe('undo and redo', () => {
  it('reverses and replays 60 steps of add, reorder and delete', () => {
    const { lyrics, editor } = setup(SONG);
    editRounds(editor, 20);
    const edited = lyrics.value;
    expect(edited).not.toBe(SONG);

    undoTimes(editor, 59);
    expect(editor.canUndo.value).toBe(true);
    editor.undo();
    expect(lyrics.value).toBe(SONG);
    expect(editor.canUndo.value).toBe(false);

    redoTimes(editor, 60);
    expect(lyrics.value).toBe(edited);
    expect(editor.canRedo.value).toBe(false);
  });

  it('forgets the oldest step beyond the depth cap', () => {
    const { lyrics, editor } = setup('');
    addTimes(editor, LYRICS_UNDO_DEPTH + 1);

    undoTimes(editor, LYRICS_UNDO_DEPTH);

    expect(editor.canUndo.value).toBe(false);
    expect(lyrics.value).toBe('[Verse]');
  });

  it('does nothing with empty history', () => {
    const { lyrics, editor } = setup(SONG);

    editor.undo();
    editor.redo();

    expect(lyrics.value).toBe(SONG);
  });

  it('discards the redo branch after a new edit', () => {
    const { editor } = setup(SONG);
    editor.add('outro');
    editor.undo();
    expect(editor.canRedo.value).toBe(true);

    editor.add('intro');

    expect(editor.canRedo.value).toBe(false);
  });
});

describe('typing coalescing', () => {
  it('merges keystrokes closer together than the window into one step', () => {
    const { lyrics, editor } = setup('[Verse]\n');
    const id = idAt(editor, 0);

    editor.setBody(id, 'a');
    vi.advanceTimersByTime(TYPING_COALESCE_MS - 1);
    editor.setBody(id, 'ab');
    editor.undo();

    expect(lyrics.value).toBe('[Verse]\n');
    expect(editor.canUndo.value).toBe(false);
  });

  it('starts a new step after a pause of the full window', () => {
    const { lyrics, editor } = setup('[Verse]');
    const id = idAt(editor, 0);

    editor.setBody(id, 'a');
    vi.advanceTimersByTime(TYPING_COALESCE_MS);
    editor.setBody(id, 'ab');
    editor.undo();

    expect(lyrics.value).toBe('[Verse]\na');
  });

  it('keeps edits to different sections as separate steps', () => {
    const { lyrics, editor } = setup(SONG);

    editor.setBody(idAt(editor, 0), 'uno');
    editor.setBody(idAt(editor, 1), 'dos');
    editor.undo();

    expect(lyrics.value).toBe('[Verse]\nuno\n\n[Chorus]\ntwo\n\n[Bridge]\nthree');
  });

  it('does not merge typing into the step before an undo', () => {
    const { lyrics, editor } = setup('[Verse]\nx');
    const id = idAt(editor, 0);
    editor.setBody(id, 'a');
    editor.undo();

    editor.setBody(id, 'b');
    editor.undo();

    expect(lyrics.value).toBe('[Verse]\nx');
  });
});

describe('external writes', () => {
  it('become one undo step and keep ids of matching headers', () => {
    const { lyrics, editor } = setup('[Verse]\none\n\n[Chorus]\ntwo');
    const [verseId, chorusId] = editor.sections.value.map((s) => s.id);

    lyrics.value = '[Verse]\nuno\n\n[Bridge]\nnew\n\n[Chorus]\ndos';

    expect(idAt(editor, 0)).toBe(verseId);
    expect(idAt(editor, 2)).toBe(chorusId);
    expect([verseId, chorusId]).not.toContain(idAt(editor, 1));

    editor.undo();
    expect(lyrics.value).toBe('[Verse]\none\n\n[Chorus]\ntwo');
    expect(editor.canUndo.value).toBe(false);
  });
});

describe('ids across an external write', () => {
  const ids = (editor: LyricsSectionsEditor) => editor.sections.value.map(({ id }) => id);

  it('survive the removal of an earlier section', () => {
    const { lyrics, editor } = setup(SONG);
    const [verse, , bridge] = ids(editor);
    lyrics.value = '[Verse]\none\n\n[Bridge]\nthree';
    expect(ids(editor)).toEqual([verse, bridge]);
  });

  it('survive a new section in the middle, which gets its own id', () => {
    const { lyrics, editor } = setup(SONG);
    const [verse, chorus, bridge] = ids(editor);
    lyrics.value = SONG.replace('[Chorus]', '[Bridge]\nnew\n\n[Chorus]');
    const next = ids(editor);
    expect([next[0], next[2], next[3]]).toEqual([verse, chorus, bridge]);
    expect(new Set(next).size).toBe(4);
  });
});

describe('resplit', () => {
  it('turns a typed tag into a section without changing text or history', () => {
    const { lyrics, editor } = setup('[Verse]\none');
    const id = idAt(editor, 0);
    editor.setBody(id, 'one\n\n[Chorus]\ntwo');

    editor.resplit();

    expect(labels(editor)).toEqual(['Verse 1', 'Chorus']);
    expect(idAt(editor, 0)).toBe(id);
    expect(lyrics.value).toBe('[Verse]\none\n\n[Chorus]\ntwo');
    editor.undo();
    expect(lyrics.value).toBe('[Verse]\none');
    expect(editor.canUndo.value).toBe(false);
  });

  it('leaves sections alone when no tag was typed', () => {
    const { editor } = setup('[Verse]\none');
    editor.setBody(idAt(editor, 0), 'one\n');

    editor.resplit();

    expect(editor.sections.value.map((s) => s.body)).toEqual(['one\n']);
  });
});

describe('offsetOf and isTagged', () => {
  it('reports where each body starts in the full lyrics', () => {
    const { editor } = setup('hum\r\n\r\n[Verse]\r\none');

    expect(editor.offsetOf(idAt(editor, 0))).toBe(0);
    // "hum\r\n\r\n" is 7 characters, "[Verse]\r\n" another 9.
    expect(editor.offsetOf(idAt(editor, 1))).toBe(16);
    expect(editor.isTagged(idAt(editor, 0))).toBe(false);
    expect(editor.isTagged(idAt(editor, 1))).toBe(true);
  });

  it('reports a removed section as absent', () => {
    const { editor } = setup(SONG);

    expect(editor.offsetOf('missing')).toBe(-1);
    expect(editor.isTagged('missing')).toBe(false);
  });
});

describe('onKeydown', () => {
  it.each([
    ['Cmd', { metaKey: true }],
    ['Ctrl', { ctrlKey: true }],
  ])('%s+Z undoes and Shift redoes', (_name, modifier) => {
    const { lyrics, editor } = setup('[Verse]');
    editor.add('outro');

    const undo = press(editor, { key: 'z', ...modifier });
    expect(lyrics.value).toBe('[Verse]');
    const redo = press(editor, { key: 'Z', shiftKey: true, ...modifier });

    expect(lyrics.value).toBe('[Verse]\n\n[Outro]');
    expect([undo.defaultPrevented, redo.defaultPrevented]).toEqual([true, true]);
  });

  it('claims the shortcut even with nothing to undo', () => {
    const { editor } = setup(SONG);

    expect(press(editor, { key: 'z', metaKey: true }).defaultPrevented).toBe(true);
  });

  it.each([
    ['plain z', { key: 'z' }],
    ['Cmd+Y', { key: 'y', metaKey: true }],
    ['Ctrl+Alt+Z', { key: 'z', ctrlKey: true, altKey: true }],
  ])('ignores %s', (_name, init) => {
    const { lyrics, editor } = setup('[Verse]');
    editor.add('outro');

    const event = press(editor, init);

    expect(event.defaultPrevented).toBe(false);
    expect(lyrics.value).toBe('[Verse]\n\n[Outro]');
  });
});

describe('character budget', () => {
  it.each([
    [2999, false],
    [3000, true],
    [3001, true],
  ])('at %i characters reports the limit state', (length, isAtLimit) => {
    const { editor } = setup('a'.repeat(length));

    expect(editor.length.value).toBe(length);
    expect(editor.limit).toBe(3000);
    expect(editor.isAtLimit.value).toBe(isAtLimit);
  });
});

describe('collapse state', () => {
  const collapsed = (panel: string, startsCollapsed?: boolean) =>
    scope.run(() => useSessionCollapsed(panel, startsCollapsed))!;

  it('is remembered per panel for the session', () => {
    collapsed('styles').value = true;

    expect(collapsed('styles').value).toBe(true);
    expect(collapsed('lyrics').value).toBe(false);
  });

  it('remembers expanding again', () => {
    const state = collapsed('styles');
    state.value = true;
    state.value = false;

    expect(collapsed('styles').value).toBe(false);
  });

  it('can start collapsed, and then remembers being expanded', () => {
    const state = collapsed('styles-hero', true);
    expect(state.value).toBe(true);
    state.value = false;

    expect(collapsed('styles-hero', true).value).toBe(false);
  });

  it('is exposed for the lyrics panel by the editor', () => {
    setup('').editor.isCollapsed.value = true;

    expect(setup('').editor.isCollapsed.value).toBe(true);
  });

  it('starts expanded and warns when storage cannot be read', () => {
    const error = new Error('blocked');
    // Replaces the whole object: spies on happy-dom's Storage methods outlive restoreAllMocks.
    vi.stubGlobal('sessionStorage', {
      setItem: () => {},
      getItem: () => {
        throw error;
      },
    });

    expect(collapsed('styles').value).toBe(false);
    expect(warn).toHaveBeenCalledWith('collapse state read failed', { error });
  });

  it('still toggles and warns when storage cannot be written', () => {
    const error = new Error('quota');
    // Replaces the whole object: spies on happy-dom's Storage methods outlive restoreAllMocks.
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {
        throw error;
      },
    });
    const state = collapsed('styles');

    state.value = true;

    expect(state.value).toBe(true);
    expect(warn).toHaveBeenCalledWith('collapse state write failed', { error });
  });
});
