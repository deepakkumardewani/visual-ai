import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import ConvertTagsDialog from '@/components/Speech/ConvertTagsDialog.vue';
import SpeechComposer from '@/components/Speech/SpeechComposer.vue';
import TtsEditor from '@/components/Speech/TtsEditor.vue';
import VoicePill from '@/components/Speech/VoicePill.vue';
import VoiceStrip from '@/components/Speech/VoiceStrip.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';

import type { TtsEditorApi } from '@/composables/useTtsEditor';

const INWORLD_LIMIT = 2000;

function fakeTts(text: string, overrides: Record<string, unknown> = {}) {
  return {
    text: ref(text),
    doc: ref([{ type: 'text', text }]),
    canUndo: ref(false),
    canRedo: ref(false),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndoConversion: ref(false),
    pendingSwitch: ref(null),
    requestModelSwitch: vi.fn(),
    confirmSwitch: vi.fn(),
    cancelSwitch: vi.fn(),
    undoConversion: vi.fn(),
    ...overrides,
  };
}

const stubs = {
  // Renders its slot: the advisor and counter sit inside the editor's height cap.
  TtsEditor: {
    name: 'TtsEditor',
    props: ['tts', 'modelKey', 'expanded'],
    template: '<div><slot /></div>',
  },
  VoiceStrip: true,
  VoicePill: true,
  GenerateButton: true,
  ConvertTagsDialog: true,
  // Renders its counter slot, which the composer owns.
  TextAdvisor: {
    name: 'TextAdvisor',
    props: ['doc', 'chars', 'limit', 'estimated', 'modelLabel'],
    template: '<div><slot name="counter" /></div>',
  },
};

function mountComposer(
  tts: ReturnType<typeof fakeTts>,
  modelKey = 'INWORLD_TTS_2',
  props: Record<string, unknown> = {},
) {
  return mount(SpeechComposer, {
    props: {
      tts: tts as unknown as TtsEditorApi,
      modelKey: modelKey as 'INWORLD_TTS_2',
      provider: 'Inworld',
      cost: 3,
      estimated: false,
      voice: 'Ashley',
      'onUpdate:voice': () => undefined,
      ...props,
    },
    global: { stubs },
  });
}

