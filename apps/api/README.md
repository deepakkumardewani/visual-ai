# visual-ai-backend

## Feature flags

Self-hosted flags gate whole product surfaces. State lives in the `flags` Mongo collection (one DB per environment). It is cached in Redis for 30 seconds and busted on every toggle. A version counter (`feature-flags:version`) is bumped on each bust, and a cache fill only lands if the counter is unchanged since before its DB read, so a read that races a toggle can't re-cache the old state. All flags default to OFF and there is no admin bypass. Only users in `E2E_USER_IDS` see every flag ON, so keep `E2E_USER_IDS` empty in production (and in staging unless e2e runs there).

The sketch tool has no endpoint of its own: it reuses `POST /generate/image` and sends `"source": "sketch"`. A request carrying that marker returns 404 while the `sketch` flag is OFF. An unknown `source` returns 400. The marker is stripped before the job is queued. This is a limited gate. A client that leaves the marker out just gets an ordinary image generation, which any signed-in user can already do and which is billed the same way. So the flag dark-launches the sketch surface; it does not block image generation. The sketch's reference upload (`POST /generate/reference-images`) is also not gated, because the multipart form is stored by multer before its fields can be read.

To add a flag:

1. Append one entry (`key`, `label`, `description`, `default: false`) to `FEATURE_FLAGS` in `packages/shared/src/models/flags.ts` and rebuild shared (`cd packages/shared && npx tsc`). The next API boot seeds it as OFF; existing values are never overwritten.
2. Wrap the API: add `requireFlag("<key>")` after `requireAuth` on every route that reaches the feature (a disabled flag returns 404). If it enqueues jobs, map the job kind in `src/lib/media-flags.ts`.
3. Wrap the web surface (route `meta.flag` / `useFlag("<key>")`).

Endpoints: public `GET /flags` returns `{ flags: { [key]: boolean } }`. Admins (`ADMIN_USER_IDS`) use `GET /admin/flags` and `PATCH /admin/flags/:key` with `{ "enabled": boolean }`. A flag that exists in the DB but not in the registry is listed as `stale` and cannot be toggled.
