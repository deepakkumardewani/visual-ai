import type {
  MediaFixedInputs,
  MediaInputField,
  MediaModelConfig,
  MediaModelKey,
  ModelDefinition,
  ModelKey,
} from './types.js';
import {
  AUTOCAPTION_USD_PER_30S,
  CHATTERBOX_TEXT_LIMIT,
  INWORLD_TEXT_LIMIT,
  LYRIA_CLIP_SEC,
  MINIMAX_SPEECH_TEXT_LIMIT,
  MUSIC_15_LYRICS,
  MUSIC_15_PROMPT,
  MUSIC_26_LYRICS,
  MUSIC_26_PROMPT,
  P_VIDEO_DEFAULT_SEC,
  P_VIDEO_MAX_SEC,
  P_VIDEO_MIN_SEC,
  STABLE_AUDIO_DURATION_SEC,
  WAN_DEFAULT_SEC,
  WAN_MAX_SEC,
  WAN_MIN_SEC,
} from './media-limits.js';

/**
 * Aspect ratios from each model's Replicate OpenAPI `aspect_ratio` enum.
 * Excludes non-ratio controls: `match_input_image`, `custom`, and pixel sizes (e.g. `1024x1024`).
 * Re-sync with: `bun scripts/check-model-docs.mjs`
 */

/** black-forest-labs/flux-dev (docs also allow 3:2, 2:3, 4:5, 5:4) */
const FLUX_1_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '21:9', '9:21'];

/** Flux 2 family, flux-pro and flux-1.1-pro — docs: match_input_image / custom, + these ratios (no 21:9) */
const FLUX_2_ASPECT_RATIOS = ['1:1', '16:9', '3:2', '2:3', '4:5', '5:4', '9:16', '3:4', '4:3'];

/** prunaai/flux-fast and black-forest-labs/flux-schnell (same enum) */
const FLUX_FAST_ASPECT_RATIOS = [
  '1:1',
  '16:9',
  '21:9',
  '3:2',
  '2:3',
  '4:5',
  '5:4',
  '3:4',
  '4:3',
  '9:16',
  '9:21',
];

/** prunaai/p-image — docs also allow `custom` (width/height) */
const P_IMAGE_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3'];

/** bytedance/seedream-4 — docs also allow `match_input_image` */
const SEEDREAM_ASPECT_RATIOS = ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'];

/** black-forest-labs/flux-kontext-* — docs also allow `match_input_image` */
const KONTEXT_ASPECT_RATIOS = [
  '1:1',
  '16:9',
  '9:16',
  '4:3',
  '3:4',
  '3:2',
  '2:3',
  '4:5',
  '5:4',
  '21:9',
  '9:21',
  '2:1',
  '1:2',
];

/** google/imagen-4-ultra */
const IMAGEN_ASPECT_RATIOS = ['1:1', '9:16', '16:9', '3:4', '4:3'];

/** google/nano-banana-pro — docs also allow `match_input_image` */
const NANO_BANANA_PRO_ASPECT_RATIOS = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
];

/** google/nano-banana-2 — docs also allow `match_input_image` */
const NANO_BANANA_2_ASPECT_RATIOS = [
  '1:1',
  '1:4',
  '1:8',
  '2:3',
  '3:2',
  '3:4',
  '4:1',
  '4:3',
  '4:5',
  '5:4',
  '8:1',
  '9:16',
  '16:9',
  '21:9',
];

/** openai/gpt-image-2 — docs also allow `auto` and pixel sizes; UI uses ratios + auto */
const GPT_IMAGE_ASPECT_RATIOS = ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16', 'auto'];

/** xai/grok-imagine-image(+quality) — docs also allow `auto` */
const GROK_ASPECT_RATIOS = [
  '1:1',
  '16:9',
  '9:16',
  '4:3',
  '3:4',
  '3:2',
  '2:3',
  '2:1',
  '1:2',
  '19.5:9',
  '9:19.5',
  '20:9',
  '9:20',
  'auto',
];

const PNG_JPG_WEBP = ['png', 'jpg', 'webp'] as Array<'png' | 'jpg' | 'webp' | 'jpeg'>;
const JPG_PNG = ['jpg', 'png'] as Array<'png' | 'jpg' | 'webp' | 'jpeg'>;
/** GPT Image 2 OpenAPI uses `jpeg` (not `jpg`) */
const PNG_JPEG_WEBP = ['png', 'jpeg', 'webp'] as Array<'png' | 'jpg' | 'webp' | 'jpeg'>;

// ── Media Studio ─────────────────────────────────────────────────────────────

/**
 * pricesVerifiedOn '2026-11-15': date each media model page, price and schema was last re-read.
 * Prices below are the SPEC section 4 table; deltas seen on this date are in the T0.3 report.
 */
