# Runbook: get staging working, then automate deploys (2026-12-02)

Media studio stays hidden behind its feature flag. Everything below is about the rest of the app.
Run the commands from the repo root on your laptop unless a step says **Dashboard**.

## Why you can't open visual-ai.app or staging.visual-ai.app right now

All four hosts (`visual-ai.app`, `api.`, `staging.`, `api-staging.`) return **302 → the maintenance
worker** (`old-paper-816f…workers.dev`), so the maintenance switch from F1 applies to **every host**.
Side effect: Clerk and Dodo webhooks to staging get a 302 too. (The Cloudflare MCP login didn't
complete, so the exact rule wasn't read. Check both places below.)

Two likely reasons your bypass doesn't work:

1. **A redirect can't be bypassed by a WAF skip or IP Access "Allow" rule**, because redirects run
   in an earlier phase. The IP exclusion has to be inside the redirect rule itself.
2. **IPv6.** Open https://www.cloudflare.com/cdn-cgi/trace in the same browser. If `ip=` shows an
   IPv6 address, a rule matching only `103.163.67.159` never fires. Add that address (or its /64).

> **✅ DONE 2026-12-02 via Cloudflare API.** Actual cause: the redirect rule `maintenance` was
> `not (ip.src eq 103.163.67.152)` on every host, and your ISP had rotated you to `.159`. It is now
> `(http.host in {"visual-ai.app" "www.visual-ai.app" "api.visual-ai.app"} and not ip.src in {103.163.67.0/24})`.
> If you're redirected again, open https://www.cloudflare.com/cdn-cgi/trace and widen or update the range.
> To reopen prod to everyone, disable the rule (Rules → Redirect Rules → maintenance).

### Step 1 (reference): Fix the rule (Dashboard: Cloudflare → visual-ai.app)

Find the maintenance switch in **Rules → Redirect Rules** (or **Rules → Page Rules**). If it's not
there, check **Workers Routes** for a route like `*visual-ai.app/*`. Edit the expression to:

```
(http.host in {"visual-ai.app" "www.visual-ai.app" "api.visual-ai.app"} and not ip.src in {103.163.67.159 <your-ipv6-from-trace>})
```

(For a Worker route: replace the `*visual-ai.app/*` route with routes for `visual-ai.app/*`,
`www.visual-ai.app/*` and `api.visual-ai.app/*` only.)

- Staging is never in maintenance. Prod is in maintenance for everyone except you.
- Your IP is a home/ISP address and can change. If you're redirected again, check your public IP and
  update the rule (or use a Cloudflare IP List and reference `$your_list`).
- If you'd rather reopen prod now (it still runs the old backend), just **disable** the rule and
  turn it back on for the F2–F6 cutover.

Verify: `curl -sI https://staging.visual-ai.app | head -1` should **not** be a 302 to `workers.dev`.

## Step 2a: Staging webhook secrets (Dashboard)

Webhook signing secrets are **per endpoint**. `infra/.env.staging` currently carries your
**local** Dodo webhook key, which won't verify staging deliveries, so credits would never land.

- **Dodo (test mode) → Webhooks → Add endpoint** `https://api-staging.visual-ai.app/webhooks/payments`,
  events `payment.succeeded` and `payment.failed`. Paste its secret into `DODO_PAYMENTS_WEBHOOK_KEY` in
  `infra/.env.staging`.
- **Clerk (dev instance → Webhooks):** confirm an endpoint for `api-staging.visual-ai.app` exists and
  that its secret is the `CLERK_WEBHOOK_SECRET` in `infra/.env.staging` (unchanged from the droplet).

## Step 2: Fix the staging env on the droplet (one command)

`infra/.env.staging` is now the single source of truth for the staging API. It was pulled from the
droplet and fixed: Dodo **test** keys, `ADMIN_USER_IDS`, `XAI_API_KEY` and dev Cloudinary
`o7be9uws` (same account as the web build), with the Razorpay/GHCR leftovers removed. It passes the
API's real boot schema.

```bash
scripts/env.sh staging diff     # key names only: what push adds/drops/changes. Read it.
scripts/env.sh staging push     # validate → back up remote file → upload → recreate api-staging → wait healthy → sync VITE_* to GitHub
```

> The running staging image is from Oct 2. If its health wait fails after the env swap, that's the
> old code; go straight to Step 3, which ships the current code. Rollback: the previous file is at
> `/opt/visual-ai/backups/.env.staging.<stamp>`.

`push` ends by syncing `apps/web/.env.staging` to the GitHub Environment. If Step 4 isn't done yet,
that last part fails harmlessly; re-run `scripts/env.sh staging gh` after Step 4.

## Step 3: Deploy current code to staging (first time, from your laptop)

```bash
# deploy.sh overwrites the droplet's docker-compose.yml with the repo copy. Check for hand edits first:
ssh -i ~/.ssh/git_actions_visual root@159.89.45.226 cat /opt/visual-ai/docker-compose.yml | diff - infra/docker-compose.yml

echo <GITHUB_PAT_with_write:packages> | docker login ghcr.io -u deepakkumardewani --password-stdin   # once
scripts/deploy.sh all staging
```

The web build loads `apps/web/.env.staging`. It refuses to run if `.env.local` has a `VITE_*` key
that the staging file leaves empty, because Vite would otherwise bake in the local dev value.

What it does: re-validates the **droplet** env (refuses to deploy into a crash-loop), builds an
amd64 image tagged `:staging` and `:<sha>`, ships `infra/docker-compose.yml`, pulls and recreates
`api-staging` only (`--no-deps`, so Redis is untouched), waits for Docker `healthy` (prints logs
on failure), then builds the web app in `staging` mode and rsyncs `dist/` to `/var/www/staging`.

Verify (no generations: they bill Replicate):

- `curl -s https://api-staging.visual-ai.app/healthcheck` returns OK
- https://staging.visual-ai.app loads, sign-in works (Clerk **test** instance)
- Credits page opens the Dodo **test** checkout; `/admin/flags` opens for your user
- Media studio is not visible (flag off)

## Step 4: One-time GitHub setup for auto-deploy

```bash
gh api -X PUT repos/deepakkumardewani/visual-ai/environments/staging
gh api -X PUT repos/deepakkumardewani/visual-ai/environments/production
gh secret set SSH_PRIVATE_KEY < ~/.ssh/git_actions_visual    # this key already has root on the droplet
gh secret list                                                # DROPLET_IP + DROPLET_USER(root) already exist
scripts/env.sh staging gh                                     # VITE_* build values → Environment "staging"
```

**Dashboard (GitHub → Packages → visual-ai-api → Package settings → Manage Actions access):** add
the `visual-ai` repo with **Write**. The package was created by a manual push, so `GITHUB_TOKEN`
gets a 403 without this.

## Step 5: Turn on auto-deploy

```bash
git push -u origin staging     # the branch only exists locally today
```

`.github/workflows/deploy.yml` runs CI first. Then it deploys only what changed: `apps/api/**` →
API, `apps/web/**` → web, `packages/**` or `bun.lock` → both. The API always deploys before the web.
From then on, **a merge or push to `staging` = a staging deploy.** Watch it with `gh run watch`.
If the very first push deploys nothing (path filter on a new branch), that's fine: Step 3 already
deployed. Or run Actions → Deploy → `staging` once to prove the pipeline.

Note: switching staging to the dev Cloudinary account means staging images uploaded earlier (in
`ddzuitkzt`) won't load. That's staging-only test data.

**Prod** is manual only: Actions → Deploy → Run workflow → `prod`. Once the prod cutover (F2–F6) is
done, add `main` to `on.push.branches` in `deploy.yml` and the `main` branch deploys prod. `master`
is stale; retire it.

## Before prod (not needed for staging)

`infra/.env.prod` now passes the structure check but **fails validation on purpose** until you fill:
the 11 live Dodo values (H4 live cutover) and your **prod** Clerk user id in `ADMIN_USER_IDS`. The
droplet's `/opt/visual-ai/.env.prod` is **0 bytes**, so B5 was never finished for prod. Then:

```bash
scripts/env.sh prod check
scripts/env.sh prod push --yes-prod
```

Also compare prod `MONGO_URI` (it has no database name) and `CLOUDINARY_BASE_PATH`
(`private/development/uploads`) by key against the old running `backend` container **before**
cutover, so prod doesn't silently switch databases or folders.

## Daily workflow after this

| You want to…               | Do                                                                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Ship to staging            | merge/push to `staging`                                                                                                                 |
| Ship to prod               | Actions → Deploy → `prod` (later: merge to `main`)                                                                                      |
| Change a server secret     | edit `infra/.env.<env>` → `scripts/env.sh <env> push`                                                                                   |
| Change a web build value   | edit `apps/web/.env.<env>` → `scripts/env.sh <env> gh`                                                                                  |
| See local vs droplet drift | `scripts/env.sh <env> diff`                                                                                                             |
| Deploy by hand (CI down)   | `scripts/deploy.sh <web\|api\|all> <env>`                                                                                               |
| Roll back the API          | on droplet: `GHCR_STAGING_TAG=<sha>` (or `GHCR_TAG` for prod) in `/opt/visual-ai/.env`, then `docker compose up -d --no-deps api-<env>` |
