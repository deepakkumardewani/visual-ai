export interface AspectBox {
  width: number;
  height: number;
}

/** Tallest and widest shapes a feed tile may take, so a 1:8 strip can't dominate a grid. */
export const TALLEST_TILE: AspectBox = { width: 9, height: 21 };
export const WIDEST_TILE: AspectBox = { width: 21, height: 9 };
/** Used when a record has no usable dimensions. */
export const FALLBACK_TILE: AspectBox = { width: 3, height: 4 };

/**
 * Bounds a tile's shape to [9:21, 21:9]. The image inside still covers the tile, so only the
 * frame is bounded; the full image stays one click away in the viewer.
 */
export function clampAspectBox(width: number, height: number): AspectBox {
  if (!(width > 0) || !(height > 0)) return FALLBACK_TILE;
  const ratio = width / height;
  if (ratio < TALLEST_TILE.width / TALLEST_TILE.height) return TALLEST_TILE;
  if (ratio > WIDEST_TILE.width / WIDEST_TILE.height) return WIDEST_TILE;
  return { width, height };
}

/** Width ÷ height bounded the same way, for callers that already work with a ratio. */
export function clampAspectRatio(ratio: number): number {
  const box = clampAspectBox(ratio, 1);
  return box.width / box.height;
}
