# Model Onboarding Checklist

How to add a new Replicate model to Visual AI. Model metadata lives in **one
place** — `packages/shared/src/models/registry.ts` (`MODEL_REGISTRY`) — shared
by the API and the web app via `@visual-ai/shared`. There is no longer a
separate frontend model-id file to keep in sync.

For the full walkthrough (with rationale and pitfalls), see the
`model-onboarding` skill: `.claude/skills/model-onboarding/SKILL.md`.

Candidate models and pricing research: [MODELS_COMPARISON.md](../MODELS_COMPARISON.md).

## 1. Model schema JSON — `packages/shared/src/models/models.schema.json`

Do this **before** declaring the registry `fields` (section 2). The JSON is the machine-readable record of
every input a model accepts on Replicate, and the contract test compares the registry
and the payload against it.

- [ ] Run `node scripts/sync-model-schemas.mjs --model <KEY>`. It reads the model's
      public schema page (`https://replicate.com/<owner>/<model>/api/schema`); it needs
      no token and creates no prediction. The script finds the model through its
      `MODEL_REGISTRY` entry, so first add the key to `types.ts` and a registry entry
      with just `replicateId` and `label`; leave `fields` for after the sync.
- [ ] Commit the updated `models.schema.json`. Never hand-edit it.
- [ ] Set the `ourParam` mapping on each input the app drives (`prompt`, `aspectRatio`,
      `outputFormat`, `outputQuality`, `numOutputs`, ...). Leave it `null` for inputs we
      never send.
- [ ] Then align the registry `fields` in section 2 with the JSON (keys, enums, ranges).
- [ ] CI check: `node scripts/sync-model-schemas.mjs --check` exits non-zero on drift.

## 2. Shared registry — `packages/shared/src/models/`

- [ ] Add the model's key to `CatalogModelKey` (or `LegacyModelKey`) in
      [types.ts](../packages/shared/src/models/types.ts).
- [ ] Add an entry to `MODEL_REGISTRY` in [registry.ts](../packages/shared/src/models/registry.ts):
  - `replicateId` — the full Replicate slug.
    - Official models (e.g. `black-forest-labs/*`): `owner/name` is enough.
    - Community models: pin the version hash — `owner/name:versionhash` (see
      `FLUX_REALISM`, `UPSCALE_IMAGE` for examples).
  - `label`, `tier` (`budget` | `standard` | `premium`), `pricePerImage`
    (required; Replicate USD cost of one output). The credit cost is derived from it:
    `ceil(pricePerImage / USD_PER_CREDIT)` with `USD_PER_CREDIT = 0.005`, minimum 1
    (`getCreditCost` in `packages/shared/src/models/credits.ts`). Do not hand-set credits.
  - `utility: true` if it's a non-generation model (upscale/colorize/etc.).
  - `fields` — declare **only** the params the model's Replicate OpenAPI
    schema actually accepts (`aspectRatio`, `outputFormat`, `outputQuality`,
    `numOutputs`, `resolution`, `dimensions`, `imageInput`, `promptEnhance`).
  - For `imageInput`, set `array: true` when the Replicate schema type is an
    array (e.g. `input_images` on Flux 2 / GPT Image 2); otherwise `array: false`
    for string inputs (`image`, `input_image`, `image_input`). Set `max` only
    when the schema documents a limit (Flux 2 Pro: `max: 8`).
    This is the capability contract that keeps unsupported params from ever
    being sent to Replicate — don't declare a field just because a similar
    model has it.
  - Do **not** set `isPro` anywhere — it's derived from `tier === 'premium'`
    by `isPro()` in the same file.

## 3. Backend input mapping — `apps/api/src/lib/model-input.ts`

- [ ] `buildModelInput()` and `validateModelParams()` handle `prompt`,
      `aspectRatio`, `outputFormat`, `outputQuality`, `numOutputs` and
      `imageInput`. `resolution` and `dimensions` are declared in the registry
      but not built into the payload yet: if your model needs them, extend both
      functions — declaring the field alone does **not** wire it into the
      Replicate payload.
- [ ] Keep any extension data-driven (read `fields.<field>.inputKey` from the
      registry) rather than adding a per-model `if (modelKey === 'X')` branch.
- [ ] Text-to-image reference images: users upload via
      `POST /generate/reference-images`; generation sends
      `referenceImageUrls[]` on `POST /generate/image`. `buildModelInput`
      maps URLs using `imageInput.array` — do not infer array vs string from
      `max` alone.
- [ ] Utility models (upscale/colorize/etc.) still use the feature upload
      routes and `imageUrl` in `buildModelInput`, following
      `processUpscale`/`processColorize`.

## 4. Frontend catalog — `apps/web/src/utils/models.ts`

- [ ] Add a `fromRegistry('YOUR_KEY', { ... })` entry to `MODELS` with
      presentation-only fields: `title`, `provider`, `description`, `bestAt`,
      `iconUrl`, `companyName` (+ `featured` if it should be highlighted). Do
      **not** set `id`, `tier`, `pricePerImage`, or `isPro` — `fromRegistry()`
      derives those from `MODEL_REGISTRY` so they can't drift out of sync.
