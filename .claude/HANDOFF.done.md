# HANDOFF — 9 staging fixes (visual-ai), items 4/5 + polish + verification left

Saved: 2026-12-03T17:32:57Z · Repo: /Users/deepakdewani1/Documents/Programs/vue/text-to-image/visual-ai · Model: claude-opus-5-5 · Effort: unknown
Mode: freeform (branch fix/misc-issues, nothing committed — user commits)

## Context discipline (mandatory for the resuming session)

Main session orchestrates only. Delegate exploration, implementation, review and
verification to subagents, one task per subagent. Keep raw output out of main context.

## Where we are

Spec: .../959f1ec7-117b-4243-8c58-538b972084e9/scratchpad/staging-fixes-build-prompt.md (full path below);
shared subagent rules: same dir /agent-rules.md; screenshots: same dir /shots/<item>/.
SCRATCH=/private/tmp/claude-502/-Users-deepakdewani1-Documents-Programs-vue-text-to-image-visual-ai/959f1ec7-117b-4243-8c58-538b972084e9/scratchpad
(If /private/tmp was wiped, the prompt is gone — ask user to re-supply.)
DONE (agent-reported, not yet independently verified): #1 return path, #2 boot splash (cause: prerendered
landing served as SPA fallback by nginx), #3 shared transform pipeline, #6 dialog + chain-start, #7 model menu,
#8 code fix (subscription payments in history), #9 deploy.yml + rulesets APPLIED (protect-main, protect-staging).

## Next step (exact)

1. Re-spawn #4+#5 agent (was killed mid-work, at "adopt SafeImage in CommunityCard"). Already written:
   packages/shared/src/utils/ (URL helper), explore-service.ts/test, generation-service.ts/test,
   primitives/ImagePlaceholder.vue, SafeImage.vue, composables/useImageStatus.ts, ViewerFilmstrip.vue,
   CommunityCard.vue (partial). Root cause: explore-service.ts buildImageUrl rebuilt URL from publicId+env
   cloud; staging row lives on prod cloud ddzuitkzt → 404; use stored aiImageUrl. Notes in $SCRATCH/item4/.
   Remaining: adopt SafeImage in Explore/Assets/feed, #5 edge-case fixtures + screenshots, tests.
2. Re-spawn polish agent (impeccable critique/clarify/polish of ConfirmChainActionDialog + tool result cards,
   light/dark, 1440/375). It was killed mid-work; DELETE stray apps/web/e2e/zz-polish-shots.spec.ts after.
3. Independent phase-verifier per item, full test/typecheck/lint (web, api, shared). Known: 3 e2e chain tests
   in create-image.spec.ts timed out at one point — re-check.
4. Final "Implementation Summary" (CLAUDE.md format).

## In flight when stopped

#4+#5 agent and polish agent — both killed; partial edits in tree (listed above).

## Uncommitted changes

91 files (all 9 items). New prerender.test.mjs needs `git add -f` (scripts/ gitignored).

## Open questions / manual actions for the user

- Dodo test dashboard: staging webhook endpoint filter only has payment.succeeded/failed → add subscription.active,
  renewed, on_hold, cancelled, expired, failed (or remove filter); check live mode before launch.
- Replaying sub_0NtHxsISh4y2zQvuSwEPL subscription.active + pay_0NtHxsIF5uqbCmmLe7YXv needs user approval.
- /tmp/dodo-check.mjs left inside staging API container (read-only, no secrets); gone on recreate.
- Orphan image on prod Cloudinary (ddzuitkzt) for staging row "A colossal origami whale…" — migrate or delete.