const MEDIA_PRICES_VERIFIED_ON = '2026-11-15';

/** Autocaption bills per block of input video this long (gap G6). */
const AUTOCAPTION_BLOCK_SEC = 30;

/**
 * Server-controlled inputs per media model (R-INF-1). `send` values are always set,
 * `neverSend` keys are never sent, `alwaysSend` keys must come from the user so the
 * vendor default never applies.
 */
export const FIXED_INPUTS: Record<MediaModelKey, MediaFixedInputs> = {
  LYRIA_2: {},
  // `audio_format` is the deprecated alias of `output_format`.
  MINIMAX_MUSIC_26: { neverSend: ['audio_format'] },
  MINIMAX_MUSIC_15: { neverSend: ['audio_format'] },
  STABLE_AUDIO_25: {},
  // The model's default watermark text must never reach the user's image.
  // Text stamping is the only mode the tool exposes; tiled output is not offered.
  IMAGE_WATERMARK: { alwaysSend: ['watermark_text'], send: { mode: 'single' } },
  // The tool returns the captioned video and its transcript; both are always requested.
  AUTOCAPTION: { send: { output_video: true, output_transcript: true } },
  // The model's default text is a vendor brand and must never reach the user's video.
  VIDEO_WATERMARK: { alwaysSend: ['watermark'] },
  INWORLD_TTS_2: {},
  INWORLD_TTS_15_MAX: {},
  MINIMAX_SPEECH_28_HD: {},
  MINIMAX_SPEECH_28_TURBO: {},
  CHATTERBOX_TURBO: {},
  P_VIDEO: { send: { disable_safety_filter: false }, neverSend: ['no_op'] },
  WAN_3: {},
  MINIMAX_VOICE_CLONE: {},
};

/** App field -> Replicate input key table (declared once per model, read by the payload builder). */
function mediaInputs(map: Record<string, string>): Record<string, MediaInputField> {
  return Object.fromEntries(Object.entries(map).map(([field, inputKey]) => [field, { inputKey }]));
}

/** Registers a media model: standard tier, no image fields, fixed inputs looked up by key. */
function mediaModel(
  key: MediaModelKey,
  base: Pick<ModelDefinition, 'replicateId' | 'label' | 'kind'>,
  media: Omit<MediaModelConfig, 'fixedInputs' | 'pricesVerifiedOn'>,
): ModelDefinition {
  return {
    key,
    ...base,
    tier: 'standard',
    fields: {},
    media: { ...media, fixedInputs: FIXED_INPUTS[key], pricesVerifiedOn: MEDIA_PRICES_VERIFIED_ON },
  };
}

/** Shared by Minimax Music 2.6 / 1.5 (SPEC 5.1). */
const MINIMAX_MUSIC_COMMON_INPUTS = {
  stylePrompt: 'prompt',
  lyrics: 'lyrics',
  format: 'output_format',
  bitrate: 'bitrate',
  sampleRate: 'sample_rate',
};

/** Inworld inputs shared by TTS 2 and 1.5 Max (SPEC 5.2). */
const INWORLD_COMMON_INPUTS = {
  text: 'text',
  voice: 'voice_id',
  temperature: 'temperature',
  speakingRate: 'speaking_rate',
  textNormalization: 'text_normalization',
  audioFormat: 'audio_format',
  sampleRate: 'sample_rate',
};

/** Minimax Speech 2.8 HD / Turbo inputs (SPEC 5.2). */
const MINIMAX_SPEECH_INPUTS = {
  text: 'text',
  voice: 'voice_id',
  emotion: 'emotion',
  speed: 'speed',
  pitch: 'pitch',
  volume: 'volume',
  languageBoost: 'language_boost',
  englishNormalization: 'english_normalization',
  subtitleEnable: 'subtitle_enable',
  channel: 'channel',
  audioFormat: 'audio_format',
  bitrate: 'bitrate',
  sampleRate: 'sample_rate',
};

