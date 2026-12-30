import { MEDIA_TITLE_MAX } from '@visual-ai/shared';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';

import InlineRename from './InlineRename.vue';

let wrapper: VueWrapper | undefined;
afterEach(() => wrapper?.unmount());

function mountRename(title = 'Night drive') {
  const mounted = mount(InlineRename, { attachTo: document.body, props: { title } });
  wrapper = mounted;
  const input = mounted.get<HTMLInputElement>('[data-testid="inline-rename-input"]');
  return { mounted, input };
}

const error = (mounted: VueWrapper) => mounted.find('[data-testid="inline-rename-error"]');

describe('InlineRename', () => {
  it('allows 120 characters as the shared limit', () => {
    expect(MEDIA_TITLE_MAX).toBe(120);
  });

  it('focuses the field and selects the current title', () => {
    const { input } = mountRename();

    expect(document.activeElement).toBe(input.element);
    expect(input.element.selectionStart).toBe(0);
    expect(input.element.selectionEnd).toBe('Night drive'.length);
    expect(input.attributes('aria-label')).toBe('Rename Night drive');
  });

  it('saves the trimmed title on Enter, once, even though the field then blurs', async () => {
    const { mounted, input } = mountRename();

    await input.setValue('  Dawn run  ');
    await input.trigger('keydown.enter');
    await input.trigger('blur');

    expect(mounted.emitted('save')).toEqual([['Dawn run']]);
    expect(mounted.emitted('cancel')).toBeUndefined();
  });

  it('saves on blur', async () => {
    const { mounted, input } = mountRename();

    await input.setValue('Dawn run');
    await input.trigger('blur');

    expect(mounted.emitted('save')).toEqual([['Dawn run']]);
  });

  it('cancels on Esc and does not save on the following blur', async () => {
    const { mounted, input } = mountRename();

    await input.setValue('Dawn run');
    await input.trigger('keydown.esc');
    await input.trigger('blur');

    expect(mounted.emitted('cancel')).toHaveLength(1);
    expect(mounted.emitted('save')).toBeUndefined();
  });

  it('cancels instead of saving an unchanged title', async () => {
    const { mounted, input } = mountRename();

    await input.setValue(' Night drive ');
    await input.trigger('keydown.enter');

    expect(mounted.emitted('cancel')).toHaveLength(1);
    expect(mounted.emitted('save')).toBeUndefined();
  });

  it('ignores the Enter that confirms an IME candidate', async () => {
    const { mounted, input } = mountRename();
    await input.setValue('Dawn run');

    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    Object.defineProperty(event, 'isComposing', { value: true });
    input.element.dispatchEvent(event);
    await nextTick();

    expect(mounted.emitted('save')).toBeUndefined();
  });

  it.each(['', '   '])(
    'refuses %j with a message once a save is tried, and sends nothing',
    async (value) => {
      const { mounted, input } = mountRename();

      await input.setValue(value);
      expect(error(mounted).exists()).toBe(false);
      await input.trigger('keydown.enter');

      expect(error(mounted).attributes('role')).toBe('alert');
      expect(error(mounted).text()).toBe("Title can't be empty");
      expect(input.attributes('aria-invalid')).toBe('true');
      expect(mounted.emitted('save')).toBeUndefined();
      expect(mounted.emitted('cancel')).toBeUndefined();
    },
  );

  it('shows the too-long error while typing 121 characters and never saves them', async () => {
    const { mounted, input } = mountRename();

    await input.setValue('a'.repeat(121));
    expect(error(mounted).text()).toContain('Keep it to 120 characters');
    expect(error(mounted).text()).toContain('121');
    await input.trigger('keydown.enter');
    await input.trigger('blur');

    expect(mounted.emitted('save')).toBeUndefined();
  });

  it('accepts exactly 120 characters and counts them in the help text', async () => {
    const { mounted, input } = mountRename();

    await input.setValue('a'.repeat(120));
    expect(mounted.text()).toContain('120 / 120');
    await input.trigger('keydown.enter');

    expect(mounted.emitted('save')).toEqual([['a'.repeat(120)]]);
  });

  it('saves after a refused title is corrected', async () => {
    const { mounted, input } = mountRename();

    await input.setValue('');
    await input.trigger('keydown.enter');
    await input.setValue('Fixed');
    expect(error(mounted).exists()).toBe(false);
    await input.trigger('keydown.enter');

    expect(mounted.emitted('save')).toEqual([['Fixed']]);
  });

  it('keeps clicks and presses away from the row around it', async () => {
    const parent = vi.fn();
    document.body.addEventListener('click', parent);
    document.body.addEventListener('dblclick', parent);
    document.body.addEventListener('pointerdown', parent);
    const { input } = mountRename();

    await input.trigger('click');
    await input.trigger('dblclick');
    await input.trigger('pointerdown');

    expect(parent).not.toHaveBeenCalled();
    document.body.removeEventListener('click', parent);
    document.body.removeEventListener('dblclick', parent);
    document.body.removeEventListener('pointerdown', parent);
  });
});
