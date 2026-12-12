# Visual AI — Architecture

> AI image generation SaaS: text→image (Flux family via Replicate) plus photo utilities (upscale, colorize, restore), with a credits/subscription business model.

## 1. High-Level Overview

```
┌─────────────────────────┐        ┌──────────────────────────┐
│  apps/web (Vue 3 SPA)   │  HTTP  │  apps/api (Express)      │
│  Vite + Tailwind +      │ ─────► │  tsx runtime, ESM        │
│  Pinia                  │        │                          │
│  Auth: vue-clerk        │        │  Auth: Clerk middleware  │
└─────────────────────────┘        └────────┬─────────────────┘
                                            │
              ┌───────────────┬─────────────┼───────────────┬──────────────┐
              ▼               ▼             ▼               ▼              ▼
         MongoDB          Redis        Replicate       Cloudinary      Dodo Payments
        (mongoose)     (ioredis,     (image models)   (image CDN /    (checkout +
         users/images   progress/                      storage)        webhooks)
         /payments      caching)
```

Monorepo: Bun workspaces (`apps/*`), no turbo/nx. Tooling via **vite-plus** (`vp dev|build|lint|check|test`).

## 2. Apps

### apps/web — Vue 3 SPA (`@visual-ai/web`)

- **Stack**: Vue 3 (Composition API, `<script setup>`), Vite 7 (vite-plus), Tailwind 3, Pinia, vue-router 4, GSAP + Lenis + @vueuse/motion (animation), Vitest + happy-dom.
- **Auto-imports**: `unplugin-auto-import` (Vue APIs like `ref`/`computed` are global) and `unplugin-vue-components` (components auto-registered — see `auto-imports.d.ts` / `components.d.ts`).
- **Auth**: Clerk via `vue-clerk`; router guard in [router/index.ts](apps/web/src/router/index.ts) protects `profile`.
- **Analytics**: TelemetryDeck (`appStore.sendSignal(...)`).

Key directories under [apps/web/src](apps/web/src):

| Path                                                     | Purpose                                                                                                                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/`                                                 | Route-level views: Landing, Dashboard, Gallery, Pricing, Profile, Signin/Signup, legal pages                                                                         |
| `components/Dashboard/`                                  | The core app UI: `Sidebar/`, `Composer/` (PromptBar, ModelChip, GenerateCTA), `ModelPicker/`, `Canvas/` (ResultCanvas, CommunityFeed), `Feed/` (UserGenerationsGrid) |
| `components/History/`                                    | Generation history: filters, image action buttons, bulk select                                                                                                       |
| `components/Header/`, `Dialogs/`, `Landing/`, `Profile/` | Shell, modals, marketing, account                                                                                                                                    |
| `components/primitives/`                                 | In-house UI primitives (playground at `/dev/primitives` in dev)                                                                                                      |
| `stores/`                                                | Pinia stores: `generate` (generation lifecycle), `history`, `user`, `app` (signals/UI), `auth`, `aside`, `dialog`                                                    |
| `composables/useFetch/`                                  | Fetch wrapper hitting `VITE_API_BASEPATH`                                                                                                                            |
| `utils/constants.ts`                                     | `MODEL_IDS` — frontend copy of the model catalog                                                                                                                     |

**Generation flow (frontend)**: PromptBar → `generateStore.generateImage()` → POST `/generate/image` with `{ jobId, userId, modelId, prompt, imageType, numOfOutputs, outputQuality, ... }` → progress polled via GET `/progress` (Redis-backed) → results land in `images` / history.

### apps/api — Express API (`@visual-ai/api`)

- **Stack**: Express 4 (ESM, `tsx watch`), Mongoose 8 (MongoDB), ioredis, Replicate SDK, Cloudinary (storage via multer-storage-cloudinary), Dodo Payments SDK, Clerk backend SDK, svix (webhook verification), node-cron, nodemailer, sharp/probe-image-size.

Layout under [apps/api/src](apps/api/src):

| Path                              | Purpose                                                                                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts` / `app.ts`             | Bootstrap, error + 404 handlers, listens on `APP_PORT`                                                                                                    |
| `routes/index.ts`                 | Mounts routers; `generate` is first (unauthenticated position), the rest behind `ClerkExpressRequireAuth`                                                 |
| `routes/generate.ts`              | POST endpoints per feature (text→image, upscale, colorize, revive) + GET `/progress`                                                                      |
| `routes/users.ts`                 | Profile, history, username/fullname update, referral, contact                                                                                             |
| `routes/credits.ts`               | Balance lookup, daily free-credit top-up                                                                                                                  |
| `routes/image.ts`                 | Favorite, delete, bulk delete                                                                                                                             |
| `payments/router.ts`              | Dodo checkout create, payment list, checkout session status (Clerk auth)                                                                                  |
| `payments/webhookRouter.ts`       | Dodo payment webhooks (`/webhooks/payments`, raw body + signature)                                                                                        |
| `webhook/index.ts`                | Clerk (svix) user webhooks only                                                                                                                           |
| `helpers/generateRouteHelpers.ts` | `processAIImage` — builds Replicate input `{ prompt, output_quality, aspect_ratio, output_format, num_outputs* }` (\*omitted for FLUX_PRO / FLUX_1_1_PRO) |
| `models/`                         | Mongoose schemas (see §4)                                                                                                                                 |
| `utils/constants.ts`              | `MODEL_IDS` — canonical model catalog (backend source of truth)                                                                                           |
| `utils/cronJobs.ts`               | Daily free-credit refill (to 20), monthly pro refill (+500, cap 2000)                                                                                     |
| `services/`                       | Redis service, health-check + periodic health-check, email notifications                                                                                  |
| `config/`                         | `mongo.ts`, `redis.ts`                                                                                                                                    |

