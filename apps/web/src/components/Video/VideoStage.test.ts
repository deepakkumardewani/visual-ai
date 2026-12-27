import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import type { MediaAssetDto } from '@visual-ai/shared';

import VideoStage from '@/components/Video/VideoStage.vue';
import type { MediaJobState } from '@/composables/useMediaJob';

vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule);

const TAKE: MediaAssetDto = {
  id: 'take-1',
  type: 'video',
  feature: 'video',
  modelKey: 'fake-video',
  title: 'Harbor at dawn',
  url: 'https://cdn.test/harbor.mp4',
  posterUrl: 'https://cdn.test/harbor.jpg',
  width: 1280,
  height: 720,
  durationSec: 4.6,
  creditsCharged: 20,
  saved: true,
} as MediaAssetDto;

const OTHER_TAKE: MediaAssetDto = { ...TAKE, id: 'take-2', title: 'Night market' };

const IDLE: MediaJobState = { phase: 'idle' };
const RUNNING: MediaJobState = { phase: 'running', stage: 'mastering', elapsedMs: 65_000 };
const JOB = { prompt: 'A slow pan over boats', modelLabel: 'P-Video', meta: 'P-Video · 720p' };
const ARRIVE_CLASS = 'stage-caption-arrive';

type StageProps = InstanceType<typeof VideoStage>['$props'];

let wrapper: VueWrapper | undefined;

function mountStage(props: Partial<StageProps> = {}) {
  const mounted = mount(VideoStage, {
    props: { asset: TAKE, state: IDLE, job: JOB, ...props },
    attachTo: document.body,
    global: { stubs: { transition: false } },
  });
  wrapper = mounted;
  return mounted;
}

const find = (testId: string) => wrapper!.find(`[data-testid="${testId}"]`);
const get = (testId: string) => wrapper!.get(`[data-testid="${testId}"]`);
const boxRatio = () => get('video-stage-box').get('[aria-hidden="true"]').attributes('style');
const captionOf = () => get('video-stage-title').element.parentElement!.parentElement!;

