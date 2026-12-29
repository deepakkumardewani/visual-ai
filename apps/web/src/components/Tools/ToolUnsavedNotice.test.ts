import type { MediaAssetDto } from '@visual-ai/shared';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import { FOCUS_TARGET_ATTR } from '@/components/Studio/studioFrameTokens';
import ToolUnsavedNotice from '@/components/Tools/ToolUnsavedNotice.vue';

import { useUnsavedResultsStore } from '@/stores/unsavedResults';
import { useUserStore } from '@/stores/user';

const TOOL = 'autocaption';
const HOUR_MS = 60 * 60 * 1000;
const assetOf = (id: string, title = id) =>
  ({
    id,
    url: `https://files.example/${id}.mp4`,
    title,
    type: 'video',
    saved: false,
  }) as MediaAssetDto;

let wrapper: VueWrapper | undefined;

function mountNotice(stagedId?: string) {
  wrapper = mount(ToolUnsavedNotice, {
    props: { tool: TOOL, stagedId },
    attachTo: document.body,
  });
  return wrapper;
}

const confirmButton = () =>
  document.querySelector<HTMLElement>('[data-testid="unsaved-discard-confirm"]');
const keptIds = () =>
  useUnsavedResultsStore()
    .listFor(TOOL)
    .map(({ asset }) => asset.id);

describe('ToolUnsavedNotice', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setActivePinia(createPinia());
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
  });

  it('renders nothing when every result was stored', () => {
    expect(mountNotice().find('[data-testid="unsaved-dismiss"]').exists()).toBe(false);
  });

  it('keeps the result until the discard is confirmed', async () => {
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    const notice = mountNotice('first');
    await notice.get('[data-testid="unsaved-dismiss"]').trigger('click');
    expect(keptIds()).toEqual(['first']);
    confirmButton()?.click();
    await nextTick();
    expect(keptIds()).toEqual([]);
  });

  it('discards only the older result whose button was pressed', async () => {
    const store = useUnsavedResultsStore();
    store.keep(TOOL, assetOf('first'));
    store.keep(TOOL, assetOf('second'));
    const notice = mountNotice('second');
    await notice.get('[data-testid="unsaved-older-discard"]').trigger('click');
    confirmButton()?.click();
    await nextTick();
    expect(keptIds()).toEqual(['second']);
  });

  it('moves focus to the stage once the last result is discarded', async () => {
    const stage = document.createElement('div');
    stage.tabIndex = -1;
    stage.setAttribute(FOCUS_TARGET_ATTR, '');
    document.body.append(stage);
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    await mountNotice('first').get('[data-testid="unsaved-dismiss"]').trigger('click');
    confirmButton()?.focus();
    confirmButton()?.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(stage));
    stage.remove();
  });

  it('says "this" for the staged result and "your last" for any other', async () => {
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    const notice = mountNotice('first');
    expect(notice.text()).toContain("This video wasn't saved");
    await notice.setProps({ stagedId: 'earlier' });
    expect(notice.text()).toContain("Your last video wasn't saved");
  });

  describe('several results with the same title', () => {
    /** Three runs 20 seconds apart, inside one minute. */
    function keepThree() {
      vi.useFakeTimers({ now: new Date(2026, 0, 5, 9, 30, 0), toFake: ['Date'] });
      for (const id of ['first', 'second', 'third']) {
        useUnsavedResultsStore().keep(TOOL, assetOf(id, 'Captioned video'));
        vi.setSystemTime(Date.now() + 20_000);
      }
    }
    const named = (name: string) => expect.stringMatching(name);

    it('gives every row, button and dialog the time that result was made', async () => {
      keepThree();
      const notice = mountNotice('third');
      const labels = notice.findAll('button').map((button) => button.attributes('aria-label'));
      expect(labels.slice(1)).toEqual([
        named('Download video, made 9:30:40'),
        named('Discard video, made 9:30:40'),
        named('Download Captioned video, made 9:30:20'),
        named('Discard Captioned video, made 9:30:20'),
        named('Download Captioned video, made 9:30:00'),
        named('Discard Captioned video, made 9:30:00'),
      ]);
      expect(notice.findAll('li').map((row) => row.text())).toEqual([
        named('made 9:30:20'),
        named('made 9:30:00'),
      ]);
      await notice.findAll('[data-testid="unsaved-older-discard"]')[1].trigger('click');
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        'Captioned video, made 9:30:00',
      );
    });
  });

  it('keeps the name in the dialog while it closes', async () => {
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    await mountNotice('first').get('[data-testid="unsaved-dismiss"]').trigger('click');
    const title = document.querySelector('[role="dialog"] h2');
    confirmButton()?.click();
    await nextTick();
    expect(title?.textContent?.trim()).toBe('Discard this video?');
  });

  it('stops offering a download once the file has expired, and removes it without asking', async () => {
    vi.useFakeTimers({
      now: new Date(2026, 0, 5, 9, 30),
      toFake: ['Date', 'setInterval', 'clearInterval'],
    });
    const store = useUnsavedResultsStore();
    store.keep(TOOL, assetOf('first'));
    store.keep(TOOL, assetOf('second'));
    const notice = mountNotice('second');
    expect(notice.find('[data-testid="unsaved-download"]').exists()).toBe(true);
    await vi.advanceTimersByTimeAsync(HOUR_MS);
    expect(notice.text()).toContain('can no longer be downloaded');
    expect(notice.text()).toContain('Download expired');
    expect(notice.find('[data-testid="unsaved-download"]').exists()).toBe(false);
    expect(notice.find('[data-testid="unsaved-older-download"]').exists()).toBe(false);
    await notice.get('[data-testid="unsaved-dismiss"]').trigger('click');
    expect(confirmButton()).toBeNull();
    expect(keptIds()).toEqual(['first']);
  });

  it('closes the question when somebody else signs in', async () => {
    useUserStore().userId = 'user-1';
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    await mountNotice('first').get('[data-testid="unsaved-dismiss"]').trigger('click');
    expect(confirmButton()).not.toBeNull();
    useUserStore().userId = 'user-2';
    await vi.waitFor(() => expect(confirmButton()).toBeNull());
  });
});
