import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { SONG_LYRICS_LIMITS } from '@visual-ai/shared';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import LyricsAiMenu from '@/components/Song/LyricsAiMenu.vue';
import LyricsEditor from '@/components/Song/LyricsEditor.vue';

const SONG = '[Verse]\nline one\n\n[Chorus]\nsing it\n\n[Bridge]\nturn';

/** Unmounted after each test: an open sheet keeps window listeners that would claim Escape. */
const mounted = new Set<{ unmount: () => void }>();

const mountEditor = (modelValue = '', mode: 'write' | 'auto' = 'write') => {
  const wrapper = mount(LyricsEditor, {
    global: { plugins: [createPinia()], stubs: { RouterLink: RouterLinkStub } },
    props: {
      modelValue,
      mode,
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
      'onUpdate:mode': (value: 'write' | 'auto' | undefined) => wrapper.setProps({ mode: value }),
    },
    attachTo: document.body,
  });
  mounted.add(wrapper);
  return wrapper;
};

type Editor = ReturnType<typeof mountEditor>;
const lastLyrics = (wrapper: Editor) => wrapper.emitted('update:modelValue')!.at(-1)![0];
const inputs = (wrapper: Editor) =>
  wrapper.findAll<HTMLTextAreaElement>('[data-testid="lyrics-input"]');
const blockNames = (wrapper: Editor) =>
  wrapper.findAll('[data-testid="lyrics-block"]').map((block) => block.attributes('aria-label'));