- [ ] Add the provider icon to `apps/web/src/assets/models/` (and a
      `PROVIDER_DISPLAY_NAMES` entry) if it's a new provider.
- [ ] If the model exposes a field type the aside doesn't render yet
      (`resolution`, `dimensions`, `imageInput`), add the picker to
      `apps/web/src/components/Dashboard/Sidebar/ImageGenerateAside.vue` —
      it already reads `MODEL_REGISTRY[modelId].fields` to conditionally show
      aspect ratio / output format controls, follow that pattern.

## 5. Verify

- [ ] `bun run check` and `bun run test` pass (`models.test.ts` validates
      catalog shape; the `model-input` specs validate registry-driven payload
      building).
- [ ] `cd apps/api && vp test run src/lib/model-payload-contract.test.ts` passes: every
      key in the built payload must exist in the model's `models.schema.json` entry and
      every `required` input must have a value. A model with no JSON entry fails it.
- [ ] `node scripts/sync-model-schemas.mjs --check` exits 0.
- [ ] Generate an image with the new model end-to-end: prompt → progress
      polling → result in history.
- [ ] Confirm credits are deducted by the expected amount.
- [ ] As a free user, confirm a `premium` model is locked and redirects to
      `/pricing`.
- [ ] Send a request with a param the model doesn't support (for example
      `aspectRatio`) and confirm the API drops it and logs the dropped field
      (`gen params dropped`), and that an invalid value (a disallowed enum)
      fails with a readable message, never a Replicate 422.

## 6. Media Studio models (music, song, speech, video, tools)

Media models live in the same `MODEL_REGISTRY` but are **not** image models: they declare a
`kind` (`music` | `song` | `tts` | `video` | `tool`) and a `media` block, built with the
`mediaModel()` helper in [registry.ts](../packages/shared/src/models/registry.ts). They have no
flat `pricePerImage` and `getCreditCost` throws for them; price every job with
`getMediaCreditCost(modelKey, input)` from `@visual-ai/shared`.

- [ ] Add the key to `MediaModelKey` in [types.ts](../packages/shared/src/models/types.ts).
- [ ] `media.pricing` — `unit` (`file` | `second` | `kChars` | `kTokens` | `run`) and `usd` (Replicate
      cost per unit). Per-second models add `byResolution` (and `draftByResolution`); Autocaption-style
      runs add `blockSec`. Credits are `max(1, ceil(usd x MEDIA_CREDITS_PER_USD))`, never typed by hand.
- [ ] `media.inputs` — app field name to Replicate input key (`mediaInputs({ prompt: 'prompt', ... })`).
      Payload building in `apps/api/src/lib/media-input.ts` reads this map; do not add per-model branches.
- [ ] `FIXED_INPUTS[key]` — values the server always sends (`send`), keys it must never send
      (`neverSend`) and inputs it always sets so a vendor default never reaches Replicate (`alwaysSend`).
- [ ] `pricesVerifiedOn` — ISO date you re-read the price and schema on the Replicate model page
      (set once through `MEDIA_PRICES_VERIFIED_ON`).
- [ ] Limits (`durationSec`, `lyrics`, `prompt`, `textLimit`, `voices`) come from
      [media-limits.ts](../packages/shared/src/models/media-limits.ts); reuse the constants.
- [ ] Web: add the card to `apps/web/src/utils/models.ts` through the media builder (not `fromRegistry`).
      The pricing page lists it automatically in `PricingModelCosts.vue`, grouped by kind with its
      unit; helper-only models (voice cloning) are excluded there.
- [ ] Run `bun run check:model-docs`. It fails when a media entry lacks a kind, pricing (known unit,
      positive `usd`), `inputs`, `fixedInputs` or an ISO `pricesVerifiedOn`. Add `--schemas` (needs
      `REPLICATE_API_TOKEN`) to also dump aspect/format enums from Replicate.

## Common pitfalls

- Adding the registry entry but forgetting the `ModelKey` union in
  `types.ts` — TypeScript will catch this at compile time.
- Declaring `resolution`/`dimensions`/`imageInput` in `fields` without also
  wiring them into `buildModelInput` — the param is silently never sent.
- Forgetting the version hash on a community model (Replicate rejects the
  call).
- Sending `num_outputs`/`aspect_ratio`/etc. to a model that doesn't accept
  them (Replicate 422) — prevented by the registry `fields` plus the web
  payload filter, so make sure `fields` match `models.schema.json`.
- Skipping the schema JSON step: the registry then drifts from Replicate (this is
  how `FLUX_QUICK` ended up without `aspectRatio`).
- Typing a media model's credit cost anywhere (pricing page, docs, tests): derive it from
  `getMediaCreditCost` so it can't drift from what the API charges.
- Manually setting `isPro` instead of letting it derive from `tier`.
