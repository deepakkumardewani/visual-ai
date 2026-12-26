import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import {
  addFade,
  createEditState,
  cut,
  setEdgeFade,
  setGainDb,
  setSpeed,
  type EditState,
} from '@/utils/audioEditMath';

import EditValueTiles from './EditValueTiles.vue';

const render = (edit: EditState = createEditState(60)) =>
  mount(EditValueTiles, { props: { edit } });
type View = ReturnType<typeof render>;

const values = (view: View) =>
  view.findAll('[data-testid="edit-tile-value"]').map((value) => value.text());
const range = (view: View, id: string) => view.get(`[data-testid="edit-tile-${id}"] input`);

async function dragTo(view: View, id: string, value: number) {
  const input = range(view, id);
  (input.element as HTMLInputElement).value = String(value);
  await input.trigger('input');
}

describe('EditValueTiles', () => {
  it('shows an untouched edit', () => {
    expect(values(render())).toEqual(['0.0 s', '0.0 s', '0 dB', '1.00\u00d7']);
  });

  it('shows the values of the edit', () => {
    let edit = setEdgeFade(setEdgeFade(createEditState(60), 'in', 1.5), 'out', 3);
    edit = setSpeed(setGainDb(edit, 2), 1.25);
    expect(values(render(edit))).toEqual(['1.5 s', '3.0 s', '+2 dB', '1.25\u00d7']);
    expect(values(render(setGainDb(edit, -4)))[2]).toBe('\u22124 dB');
  });

  it('follows a drag and emits once when it ends', async () => {
    const view = render();
    await dragTo(view, 'volume', 1);
    await dragTo(view, 'volume', 3);
    expect(values(view)[2]).toBe('+3 dB');
    expect(view.emitted('change')).toBeUndefined();
    await range(view, 'volume').trigger('change');
    expect(view.emitted('change')).toEqual([['volume', 3]]);
  });

  it('counts a held arrow key as one change', async () => {
    const view = render();
    const input = range(view, 'speed');
    for (const speed of [1.05, 1.1, 1.15]) {
      await input.trigger('keydown', { key: 'ArrowRight' });
      await dragTo(view, 'speed', speed);
      await input.trigger('change');
    }
    expect(view.emitted('change')).toBeUndefined();
    await input.trigger('keyup', { key: 'ArrowRight' });
    expect(view.emitted('change')).toEqual([['speed', 1.15]]);
  });

  it('passes undo and redo on from a focused tile', async () => {
    const view = render();
    await range(view, 'fade-in').trigger('keydown', { key: 'z', metaKey: true });
    await range(view, 'fade-in').trigger('keydown', { key: 'z', ctrlKey: true, shiftKey: true });
    expect(view.emitted('undo')).toHaveLength(1);
    expect(view.emitted('redo')).toHaveLength(1);
  });

  it('keeps the thumb on the track for a fade longer than the slider reaches', async () => {
    const edit = addFade(createEditState(60), 'in', { start: 0, end: 20 });
    const view = render(edit);
    expect(values(view)[0]).toBe('20.0 s');
    expect(view.get('[data-testid="edit-tile-fade-in"]').html()).toContain('translateX(100%)');
    await range(view, 'fade-in').trigger('blur');
    expect(view.emitted('change')).toBeUndefined();
  });

  it('is off when no audio is left', () => {
    const view = render(cut(createEditState(60), { start: 0, end: 60 }));
    for (const input of view.findAll('input')) expect(input.attributes('disabled')).toBeDefined();
  });
});
