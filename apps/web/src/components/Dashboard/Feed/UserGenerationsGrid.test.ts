import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('vue-clerk', () => ({
  useUser: () => ({ isSignedIn: { value: false }, user: { value: null } }),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import type { IImage } from '@visual-ai/shared';

import UserGenerationsGrid from '@/components/Dashboard/Feed/UserGenerationsGrid.vue';
import { useAppStore } from '@/stores/app';
import { useAsideStore } from '@/stores/aside';
import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';
import { FeatureType, type IImageObject } from '@/types';

const sample: IImageObject = {
  _id: 'gen-1',
  userId: 'user-1',
  prompt: 'A quiet lake at dawn',
  featureType: FeatureType.IMAGE,
  modelName: 'Flux Basic',
  createdAt: new Date('2024-06-01T10:30:00.000Z'),
  images: [
    {
      name: 'lake',
      aiImageUrl: 'https://cdn.example.com/lake.jpg',
      resolution: '1k',
      aspectRatio: '1:1',
      width: 1024,
      height: 1024,
      format: 'jpg',
      bytes: 1200,
    },
  ],
};

const stubs = {
  'font-awesome-icon': true,
  GenerationErrorBanner: { template: '<div data-testid="generation-error-stub" />' },
  ResultNextActions: { template: '<div data-testid="result-next-actions-stub" />' },
  ImageDialog: { template: '<div data-testid="image-dialog-stub" />' },
  ImageActionButtons: { template: '<div data-testid="image-actions-stub" />' },
};

describe('UserGenerationsGrid', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('hides the creations header while there are no results and no pending job', () => {
    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [createPinia()], stubs },
    });

    expect(wrapper.find('header').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Your creations');
    expect(wrapper.find('[data-testid="user-generation-card"]').exists()).toBe(false);
  });

  it('filters non-image history out of the grid', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      sample,
      { ...sample, _id: 'up-1', featureType: FeatureType.UPSCALE, prompt: 'Upscaled lake' },
    ];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.findAll('[data-testid="user-generation-card"]')).toHaveLength(1);
    expect(wrapper.text()).not.toContain('Upscaled lake');
  });

  it('renders history cards and remixed prompts', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.get('[data-testid="user-generation-card"]').text()).toContain(
      'A quiet lake at dawn',
    );
    expect(wrapper.text()).toContain('Flux Basic');
    expect(wrapper.text()).toContain('1024×1024');
    expect(wrapper.get('header').text()).toContain('Your creations');
    expect(wrapper.get('header').text()).toContain('1');

    await wrapper.get('button.remix-btn').trigger('click');
    expect(useAsideStore().typingPrompt).toBe('A quiet lake at dawn');
  });

  it('bounds extreme 1:4 and 4:1 images to the tile ratio limits', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const sized = (id: string, width: number, height: number): IImageObject => ({
      ...sample,
      _id: id,
      images: [{ ...sample.images[0], width, height }],
    });
    useUserStore().history = [
      sized('tall', 256, 1024),
      sized('wide', 1024, 256),
      sized('tiny', 32, 32),
    ];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    const ratios = wrapper
      .findAll('.generation-tile')
      .map((tile) => Number(/aspect-ratio:\s*([\d.]+)/.exec(tile.attributes('style') ?? '')?.[1]));
    expect(ratios).toHaveLength(3);
    expect(ratios[0]).toBeCloseTo(9 / 21);
    expect(ratios[1]).toBeCloseTo(21 / 9);
    expect(ratios[2]).toBe(1);
  });

  it('omits dimensions when width or height is missing', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      {
        ...sample,
        images: [
          {
            ...sample.images[0],
            width: undefined as unknown as number,
            height: undefined as unknown as number,
          },
        ],
      },
    ];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.text()).not.toContain('×');
  });

  it('shows pending tiles while generating and opens the image dialog', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];
    useGenerateStore().isLoading = true;
    useGenerateStore().activePrompt = 'A quiet lake at dawn';
    useAsideStore().noOfOutputs = 2;

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.get('[data-testid="pending-generation-row"]').text()).toContain('Generating');
    expect(wrapper.get('header').text()).toContain('Your creations');
    expect(wrapper.findAll('[data-testid="pending-tile"]')).toHaveLength(2);

    await wrapper.get('[aria-label^="View image"]').trigger('click');
    expect(useDialogStore().showImageDialog).toBe(true);
  });

  it('opens the dialog from Enter and Space on a tile', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    const tile = wrapper.get('[aria-label^="View image"]');
    await tile.trigger('keydown', { key: 'Enter' });
    expect(useDialogStore().showImageDialog).toBe(true);

    useDialogStore().showImageDialog = false;
    await tile.trigger('keydown', { key: ' ' });
    expect(useDialogStore().showImageDialog).toBe(true);

    useDialogStore().showImageDialog = false;
    await tile.trigger('keydown', { key: 'Tab' });
    expect(useDialogStore().showImageDialog).toBe(false);
  });

  it.each(['Enter', ' '])('leaves "%s" on a tile button to that button', async (key) => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];
    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });
    const button = document.createElement('button');
    wrapper.get('[aria-label^="View image"]').element.append(button);

    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    button.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(useDialogStore().showImageDialog).toBe(false);
  });

  it('shows real job progress percent and status', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useGenerateStore().isLoading = true;
    useGenerateStore().jobProgress = 42.4;
    useGenerateStore().jobStatus = 'processing';
    useGenerateStore().activePrompt = 'Lake';

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.find('[aria-label="42% complete"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('42%');

    useGenerateStore().jobProgress = null;
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('Processing');

    useGenerateStore().jobStatus = 'queued';
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('Queued');
  });

  it('gives starting and processing jobs distinct tiles', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useGenerateStore().isLoading = true;

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });
    const row = () => wrapper.get('[data-testid="pending-generation-row"]');
    const tile = () => wrapper.get('[data-testid="pending-tile"]');

    expect(row().attributes('data-phase')).toBe('starting');
    expect(tile().classes()).toContain('pending-tile--starting');

    useGenerateStore().jobStatus = 'processing';
    await wrapper.vm.$nextTick();
    expect(row().attributes('data-phase')).toBe('processing');
    expect(tile().classes()).toContain('pending-tile--processing');
    expect(row().text()).toContain('Processing');
  });

  it('bounds extreme aspect ratios so a pillar or strip cannot break the grid', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const withSize = (id: string, width: number, height: number): IImageObject => ({
      ...sample,
      _id: id,
      images: [{ ...sample.images[0], width, height, aspectRatio: `${width}:${height}` }],
    });
    useUserStore().history = [withSize('tall', 256, 1024), withSize('wide', 1024, 256)];

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    const ratios = wrapper
      .findAll('.generation-tile')
      .map((tile) => Number(tile.attributes('style')?.match(/aspect-ratio:\s*([\d.]+)/)?.[1]));

    expect(ratios[0]).toBeCloseTo(9 / 21);
    expect(ratios[1]).toBeCloseTo(21 / 9);
  });

  it('closes the viewer when the open creation is deleted elsewhere', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];
    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });

    await wrapper.get('.generation-tile').trigger('click');
    expect(useDialogStore().showImageDialog).toBe(true);

    useUserStore().history = [];
    await flushPromises();

    expect(useDialogStore().showImageDialog).toBe(false);
    expect(wrapper.find('[data-testid="user-generation-card"]').exists()).toBe(false);
  });

  it('reveals next actions when a generation finishes', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];
    useGenerateStore().isLoading = true;

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.find('[data-testid="result-next-actions-stub"]').exists()).toBe(false);

    useGenerateStore().isLoading = false;
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="result-next-actions-stub"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="user-generation-card"]').classes()).toContain(
      'generation-row--fresh',
    );

    await wrapper.get('[data-testid="user-generation-card"]').trigger('animationend');
    expect(wrapper.get('[data-testid="user-generation-card"]').classes()).not.toContain(
      'generation-row--fresh',
    );
  });

  it('uses a Cloudinary URL when a public id is present', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      {
        ...sample,
        images: [
          { ...sample.images[0], aiImagePublicId: 'folder/lake', aiImageUrl: 'https://unused' },
        ],
      },
    ];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    const src = wrapper.get('img').attributes('src') ?? '';
    expect(src).toContain('/q_auto,f_auto/folder/lake');
  });

  it('falls back to a square aspect when the ratio is missing a colon', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useGenerateStore().isLoading = true;
    useAsideStore().aspectRatio = { ...useAsideStore().aspectRatio, title: 'square' };

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    expect(wrapper.get('[data-testid="pending-tile"]').attributes('style')).toContain('1 / 1');
  });

  it('groups creations from different days', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      sample,
      {
        ...sample,
        _id: 'gen-2',
        prompt: 'Night market',
        createdAt: new Date('2024-06-03T18:00:00.000Z'),
      },
    ];

    const wrapper = mount(UserGenerationsGrid, {
      global: { plugins: [pinia], stubs },
    });

    await flushPromises();
    expect(wrapper.findAll('[data-testid="generation-date-group"]').length).toBeGreaterThanOrEqual(
      1,
    );
    expect(wrapper.text()).toContain('Night market');
  });

  it('uses the singular pending label for one output', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useGenerateStore().isLoading = true;
    useAsideStore().noOfOutputs = 1;

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    expect(wrapper.get('[data-testid="pending-generation-row"]').text()).toContain('1 image');
  });

  it('treats non-finite job progress as unknown', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useGenerateStore().isLoading = true;
    useGenerateStore().jobProgress = Number.NaN;
    useGenerateStore().jobStatus = '';

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    expect(wrapper.find('[aria-label$="% complete"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Generating');
  });

  it('shows the placeholder instead of an image when no URL can be resolved', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      {
        ...sample,
        images: [{ ...sample.images[0], aiImageUrl: '', aiImagePublicId: undefined }],
      },
    ];

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('[data-testid="image-placeholder"]').exists()).toBe(true);
  });

  it('swaps a tile that fails to load for the placeholder', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [sample];

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    await wrapper.get('[data-testid="user-generation-card"] img').trigger('error');

    expect(wrapper.find('[data-testid="user-generation-card"] img').exists()).toBe(false);
    expect(wrapper.find('[data-testid="image-placeholder"]').exists()).toBe(true);
  });

  it('keys tiles by image id when present', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      {
        ...sample,
        images: [
          { ...sample.images[0], _id: 'img-1', name: '' } as IImage & { _id?: string },
          {
            ...sample.images[0],
            _id: undefined as unknown as string,
            name: '',
            aiImageUrl: '',
          } as IImage & { _id?: string },
        ],
      },
    ];

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    expect(wrapper.findAll('[aria-label^="View image"]')).toHaveLength(2);
  });

  it('does not mark a fresh row when history is empty after loading ends', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useGenerateStore().isLoading = true;

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    useGenerateStore().isLoading = false;
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="result-next-actions-stub"]').exists()).toBe(false);
  });

  it('shows the next-actions row on an id-less at-cap result after generation ends', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const unsaved = { ...sample, _id: undefined, savedToHistory: false } as IImageObject;
    useUserStore().history = [{ ...sample, createdAt: new Date('2024-05-01T10:00:00.000Z') }];
    useGenerateStore().isLoading = true;

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    useUserStore().history.push(unsaved);
    useGenerateStore().isLoading = false;
    await wrapper.vm.$nextTick();

    const cards = wrapper.findAll('[data-testid="user-generation-card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0].find('[data-testid="result-next-actions-stub"]').exists()).toBe(true);
    expect(wrapper.findAll('[data-testid="result-next-actions-stub"]')).toHaveLength(1);
  });

  it('puts Download on the unsaved row, not a saved one, with a full history', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const saved = [1, 2, 3, 4, 5].map((day) => ({
      ...sample,
      _id: `saved-${day}`,
      prompt: `saved ${day}`,
      createdAt: new Date(`2024-05-0${day}T10:00:00.000Z`),
    }));
    // Server-serialized at-cap payload: no _id, ISO createdAt newer than every saved row.
    const unsaved = {
      ...sample,
      _id: undefined,
      prompt: 'unsaved at cap',
      createdAt: '2024-06-02T09:00:00.000Z',
    } as unknown as IImageObject;
    useUserStore().history = saved;
    useGenerateStore().isLoading = true;

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    useUserStore().history.push(unsaved);
    useGenerateStore().isLoading = false;
    await wrapper.vm.$nextTick();

    const cards = wrapper.findAll('[data-testid="user-generation-card"]');
    expect(cards).toHaveLength(6);
    expect(cards[0].text()).toContain('unsaved at cap');
    expect(cards[0].find('[data-testid="result-next-actions-stub"]').exists()).toBe(true);
    expect(wrapper.findAll('[data-testid="result-next-actions-stub"]')).toHaveLength(1);
  });

  it('keys two same-prompt unsaved results separately', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const twin = (createdAt: string) =>
      ({ ...sample, _id: undefined, prompt: 'twin', createdAt }) as unknown as IImageObject;
    useUserStore().history = [twin('2024-06-02T09:00:00.000Z'), twin('2024-06-02T09:05:00.000Z')];

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    expect(wrapper.findAll('[data-testid="user-generation-card"]')).toHaveLength(2);
  });

  it('renders two id-less results as separate rows', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useUserStore().history = [
      { ...sample, _id: undefined, prompt: 'first unsaved' } as IImageObject,
      {
        ...sample,
        _id: undefined,
        prompt: 'second unsaved',
        createdAt: new Date('2024-06-01T10:31:00.000Z'),
      } as IImageObject,
    ];

    const wrapper = mount(UserGenerationsGrid, { global: { plugins: [pinia], stubs } });
    const text = wrapper.text();
    expect(wrapper.findAll('[data-testid="user-generation-card"]')).toHaveLength(2);
    expect(text).toContain('first unsaved');
    expect(text).toContain('second unsaved');
  });

  describe('on an image tool page', () => {
    const removeBgResult: IImageObject = {
      _id: 'rb-1',
      userId: 'user-1',
      prompt: '',
      featureType: FeatureType.REMOVE_BG,
      createdAt: new Date('2024-06-01T11:00:00.000Z'),
      images: [
        {
          name: 'cutout',
          originalImageUrl: 'https://cdn.example.com/original.jpg',
          enhancedImageUrl: 'https://cdn.example.com/cutout.png',
        } as IImage,
      ],
    };

    function mountOnTool(feature: FeatureType, history: IImageObject[]) {
      const pinia = createPinia();
      setActivePinia(pinia);
      useAppStore().feature = feature;
      useUserStore().history = history;
      const wrapper = mount(UserGenerationsGrid, {
        global: { plugins: [pinia], stubs: { ...stubs, SideBySide: true } },
      });
      return { wrapper, generate: useGenerateStore() };
    }

    it("shows only that tool's results, labelled and on a checkerboard", () => {
      const { wrapper } = mountOnTool(FeatureType.REMOVE_BG, [sample, removeBgResult]);

      const cards = wrapper.findAll('[data-testid="user-generation-card"]');
      expect(cards).toHaveLength(1);
      expect(cards[0].get('[data-testid="transform-label"]').text()).toBe('Background removed');
      expect(cards[0].find('.checkerboard img').attributes('src')).toContain('cutout.png');
      expect(wrapper.text()).not.toContain('Remix');
      expect(wrapper.text()).not.toContain(sample.prompt);
    });

    it('shows one pending card while the tool job runs', async () => {
      const { wrapper, generate } = mountOnTool(FeatureType.UPSCALE, []);
      generate.upscaleInProgress = true;
      await flushPromises();

      expect(wrapper.find('[data-testid="pending-generation-row"]').text()).toContain('Upscaling');
      expect(wrapper.findAll('[data-testid="pending-tile"]')).toHaveLength(1);
    });

    it("ignores the image generator's loading state", async () => {
      const { wrapper, generate } = mountOnTool(FeatureType.COLORIZE, []);
      generate.isLoading = true;
      await flushPromises();
      expect(wrapper.find('[data-testid="pending-generation-row"]').exists()).toBe(false);
    });

    it('labels upscales with the scale the user picked', async () => {
      const upscaled = { ...removeBgResult, _id: 'up-9', featureType: FeatureType.UPSCALE };
      const { wrapper, generate } = mountOnTool(FeatureType.UPSCALE, [upscaled]);
      expect(wrapper.get('[data-testid="transform-label"]').text()).toBe('Upscaled');

      generate.transformScaleById = { 'up-9': 4 };
      await flushPromises();
      expect(wrapper.get('[data-testid="transform-label"]').text()).toBe('Upscaled 4×');
    });

    it('flips a result to the before/after slider with an accessible toggle', async () => {
      const { wrapper } = mountOnTool(FeatureType.REMOVE_BG, [removeBgResult]);
      const toggle = wrapper.get('[data-testid="compare-toggle"]');
      expect(toggle.attributes('aria-pressed')).toBe('false');
      expect(wrapper.find('[data-testid="transform-compare"]').exists()).toBe(false);

      await toggle.trigger('click');
      expect(toggle.attributes('aria-pressed')).toBe('true');
      expect(wrapper.find('[data-testid="transform-compare"]').exists()).toBe(true);
    });

    it("keeps the result's shape and size when Compare toggles", async () => {
      const landscape = {
        ...removeBgResult,
        images: [{ ...removeBgResult.images[0], width: 1600, height: 800 }],
      };
      const { wrapper } = mountOnTool(FeatureType.REMOVE_BG, [landscape]);
      const tileStyle = wrapper.get('.generation-tile').attributes('style');
      expect(tileStyle).toContain('aspect-ratio: 2');

      await wrapper.get('[data-testid="compare-toggle"]').trigger('click');
      const frameStyle = wrapper.get('[data-testid="transform-compare"]').attributes('style');
      expect(frameStyle).toContain('aspect-ratio: 2');
      const width = (style: string | undefined) => style?.match(/width: ([^;]+)/)?.[1];
      expect(width(frameStyle)).toBe(width(tileStyle));
    });

    it('hides Compare when there is no loadable original yet', () => {
      const localOnly = {
        ...removeBgResult,
        images: [{ ...removeBgResult.images[0], originalImageUrl: 'uploads/abc.jpg' }],
      };
      const { wrapper } = mountOnTool(FeatureType.REMOVE_BG, [localOnly]);
      expect(wrapper.find('[data-testid="compare-toggle"]').exists()).toBe(false);
    });
  });
});
