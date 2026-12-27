import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import type { MediaCostInput } from '@visual-ai/shared';

import { AUTO_LENGTH, type CostInputFor } from '@/components/Studio/mediaModelOptions';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

const MODELS = ['STABLE_AUDIO_25', 'LYRIA_2', 'MINIMAX_MUSIC_26', 'WAN_3'] as const;

const AUTO_SEC = 7;
const costInput: CostInputFor = (key, length): MediaCostInput =>
  key === 'WAN_3'
    ? {
        kind: 'seconds',
        durationSec: length === AUTO_LENGTH ? AUTO_SEC : length,
        resolution: '720p',
      }
    : { kind: 'file' };

let wrapper: VueWrapper | undefined;
let touch = false;

const body = () => document.body;
const dialog = () => body().querySelector<HTMLElement>('[data-testid="media-model-picker"]');
const sheet = () => body().querySelector<HTMLElement>('[data-testid="bottom-sheet"]');
const row = (key: string) => body().querySelector<HTMLButtonElement>(`[data-model-key="${key}"]`)!;
const rows = () => Array.from(body().querySelectorAll<HTMLElement>('[role="option"]'));
const useButton = () => body().querySelector<HTMLButtonElement>('[data-testid="media-model-use"]')!;
const detailsTitle = () =>
  body().querySelector('[data-testid="media-model-details"] h2')?.textContent;
const searchInput = () => body().querySelector<HTMLInputElement>('input[type="search"]')!;
const buttonByText = (text: string) =>
  Array.from(body().querySelectorAll<HTMLButtonElement>('button')).find(
    (button) => button.textContent?.trim() === text,
  )!;

function stubMatchMedia() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === TOUCH_WIDTH_QUERY ? touch : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
}

async function settle() {
  await nextTick();
  await nextTick();
  await nextTick();
}

async function mountPicker(props: Record<string, unknown> = {}, open = true) {
  const opener = document.createElement('button');
  document.body.appendChild(opener);
  opener.focus();
  wrapper = mount(MediaModelPicker, {
    attachTo: document.body,
    props: {
      models: MODELS,
      selected: 'STABLE_AUDIO_25',
      label: 'Choose a music model',
      sectionLabel: 'Music models',
      costInput,
      open: false,
      'onUpdate:open': (value: boolean) => wrapper?.setProps({ open: value }),
      ...props,
    },
    global: { stubs: { transition: true } },
  });
  if (open) {
    await wrapper.setProps({ open: true });
    await settle();
  }
  return { opener };
}

const emittedChoice = () => wrapper!.emitted('choose');
const emittedOpen = () => wrapper!.emitted('update:open');

