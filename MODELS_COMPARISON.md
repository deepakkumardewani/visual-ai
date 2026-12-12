# Visual-AI — Image Model Comparison & Catalog

> Research doc for expanding the model catalog in the Visual-AI UI and improving the Dashboard layout.
> Pricing & schema pulled live from the Replicate API + public model pages (Replicate). All prices in USD.
> Sections 2, 3 and 5 are research notes on candidate models. Sections 1 and 4 describe what the app ships today and are kept in step with the registry and `models.schema.json`.

---

## 1. Current models (today)

Source of truth: [`MODEL_REGISTRY`](packages/shared/src/models/registry.ts) in `packages/shared`. Every key it exposes is listed in section 4, grouped by role. The UI model pickers and the API read the same registry, so a model is "in the UI" exactly when it is a registry key.

**How the web app feeds the API** (image path):

- UI controls: model, aspect ratio, output format, output quality and number of outputs, in `apps/web/src/components/Dashboard/Sidebar/`. Controls the selected model does not support are hidden.
- Premium gating: items with `isPro: true` redirect non-pro users to `/pricing`.
- Web payload: `buildImageGenerateBody` sends only the fields the selected model's registry `fields` declare (`apps/web/src/utils/modelPayload.ts`).
- API input: `validateModelParams` rejects invalid values and drops unsupported placeholder fields, then `buildModelInput` (`apps/api/src/lib/model-input.ts`) builds the Replicate input from the registry. There is no fixed five-field contract: each model accepts only the inputs in its registry `fields`.

---

## 2. Candidate models — comparison table

Headline price = Replicate per-output price. "Typical / image" normalizes per-MP models to a 1 MP (≈1024×1024) output. ⭐ = premium tier (see §3).

| Model                                   | Tier     | Headline price      | Typical $/img (1 MP) | Best at                                     | Max res     |
| --------------------------------------- | -------- | ------------------- | -------------------- | ------------------------------------------- | ----------- |
| `prunaai/flux-fast`                     | Budget   | $5 / 1000 imgs      | **$0.005**           | Fastest Flux, batch volume                  | 1 MP        |
| `prunaai/p-image`                       | Budget   | $5 / 1000 imgs      | **$0.005**           | Sub-1s production, LoRA support             | 1440px      |
| `xai/grok-imagine-image`                | Budget   | $0.02 / img         | **$0.02**            | Cheap, simple xAI gen                       | default     |
| `prunaai/z-image-turbo`                 | Budget   | $0.02 / output MP   | **$0.02**            | Super-fast 6B model                         | 2048px      |
| `bytedance/seedream-4`                  | Standard | $0.03 / img         | **$0.03**            | 4K + single-sentence editing (most popular) | 4096px (4K) |
| `black-forest-labs/flux-2-dev`          | Standard | $0.014 / output MP  | **$0.014**           | Quality gen+edit, open-weight               | 1440px      |
| `black-forest-labs/flux-2-pro`          | Standard | $0.015 / output MP  | **$0.015**           | Quality + up to 8 reference images          | 4 MP        |
| `black-forest-labs/flux-kontext-pro`    | Standard | $0.04 / img         | **$0.04**            | SOTA prompt-based image editing             | input-bound |
| `xai/grok-imagine-image-quality`        | Standard | $0.07 / img         | **$0.07**            | Sharper xAI, better text, 2K                | 2K          |
| `google/nano-banana-2`                  | Standard | $0.067 / img (1K)   | **$0.067**           | Fast Google gen, editing, grounding         | 4K ($0.151) |
| `google/imagen-4-ultra`                 | Standard | $0.06 / img         | **$0.06**            | Photorealism, prompt adherence              | 2K          |
| `black-forest-labs/flux-2-max` ⭐       | Premium  | $0.03 / output MP   | $0.03 (4 MP = $0.12) | Highest-fidelity Flux                       | 4 MP        |
| `black-forest-labs/flux-kontext-max` ⭐ | Premium  | $0.08 / img         | **$0.08**            | Premium editing + typography                | input-bound |
| `openai/gpt-image-2` ⭐                 | Premium  | up to $0.128 / img  | **$0.128** (high)    | Instruction following, sharp text           | 4K          |
| `google/nano-banana-pro` ⭐             | Premium  | $0.15 / img (1K/2K) | **$0.15**            | Google SOTA, character consistency          | 4K (~$0.30) |

---

## 3. Premium categorization

