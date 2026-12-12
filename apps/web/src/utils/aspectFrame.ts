export interface AspectStageBox {
  width: number;
  height: number;
  /** Space kept free on every side of the frame. */
  padding: number;
}

export interface AspectFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Parses "w:h" (including decimals such as 19.5:9); null for auto or invalid titles. */
export function parseAspectRatio(title: string): { w: number; h: number } | null {
  const [rawW, rawH, ...rest] = title.split(':');
  if (rawW === undefined || rawH === undefined || rest.length > 0) return null;
  const w = Number(rawW);
  const h = Number(rawH);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { w, h };
}

/** Largest frame of the given ratio centred in the stage box; auto/invalid titles render square. */
export function aspectFrameSize(title: string, box: AspectStageBox): AspectFrame {
  const availableW = Math.max(0, box.width - box.padding * 2);
  const availableH = Math.max(0, box.height - box.padding * 2);
  const ratio = parseAspectRatio(title) ?? { w: 1, h: 1 };
  const scale = Math.min(availableW / ratio.w, availableH / ratio.h);
  const width = ratio.w * scale;
  const height = ratio.h * scale;
  return { width, height, x: (box.width - width) / 2, y: (box.height - height) / 2 };
}