## 3. Model Catalog

Defined in `MODEL_IDS` (both apps — **keep in sync**). Current Replicate models:

- Text→image: `flux-schnell` (FLUX_QUICK), `flux-dev` (FLUX_BASIC), `flux-pro` / `flux-1.1-pro` (premium, `isPro` gated), `xlabs-ai/flux-dev-realism`.
- Utilities: `clarity-upscaler` (upscale), `deoldify`/`ddcolor` (colorize), `gfpgan`/`bringing-old-photos-back-to-life` (restore).

Candidate expansion models + pricing: see [MODELS_COMPARISON.md](MODELS_COMPARISON.md). ⚠️ Several candidates break the current uniform input contract (they use `resolution`/`size`/`image_input` instead of `aspect_ratio`/`num_outputs`) — a per-model input mapper is required before adding them.

## 4. Data Model (MongoDB, embedded-document style)

- **User** ([models/user.ts](apps/api/src/models/user.ts)): `userId` (Clerk id), `userName`, `email`, `plan` (`free`|`pro`), `credits` (default 20), `monthlyCredits`, `isPro`, `subscriptionId/Status/End`, `referralCode` + `referrals`, and **embedded** `payments[]` and `history[]` (ImageObject) arrays plus `activities[]`.
- **ImageObject** ([models/image.ts](apps/api/src/models/image.ts)): `{ userId, prompt, featureType, modelName, imageType, isFavorite, images[] }` where each image carries Cloudinary public ids/URLs, dimensions, format, bytes, aspectRatio.
- **Payment** ([models/payment.ts](apps/api/src/models/payment.ts)): transactionId, amount, status, paymentMethod.

Note: history is embedded in the User document (not a separate collection queried independently) — a scaling constraint to be aware of.

## 5. Cross-Cutting Concerns

- **Auth**: Clerk end-to-end. Frontend session via vue-clerk; API validates with `ClerkExpressRequireAuth`; user lifecycle synced through svix-verified Clerk webhooks (`/webhooks/*`).
- **Credits**: generation decrements credits; free plan refilled to 20 daily, pro +500/month capped at 2000 (cron in `utils/cronJobs.ts`). Subscription webhook adds 1000 monthly / resets to 10 on cancel.
- **Payments**: Dodo checkout sessions, status polling, webhook-driven idempotent credit grants (`/webhooks/payments`).
- **Progress tracking**: Replicate generation progress cached in Redis, polled by the frontend at `/progress?jobId=...`.
- **Media**: outputs uploaded to Cloudinary; frontend builds URLs from `VITE_CLOUDINARY_BASE_URL`.

## 6. Environment Variables

**API**: `APP_PORT`, `APP_SERVER`, `CLERK_*`, `REPLICATE_API_TOKEN`, `REDIS_*`, `PAYMENT_PROVIDER=dodo`, `DODO_PAYMENTS_*`, `DODO_PRODUCT_ID_PACK_*`, `PAYMENT_RETURN_URL`, `EMAIL_*`, `WEBHOOK_SECRET` (+ Mongo URI, Cloudinary creds via config).

