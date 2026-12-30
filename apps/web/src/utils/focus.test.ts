import { afterEach, describe, expect, it } from 'vitest';

import { planFocusAfterTileRemoval } from './focus';

/** One button per id; a repeated id is one generation with several images. */
function mountTiles(ids: string[]): HTMLElement[] {
  document.body.innerHTML = `<div data-focus-home tabindex="-1">${ids
    .map((id) => `<button data-generation-id="${id}"></button>`)
    .join('')}</div><input />`;
  return Array.from(document.querySelectorAll<HTMLElement>('button'));
}

function removeTiles(tiles: HTMLElement[], id: string) {
  tiles.filter((tile) => tile.dataset.generationId === id).forEach((tile) => tile.remove());
}

describe('planFocusAfterTileRemoval', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each([
    { name: 'the next tile', ids: ['a', 'b', 'c'], trigger: 1, target: 2 },
    { name: 'the previous tile after the last one', ids: ['a', 'b', 'c'], trigger: 2, target: 1 },
    { name: 'another generation', ids: ['a', 'b', 'b', 'b', 'c'], trigger: 1, target: 4 },
  ])('moves to $name', ({ ids, trigger, target }) => {
    const tiles = mountTiles(ids);
    tiles[trigger]!.focus();
    const moveFocus = planFocusAfterTileRemoval(tiles[trigger]!);
    removeTiles(tiles, ids[trigger]!);
    moveFocus();
    expect(document.activeElement).toBe(tiles[target]);
  });

  it('skips a neighbour that has gone too', () => {
    const tiles = mountTiles(['a', 'b', 'c']);
    tiles[1]!.focus();
    const moveFocus = planFocusAfterTileRemoval(tiles[1]!);
    removeTiles(tiles, 'b');
    removeTiles(tiles, 'c');
    moveFocus();
    expect(document.activeElement).toBe(tiles[0]);
  });

  it('falls back to the region when no tile is left', () => {
    const tiles = mountTiles(['a']);
    tiles[0]!.focus();
    const moveFocus = planFocusAfterTileRemoval(tiles[0]!);
    removeTiles(tiles, 'a');
    moveFocus();
    expect(document.activeElement).toBe(document.querySelector('[data-focus-home]'));
  });

  it('moves off a deleted tile that is still fading out', () => {
    const tiles = mountTiles(['a']);
    tiles[0]!.focus();
    planFocusAfterTileRemoval(tiles[0]!)();
    expect(document.activeElement).toBe(document.querySelector('[data-focus-home]'));
  });

  it('leaves focus the user has already moved', () => {
    const tiles = mountTiles(['a', 'b']);
    const moveFocus = planFocusAfterTileRemoval(tiles[0]!);
    removeTiles(tiles, 'a');
    const field = document.querySelector('input')!;
    field.focus();
    moveFocus();
    expect(document.activeElement).toBe(field);
  });
});