export const MODEL_REGISTRY: Record<ModelKey, ModelDefinition> = {
  // ── Legacy Flux-1 generation ──────────────────────────────────────────────

  FLUX_QUICK: {
    key: 'FLUX_QUICK',
    replicateId: 'black-forest-labs/flux-schnell',
    label: 'Flux Schnell',
    tier: 'budget',
    pricePerImage: 0.003,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_FAST_ASPECT_RATIOS },
      numOutputs: { max: 4, inputKey: 'num_outputs' },
      outputFormat: { values: PNG_JPG_WEBP },
      outputQuality: { min: 0, max: 100 },
    },
  },

  FLUX_BASIC: {
    key: 'FLUX_BASIC',
    replicateId: 'black-forest-labs/flux-dev',
    label: 'Flux Dev',
    tier: 'standard',
    pricePerImage: 0.014,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_1_ASPECT_RATIOS },
      numOutputs: { max: 4, inputKey: 'num_outputs' },
      outputFormat: { values: PNG_JPG_WEBP },
      outputQuality: { min: 0, max: 100 },
    },
  },

  FLUX_PRO: {
    key: 'FLUX_PRO',
    replicateId: 'black-forest-labs/flux-pro',
    label: 'Flux Pro',
    tier: 'premium',
    pricePerImage: 0.04,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_2_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPG_WEBP },
    },
  },

  FLUX_1_1_PRO: {
    key: 'FLUX_1_1_PRO',
    replicateId: 'black-forest-labs/flux-1.1-pro',
    label: 'Flux 1.1 Pro',
    tier: 'premium',
    pricePerImage: 0.04,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_2_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPG_WEBP },
    },
  },

  FLUX_REALISM: {
    key: 'FLUX_REALISM',
    replicateId:
      'xlabs-ai/flux-dev-realism:39b3434f194f87a900d1bc2b6d4b983e90f0dde1d5022c27b52c143d670758fa',
    label: 'Flux Realism',
    tier: 'premium',
    pricePerImage: 0.03,
    fields: {
      prompt: true,
      numOutputs: { max: 4, inputKey: 'num_outputs' },
      outputFormat: { values: PNG_JPG_WEBP },
      outputQuality: { min: 0, max: 100 },
    },
  },

  // ── Catalog expansion (synced from Replicate OpenAPI) ─────────────────────

  FLUX_FAST: {
    key: 'FLUX_FAST',
    replicateId: 'prunaai/flux-fast',
    label: 'Flux Fast',
    tier: 'budget',
    pricePerImage: 0.005,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_FAST_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPG_WEBP },
    },
  },

  P_IMAGE: {
    key: 'P_IMAGE',
    replicateId: 'prunaai/p-image',
    label: 'P-Image',
    tier: 'budget',
    pricePerImage: 0.005,
    fields: {
      prompt: true,
      aspectRatio: { values: P_IMAGE_ASPECT_RATIOS },
      dimensions: { min: 256, max: 1440 },
    },
  },

  Z_IMAGE_TURBO: {
    key: 'Z_IMAGE_TURBO',
    replicateId: 'prunaai/z-image-turbo',
    label: 'Z-Image Turbo',
    tier: 'budget',
    pricePerImage: 0.02,
    fields: {
      prompt: true,
      // No aspect_ratio — uses raw width/height
      dimensions: { min: 64, max: 2048 },
      outputFormat: { values: PNG_JPG_WEBP },
    },
  },

  GROK_IMAGINE: {
    key: 'GROK_IMAGINE',
    replicateId: 'xai/grok-imagine-image',
    label: 'Grok Imagine',
    tier: 'budget',
    pricePerImage: 0.02,
    fields: {
      prompt: true,
      aspectRatio: { values: GROK_ASPECT_RATIOS },
      imageInput: { inputKey: 'image', array: false },
    },
  },

  GROK_IMAGINE_QUALITY: {
    key: 'GROK_IMAGINE_QUALITY',
    replicateId: 'xai/grok-imagine-image-quality',
    label: 'Grok Imagine Quality',
    tier: 'standard',
    pricePerImage: 0.07,
    fields: {
      prompt: true,
      aspectRatio: { values: GROK_ASPECT_RATIOS },
      resolution: { values: ['1k', '2k'], inputKey: 'resolution' },
    },
  },

  SEEDREAM_4: {
    key: 'SEEDREAM_4',
    replicateId: 'bytedance/seedream-4',
    label: 'Seedream 4',
    tier: 'standard',
    pricePerImage: 0.03,
    fields: {
      prompt: true,
      aspectRatio: { values: SEEDREAM_ASPECT_RATIOS },
      resolution: { values: ['1K', '2K', '4K'], inputKey: 'size' },
      numOutputs: { max: 4, inputKey: 'max_images' },
      dimensions: { min: 1024, max: 4096 },
      imageInput: { inputKey: 'image_input', array: true },
    },
  },

  FLUX_2_DEV: {
    key: 'FLUX_2_DEV',
    replicateId: 'black-forest-labs/flux-2-dev',
    label: 'Flux 2 Dev',
    tier: 'standard',
    pricePerImage: 0.014,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_2_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPG_WEBP },
      dimensions: { min: 256, max: 1440 },
      imageInput: { inputKey: 'input_images', array: true },
    },
  },

  FLUX_2_PRO: {
    key: 'FLUX_2_PRO',
    replicateId: 'black-forest-labs/flux-2-pro',
    label: 'Flux 2 Pro',
    tier: 'standard',
    pricePerImage: 0.015,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_2_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPG_WEBP },
      dimensions: { min: 256, max: 2048 },
      imageInput: { inputKey: 'input_images', array: true, max: 8 },
    },
  },

  FLUX_KONTEXT_PRO: {
    key: 'FLUX_KONTEXT_PRO',
    replicateId: 'black-forest-labs/flux-kontext-pro',
    label: 'Flux Kontext Pro',
    tier: 'standard',
    pricePerImage: 0.04,
    fields: {
      prompt: true,
      aspectRatio: { values: KONTEXT_ASPECT_RATIOS },
      outputFormat: { values: JPG_PNG },
      imageInput: { inputKey: 'input_image', array: false },
    },
  },

  FLUX_2_MAX: {
    key: 'FLUX_2_MAX',
    replicateId: 'black-forest-labs/flux-2-max',
    label: 'Flux 2 Max',
    tier: 'premium',
    pricePerImage: 0.12,
    fields: {
      prompt: true,
      aspectRatio: { values: FLUX_2_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPG_WEBP },
      dimensions: { min: 256, max: 2048 },
      imageInput: { inputKey: 'input_images', array: true },
    },
  },

  FLUX_KONTEXT_MAX: {
    key: 'FLUX_KONTEXT_MAX',
    replicateId: 'black-forest-labs/flux-kontext-max',
    label: 'Flux Kontext Max',
    tier: 'premium',
    pricePerImage: 0.08,
    fields: {
      prompt: true,
      aspectRatio: { values: KONTEXT_ASPECT_RATIOS },
      outputFormat: { values: JPG_PNG },
      imageInput: { inputKey: 'input_image', array: false },
    },
  },

  NANO_BANANA_2: {
    key: 'NANO_BANANA_2',
    replicateId: 'google/nano-banana-2',
    label: 'Nano Banana 2',
    tier: 'standard',
    pricePerImage: 0.067,
    fields: {
      prompt: true,
      aspectRatio: { values: NANO_BANANA_2_ASPECT_RATIOS },
      outputFormat: { values: JPG_PNG },
      resolution: { values: ['1K', '2K', '4K'], inputKey: 'resolution' },
      imageInput: { inputKey: 'image_input', array: true },
    },
  },

  IMAGEN_4_ULTRA: {
    key: 'IMAGEN_4_ULTRA',
    replicateId: 'google/imagen-4-ultra',
    label: 'Imagen 4 Ultra',
    tier: 'standard',
    pricePerImage: 0.06,
    fields: {
      prompt: true,
      aspectRatio: { values: IMAGEN_ASPECT_RATIOS },
      outputFormat: { values: JPG_PNG },
      resolution: { values: ['1K', '2K'], inputKey: 'image_size' },
    },
  },

  NANO_BANANA_PRO: {
    key: 'NANO_BANANA_PRO',
    replicateId: 'google/nano-banana-pro',
    label: 'Nano Banana Pro',
    tier: 'premium',
    pricePerImage: 0.15,
    fields: {
      prompt: true,
      aspectRatio: { values: NANO_BANANA_PRO_ASPECT_RATIOS },
      outputFormat: { values: JPG_PNG },
      resolution: { values: ['1K', '2K', '4K'], inputKey: 'resolution' },
      imageInput: { inputKey: 'image_input', array: true },
    },
  },

  GPT_IMAGE_2: {
    key: 'GPT_IMAGE_2',
    replicateId: 'openai/gpt-image-2',
    label: 'GPT Image 2',
    tier: 'premium',
    pricePerImage: 0.128,
    fields: {
      prompt: true,
      aspectRatio: { values: GPT_IMAGE_ASPECT_RATIOS },
      outputFormat: { values: PNG_JPEG_WEBP },
      numOutputs: { max: 4, inputKey: 'number_of_images' },
      imageInput: { inputKey: 'input_images', array: true },
    },
  },

  // ── Utility models (non-generation) ───────────────────────────────────────

  UPSCALE_IMAGE: {
    key: 'UPSCALE_IMAGE',
    replicateId:
      'philz1337x/clarity-upscaler:dfad41707589d68ecdccd1dfa600d55a208f9310748e44bfe35b4a6291453d5e',
    label: 'Clarity Upscaler',
    tier: 'standard',
    // Replicate estimate (per-second billing, A100): ~$0.016 per run.
    pricePerImage: 0.016,
    utility: true,
    fields: {
      prompt: true,
      imageInput: { inputKey: 'image', array: false },
    },
  },

  COLORIZE_BASIC: {
    key: 'COLORIZE_BASIC',
    replicateId:
      'arielreplicate/deoldify_image:0da600fab0c45a66211339f1c16b71345d22f26ef5fea3dca1bb90bb5711e950',
    label: 'DeOldify',
    tier: 'budget',
    // Replicate estimate (per-second billing, T4): ~$0.038 per run.
    pricePerImage: 0.038,
    utility: true,
    // Required by the model with no default; Stable is less prone to leaving gray human parts on old photos.
    fixedInput: { model_name: 'Stable' },
    fields: {
      imageInput: { inputKey: 'input_image', array: false },
    },
  },

  COLORIZE_ADVANCED: {
    key: 'COLORIZE_ADVANCED',
    replicateId: 'piddnad/ddcolor:ca494ba129e44e45f661d6ece83c4c98a9a7c774309beca01429b58fce8aa695',
    label: 'DDColor',
    tier: 'standard',
    // Replicate estimate (per-second billing, L40S): ~$0.00098 per run.
    pricePerImage: 0.00098,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
    },
  },

  REVIVE: {
    key: 'REVIVE',
    replicateId:
      'tencentarc/gfpgan:0fbacf7afc6c144e5be9767cff80f25aff23e52b0708f17e20f9879b2f21516c',
    label: 'GFPGAN',
    tier: 'budget',
    // Replicate estimate (per-second billing, L40S): ~$0.010 per run.
    pricePerImage: 0.01,
    utility: true,
    fields: {
      imageInput: { inputKey: 'img', array: false },
    },
  },

  OLD_PHOTOS: {
    key: 'OLD_PHOTOS',
    replicateId:
      'microsoft/bringing-old-photos-back-to-life:c75db81db6cbd809d93cc3b7e7a088a351a3349c9fa02b6d393e35e0d51ba799',
    label: 'Restore Old Photos',
    tier: 'standard',
    // Replicate estimate (per-second billing, T4): ~$0.0097 per run.
    pricePerImage: 0.0097,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
    },
  },

  BACKGROUND_REMOVER: {
    key: 'BACKGROUND_REMOVER',
    replicateId:
      '851-labs/background-remover:a029dff38972b5fda4ec5d75d7d1cd25aeff621d2cf4946a41055d7db66b80bc',
    label: 'Background Remover',
    tier: 'standard',
    // Replicate estimate (per-second billing, T4): ~$0.00078 per run.
    pricePerImage: 0.00078,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
    },
  },

  // ── Upscaler models (6-model expansion) ────────────────────────────────────

  UPSCALE_REAL_ESRGAN: {
    key: 'UPSCALE_REAL_ESRGAN',
    replicateId:
      'nightmareai/real-esrgan:b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8',
    label: 'Real-ESRGAN',
    tier: 'budget',
    // Replicate: $0.002 per output image.
    pricePerImage: 0.002,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
      scale: {
        inputKey: 'scale',
        values: {
          2: 2,
          4: 4,
        },
      },
    },
  },

  UPSCALE_PRUNA: {
    key: 'UPSCALE_PRUNA',
    replicateId:
      'prunaai/p-image-upscale:b998e77850c393ccddb1a4c32e5c298c91f89f2af9d9fc72bb85e1949fd80ae3',
    label: 'Pruna',
    tier: 'budget',
    // Replicate: $0.005 per output up to 4MP ($0.01 for 4–8MP, $0.02 for 8–16MP).
    // TODO verify price: large scale factors land in the pricier tiers.
    pricePerImage: 0.005,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
      outputFormat: { values: ['png', 'jpg', 'webp'] },
      scale: {
        inputKey: 'factor',
        values: {
          2: 2,
          4: 4,
          8: 8,
        },
        extraInput: { upscale_mode: 'factor' },
      },
    },
  },

  UPSCALE_RECRAFT: {
    key: 'UPSCALE_RECRAFT',
    replicateId: 'recraft-ai/recraft-crisp-upscale',
    label: 'Recraft',
    tier: 'budget',
    // Replicate: $0.006 per output image.
    pricePerImage: 0.006,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
    },
  },

  UPSCALE_GOOGLE: {
    key: 'UPSCALE_GOOGLE',
    replicateId: 'google/upscaler',
    label: 'Google Upscaler',
    tier: 'standard',
    // TODO verify price: Replicate page not found; $0.03 is the Fal list price for this model.
    pricePerImage: 0.03,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
      scale: {
        inputKey: 'upscale_factor',
        values: {
          2: 'x2',
          4: 'x4',
        },
      },
    },
  },

  UPSCALE_CLARITY_PRO: {
    key: 'UPSCALE_CLARITY_PRO',
    replicateId:
      'philz1337x/clarity-pro-upscaler:8e33eb474936d75d3ceaa787f3e66f5ba16f35db0853a7697a4ca4e5fc14b6cd',
    label: 'Clarity Pro',
    tier: 'premium',
    // Replicate: $0.03 per output megapixel, $0.03 minimum per image.
    // TODO verify price: this is the minimum; 2x of a 1MP input already costs $0.12.
    pricePerImage: 0.03,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
      outputFormat: { values: ['png', 'jpg'] },
      scale: {
        inputKey: 'scale_factor',
        values: {
          2: 2,
          4: 4,
          8: 8,
          16: 16,
        },
      },
    },
  },

  UPSCALE_TOPAZ: {
    key: 'UPSCALE_TOPAZ',
    replicateId: 'topazlabs/image-upscale',
    label: 'Topaz',
    tier: 'premium',
    // Replicate: $0.08 per unit, 1 unit covers outputs up to 24MP.
    // TODO verify price: the model readme table still lists $0.05 per unit.
    pricePerImage: 0.08,
    utility: true,
    fields: {
      imageInput: { inputKey: 'image', array: false },
      outputFormat: { values: ['jpg', 'png'] },
      scale: {
        inputKey: 'upscale_factor',
        values: {
          2: '2x',
          4: '4x',
          6: '6x',
        },
      },
    },
  },
  // ── Media Studio: music and song (SPEC 4, 5.1) ────────────────────────────

  LYRIA_2: mediaModel(
    'LYRIA_2',
    { replicateId: 'google/lyria-2', label: 'Lyria 2', kind: 'music' },
    {
      // $0.002/s x the fixed clip length, billed per file.
      durationSec: { min: LYRIA_CLIP_SEC, max: LYRIA_CLIP_SEC, default: LYRIA_CLIP_SEC },
      pricing: { unit: 'file', usd: 0.06 },
      // SPEC 5.1 Lyria 2
      inputs: mediaInputs({ prompt: 'prompt', negativePrompt: 'negative_prompt', seed: 'seed' }),
    },
  ),

  MINIMAX_MUSIC_26: mediaModel(
    'MINIMAX_MUSIC_26',
    { replicateId: 'minimax/music-2.6', label: 'Minimax Music 2.6', kind: 'song' },
    {
      lyrics: MUSIC_26_LYRICS,
      prompt: MUSIC_26_PROMPT,
      pricing: { unit: 'file', usd: 0.15 },
      // SPEC 5.1 Minimax Music 2.6
      inputs: mediaInputs({
        ...MINIMAX_MUSIC_COMMON_INPUTS,
        instrumental: 'is_instrumental',
        autoLyrics: 'lyrics_optimizer',
      }),
    },
  ),

  MINIMAX_MUSIC_15: mediaModel(
    'MINIMAX_MUSIC_15',
    { replicateId: 'minimax/music-1.5', label: 'Minimax Music 1.5', kind: 'song' },
    {
      lyrics: MUSIC_15_LYRICS,
      prompt: MUSIC_15_PROMPT,
      pricing: { unit: 'file', usd: 0.03 },
      // SPEC 5.1 Minimax Music 1.5 (no instrumental / auto-lyrics flags)
      inputs: mediaInputs(MINIMAX_MUSIC_COMMON_INPUTS),
    },
  ),

  STABLE_AUDIO_25: mediaModel(
    'STABLE_AUDIO_25',
    { replicateId: 'stability-ai/stable-audio-2.5', label: 'Stable Audio 2.5', kind: 'music' },
    {
      durationSec: STABLE_AUDIO_DURATION_SEC,
      pricing: { unit: 'file', usd: 0.2 },
      // SPEC 5.1 Stable Audio 2.5
      inputs: mediaInputs({
        prompt: 'prompt',
        durationSec: 'duration',
        steps: 'steps',
        cfgScale: 'cfg_scale',
        seed: 'seed',
      }),
    },
  ),

  // ── Media Studio: tools (SPEC 4, 5.4) ─────────────────────────────────────

  IMAGE_WATERMARK: mediaModel(
    'IMAGE_WATERMARK',
    {
      replicateId:
        'littletry/image-watermark:e653be4c31a75f7f7327dee68500cd58f9bfe3cf57778488e28a739e8fb76f1c',
      label: 'Image Watermark',
      kind: 'tool',
    },
    {
      pricing: { unit: 'run', usd: 0.00019 },
      // SPEC 5.4 Image watermark
      inputs: mediaInputs({
        image: 'image',
        mode: 'mode',
        watermarkImage: 'watermark',
        watermarkText: 'watermark_text',
        position: 'position',
        positionX: 'position_x',
        positionY: 'position_y',
        scale: 'scale',
        margin: 'margin',
        opacity: 'opacity',
        rotation: 'rotation',
        shadow: 'shadow',
        backingPlate: 'backing_plate',
        tileSpacingX: 'tile_spacing_x',
        tileSpacingY: 'tile_spacing_y',
        outputFormat: 'output_format',
        quality: 'quality',
        preserveMetadata: 'preserve_metadata',
      }),
    },
  ),

  AUTOCAPTION: mediaModel(
    'AUTOCAPTION',
    {
      replicateId:
        'fictions-ai/autocaption:18a45ff0d95feb4449d192bbdc06b4a6df168fa33def76dfc51b78ae224b599b',
      label: 'Autocaption',
      kind: 'tool',
    },
    {
      pricing: { unit: 'run', usd: AUTOCAPTION_USD_PER_30S, blockSec: AUTOCAPTION_BLOCK_SEC },
      // SPEC 5.4 Autocaption
      inputs: mediaInputs({
        video: 'video_file_input',
        font: 'font',
        color: 'color',
        highlightColor: 'highlight_color',
        strokeColor: 'stroke_color',
        strokeWidth: 'stroke_width',
        opacity: 'opacity',
        fontSize: 'fontsize',
        maxChars: 'MaxChars',
        kerning: 'kerning',
        subsPosition: 'subs_position',
        translate: 'translate',
        rightToLeft: 'right_to_left',
        outputVideo: 'output_video',
        outputTranscript: 'output_transcript',
        transcriptFile: 'transcript_file_input',
      }),
    },
  ),

  VIDEO_WATERMARK: mediaModel(
    'VIDEO_WATERMARK',
    {
      replicateId:
        'charlesmccarthy/addwatermark:f274d1efdd9d249cef68fccd028d70e4134b2d59f2b02b42a4e78350849d0e57',
      label: 'Video Watermark',
      kind: 'tool',
    },
    {
      pricing: { unit: 'run', usd: 0.00045 },
      // SPEC 5.4 Video watermark (text + size only; no position/opacity inputs exist)
      inputs: mediaInputs({ video: 'video', watermarkText: 'watermark', size: 'size' }),
    },
  ),

  // ── Media Studio: speech (SPEC 4, 5.2) ────────────────────────────────────

  INWORLD_TTS_2: mediaModel(
    'INWORLD_TTS_2',
    { replicateId: 'inworld/realtime-tts-2', label: 'Inworld TTS 2.0', kind: 'tts' },
    {
      textLimit: INWORLD_TEXT_LIMIT,
      voices: 'inworld',
      pricing: { unit: 'kChars', usd: 0.025 },
      // SPEC 5.2 Inworld 2 (the only Inworld model with a language input)
      inputs: mediaInputs({ ...INWORLD_COMMON_INPUTS, language: 'language' }),
    },
  ),

  INWORLD_TTS_15_MAX: mediaModel(
    'INWORLD_TTS_15_MAX',
    { replicateId: 'inworld/realtime-tts-1.5-max', label: 'Inworld TTS 1.5 Max', kind: 'tts' },
    {
      textLimit: INWORLD_TEXT_LIMIT,
      voices: 'inworld',
      pricing: { unit: 'kChars', usd: 0.035 },
      // SPEC 5.2 Inworld 1.5 Max (no language input)
      inputs: mediaInputs(INWORLD_COMMON_INPUTS),
    },
  ),

  MINIMAX_SPEECH_28_HD: mediaModel(
    'MINIMAX_SPEECH_28_HD',
    { replicateId: 'minimax/speech-2.8-hd', label: 'Minimax Speech 2.8 HD', kind: 'tts' },
    {
      textLimit: MINIMAX_SPEECH_TEXT_LIMIT,
      voices: 'minimax',
      // Billed per input token; tokens are treated as characters (A4).
      pricing: { unit: 'kTokens', usd: 0.1 },
      // SPEC 5.2 Minimax 2.8 HD / Turbo
      inputs: mediaInputs(MINIMAX_SPEECH_INPUTS),
    },
  ),

  MINIMAX_SPEECH_28_TURBO: mediaModel(
    'MINIMAX_SPEECH_28_TURBO',
    { replicateId: 'minimax/speech-2.8-turbo', label: 'Minimax Speech 2.8 Turbo', kind: 'tts' },
    {
      textLimit: MINIMAX_SPEECH_TEXT_LIMIT,
      voices: 'minimax',
      pricing: { unit: 'kTokens', usd: 0.06 },
      // SPEC 5.2 Minimax 2.8 HD / Turbo
      inputs: mediaInputs(MINIMAX_SPEECH_INPUTS),
    },
  ),

  CHATTERBOX_TURBO: mediaModel(
    'CHATTERBOX_TURBO',
    { replicateId: 'resemble-ai/chatterbox-turbo', label: 'Chatterbox Turbo', kind: 'tts' },
    {
      textLimit: CHATTERBOX_TEXT_LIMIT,
      voices: 'chatterbox',
      pricing: { unit: 'kChars', usd: 0.025 },
      // SPEC 5.2 Chatterbox Turbo (reference_audio not exposed in v1, Q7)
      inputs: mediaInputs({
        text: 'text',
        voice: 'voice',
        temperature: 'temperature',
        topP: 'top_p',
        topK: 'top_k',
        repetitionPenalty: 'repetition_penalty',
        seed: 'seed',
      }),
    },
  ),

  // Helper only: no picker or pricing-list row.
  MINIMAX_VOICE_CLONE: mediaModel(
    'MINIMAX_VOICE_CLONE',
    { replicateId: 'minimax/voice-cloning', label: 'Minimax Voice Cloning', kind: 'tts' },
    {
      pricing: { unit: 'run', usd: 3 },
      // SPEC 4 helper row: voice file, `model` enum, `accuracy` 0-1
      inputs: mediaInputs({ voiceFile: 'voice_file', model: 'model', accuracy: 'accuracy' }),
    },
  ),

  // ── Media Studio: video (SPEC 4, 5.3) ─────────────────────────────────────

  P_VIDEO: mediaModel(
    'P_VIDEO',
    { replicateId: 'prunaai/p-video', label: 'P-Video', kind: 'video' },
    {
      durationSec: { min: P_VIDEO_MIN_SEC, max: P_VIDEO_MAX_SEC, default: P_VIDEO_DEFAULT_SEC },
      pricing: {
        unit: 'second',
        usd: 0.02,
        byResolution: { '720p': 0.02, '1080p': 0.04 },
        draftByResolution: { '720p': 0.005, '1080p': 0.01 },
      },
      // SPEC 5.3 P-Video
      inputs: mediaInputs({
        prompt: 'prompt',
        image: 'image',
        lastFrameImage: 'last_frame_image',
        audio: 'audio',
        durationSec: 'duration',
        resolution: 'resolution',
        aspectRatio: 'aspect_ratio',
        fps: 'fps',
        draft: 'draft',
        saveAudio: 'save_audio',
        promptUpsampling: 'prompt_upsampling',
        seed: 'seed',
      }),
    },
  ),

  WAN_3: mediaModel(
    'WAN_3',
    { replicateId: 'alibaba/wan-3', label: 'Wan 3', kind: 'video' },
    {
      durationSec: { min: WAN_MIN_SEC, max: WAN_MAX_SEC, default: WAN_DEFAULT_SEC },
      // `usd` is the 720p rate, the UI default resolution.
      pricing: {
        unit: 'second',
        usd: 0.07,
        byResolution: { '480p': 0.035, '720p': 0.07, '1080p': 0.14 },
      },
      // SPEC 5.3 Wan 3
      inputs: mediaInputs({
        prompt: 'prompt',
        image: 'image',
        durationSec: 'duration',
        resolution: 'resolution',
        aspectRatio: 'aspect_ratio',
        negativePrompt: 'negative_prompt',
        promptExpansion: 'enable_prompt_expansion',
        seed: 'seed',
      }),
    },
  ),
};

/**
 * Typed constant map of every registry key to itself.
 * Replaces the web-local `utils/modelIds.ts` — import from `@visual-ai/shared` instead.
 *
 * @example
 *   import { MODEL_IDS } from '@visual-ai/shared'
 *   const modelId = MODEL_IDS.FLUX_BASIC // 'FLUX_BASIC'
 */
export const MODEL_IDS = Object.fromEntries(
  Object.keys(MODEL_REGISTRY).map((k) => [k, k]),
) as Record<ModelKey, ModelKey>;

/** Look up a registry entry by model key. Throws if key is not found. */
export function getModelDefinition(key: ModelKey): ModelDefinition {
  const model = MODEL_REGISTRY[key];
  if (!model) {
    throw new Error(`Unknown model key: ${key}`);
  }
  return model;
}

/** Look up a registry entry by Replicate slug (with or without version hash). */
export function findModelByReplicateId(replicateId: string): ModelDefinition | undefined {
  const base = replicateId.split(':')[0];
  return Object.values(MODEL_REGISTRY).find((entry) => {
    const entryBase = entry.replicateId.split(':')[0];
    return entry.replicateId === replicateId || entryBase === base || entryBase === replicateId;
  });
}
