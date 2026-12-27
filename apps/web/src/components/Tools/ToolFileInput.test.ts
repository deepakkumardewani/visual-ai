import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/composables/useFetch', () => ({
  useFetch: vi.fn(() => ({ json: () => new Promise(() => {}) })),
}));

import ToolFileInput from '@/components/Tools/ToolFileInput.vue';

import { useFetch } from '@/composables/useFetch';

const HINT = 'Drop a JPG, PNG or WEBP image here.';

describe('ToolFileInput', () => {
  it('says a file dropped during an upload was not added', async () => {
    const wrapper = mount(ToolFileInput, {
      props: {
        modelValue: null,
        purpose: 'tool-image',
        label: 'Image',
        hint: HINT,
        buttonLabel: 'Choose image',
        testId: 'watermark-image',
      },
    });
    const zone = wrapper.get('.zone');
    const drop = (name: string, type: string) =>
      zone.trigger('drop', { dataTransfer: { files: [new File(['x'], name, { type })] } });

    await drop('cat.png', 'image/png');
    expect(zone.text()).toContain(HINT);

    await drop('notes.txt', 'text/plain');
    await flushPromises();

    expect(zone.get('[aria-live="polite"]').text()).toBe('Not added. Wait for this upload.');
    expect(wrapper.get('[data-testid="watermark-image-pick"]').text()).toBe('Uploading...');
    expect(useFetch).toHaveBeenCalledTimes(1);
  });
});
