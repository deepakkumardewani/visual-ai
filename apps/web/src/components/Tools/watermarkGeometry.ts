/** Where the watermark sits on the photo: nine anchors, as columns and rows 0 to 2. */
import { IMAGE_WATERMARK_POSITIONS, type ImageWatermarkPosition } from '@visual-ai/shared';

const GRID_SIZE = 3;
const LAST_INDEX = GRID_SIZE - 1;
/** Gap between an edge anchor and the photo's edge, as a share of the photo. */
const EDGE_SHARE = { x: 0.04, y: 0.06 } as const;
/** Below this much room to move, the mark's own place says nothing, so the pointer decides. */
const MIN_TRAVEL_SHARE = 0.1;

export interface AnchorCell {
  col: number;
  row: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export function cellOf(position: ImageWatermarkPosition): AnchorCell {
  const index = IMAGE_WATERMARK_POSITIONS.indexOf(position);
  return { col: index % GRID_SIZE, row: Math.floor(index / GRID_SIZE) };
}

const clampIndex = (value: number) => Math.min(LAST_INDEX, Math.max(0, value));

export function positionAt({ col, row }: AnchorCell): ImageWatermarkPosition {
  return IMAGE_WATERMARK_POSITIONS[clampIndex(row) * GRID_SIZE + clampIndex(col)];
}

const ARROW_STEP: Record<string, AnchorCell> = {
  ArrowLeft: { col: -1, row: 0 },
  ArrowRight: { col: 1, row: 0 },
  ArrowUp: { col: 0, row: -1 },
  ArrowDown: { col: 0, row: 1 },
};

/** The anchor one arrow key away, or null when the key is not an arrow. */
export function positionAfterKey(
  position: ImageWatermarkPosition,
  key: string,
): ImageWatermarkPosition | null {
  const step = ARROW_STEP[key];
  if (!step) return null;
  const { col, row } = cellOf(position);
  return positionAt({ col: col + step.col, row: row + step.row });
}

const percent = (share: number) => `${share * 100}%`;
const anchorShare = (index: number, edge: number) => edge + (index / LAST_INDEX) * (1 - 2 * edge);

/** Percentages only, so the mark needs no measuring and follows the controls in the same frame. */
export function anchorStyle(position: ImageWatermarkPosition, offset: Point = { x: 0, y: 0 }) {
  const { col, row } = cellOf(position);
  const ownX = percent(-col / LAST_INDEX);
  const ownY = percent(-row / LAST_INDEX);
  return {
    left: percent(anchorShare(col, EDGE_SHARE.x)),
    top: percent(anchorShare(row, EDGE_SHARE.y)),
    transform: `translate(${ownX}, ${ownY}) translate(${offset.x}px, ${offset.y}px)`,
  };
}

interface AxisInput {
  markStart: number;
  markSize: number;
  boxStart: number;
  boxSize: number;
  pointer: number;
  edge: number;
}

function nearestIndex({ markStart, markSize, boxStart, boxSize, pointer, edge }: AxisInput) {
  const margin = boxSize * edge;
  const travel = boxSize - markSize - 2 * margin;
  const share =
    travel > boxSize * MIN_TRAVEL_SHARE
      ? (markStart - boxStart - margin) / travel
      : (pointer - boxStart) / (boxSize || 1);
  return clampIndex(Math.round(share * LAST_INDEX));
}

/** The anchor a dragged mark drops onto. */
export function nearestPosition(input: {
  mark: Box;
  photo: Box;
  pointer: Point;
}): ImageWatermarkPosition {
  const { mark, photo, pointer } = input;
  return positionAt({
    col: nearestIndex({
      markStart: mark.left,
      markSize: mark.width,
      boxStart: photo.left,
      boxSize: photo.width,
      pointer: pointer.x,
      edge: EDGE_SHARE.x,
    }),
    row: nearestIndex({
      markStart: mark.top,
      markSize: mark.height,
      boxStart: photo.top,
      boxSize: photo.height,
      pointer: pointer.y,
      edge: EDGE_SHARE.y,
    }),
  });
}

export function positionLabel(position: string): string {
  return position.replace('-', ' ');
}
