import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import LibrarySearch from './LibrarySearch.vue';

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  vi.unstubAllGlobals();
});

function mountSearch(modelValue = '') {
  const mounted: VueWrapper = mount(LibrarySearch, {
    attachTo: document.body,
    props: {
      label: 'Search library',
      placeholder: 'Search titles',
      modelValue,
      'onUpdate:modelValue': (value: string) => mounted.setProps({ modelValue: value }),
    },
  });
  wrapper = mounted;
  return { mounted, input: mounted.get<HTMLInputElement>('[data-testid="library-search"]') };
}

const clearButton = (mounted: VueWrapper) => mounted.find('[data-testid="library-search-clear"]');

describe('LibrarySearch', () => {
  it('labels the field and shows the placeholder', () => {
    const { mounted, input } = mountSearch();

    expect(mounted.get('label').text()).toBe('Search library');
    expect(mounted.get('label').attributes('for')).toBe(input.attributes('id'));
    expect(input.attributes('placeholder')).toBe('Search titles');
    expect(clearButton(mounted).exists()).toBe(false);
  });

  it('shortens the placeholder on phones and keeps the full label', () => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media === '(max-width: 639px)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const { mounted, input } = mountSearch();

    expect(input.attributes('placeholder')).toBe('Search');
    expect(mounted.get('label').text()).toBe('Search library');
  });

  it('updates the model as the user types and offers to clear it', async () => {
    const { mounted, input } = mountSearch();

    await input.setValue('lofi');

    expect(mounted.emitted('update:modelValue')).toEqual([['lofi']]);
    expect(clearButton(mounted).attributes('aria-label')).toBe('Clear search');
  });

  it('empties the field and keeps focus in it when cleared', async () => {
    const { mounted, input } = mountSearch('lofi');

    await clearButton(mounted).trigger('click');

    expect(mounted.emitted('update:modelValue')).toEqual([['']]);
    expect(input.element.value).toBe('');
    expect(document.activeElement).toBe(input.element);
    expect(clearButton(mounted).exists()).toBe(false);
  });

  it('exposes focus for its host', () => {
    const { mounted, input } = mountSearch();

    (mounted.vm as unknown as { focus: () => void }).focus();

    expect(document.activeElement).toBe(input.element);
  });
});