describe('LyricsEditor', () => {
  beforeEach(() => {
    sessionStorage.clear();
    // jsdom has neither; both are visual only here.
    Element.prototype.animate = vi.fn() as unknown as Element['animate'];
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    mounted.forEach((wrapper) => wrapper.unmount());
    mounted.clear();
    document.body.innerHTML = '';
  });

  it('counts against the lyrics limit and marks it once reached', async () => {
    const wrapper = mountEditor('a'.repeat(SONG_LYRICS_LIMITS.max - 1));
    const counter = wrapper.get('[data-testid="lyrics-counter"]');
    expect(counter.text()).toBe(`${SONG_LYRICS_LIMITS.max - 1} / ${SONG_LYRICS_LIMITS.max}`);
    expect(counter.classes()).toContain('tw-text-ink-muted');
    await wrapper.setProps({ modelValue: 'a'.repeat(SONG_LYRICS_LIMITS.max) });
    expect(counter.classes()).toContain('tw-text-error');
  });

  it('is one plain field named Lyrics before any tag is written, with no length cap', async () => {
    const wrapper = mountEditor();
    expect(inputs(wrapper)).toHaveLength(1);
    expect(inputs(wrapper)[0].attributes('aria-label')).toBe('Lyrics');
    expect(inputs(wrapper)[0].attributes('maxlength')).toBeUndefined();
    await inputs(wrapper)[0].setValue('new words');
    expect(lastLyrics(wrapper)).toBe('new words');
  });

  it('names every section, telling repeated ones apart by position', () => {
    const wrapper = mountEditor('[Verse]\na\n\n[Chorus]\nb\n\n[Bridge]\nc\n\n[Chorus]\nd');
    const names = blockNames(wrapper);
    expect(new Set(names).size).toBe(4);
    expect(names[1]).toContain('part 2 of 4');
  });

  it('edits one section without touching the others', async () => {
    const wrapper = mountEditor(SONG);
    await inputs(wrapper)[1].setValue('sing it louder');
    expect(lastLyrics(wrapper)).toBe(SONG.replace('sing it', 'sing it louder'));
  });

  it('reorders with the arrow keys and keeps focus on the moved section', async () => {
    const wrapper = mountEditor(SONG);
    await wrapper
      .findAll('[data-testid="lyrics-block-grip"]')[1]
      .trigger('keydown', { key: 'ArrowUp' });
    await flushPromises();
    const text = lastLyrics(wrapper) as string;
    expect(text.indexOf('[Chorus]')).toBeLessThan(text.indexOf('[Verse]'));
    const firstGrip = wrapper.findAll('[data-testid="lyrics-block-grip"]')[0].element;
    expect(document.activeElement).toBe(firstGrip);
  });

  it('deletes a section, then undo and redo step through it', async () => {
    const wrapper = mountEditor(SONG);
    const undo = wrapper.get('button[aria-label="Undo"]');
    const redo = wrapper.get('button[aria-label="Redo"]');
    expect(undo.attributes('aria-disabled')).toBe('true');
    expect(redo.attributes('aria-disabled')).toBe('true');

    await wrapper.findAll('[data-testid="lyrics-block-delete"]')[1].trigger('click');
    await flushPromises();
    expect(lastLyrics(wrapper)).not.toContain('[Chorus]');
    await undo.trigger('click');
    expect(lastLyrics(wrapper)).toBe(SONG);
    await redo.trigger('click');
    expect(lastLyrics(wrapper)).not.toContain('[Chorus]');
  });

  it('collapses the lyrics and says so', async () => {
    const wrapper = mountEditor(SONG);
    const toggle = wrapper.get('[data-testid="lyrics-collapse"]');
    expect(toggle.attributes('aria-expanded')).toBe('true');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-expanded')).toBe('false');
  });

  it('opens the expanded sheet on the same lyrics and closes it with Escape', async () => {
    const wrapper = mountEditor(SONG);
    await wrapper.get('[data-testid="lyrics-expand"]').trigger('click');
    await flushPromises();
    const sheet = document.querySelector('[data-testid="lyrics-sheet"]')!;
    const field = sheet.querySelector('textarea')!;
    field.value = 'from the sheet';
    field.dispatchEvent(new Event('input'));
    await flushPromises();
    expect(lastLyrics(wrapper)).toContain('from the sheet');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await flushPromises();
    const isGone = !document.querySelector('[data-testid="lyrics-sheet"]');
    const isLeaving = Boolean(document.querySelector('.tw-opacity-0[data-testid="lyrics-sheet"]'));
    expect(isGone || isLeaving).toBe(true);
  });

  it('hands the AI menu the caret in the full lyrics, or their end before any focus', async () => {
    const wrapper = mountEditor(SONG);
    const getCaret = () => wrapper.getComponent(LyricsAiMenu).props('getCaret')();
    expect(getCaret()).toBe(SONG.length);
    const chorus = inputs(wrapper)[1];
    chorus.element.setSelectionRange(4, 4);
    await chorus.trigger('click');
    expect(getCaret()).toBe(SONG.indexOf('sing it') + 4);
  });

  it('asks for the idea in Auto lyrics and keeps written words in sight', async () => {
    const wrapper = mountEditor('', 'auto');
    expect(wrapper.find('[data-testid="lyrics-ai-brief"]').exists()).toBe(true);
    expect(inputs(wrapper)).toHaveLength(0);
    await wrapper.setProps({ modelValue: SONG });
    expect(inputs(wrapper)).toHaveLength(3);
  });

  const strip = (wrapper: Editor) => wrapper.findAll('[data-testid="structure-tag"]');
  const caretOf = (wrapper: Editor) => wrapper.getComponent(LyricsAiMenu).props('getCaret')();
  const clickInDocument = async (testId: string) => {
    document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click();
    await flushPromises();
  };

  it('jumps to a part from the structure strip, caret at its end', async () => {
    const wrapper = mountEditor(SONG);
    await strip(wrapper)[1].trigger('click');
    const chorus = inputs(wrapper)[1].element;
    expect(document.activeElement).toBe(chorus);
    expect(chorus.selectionStart).toBe('sing it'.length);
    expect(strip(wrapper)[1].attributes('aria-current')).toBe('true');
    expect(caretOf(wrapper)).toBe(SONG.indexOf('sing it') + 'sing it'.length);
  });

  it('appends a section from the strip menu and focuses it', async () => {
    const wrapper = mountEditor(SONG);
    await wrapper.get('[data-testid="structure-add"]').trigger('click');
    await flushPromises();
    await clickInDocument('structure-add-outro');
    expect(lastLyrics(wrapper)).toBe(`${SONG}\n\n[Outro]`);
    expect(inputs(wrapper)).toHaveLength(4);
    expect(document.activeElement).toBe(inputs(wrapper)[3].element);
  });

  it('drops the remembered caret once its part is gone', async () => {
    const wrapper = mountEditor(SONG);
    await strip(wrapper)[1].trigger('click');
    await wrapper.setProps({ modelValue: 'plain words' });
    expect(caretOf(wrapper)).toBe('plain words'.length);
    expect(strip(wrapper)[0].attributes('aria-current')).toBeUndefined();
  });

  it('undoes and redoes from the keyboard with Cmd or Ctrl', async () => {
    const wrapper = mountEditor(SONG);
    const edited = SONG.replace('sing it', 'sing it louder');
    await inputs(wrapper)[1].setValue('sing it louder');
    await inputs(wrapper)[1].trigger('keydown', { key: 'z', metaKey: true });
    expect(lastLyrics(wrapper)).toBe(SONG);
    await inputs(wrapper)[1].trigger('keydown', { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(lastLyrics(wrapper)).toBe(edited);
  });

  it('leaves undo in the song idea field to the browser', async () => {
    const wrapper = mountEditor(SONG, 'auto');
    await inputs(wrapper)[1].setValue('sing it louder');
    const edited = lastLyrics(wrapper);
    const undo = new KeyboardEvent('keydown', {
      key: 'z',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    wrapper.get('[data-testid="lyrics-ai-brief-theme"]').element.dispatchEvent(undo);
    expect(undo.defaultPrevented).toBe(false);
    expect(lastLyrics(wrapper)).toBe(edited);
  });

  /** What the browser does on paste: the new value is in place, then `input` fires. */
  const paste = async (field: HTMLTextAreaElement, text: string) => {
    field.focus();
    field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
    field.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' }));
    await flushPromises();
  };

  it('splits pasted tag lines into parts at once, caret where the paste ended', async () => {
    const wrapper = mountEditor(SONG);
    const verse = inputs(wrapper)[0].element;
    verse.setSelectionRange(verse.value.length, verse.value.length);
    await paste(verse, '\n\n[Intro]\nhum');
    expect(blockNames(wrapper)).toEqual(['Verse 1', 'Intro', 'Chorus', 'Bridge']);
    const intro = inputs(wrapper)[1].element;
    expect(document.activeElement).toBe(intro);
    expect(intro.selectionStart).toBe('hum'.length);
    await wrapper.get('button[aria-label="Undo"]').trigger('click');
    expect(lastLyrics(wrapper)).toBe(SONG);
  });

  it('keeps focus when a paste turns the blank page into one part', async () => {
    const wrapper = mountEditor();
    await paste(inputs(wrapper)[0].element, '[Verse]\nline one');
    expect(blockNames(wrapper)).toEqual(['Verse 1']);
    expect(document.activeElement).toBe(inputs(wrapper)[0].element);
  });

  it('says why Condense is unavailable when it is used under the limit', async () => {
    const wrapper = mountEditor(SONG);
    await wrapper.get('[data-testid="lyrics-ai-fit"]').trigger('click');
    const reason = () => wrapper.find('[data-testid="lyrics-ai-limit-reason"]');
    expect(reason().text()).toContain(String(SONG_LYRICS_LIMITS.max));
    await inputs(wrapper)[0].setValue('more words');
    expect(reason().exists()).toBe(false);
  });

  it('stays collapsed for the session and offers to show the lyrics again', async () => {
    const first = mountEditor(SONG);
    await first.get('[data-testid="lyrics-collapse"]').trigger('click');
    first.unmount();
    mounted.delete(first);

    const toggle = mountEditor(SONG).get('[data-testid="lyrics-collapse"]');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.attributes('aria-label')).toBe('Show lyrics');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-label')).toBe('Collapse lyrics');
  });

  it('opens a collapsed panel before focusing the words', async () => {
    const wrapper = mountEditor('some words');
    const toggle = wrapper.get('[data-testid="lyrics-collapse"]');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    await wrapper.vm.focus();
    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(inputs(wrapper)[0].element);
  });

  it('switches to Auto lyrics from the mode pill', async () => {
    const wrapper = mountEditor();
    await wrapper.get('button[aria-label^="Lyrics mode"]').trigger('click');
    await flushPromises();
    await clickInDocument('lyrics-mode-auto');
    expect(wrapper.emitted('update:mode')).toEqual([['auto']]);
    expect(wrapper.find('[data-testid="lyrics-ai-brief"]').exists()).toBe(true);
  });

  it('returns to Write myself once AI words are accepted', async () => {
    const wrapper = mountEditor('', 'auto');
    const menu = wrapper.getComponent(LyricsAiMenu);
    menu.vm.$emit('update:modelValue', SONG);
    menu.vm.$emit('accepted');
    await flushPromises();
    expect(lastLyrics(wrapper)).toBe(SONG);
    expect(wrapper.emitted('update:mode')).toEqual([['write']]);
    expect(inputs(wrapper)).toHaveLength(3);
  });

  it('keeps the caret set in the expanded sheet', async () => {
    const wrapper = mountEditor(SONG);
    await wrapper.get('[data-testid="lyrics-expand"]').trigger('click');
    await flushPromises();
    const chorus = document.querySelectorAll<HTMLTextAreaElement>(
      '[data-testid="lyrics-sheet"] textarea',
    )[1];
    chorus.setSelectionRange(2, 2);
    chorus.click();
    await flushPromises();
    expect(caretOf(wrapper)).toBe(SONG.indexOf('sing it') + 2);
  });
});
