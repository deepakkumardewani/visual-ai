import { MODEL_REGISTRY, getModelKind, type ModelKey } from '@visual-ai/shared';
import { describe, expect, it } from 'vitest';

import {
  outputQualityFromToggle,
  pickSupportedImageFields,
  type ImageFieldState,
} from './modelPayload';

const STATE: ImageFieldState = {
  aspectRatio: '1:1',
  outputFormat: 'png',
  outputQuality: 100,
  noOfOutputs: 4,
};

const IMAGE_KEYS = (Object.keys(MODEL_REGISTRY) as ModelKey[]).filter(
  (key) => getModelKind(MODEL_REGISTRY[key]) === 'image',
);

/** The request keys a model's registry `fields` allow. */
function supportedKeys(key: ModelKey): string[] {
  const { fields } = MODEL_REGISTRY[key];
  return [
    fields.aspectRatio && 'aspectRatio',
    fields.outputFormat && 'outputFormat',
    fields.outputQuality && 'outputQuality',
    fields.numOutputs && 'noOfOutputs',
  ].filter((name): name is string => Boolean(name));
}

describe('pickSupportedImageFields', () => {
  it.each(IMAGE_KEYS)('%s: sends only keys its registry fields declare', (key) => {
    expect(Object.keys(pickSupportedImageFields(key, STATE)).sort()).toEqual(
      supportedKeys(key).sort(),
    );
  });

  it('sends no aspectRatio for a model without one', () => {
    expect(pickSupportedImageFields('Z_IMAGE_TURBO', STATE)).not.toHaveProperty('aspectRatio');
  });

  it('sends no noOfOutputs for a model without numOutputs', () => {
    expect(pickSupportedImageFields('FLUX_PRO', STATE)).not.toHaveProperty('noOfOutputs');
  });

  it('keeps the stored aspect ratio when the model allows it', () => {
    expect(pickSupportedImageFields('FLUX_QUICK', STATE).aspectRatio).toBe('1:1');
  });

  it('replaces a disallowed aspect ratio with the first allowed one', () => {
    const picked = pickSupportedImageFields('IMAGEN_4_ULTRA', { ...STATE, aspectRatio: '21:9' });
    expect(picked.aspectRatio).toBe(MODEL_REGISTRY.IMAGEN_4_ULTRA.fields.aspectRatio?.values[0]);
  });

  it('clamps outputs to the model maximum and to at least one', () => {
    expect(pickSupportedImageFields('FLUX_QUICK', { ...STATE, noOfOutputs: 9 }).noOfOutputs).toBe(
      4,
    );
    expect(pickSupportedImageFields('FLUX_QUICK', { ...STATE, noOfOutputs: 0 }).noOfOutputs).toBe(
      1,
    );
  });

  it('accepts jpg where the model enum says jpeg', () => {
    expect(
      pickSupportedImageFields('GPT_IMAGE_2', { ...STATE, outputFormat: 'jpg' }).outputFormat,
    ).toBe('jpg');
  });

  it('replaces an unsupported output format with the first allowed one', () => {
    expect(
      pickSupportedImageFields('FLUX_FAST', { ...STATE, outputFormat: 'gif' }).outputFormat,
    ).toBe('png');
  });

  it('returns nothing for an unknown model', () => {
    expect(pickSupportedImageFields('NOPE', STATE)).toEqual({});
  });
});

describe('outputQualityFromToggle', () => {
  it('maps off to the standard value and on to full quality', () => {
    expect(outputQualityFromToggle(0)).toBe(70);
    expect(outputQualityFromToggle(1)).toBe(100);
  });
});