Higher-priced / flagship models are flagged **Premium** (suggested `isPro: true` gate, mirroring today's `FLUX_PRO` handling). Threshold: ≥ ~$0.08 per typical image **or** a vendor flagship.

| Tier           | $/img band         | Models                                                                                                                        |
| -------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **Budget**     | ≤ $0.02            | `flux-fast`, `p-image`, `grok-imagine-image`, `z-image-turbo`                                                                 |
| **Standard**   | $0.03 – $0.07      | `seedream-4`, `flux-2-dev`, `flux-2-pro`, `flux-kontext-pro`, `imagen-4-ultra`, `nano-banana-2`, `grok-imagine-image-quality` |
| **Premium** ⭐ | ≥ $0.08 / flagship | `flux-2-max`, `flux-kontext-max`, `gpt-image-2`, `nano-banana-pro`                                                            |

> Suggested catalog shape: add a `tier: "budget" \| "standard" \| "premium"` field and a numeric `pricePerImage` to each mode constant, so the Dashboard can show a price/tier badge and the `isPro` gate can derive from `tier === "premium"`.

---

## 4. Supported properties (schema) - what each model accepts

The full per-model property list (type, `required`, `default`, `enum`, `min`/`max`, description and our `ourParam` mapping) lives in [`packages/shared/src/models/models.schema.json`](packages/shared/src/models/models.schema.json). It is generated from each model's public Replicate schema page (`https://replicate.com/<owner>/<model>/api/schema`), never hand-written:

```bash
node scripts/sync-model-schemas.mjs --model <KEY>   # refresh one model
node scripts/sync-model-schemas.mjs --check         # exit 1 when the JSON has drifted
```

The tables below list every registry key with its required inputs and the inputs the app maps from UI controls. Consult the JSON for enums, ranges and defaults.

### Image generation

| Key                    | Replicate model                                                                              | Required inputs | Inputs we map from the UI                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------- |
| `FLUX_QUICK`           | `black-forest-labs/flux-schnell`                                                             | `prompt`        | `prompt`, `aspect_ratio`, `num_outputs`, `output_format`, `output_quality`       |
| `FLUX_BASIC`           | `black-forest-labs/flux-dev`                                                                 | `prompt`        | `prompt`, `aspect_ratio`, `num_outputs`, `output_format`, `output_quality`       |
| `FLUX_PRO`             | `black-forest-labs/flux-pro`                                                                 | `prompt`        | `aspect_ratio`, `output_format`, `prompt`                                        |
| `FLUX_1_1_PRO`         | `black-forest-labs/flux-1.1-pro`                                                             | `prompt`        | `aspect_ratio`, `output_format`, `prompt`                                        |
| `FLUX_REALISM`         | `xlabs-ai/flux-dev-realism:39b3434f194f87a900d1bc2b6d4b983e90f0dde1d5022c27b52c143d670758fa` | —               | `prompt`, `num_outputs`, `output_format`, `output_quality`                       |
| `FLUX_FAST`            | `prunaai/flux-fast`                                                                          | `prompt`        | `prompt`, `aspect_ratio`, `output_format`                                        |
| `P_IMAGE`              | `prunaai/p-image`                                                                            | `prompt`        | `prompt`, `aspect_ratio`, `width`, `height`                                      |
| `Z_IMAGE_TURBO`        | `prunaai/z-image-turbo`                                                                      | `prompt`        | `prompt`, `height`, `width`, `output_format`                                     |
| `GROK_IMAGINE`         | `xai/grok-imagine-image`                                                                     | `prompt`        | `prompt`, `image`, `aspect_ratio`                                                |
| `GROK_IMAGINE_QUALITY` | `xai/grok-imagine-image-quality`                                                             | `prompt`        | `prompt`, `aspect_ratio`, `resolution`                                           |
| `SEEDREAM_4`           | `bytedance/seedream-4`                                                                       | `prompt`        | `prompt`, `image_input`, `size`, `aspect_ratio`, `width`, `height`, `max_images` |
| `FLUX_2_DEV`           | `black-forest-labs/flux-2-dev`                                                               | `prompt`        | `prompt`, `input_images`, `aspect_ratio`, `width`, `height`, `output_format`     |
| `FLUX_2_PRO`           | `black-forest-labs/flux-2-pro`                                                               | `prompt`        | `prompt`, `input_images`, `aspect_ratio`, `width`, `height`, `output_format`     |
| `FLUX_KONTEXT_PRO`     | `black-forest-labs/flux-kontext-pro`                                                         | `prompt`        | `prompt`, `input_image`, `aspect_ratio`, `output_format`                         |
| `FLUX_2_MAX`           | `black-forest-labs/flux-2-max`                                                               | `prompt`        | `prompt`, `input_images`, `aspect_ratio`, `width`, `height`, `output_format`     |
| `FLUX_KONTEXT_MAX`     | `black-forest-labs/flux-kontext-max`                                                         | `prompt`        | `prompt`, `input_image`, `aspect_ratio`, `output_format`                         |
| `NANO_BANANA_2`        | `google/nano-banana-2`                                                                       | `prompt`        | `prompt`, `image_input`, `aspect_ratio`, `resolution`, `output_format`           |
| `IMAGEN_4_ULTRA`       | `google/imagen-4-ultra`                                                                      | —               | —                                                                                |
| `NANO_BANANA_PRO`      | `google/nano-banana-pro`                                                                     | `prompt`        | `prompt`, `image_input`, `aspect_ratio`, `resolution`, `output_format`           |
| `GPT_IMAGE_2`          | `openai/gpt-image-2`                                                                         | `prompt`        | `prompt`, `aspect_ratio`, `input_images`, `number_of_images`, `output_format`    |

### Image utilities (upscale, colorize, restore, background removal)

| Key                   | Replicate model                                                                                               | Required inputs             | Inputs we map from the UI                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------ |
| `UPSCALE_IMAGE`       | `philz1337x/clarity-upscaler:dfad41707589d68ecdccd1dfa600d55a208f9310748e44bfe35b4a6291453d5e`                | `image`                     | `image`, `prompt`                          |
| `COLORIZE_BASIC`      | `arielreplicate/deoldify_image:0da600fab0c45a66211339f1c16b71345d22f26ef5fea3dca1bb90bb5711e950`              | `input_image`, `model_name` | `input_image`                              |
| `COLORIZE_ADVANCED`   | `piddnad/ddcolor:ca494ba129e44e45f661d6ece83c4c98a9a7c774309beca01429b58fce8aa695`                            | `image`                     | `image`                                    |
| `REVIVE`              | `tencentarc/gfpgan:0fbacf7afc6c144e5be9767cff80f25aff23e52b0708f17e20f9879b2f21516c`                          | `img`                       | `img`                                      |
| `OLD_PHOTOS`          | `microsoft/bringing-old-photos-back-to-life:c75db81db6cbd809d93cc3b7e7a088a351a3349c9fa02b6d393e35e0d51ba799` | `image`                     | `image`                                    |
| `BACKGROUND_REMOVER`  | `851-labs/background-remover:a029dff38972b5fda4ec5d75d7d1cd25aeff621d2cf4946a41055d7db66b80bc`                | `image`                     | `image`                                    |
| `UPSCALE_REAL_ESRGAN` | `nightmareai/real-esrgan:b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8`                    | `image`                     | `image`, `scale`                           |
| `UPSCALE_PRUNA`       | `prunaai/p-image-upscale:b998e77850c393ccddb1a4c32e5c298c91f89f2af9d9fc72bb85e1949fd80ae3`                    | `image`                     | `image`, `factor`, `output_format`         |
| `UPSCALE_RECRAFT`     | `recraft-ai/recraft-crisp-upscale`                                                                            | `image`                     | `image`                                    |
| `UPSCALE_GOOGLE`      | `google/upscaler`                                                                                             | —                           | —                                          |
| `UPSCALE_CLARITY_PRO` | `philz1337x/clarity-pro-upscaler:8e33eb474936d75d3ceaa787f3e66f5ba16f35db0853a7697a4ca4e5fc14b6cd`            | `image`                     | `image`, `scale_factor`, `output_format`   |
| `UPSCALE_TOPAZ`       | `topazlabs/image-upscale`                                                                                     | `image`                     | `image`, `upscale_factor`, `output_format` |

### Media (music, speech, video, tools)

| Key                       | Replicate model                                                                                 | Required inputs    | Inputs we map from the UI                                                                                                                                                                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LYRIA_2`                 | `google/lyria-2`                                                                                | `prompt`           | `prompt`, `negative_prompt`, `seed`                                                                                                                                                                                                               |
| `MINIMAX_MUSIC_26`        | `minimax/music-2.6`                                                                             | —                  | `lyrics`, `prompt`, `is_instrumental`, `lyrics_optimizer`, `sample_rate`, `bitrate`, `output_format`                                                                                                                                              |
| `MINIMAX_MUSIC_15`        | `minimax/music-1.5`                                                                             | `prompt`, `lyrics` | `prompt`, `lyrics`, `sample_rate`, `bitrate`, `output_format`                                                                                                                                                                                     |
| `STABLE_AUDIO_25`         | `stability-ai/stable-audio-2.5`                                                                 | `prompt`           | `seed`, `steps`, `prompt`, `duration`, `cfg_scale`                                                                                                                                                                                                |
| `IMAGE_WATERMARK`         | `littletry/image-watermark:e653be4c31a75f7f7327dee68500cd58f9bfe3cf57778488e28a739e8fb76f1c`    | `image`            | `image`, `watermark`, `watermark_text`, `mode`, `position`, `position_x`, `position_y`, `scale`, `opacity`, `margin`, `rotation`, `tile_spacing_x`, `tile_spacing_y`, `shadow`, `backing_plate`, `output_format`, `quality`, `preserve_metadata`  |
| `AUTOCAPTION`             | `fictions-ai/autocaption:18a45ff0d95feb4449d192bbdc06b4a6df168fa33def76dfc51b78ae224b599b`      | `video_file_input` | `video_file_input`, `transcript_file_input`, `output_video`, `output_transcript`, `subs_position`, `color`, `highlight_color`, `fontsize`, `MaxChars`, `opacity`, `font`, `stroke_color`, `stroke_width`, `kerning`, `right_to_left`, `translate` |
| `VIDEO_WATERMARK`         | `charlesmccarthy/addwatermark:f274d1efdd9d249cef68fccd028d70e4134b2d59f2b02b42a4e78350849d0e57` | `video`            | `video`, `size`, `watermark`                                                                                                                                                                                                                      |
| `INWORLD_TTS_2`           | `inworld/realtime-tts-2`                                                                        | `text`             | `text`, `voice_id`, `language`, `temperature`, `audio_format`, `sample_rate`, `speaking_rate`, `text_normalization`                                                                                                                               |
| `INWORLD_TTS_15_MAX`      | `inworld/realtime-tts-1.5-max`                                                                  | `text`             | `text`, `voice_id`, `temperature`, `audio_format`, `sample_rate`, `speaking_rate`, `text_normalization`                                                                                                                                           |
| `MINIMAX_SPEECH_28_HD`    | `minimax/speech-2.8-hd`                                                                         | `text`             | `text`, `voice_id`, `speed`, `volume`, `pitch`, `emotion`, `english_normalization`, `sample_rate`, `bitrate`, `audio_format`, `channel`, `subtitle_enable`, `language_boost`                                                                      |
| `MINIMAX_SPEECH_28_TURBO` | `minimax/speech-2.8-turbo`                                                                      | `text`             | `text`, `voice_id`, `speed`, `volume`, `pitch`, `emotion`, `english_normalization`, `sample_rate`, `bitrate`, `audio_format`, `channel`, `subtitle_enable`, `language_boost`                                                                      |
| `CHATTERBOX_TURBO`        | `resemble-ai/chatterbox-turbo`                                                                  | `text`             | `text`, `voice`, `temperature`, `top_p`, `top_k`, `repetition_penalty`, `seed`                                                                                                                                                                    |
| `MINIMAX_VOICE_CLONE`     | `minimax/voice-cloning`                                                                         | `voice_file`       | `voice_file`, `model`, `accuracy`                                                                                                                                                                                                                 |
| `P_VIDEO`                 | `prunaai/p-video`                                                                               | `prompt`           | `prompt`, `image`, `last_frame_image`, `audio`, `duration`, `aspect_ratio`, `resolution`, `fps`, `draft`, `prompt_upsampling`, `save_audio`, `seed`                                                                                               |
| `WAN_3`                   | `alibaba/wan-3`                                                                                 | `prompt`           | `prompt`, `image`, `negative_prompt`, `resolution`, `aspect_ratio`, `duration`, `enable_prompt_expansion`, `seed`                                                                                                                                 |

### Integration notes

- `num_outputs` is not universal: only models whose registry `fields` declare `numOutputs` batch, and the UI hides the control for the rest.
- `output_quality` only applies to the Flux 1 family; most newer models ignore it.
- Models that use `resolution`, `size` or width/height instead of `aspect_ratio` are declared that way in the registry and in the JSON.
- Editing-capable models accept reference images through their own input key (`image`, `image_input`, `input_images`, ...); the registry `imageInput` field records which one.

---

## 5. Quick strengths summary

- **Cheapest / fastest:** `flux-fast`, `p-image` ($0.005), then `grok-imagine-image` / `z-image-turbo` ($0.02). Good free-tier / high-volume defaults.
- **Best value quality:** `seedream-4` ($0.03, 4K, editing — by far the highest run count, ~37M) and `flux-2-pro` ($0.015/MP).
- **Best editing:** `flux-kontext-pro/max`, `nano-banana-pro`, `gpt-image-2`.
- **Best photoreal / prompt adherence:** `imagen-4-ultra`, `nano-banana-pro`.
- **Best text rendering in image:** `gpt-image-2`, `flux-kontext-max`, `grok-imagine-image-quality`.
- **Flagship / premium showcase:** `nano-banana-pro` ($0.15), `gpt-image-2` ($0.128), `flux-2-max`, `flux-kontext-max`.

---

## 6. Source notes

- Schemas & descriptions: `GET https://api.replicate.com/v1/models/{model}` (`latest_version.openapi_schema`).
- Per-image prices: `billingConfig` block embedded in each public `replicate.com/{model}` page. The API's own `pricing` field returns `null` for these official models — pricing is only on the page.
- Per-MP models bill by output megapixels (and input MP for edits); flat models bill per output image. Tiered models (`gpt-image-2` by quality, `nano-banana-*` by resolution) priced at their headline tier.
