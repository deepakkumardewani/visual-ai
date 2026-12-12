import { MODEL_REGISTRY, type ModelKey } from '@visual-ai/shared';

/** Output quality the aside toggle maps to: off is the lighter setting, on is full quality. */
const OUTPUT_QUALITY_STANDARD = 70;
const OUTPUT_QUALITY_HIGH = 100;
const MIN_OUTPUTS = 1;

/** What the caller holds; values for hidden controls can be stale, so they are never trusted blindly. */
export interface ImageFieldState {
  aspectRatio: string;
  outputFormat: string;
  outputQuality: number;
  noOfOutputs: number;
}

/** Maps the aside quality toggle (0 is standard, anything else is high) to an output_quality value. */
export function outputQualityFromToggle(toggle: number): number {
  return toggle === 0 ? OUTPUT_QUALITY_STANDARD : OUTPUT_QUALITY_HIGH;
}

/** Quality used when a generate call carries no composer state. */
export const DEFAULT_OUTPUT_QUALITY = OUTPUT_QUALITY_STANDARD;

export interface SupportedImageFields {
  aspectRatio?: string;
  outputFormat?: string;
  outputQuality?: number;
  noOfOutputs?: number;
}

/** The API normalizes `jpg` to `jpeg` for models whose enum says so; treat them as one value. */
function isAllowedFormat(format: string, allowed: readonly string[]): boolean {
  if (allowed.includes(format)) return true;
  return (
    (format === 'jpg' && allowed.includes('jpeg')) || (format === 'jpeg' && allowed.includes('jpg'))
  );
}

/** The stored value when the model allows it, else the model's first allowed value. */
function pickFromAllowed(
  value: string,
  allowed: readonly string[],
  isAllowed: (candidate: string) => boolean = (candidate) => allowed.includes(candidate),
): string {
  return isAllowed(value) ? value : allowed[0];
}

/**
 * Only the request fields the model declares in the registry. Anything the model does not
 * support is left out so the API never sees a parameter it would reject.
 */
export function pickSupportedImageFields(
  modelId: string,
  state: ImageFieldState,
): SupportedImageFields {
  const fields = MODEL_REGISTRY[modelId as ModelKey]?.fields;
  if (!fields) return {};

  const picked: SupportedImageFields = {};
  if (fields.aspectRatio) {
    picked.aspectRatio = pickFromAllowed(state.aspectRatio, fields.aspectRatio.values);
  }
  if (fields.outputFormat) {
    const allowed = fields.outputFormat.values;
    picked.outputFormat = pickFromAllowed(state.outputFormat, allowed, (value) =>
      isAllowedFormat(value, allowed),
    );
  }
  if (fields.outputQuality) {
    picked.outputQuality = state.outputQuality;
  }
  if (fields.numOutputs) {
    picked.noOfOutputs = Math.min(Math.max(state.noOfOutputs, MIN_OUTPUTS), fields.numOutputs.max);
  }
  return picked;
}
