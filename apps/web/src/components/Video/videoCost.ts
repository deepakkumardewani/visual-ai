/** What a video job costs: one input, built the same way for Generate and for every model in the picker. */
import {
  getVideoBillableSeconds,
  getVideoModelOptions,
  type MediaCostInput,
  type VideoStudioModelKey,
} from '@visual-ai/shared';

export interface VideoShape {
  durationSec: number;
  resolution: string;
}

export interface VideoCostSettings extends VideoShape {
  draft: boolean;
  /** Length of the attached audio, which replaces the chosen length on models that take it. */
  audioDurationSec?: number;
}

/** Keeps the length and resolution where the model allows them; clamps or resets the rest. */
export function fitToModel(modelKey: VideoStudioModelKey, shape: VideoShape): VideoShape {
  const { durationSec, resolutions, defaultResolution } = getVideoModelOptions(modelKey)!;
  return {
    durationSec: Math.min(Math.max(shape.durationSec, durationSec.min), durationSec.max),
    resolution: resolutions.includes(shape.resolution) ? shape.resolution : defaultResolution,
  };
}

/** The cost input for these settings on this model, as they would be after switching to it. */
export function videoCostInput(
  modelKey: VideoStudioModelKey,
  settings: VideoCostSettings,
): MediaCostInput {
  const { supportsDraft, supportsAudio } = getVideoModelOptions(modelKey)!;
  const { durationSec, resolution } = fitToModel(modelKey, settings);
  return {
    kind: 'seconds',
    durationSec: getVideoBillableSeconds({
      durationSec,
      audioDurationSec: supportsAudio ? settings.audioDurationSec : undefined,
    }),
    resolution,
    draft: supportsDraft && settings.draft,
  };
}