describe('VideoStage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('which states render', () => {
    it('renders nothing before the first take while idle', () => {
      mountStage({ asset: null });

      expect(find('video-stage').exists()).toBe(false);
    });

    it('renders nothing for an insufficient-credits state with no take', () => {
      mountStage({ asset: null, state: { phase: 'insufficient', required: 20, available: 3 } });

      expect(find('video-stage').exists()).toBe(false);
    });

    it('renders the running job even before the first take', () => {
      mountStage({ asset: null, state: RUNNING });

      expect(find('video-stage').exists()).toBe(true);
      expect(find('video-result').exists()).toBe(false);
      expect(find('job-progress').exists()).toBe(true);
    });
  });

  describe('running job', () => {
    it.each<MediaJobState>([{ phase: 'submitting' }, { phase: 'queued' }])(
      'shows $phase as waiting for a slot at 0:00',
      (state) => {
        mountStage({ state });

        expect(get('job-progress-stage').text()).toBe('Waiting for a slot');
        expect(get('job-progress').text()).toContain('0:00');
      },
    );

    it('shows the server stage and elapsed time while running', () => {
      mountStage({ state: RUNNING });

      expect(get('job-progress-stage').text()).toBe('Encoding your shot');
      expect(get('job-progress').text()).toContain('1:05');
    });

    it('captions the job with its prompt and settings instead of the take', () => {
      mountStage({ state: RUNNING });

      expect(get('video-stage-job').get('h2').text()).toBe('A slow pan over boats');
      expect(get('video-stage-job').get('p').text()).toBe('P-Video · 720p');
      expect(find('video-stage-title').exists()).toBe(false);
    });

    it('keeps the staged take underneath and unusable', () => {
      mountStage({ state: RUNNING });

      const result = get('video-result');
      expect(result.attributes('inert')).toBeDefined();
      expect(result.attributes('inert')).not.toBe('false');
    });

    it('keeps the same stage box and ratio from idle to running', async () => {
      mountStage();
      const box = get('video-stage-box').element;
      const ratio = boxRatio();

      await wrapper!.setProps({ state: RUNNING });

      expect(get('video-stage-box').element).toBe(box);
      expect(boxRatio()).toBe(ratio);
    });
  });

  describe('box ratio', () => {
    it.each([
      ['a portrait take', { width: 720, height: 1280 }, 16 / 9],
      ['a take without dimensions', { width: undefined, height: undefined }, 16 / 9],
      ['an ultrawide take', { width: 2100, height: 900 }, 2100 / 900],
    ])('sizes the box for %s', (_name, size, expected) => {
      mountStage({ asset: { ...TAKE, ...size } });

      expect(Number.parseFloat(boxRatio()!.replace('aspect-ratio:', ''))).toBeCloseTo(expected, 3);
    });
  });

  describe('failed job', () => {
    const failed: MediaJobState = {
      phase: 'failed',
      message: 'The model timed out.',
      noCharge: true,
    };

    it('names the model and says once that no credits were used', () => {
      mountStage({ state: failed });

      const alert = get('studio-error-state');
      expect(alert.get('h3').text()).toBe('P-Video couldn’t finish this one.');
      expect(alert.text()).toContain('The model timed out.');
      expect(alert.text().match(/No credits were used\./g)).toHaveLength(1);
      expect(find('job-progress').exists()).toBe(false);
    });

    it('omits the no-charge line when the failure was charged', () => {
      mountStage({ state: { ...failed, noCharge: false } });

      expect(get('studio-error-state').text()).not.toContain('No credits were used.');
    });

    it('emits retry from the main action and edit from the secondary one', async () => {
      mountStage({ state: failed });

      await get('studio-error-action').trigger('click');
      await get('studio-error-secondary').trigger('click');

      expect(wrapper!.emitted('retry')).toHaveLength(1);
      expect(wrapper!.emitted('edit')).toHaveLength(1);
      expect(wrapper!.emitted('dismiss')).toBeUndefined();
    });

    it('keeps focus on the stage when the card leaves with its button', async () => {
      mountStage({ state: failed });
      const action = get('studio-error-action');
      (action.element as HTMLElement).focus();

      await action.trigger('click');
      await wrapper!.setProps({ state: { phase: 'submitting' } });

      expect(document.activeElement).toBe(get('video-stage').element);
    });
  });

  describe('rejected job', () => {
    it('offers Dismiss and Edit prompt', async () => {
      mountStage({ state: { phase: 'rejected', message: 'That prompt is not allowed.' } });

      expect(get('studio-error-state').text()).toContain('That prompt is not allowed.');
      expect(get('studio-error-action').text()).toBe('Dismiss');
      await get('studio-error-action').trigger('click');
      await get('studio-error-secondary').trigger('click');

      expect(wrapper!.emitted('dismiss')).toHaveLength(1);
      expect(wrapper!.emitted('edit')).toHaveLength(1);
      expect(wrapper!.emitted('retry')).toBeUndefined();
    });
  });

  describe('take caption and actions', () => {
    it('shows the title and what the render recorded', () => {
      mountStage();

      expect(get('video-stage-title').text()).toBe('Harbor at dawn');
      expect(wrapper!.text()).toContain('fake-video · 720p · 5s · 16:9');
      expect(find('draft-label').exists()).toBe(false);
    });

    it('links the download to the take url under its title', () => {
      mountStage();

      expect(get('result-download').attributes('href')).toBe('https://cdn.test/harbor.mp4');
      expect(get('result-download').attributes('download')).toBe('Harbor at dawn');
    });

    it('emits more with the take and the button that anchors the menu', async () => {
      mountStage();
      const button = get('video-stage-more');

      await button.trigger('click');

      expect(wrapper!.emitted('more')).toEqual([[TAKE, button.element]]);
    });

    it('labels a draft and offers the full render', async () => {
      mountStage({ draft: true, finalRender: { resolution: '1080p', cost: 40 } });

      expect(get('draft-label').text()).toContain('draft');
      expect(get('render-final').text()).toContain('Full render');
      expect(get('render-final').text()).toContain('1080p · 40 credits');
      await get('render-final').trigger('click');

      expect(wrapper!.emitted('render-final')).toHaveLength(1);
    });

    it.each([
      ['the take is not a draft', { finalRender: { resolution: '1080p', cost: 40 } }],
      ['there is nothing to render up to', { draft: true }],
    ])('offers no full render when %s', (_name, props) => {
      mountStage(props);

      expect(find('render-final').exists()).toBe(false);
    });
  });

  describe('unsaved take', () => {
    const unsaved: MediaAssetDto = {
      ...TAKE,
      saved: false,
      prompt: 'A harbor',
      format: 'mp4',
      bytes: 1024,
    };

    it('shows no notice for a saved take', () => {
      mountStage();

      expect(find('unsaved-result-notice').exists()).toBe(false);
    });

    it('keeps the download but offers no menu', () => {
      mountStage({ asset: unsaved });

      expect(find('result-download').exists()).toBe(true);
      expect(find('video-stage-more').exists()).toBe(false);
    });

    it('stays dismissed for that take but warns again for the next unsaved one', async () => {
      mountStage({ asset: unsaved });
      expect(find('unsaved-result-notice').exists()).toBe(true);

      await get('unsaved-dismiss').trigger('click');
      expect(find('unsaved-result-notice').exists()).toBe(false);

      await wrapper!.setProps({
        asset: {
          ...OTHER_TAKE,
          saved: false,
          width: undefined,
          height: undefined,
        },
      });
      expect(find('unsaved-result-notice').exists()).toBe(true);
    });
  });

  describe('arrival', () => {
    it('marks a finished job as arriving until its transition ends', async () => {
      mountStage({ state: RUNNING });

      await wrapper!.setProps({
        asset: OTHER_TAKE,
        state: { phase: 'succeeded', asset: OTHER_TAKE },
      });
      expect(captionOf().classList).toContain(ARRIVE_CLASS);

      await vi.waitFor(() => expect(captionOf().classList).not.toContain(ARRIVE_CLASS));
    });

    it('does not replay the arrival when another take is picked', async () => {
      mountStage();

      await wrapper!.setProps({ asset: OTHER_TAKE });
      await nextTick();

      expect(get('video-stage-title').text()).toBe('Night market');
      expect(captionOf().classList).not.toContain(ARRIVE_CLASS);
    });
  });
});