describe('MediaModelPicker', () => {
  beforeEach(() => {
    touch = false;
    stubMatchMedia();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  describe('at desktop width', () => {
    it('renders nothing while closed', async () => {
      await mountPicker({}, false);

      expect(dialog()).toBeNull();
    });

    it('opens a modal dialog named by the label, with the dialog id', async () => {
      await mountPicker({ dialogId: 'picker-dialog' });

      const panel = dialog()!;
      expect(panel.getAttribute('role')).toBe('dialog');
      expect(panel.getAttribute('aria-modal')).toBe('true');
      expect(panel.getAttribute('aria-label')).toBe('Choose a music model');
      expect(panel.id).toBe('picker-dialog');
      expect(sheet()).toBeNull();
    });

    it('lists the offered models in order with the heading and per-row cost', async () => {
      await mountPicker();

      expect(rows().map((r) => r.getAttribute('data-model-key'))).toEqual([...MODELS]);
      expect(body().querySelector('[role="listbox"]')?.getAttribute('aria-label')).toBe(
        'Music models',
      );
      expect(row('STABLE_AUDIO_25').textContent).toContain('Stable Audio 2.5');
      expect(row('STABLE_AUDIO_25').textContent).toContain('40');
      expect(row('LYRIA_2').textContent).toContain('12');
    });

    it('skips keys that have no catalog entry', async () => {
      await mountPicker({ models: ['LYRIA_2', 'NOT_A_MODEL'] });

      expect(rows().map((r) => r.getAttribute('data-model-key'))).toEqual(['LYRIA_2']);
    });

    it('marks the selected model and shows its details first', async () => {
      await mountPicker({ selected: 'LYRIA_2' });

      expect(row('LYRIA_2').getAttribute('aria-selected')).toBe('true');
      expect(row('STABLE_AUDIO_25').getAttribute('aria-selected')).toBe('false');
      expect(detailsTitle()).toBe('Lyria 2');
      expect(body().querySelector('[data-testid="media-model-details"]')!.textContent).toContain(
        'Selected',
      );
    });

    it('shows the details of a clicked row without choosing it', async () => {
      await mountPicker();

      row('WAN_3').click();
      await settle();

      expect(detailsTitle()).toBe('Wan 3');
      expect(row('WAN_3').getAttribute('aria-selected')).toBe('true');
      expect(emittedChoice()).toBeUndefined();
      expect(dialog()).not.toBeNull();
    });

    it('emits the highlighted model with Auto length and closes on Use model', async () => {
      await mountPicker();
      row('WAN_3').click();
      await settle();

      useButton().click();
      await settle();

      expect(emittedChoice()).toEqual([[{ modelKey: 'WAN_3', length: 'auto' }]]);
      expect(emittedOpen()?.at(-1)).toEqual([false]);
      expect(dialog()).toBeNull();
    });

    it('chooses the length picked in the details, and prices rows for it', async () => {
      await mountPicker();
      row('WAN_3').click();
      await settle();

      buttonByText('0:10').click();
      await settle();

      expect(row('WAN_3').textContent).toContain('140');
      useButton().click();
      await settle();
      expect(emittedChoice()).toEqual([[{ modelKey: 'WAN_3', length: 10 }]]);
    });

    it('starts from the draft length when it has one', async () => {
      await mountPicker({ draft: { durationSec: 60 } });

      expect(body().querySelector('[role="radio"][aria-checked="true"]')?.textContent?.trim()).toBe(
        '1:00',
      );
      useButton().click();
      await settle();
      expect(emittedChoice()).toEqual([[{ modelKey: 'STABLE_AUDIO_25', length: 60 }]]);
    });

    describe('length per highlighted model', () => {
      const checkedLength = () =>
        body().querySelector('[role="radio"][aria-checked="true"]')?.textContent?.trim();

      async function pickLengthThenHighlight(lengthLabel: string, key: string) {
        await mountPicker();
        buttonByText(lengthLabel).click();
        await settle();
        row(key).click();
        await settle();
      }

      it('falls back to Auto when the new model does not offer the length', async () => {
        await pickLengthThenHighlight('2:00', 'WAN_3');

        expect(checkedLength()).toBe('Auto');
        useButton().click();
        await settle();
        expect(emittedChoice()).toEqual([[{ modelKey: 'WAN_3', length: 'auto' }]]);
      });

      it('keeps the length when the new model offers it too', async () => {
        await pickLengthThenHighlight('0:30', 'WAN_3');

        expect(checkedLength()).toBe('0:30');
        useButton().click();
        await settle();
        expect(emittedChoice()).toEqual([[{ modelKey: 'WAN_3', length: 30 }]]);
      });

      it('emits Auto for a model with no Length control', async () => {
        await pickLengthThenHighlight('2:00', 'LYRIA_2');

        expect(checkedLength()).toBeUndefined();
        useButton().click();
        await settle();
        expect(emittedChoice()).toEqual([[{ modelKey: 'LYRIA_2', length: 'auto' }]]);
      });

      it('starts on Auto when the draft length is not one of the model options', async () => {
        await mountPicker({ draft: { durationSec: 45 } });

        expect(checkedLength()).toBe('Auto');
      });
    });

    it('filters rows by title, company or description and shows an empty message', async () => {
      await mountPicker();

      searchInput().value = 'google';
      searchInput().dispatchEvent(new Event('input'));
      await settle();
      expect(rows().map((r) => r.getAttribute('data-model-key'))).toEqual(['LYRIA_2']);

      searchInput().value = '  WAN ';
      searchInput().dispatchEvent(new Event('input'));
      await settle();
      expect(rows().map((r) => r.getAttribute('data-model-key'))).toEqual(['WAN_3']);

      searchInput().value = 'zzz-nothing';
      searchInput().dispatchEvent(new Event('input'));
      await settle();
      expect(rows()).toHaveLength(0);
      expect(body().querySelector('[data-testid="media-model-list"]')!.textContent).toContain(
        'No models match "zzz-nothing".',
      );
    });

    it('moves the highlight and focus with the arrow, Home and End keys', async () => {
      await mountPicker();
      const press = (key: string, from: string, index: number) => {
        row(from).dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
        return index;
      };

      press('ArrowDown', 'STABLE_AUDIO_25', 0);
      await settle();
      expect(row('LYRIA_2').getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(row('LYRIA_2'));

      press('End', 'LYRIA_2', 1);
      await settle();
      expect(row('WAN_3').getAttribute('aria-selected')).toBe('true');

      press('ArrowDown', 'WAN_3', 3);
      await settle();
      expect(row('WAN_3').getAttribute('aria-selected')).toBe('true');

      press('ArrowUp', 'WAN_3', 3);
      await settle();
      expect(row('MINIMAX_MUSIC_26').getAttribute('aria-selected')).toBe('true');

      press('Home', 'MINIMAX_MUSIC_26', 2);
      await settle();
      expect(row('STABLE_AUDIO_25').getAttribute('aria-selected')).toBe('true');

      press('ArrowUp', 'STABLE_AUDIO_25', 0);
      await settle();
      expect(row('STABLE_AUDIO_25').getAttribute('aria-selected')).toBe('true');
    });

    it('lets other keys through untouched', async () => {
      await mountPicker();
      const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });

      row('STABLE_AUDIO_25').dispatchEvent(event);

      expect(event.defaultPrevented).toBe(false);
    });

    it('does nothing for an arrow key when the filter hides every row', async () => {
      await mountPicker();
      const stable = row('STABLE_AUDIO_25');
      searchInput().value = 'zzz';
      searchInput().dispatchEvent(new Event('input'));
      await settle();

      stable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await settle();

      expect(detailsTitle()).toBe('Stable Audio 2.5');
    });

    it.each([
      [
        'Escape',
        () =>
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
      ],
      [
        'the scrim',
        () => body().querySelector<HTMLElement>('[data-testid="media-model-scrim"]')!.click(),
      ],
      ['Cancel', () => buttonByText('Cancel').click()],
      [
        'the close button',
        () =>
          body()
            .querySelector<HTMLElement>('button[aria-label="Close Choose a music model"]')!
            .click(),
      ],
    ])('closes on %s without choosing', async (_name, close) => {
      await mountPicker();

      close();
      await settle();

      expect(emittedOpen()?.at(-1)).toEqual([false]);
      expect(dialog()).toBeNull();
      expect(emittedChoice()).toBeUndefined();
    });

    it('restores focus to the opener after closing', async () => {
      const { opener } = await mountPicker();

      buttonByText('Cancel').click();
      await settle();

      expect(document.activeElement).toBe(opener);
    });

    it('ignores Escape while closed', async () => {
      await mountPicker({}, false);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle();

      expect(emittedOpen()).toBeUndefined();
    });

    it('resets the search, highlight and length each time it opens', async () => {
      await mountPicker();
      searchInput().value = 'wan';
      searchInput().dispatchEvent(new Event('input'));
      row('WAN_3').click();
      await settle();
      buttonByText('Cancel').click();
      await settle();

      await wrapper!.setProps({ open: true });
      await settle();

      expect(searchInput().value).toBe('');
      expect(rows()).toHaveLength(MODELS.length);
      expect(detailsTitle()).toBe('Stable Audio 2.5');
    });

    describe('unavailable models', () => {
      const unavailable = {
        MINIMAX_MUSIC_26: { reason: 'Songs are made in the Song studio.', badge: 'Song' },
      };

      it('badges the row, explains why, and refuses to choose it', async () => {
        await mountPicker({ unavailable });

        expect(row('MINIMAX_MUSIC_26').getAttribute('aria-disabled')).toBe('true');
        expect(row('MINIMAX_MUSIC_26').textContent).toContain('Song');
        expect(row('MINIMAX_MUSIC_26').getAttribute('title')).toBe(
          'Songs are made in the Song studio.',
        );
        expect(row('LYRIA_2').getAttribute('aria-disabled')).toBeNull();

        row('MINIMAX_MUSIC_26').click();
        await settle();
        expect(body().querySelector('[data-testid="media-model-unavailable"]')?.textContent).toBe(
          'Songs are made in the Song studio.',
        );
        expect(useButton().getAttribute('aria-disabled')).toBe('true');
        expect(useButton().getAttribute('title')).toBe('Songs are made in the Song studio.');

        useButton().click();
        await settle();
        expect(emittedChoice()).toBeUndefined();
        expect(dialog()).not.toBeNull();
      });
    });

    describe('draft notes', () => {
      it('shows the empty-draft hint when nothing is written', async () => {
        await mountPicker();

        const draft = body().querySelector('[data-testid="media-model-draft"]')!;
        expect(draft.textContent).toContain('Nothing written yet');
      });

      it('gives every tracked field one line before anything is written', async () => {
        await mountPicker({ draft: { promptChars: 0, lyricsChars: 0, durationSec: null } });
        const items = () =>
          Array.from(body().querySelectorAll('[data-testid="media-model-draft"] li')).map((li) =>
            li.textContent?.trim(),
          );

        expect(items()).toEqual([
          'Prompt, nothing yet',
          'Lyrics not used by Stable Audio 2.5',
          'Length, Auto',
        ]);

        row('LYRIA_2').click();
        await settle();
        expect(items()[2]).toBe('Length, fixed by Lyria 2');

        row('MINIMAX_MUSIC_26').click();
        await settle();
        expect(items().slice(1)).toEqual([
          'Lyrics, nothing yet',
          'Length, set by Minimax Music 2.6',
        ]);
      });

      it('adds comparison facts to the rows of a short list only', async () => {
        const facts = () =>
          Array.from(body().querySelectorAll('[data-testid="media-model-row-facts"]')).map((el) =>
            Array.from(el.children).map((fact) => fact.textContent?.trim()),
          );
        await mountPicker();
        expect(facts()).toEqual([]);

        wrapper!.unmount();
        document.body.innerHTML = '';
        await mountPicker({ models: ['P_VIDEO', 'WAN_3'], selected: 'P_VIDEO' });
        expect(facts()).toEqual([
          ['Draft then render', 'Up to 0:20'],
          ['Long cinematic clips', 'Up to 0:30'],
        ]);
      });

      it('lists what carries over, is unused or over the limit for the highlighted model', async () => {
        await mountPicker({ draft: { promptChars: 100, lyricsChars: 10, durationSec: 200 } });

        const items = Array.from(
          body().querySelectorAll('[data-testid="media-model-draft"] li'),
        ).map((li) => li.textContent?.trim());
        expect(items).toEqual([
          'Prompt, 100 characters, carries over',
          'Lyrics not used by Stable Audio 2.5',
          'Length is 3:20, over the 3:10 limit. Kept as written.',
        ]);
      });

      it('keeps the draft list in the left pane only', async () => {
        await mountPicker({ draft: { lyricsChars: 10 } });

        expect(
          body().querySelector(
            '[data-testid="media-model-details"] [data-testid="media-model-draft-notes"]',
          ),
        ).toBeNull();
      });

      it('summarises carried fields in the footer with correct grammar', async () => {
        await mountPicker({ draft: { promptChars: 100 } });
        expect(dialog()!.textContent).toContain('Your prompt carries over.');

        wrapper!.unmount();
        document.body.innerHTML = '';
        await mountPicker({ draft: { promptChars: 100, durationSec: 30 } });
        expect(dialog()!.textContent).toContain('Your prompt and length carry over.');

        wrapper!.unmount();
        document.body.innerHTML = '';
        await mountPicker({ draft: { promptChars: 1, durationSec: 30 }, selected: 'WAN_3' });
        expect(dialog()!.textContent).toContain('Your prompt and length carry over.');
      });

      it('treats lyrics as plural when they are the only carried field', async () => {
        await mountPicker({
          models: ['MINIMAX_MUSIC_26', 'WAN_3'],
          selected: 'MINIMAX_MUSIC_26',
          draft: { lyricsChars: 5 },
        });

        expect(dialog()!.textContent).toContain('Your lyrics carry over.');
      });

      it('says nothing in the footer when no field carries over', async () => {
        await mountPicker({ draft: { lyricsChars: 10 } });

        expect(dialog()!.textContent).not.toContain('carries over.');
        expect(dialog()!.textContent).not.toContain('carry over.');
      });
    });
  });

  describe('when no offered model has a catalog entry', () => {
    it('opens with an empty list and no details pane', async () => {
      await mountPicker({ models: ['NOT_A_MODEL'], draft: { durationSec: 30 } });

      expect(dialog()).not.toBeNull();
      expect(rows()).toEqual([]);
      expect(body().querySelector('[data-testid="media-model-details"]')).toBeNull();
      expect(dialog()!.textContent).not.toContain('carry over.');
    });

    it('chooses nothing when Use model is pressed', async () => {
      await mountPicker({ models: [] });

      useButton()?.click();
      await settle();

      expect(emittedChoice()).toBeUndefined();
    });

    it('drops the details pane when the offered models are emptied while open', async () => {
      await mountPicker();
      expect(detailsTitle()).toBe('Stable Audio 2.5');

      await wrapper!.setProps({ models: [] });
      await settle();

      expect(rows()).toEqual([]);
      expect(body().querySelector('[data-testid="media-model-details"]')).toBeNull();
    });
  });

  describe('when the page has no focused element to restore', () => {
    it('opens and closes without moving focus', async () => {
      const active = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(null);
      await mountPicker();

      await wrapper!.setProps({ open: false });
      await settle();

      expect(dialog()).toBeNull();
      active.mockRestore();
    });
  });

  describe('at touch width', () => {
    beforeEach(() => {
      touch = true;
      stubMatchMedia();
    });

    it('renders the picker inside a bottom sheet instead of the desktop dialog', async () => {
      await mountPicker({ dialogId: 'picker-sheet' });

      expect(sheet()).not.toBeNull();
      expect(dialog()).toBeNull();
      expect(sheet()!.textContent).toContain('Music models');
      expect(sheet()!.textContent).toContain('Stable Audio 2.5');
    });

    it('keeps the draft pane out of the sheet and shows the notes inside the details', async () => {
      await mountPicker({ draft: { lyricsChars: 10 } });

      expect(body().querySelector('[data-testid="media-model-draft"]')).toBeNull();
      expect(
        body().querySelector('[data-testid="media-model-draft-notes"]')?.textContent,
      ).toContain('Lyrics not used by Stable Audio 2.5');
    });

    it('chooses the highlighted model from the sheet and closes it', async () => {
      await mountPicker();
      row('LYRIA_2').click();
      await settle();

      useButton().click();
      await settle();

      expect(emittedChoice()).toEqual([[{ modelKey: 'LYRIA_2', length: 'auto' }]]);
      expect(emittedOpen()?.at(-1)).toEqual([false]);
    });

    it('ignores Escape handled by the desktop modal', async () => {
      await mountPicker();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle();

      expect(emittedChoice()).toBeUndefined();
    });
  });
});
