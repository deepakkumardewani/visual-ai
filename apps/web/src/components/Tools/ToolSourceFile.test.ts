import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';

import ToolSourceFile from '@/components/Tools/ToolSourceFile.vue';

import { useToolVideoUpload, type UploadedFile } from '@/composables/useToolVideoUpload';

const FILE: UploadedFile = { uploadId: 'up-1', name: 'harbour.mp4', durationSec: 4 };

let wrapper: VueWrapper | undefined;

function mountSource(props: { disabled?: boolean } = {}) {
  const upload = useToolVideoUpload('tool-video', ref<UploadedFile | null>(FILE));
  wrapper = mount(ToolSourceFile, {
    props: { label: 'Video', testId: 'source', upload, ...props },
    attachTo: document.body,
  });
  const button = wrapper.get<HTMLButtonElement>('[data-testid="source-replace"]');
  const opened = vi.spyOn(wrapper.get<HTMLInputElement>('input').element, 'click');
  return { wrapper, upload, button, opened };
}

afterEach(() => {
  wrapper?.unmount();
});

describe('ToolSourceFile', () => {
  it('keeps focus on Replace while the new file uploads, and does not open the picker', async () => {
    const { upload, button, opened } = mountSource();
    button.element.focus();
    upload.status.value = 'uploading';
    await nextTick();

    expect(button.attributes('aria-disabled')).toBe('true');
    // Browsers drop focus from a `disabled` button; jsdom does not, so check the attribute itself.
    expect(button.element.disabled).toBe(false);
    expect(document.activeElement).toBe(button.element);
    await button.trigger('click');
    expect(opened).not.toHaveBeenCalled();

    upload.status.value = 'ready';
    await nextTick();
    expect(button.attributes('aria-disabled')).toBeUndefined();
    await button.trigger('click');
    expect(opened).toHaveBeenCalledOnce();
  });

  it('is locked the same way while a run uses the file', async () => {
    const { button, opened } = mountSource({ disabled: true });
    expect(button.attributes('aria-disabled')).toBe('true');
    expect(button.element.disabled).toBe(false);
    await button.trigger('click');
    expect(opened).not.toHaveBeenCalled();
  });

  it('says why a replacement was refused, next to the file it kept', async () => {
    const { wrapper, upload, button } = mountSource();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    await upload.upload(new File(['x'], 'notes.txt', { type: 'text/plain' }));
    await nextTick();

    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toBe('Choose an MP4, MOV or WEBM video.');
    expect(button.attributes('aria-describedby')).toBe(alert.attributes('id'));
    expect(wrapper.text()).toContain('harbour.mp4');
  });
});