**Web** (`VITE_*`): `VITE_API_BASEPATH` (default `https://api.visual-ai.localhost` via portless), `CLERK_*`, `CLOUDINARY_*`, `VITE_DODO_CHECKOUT_MODE`, `TELEMETRYDECK_*`, `LOG_LEVEL`.

**Local URLs:** [portless](https://github.com/vercel-labs/portless) (`portless.json`) — `https://visual-ai.localhost` (web), `https://api.visual-ai.localhost` (API). `MONGO_URI` in `apps/api/.env` must reach a running MongoDB instance.

### Remote logs (Axiom)

- **What ships:** API pino logs go to dataset `visual-ai-api`. Web `warn`/`error` events go `POST /logs` -> API -> dataset `visual-ai-web`. The Axiom token lives only on the API; it is never in the browser.
- **Fields on every event:** `env`, `service`, `release` (git sha). API access and error lines also carry a numeric `statusCode`. API lines correlate by `reqId`, web events by `requestId`, and web events also carry `ingestReqId` (the `/logs` request that delivered them).
- **Real client IP:** Cloudflare fronts nginx, so `infra/nginx/cloudflare-real-ip.conf` (install in `/etc/nginx/conf.d/`) trusts `CF-Connecting-IP` from Cloudflare ranges only. Refresh the list from cloudflare.com/ips-v4 and /ips-v6 occasionally. The API keeps `trust proxy` = 1.
- **Shutdown:** `stop_grace_period: 20s` on the API services leaves time to drain the worker and flush Axiom. Shipping is off under `NODE_ENV=test`, and `/logs` returns 204 immediately when `AXIOM_TOKEN` or `AXIOM_DATASET_WEB` is unset.
- **API env** (droplet `infra/.env.prod` / `.env.staging`): `AXIOM_TOKEN` (create an ingest-only API token scoped to both datasets), `AXIOM_DATASET_API=visual-ai-api`, `AXIOM_DATASET_WEB=visual-ai-web`, `LOGS_IP_SALT`. Ingest goes to the org's edge, `AXIOM_EDGE_URL` (default `https://us-east-1.aws.edge.axiom.co`; EU orgs override). Do not set `RELEASE` there: `scripts/deploy.sh` bakes it into the image via `--build-arg`, and an `env_file` value would override it.
- **Web:** `VITE_REMOTE_LOGS=true` in `apps/web/.env.<env>`, then `scripts/env.sh <env> gh` to sync it to GitHub secrets. `VITE_RELEASE` is set from `github.sha` in `deploy.yml`.
- **Free plan:** Axiom Personal, 500 GB/month ingest, 30-day retention, datasets soft-limited.
- **Memory:** each Axiom transport adds one worker thread, roughly +15-30 MB RSS per container. Compare `docker stats` before and after on staging (limits: prod 300m, staging 250m).

Pino levels are numeric in the API dataset (50 = error, 40 = warn); web events use string levels.

```apl
// errors in prod web, last hour
['visual-ai-web'] | where _time > ago(1h) and env == "production" and level == "error" | sort by _time desc

// all logs for one request id across both datasets
['visual-ai-api'] | union ['visual-ai-web'] | where reqId == "<id>" or requestId == "<id>" or ingestReqId == "<id>" | sort by _time asc

// API 5xx in staging
['visual-ai-api'] | where env == "staging" and statusCode >= 500 | sort by _time desc
```

## 7. Commands

```bash
bun install           # root
bun run dev           # portless: web + API
bun run dev:web       # portless: web only
bun run dev:api       # portless: API only
bun run check         # typecheck (vp check)
bun run lint          # vp lint --fix
bun run test          # vitest via vp test run
bun run staging:off   # stop the staging API on the droplet to free ~110 MB (stays off across reboots)
bun run staging:on    # start it again and wait until healthy (a staging deploy also turns it on)
bun run staging:status
```

## 8. Known Constraints / Tech Debt

- Duplicate `MODEL_IDS` constants in web and api — must be updated together.
- `history` embedded in User document limits pagination/scale.
- API uses TypeScript 4.7 with very old `axios@0.17` and `@types/node@17`; web is on TS 5.4 — version skew between apps.
- Uniform Replicate input contract will not survive new-model onboarding (see MODELS_COMPARISON.md §4).
- `routes/index.ts` applies Clerk middleware as the _second_ argument to `router.use(route, middleware)` — middleware runs after the router, so it is effectively not protecting those routes as intended.
