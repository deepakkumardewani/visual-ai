import type { MediaAssetDto } from '@visual-ai/shared';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CaptionResult from '@/components/Tools/CaptionResult.vue';

const ASSET = {
  id: 'c1',
  type: 'video',
  title: 'Captioned',
  url: 'https://cdn.test/c.mp4',
  transcriptUrl: 'https://cdn.test/t.txt',
} as MediaAssetDto;

let wrapper: VueWrapper | undefined;

function mountResult(asset: MediaAssetDto = ASSET) {
  wrapper = mount(CaptionResult, {
    props: { asset },
    global: { stubs: { ResultCard: { template: '<div data-testid="result-card-stub" />' } } },
  });
  return wrapper;
}

function stubTranscript(text: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(text) }),
  );
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CaptionResult', () => {
  it('shows the transcript as escaped plain text', async () => {
    stubTranscript('<img src=x onerror=alert(1)> hello');
    const w = mountResult();
    await flushPromises();
    const pre = w.get('[data-testid="transcript-text"]');
    expect(pre.text()).toBe('<img src=x onerror=alert(1)> hello');
    expect(pre.find('img').exists()).toBe(false);
  });

  it('turns a timed transcript into lines that seek the video and mark the one being spoken', async () => {
    stubTranscript(
      JSON.stringify([
        { word: 'We', start: 0.2, end: 0.4 },
        { word: ' left.', start: 0.4, end: 0.9 },
        { word: ' Then', start: 1.5, end: 1.8 },
        { word: ' rain.', start: 1.8, end: 2.4 },
      ]),
    );
    const w = mountResult();
    await flushPromises();
    await w.setProps({ currentTime: 1.6 });
    const lines = w.findAll('[data-testid="transcript-line"]');
    expect(lines).toHaveLength(2);
    expect(lines[1].text()).toContain('Then rain.');
    expect(lines[1].attributes('aria-current')).toBe('true');
    expect(lines[1].find('[data-testid="transcript-now"]').exists()).toBe(true);
    expect(lines[0].attributes('aria-current')).toBeUndefined();
    await lines[0].trigger('click');
    expect(w.emitted('seek')).toEqual([[0.2]]);
  });

  it('omits the transcript section when the asset has none', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const w = mountResult({ ...ASSET, transcriptUrl: undefined });
    expect(w.find('#transcript-heading').exists()).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('disables Copy and Download until the transcript has loaded', async () => {
    stubTranscript('hi');
    const w = mountResult();
    expect(w.get('[data-testid="transcript-copy"]').attributes('disabled')).toBeDefined();
    await flushPromises();
    expect(w.get('[data-testid="transcript-copy"]').attributes('disabled')).toBeUndefined();
    expect(w.get('[data-testid="transcript-download"]').attributes('disabled')).toBeUndefined();
  });

  it('shows fallback copy when the response is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const w = mountResult();
    await flushPromises();
    expect(w.get('[role="status"]').text()).toBe(
      'The transcript could not be loaded. Download it instead.',
    );
    expect(w.find('[data-testid="transcript-text"]').exists()).toBe(false);
    const link = w.get('[data-testid="transcript-download-link"]');
    expect(link.attributes('href')).toBe(ASSET.transcriptUrl);
    expect(link.attributes('download')).toBe('transcript.txt');
    expect(w.find('[data-testid="transcript-download"]').exists()).toBe(false);
  });

  it('shows fallback copy when the request throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const w = mountResult();
    await flushPromises();
    expect(w.find('[role="status"]').exists()).toBe(true);
  });

  it('reloads when the transcript url changes', async () => {
    stubTranscript('first');
    const w = mountResult();
    await flushPromises();
    stubTranscript('second');
    await w.setProps({ asset: { ...ASSET, transcriptUrl: 'https://cdn.test/t2.txt' } });
    await flushPromises();
    expect(w.get('[data-testid="transcript-text"]').text()).toBe('second');
  });

  it('ignores an older transcript that fails after a newer one has loaded', async () => {
    let failOlder: (reason: Error) => void = () => undefined;
    const older = new Promise((_, reject) => (failOlder = reject));
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockReturnValueOnce(older)
        .mockResolvedValue({ ok: true, text: () => Promise.resolve('newer') }),
    );
    const w = mountResult();
    await w.setProps({ asset: { ...ASSET, transcriptUrl: 'https://cdn.test/t2.txt' } });
    await flushPromises();
    failOlder(new Error('offline'));
    await flushPromises();
    expect(w.get('[data-testid="transcript-text"]').text()).toBe('newer');
    expect(w.find('[data-testid="transcript-download-link"]').exists()).toBe(false);
    expect(w.find('[data-testid="transcript-download"]').exists()).toBe(true);
  });

  it('copies the transcript and flashes Copied, then resets', async () => {
    stubTranscript('hello');
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const w = mountResult();
    await flushPromises();
    await w.get('[data-testid="transcript-copy"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(w.get('[data-testid="transcript-copy"]').text()).toBe('Copied');
    vi.advanceTimersByTime(2000);
    await flushPromises();
    expect(w.get('[data-testid="transcript-copy"]').text()).toBe('Copy');
  });

  it('keeps the Copy label when the clipboard rejects', async () => {
    stubTranscript('hello');
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    const w = mountResult();
    await flushPromises();
    await w.get('[data-testid="transcript-copy"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="transcript-copy"]').text()).toBe('Copy');
  });

  it('downloads the transcript as transcript.txt', async () => {
    stubTranscript('hello');
    const createObjectURL = vi.fn(() => 'blob:t');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const w = mountResult();
    await flushPromises();
    await w.get('[data-testid="transcript-download"]').trigger('click');
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toBe('hello');
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:t');
  });
});