describe('SpeechComposer', () => {
  it('shows the live character counter against the model limit', () => {
    const wrapper = mountComposer(fakeTts('hello'));
    const counter = wrapper.get('[data-testid="speech-counter"]');
    expect(counter.text()).toBe(`5/${INWORLD_LIMIT.toLocaleString()}`);
    expect(counter.classes()).not.toContain('counter--over');
  });

  it('marks the counter over the limit without truncating the text', () => {
    const tts = fakeTts('a'.repeat(INWORLD_LIMIT + 1));
    const wrapper = mountComposer(tts);
    const counter = wrapper.get('[data-testid="speech-counter"]');
    expect(counter.classes()).toContain('counter--over');
    expect(counter.text()).toBe(
      `${(INWORLD_LIMIT + 1).toLocaleString()}/${INWORLD_LIMIT.toLocaleString()}`,
    );
    expect(tts.text.value).toHaveLength(INWORLD_LIMIT + 1);
  });

  it('treats a model without a text limit as zero', () => {
    const wrapper = mountComposer(fakeTts('x'), 'FLUX_QUICK');
    expect(wrapper.get('[data-testid="speech-counter"]').text()).toBe('1/0');
  });

  it('passes limit, count and estimate state to the advisor', () => {
    const wrapper = mountComposer(fakeTts('hello'));
    const advisor = wrapper.findComponent({ name: 'TextAdvisor' });
    expect(advisor.props()).toMatchObject({
      chars: 5,
      limit: INWORLD_LIMIT,
      estimated: false,
      modelLabel: 'Inworld TTS 2.0',
    });
  });

  it('asks the page to open the model picker', async () => {
    const wrapper = mountComposer(fakeTts('hello'), 'INWORLD_TTS_2', { modelExpanded: true });
    const pill = wrapper.findComponent(PillButton);
    expect(pill.props()).toMatchObject({ label: 'Inworld TTS 2.0', expanded: true });
    await pill.trigger('click');
    expect(wrapper.emitted('open-model')).toHaveLength(1);
  });

  it('undoes and redoes script edits, and only when there is something to step to', async () => {
    const canUndo = ref(false);
    const tts = fakeTts('hello', { canUndo, canRedo: ref(true) });
    const wrapper = mountComposer(tts);
    const undo = wrapper.get('[aria-label="Undo"]');
    await undo.trigger('click');
    expect(tts.undo).not.toHaveBeenCalled();
    canUndo.value = true;
    await wrapper.vm.$nextTick();
    await undo.trigger('click');
    await wrapper.get('[aria-label="Redo"]').trigger('click');
    expect(tts.undo).toHaveBeenCalledTimes(1);
    expect(tts.redo).toHaveBeenCalledTimes(1);
  });

  it('expands and collapses the script', async () => {
    const wrapper = mountComposer(fakeTts('hello'));
    const toggle = wrapper.get('[data-testid="script-expand"]');
    await toggle.trigger('click');
    expect(wrapper.findComponent(TtsEditor).props('expanded')).toBe(true);
    expect(toggle.attributes('aria-expanded')).toBe('true');
  });

  it('blocks Generate with the reason attached', () => {
    const reason = 'Type what you want spoken.';
    const wrapper = mountComposer(fakeTts(''), 'INWORLD_TTS_2', { disabledReason: reason });
    const button = wrapper.findComponent(GenerateButton);
    expect(button.props('disabled')).toBe(true);
    expect(wrapper.get(`[id="${button.props('describedBy')}"]`).text()).toBe(reason);
  });

  it.each([
    { case: 'an empty script', text: '', isHidden: true },
    { case: 'cue tags with no words', text: '[laugh]', isHidden: false },
    // The advisor shows this one inside the script card.
    { case: 'a script over the limit', text: 'x'.repeat(INWORLD_LIMIT + 1), isHidden: true },
  ])('for $case, reason hidden visually: $isHidden', ({ text, isHidden }) => {
    const wrapper = mountComposer(fakeTts(text), 'INWORLD_TTS_2', { disabledReason: 'Blocked.' });
    const reason = wrapper.get('[data-testid="speech-disabled-reason"]');
    expect(reason.text()).toBe('Blocked.');
    expect(reason.classes().includes('tw-sr-only')).toBe(isHidden);
  });

  it('hides the converted banner until a conversion can be undone', () => {
    const wrapper = mountComposer(fakeTts('hello'));
    expect(wrapper.find('[data-testid="converted-banner"]').exists()).toBe(false);
  });

  it('shows the converted banner and undoes the conversion', async () => {
    const tts = fakeTts('hello', { canUndoConversion: ref(true) });
    const wrapper = mountComposer(tts);
    const banner = wrapper.get('[data-testid="converted-banner"]');
    expect(banner.text()).toContain('Tags converted for Inworld TTS 2.0.');
    await banner.get('button').trigger('click');
    expect(tts.undoConversion).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['strip', VoiceStrip],
    ['pill', VoicePill],
  ])('relays voice changes from the %s', (_, control) => {
    const onUpdate = vi.fn();
    const wrapper = mountComposer(fakeTts('hi'), 'INWORLD_TTS_2', { 'onUpdate:voice': onUpdate });
    const voice = wrapper.findComponent(control as typeof VoiceStrip);
    expect(voice.props('modelValue')).toBe('Ashley');
    voice.vm.$emit('update:modelValue', 'Dennis');
    expect(onUpdate).toHaveBeenCalledWith('Dennis');
  });

  it('wires the dialog convert and keep events to the editor', () => {
    const tts = fakeTts('hello');
    const wrapper = mountComposer(tts);
    const dialog = wrapper.findComponent(ConvertTagsDialog);
    dialog.vm.$emit('convert');
    dialog.vm.$emit('keep');
    expect(tts.confirmSwitch).toHaveBeenCalledTimes(1);
    expect(tts.cancelSwitch).toHaveBeenCalledTimes(1);
  });

  it('collapses the script again, relabelling the toggle', async () => {
    const wrapper = mountComposer(fakeTts('hello'));
    const toggle = wrapper.get('[data-testid="script-expand"]');
    expect(toggle.attributes('aria-label')).toBe('Expand script');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-label')).toBe('Collapse script');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-label')).toBe('Expand script');
    expect(wrapper.findComponent(TtsEditor).props('expanded')).toBe(false);
  });

  it('passes cost and busy to Generate and relays the press', () => {
    const wrapper = mountComposer(fakeTts('hello'), 'INWORLD_TTS_2', { busy: true });
    const button = wrapper.findComponent(GenerateButton);
    expect(button.props()).toMatchObject({ cost: 3, busy: true, disabled: false });
    expect(button.props('describedBy')).toBeUndefined();
    button.vm.$emit('generate');
    expect(wrapper.emitted('generate')).toHaveLength(1);
  });

  it('docks the action row in the split layout, hidden below 1024px', () => {
    const wrapper = mountComposer(fakeTts('hello'));
    expect(wrapper.attributes('data-studio-dock-target')).toBe('');
    const row = wrapper.get('[data-testid="speech-action-row"]');
    expect(row.classes()).toEqual(expect.arrayContaining(['max-lg:tw-hidden', 'lg:tw-sticky']));
  });

  it('keeps its own pills and a full-width Generate in the hero layout', () => {
    const wrapper = mountComposer(fakeTts('hello'), 'INWORLD_TTS_2', { hero: true });
    expect(wrapper.attributes('data-studio-dock-target')).toBeUndefined();
    const row = wrapper.get('[data-testid="speech-action-row"]');
    expect(row.get('div').classes()).toContain('max-lg:tw-flex-wrap');
    expect(row.classes()).not.toContain('max-lg:tw-hidden');
    expect(wrapper.findComponent(GenerateButton).classes()).toContain('max-lg:tw-w-full');
  });
});
