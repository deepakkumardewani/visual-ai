# Feature flags: dark-launched surfaces and the admin dashboard

Spec: `apps/web/e2e/qa/feature-flags.spec.ts`. GET /flags and the admin endpoints are stubbed at the browser boundary for the off and rollback cases; the e2e user is forced all-ON by the API, so real-API cases only check that override. No paid endpoint is called (paidCallGuard stays on). API-level 404s from `requireFlag` cannot be driven from e2e (the only signed-in user is forced ON) and are covered by `apps/api/src/middlewares/require-flag.test.ts` and `routes/flags.test.ts`.

## @critical with all eight off the menus mark every entry Soon and the Video tab is gone

# evidence: apps/web/src/components/Header/NavTabs.vue, apps/web/src/components/Header/NavMenuGroup.vue, apps/web/src/utils/dashboardRoutes.ts

- Given GET /flags returns every flag false
- When the studio loads
- Then Create, Explore and Library show and the Video tab is absent
- And the Audio and Tools menus keep all their entries, each marked Soon and aria-disabled
- And choosing Song lands on /coming-soon/song

## @high only the enabled surfaces are live in their nav menus

- Given only music and sketch are on
- Then Music and Sketch to image are plain entries and every other Audio and Tools entry is marked Soon

## @critical direct URL of a disabled surface shows its coming-soon page

# evidence: apps/web/src/router/flagGuard.ts, apps/web/src/components/ComingSoon/ComingSoonPanel.vue

- Given the surface's flag is off (one case each for video, song, music, speech, image-watermark, video-watermark, autocaption, sketch)
- When its URL is opened directly
- Then the app lands on /coming-soon/<flag> with that surface's heading, poster and back link
- And neither the surface nor the image composer renders

## @critical a surface stays reachable once its own flag is on

- Given only video is on
- Then /video loads the studio and its tab shows, while /audio/song still shows coming soon

## @high a failed flags fetch fails closed

- Given GET /flags answers 500
- When /tools/sketch is opened
- Then the app lands on /coming-soon/sketch and every Tools entry is marked Soon

## @high browsing with every flag off sends no gated API calls

- Given every flag is off
- When Create, Library and Explore are visited
- Then no request reaches /generate/audio, /generate/tools, /generate/video or /prompt/lyrics

## @critical the e2e user sees every flag on

# evidence: apps/api/src/services/flag-service.ts

- Given the real API and the e2e user
- Then GET /flags lists all eight keys true with Cache-Control no-store, and every surface shows in the nav

## @high flags are public, admin endpoints reject anonymous callers

- Given a request with no session
- Then GET /flags returns 200 with a boolean per key, and GET and PATCH /admin/flags return 401

## @critical admin toggles a flag on and off

# evidence: apps/web/src/pages/AdminFlags.vue, apps/web/src/composables/useAdminFlags.ts

- Given the admin list with every flag off
- When Song studio is switched on
- Then the switch reads on, the summary reads "1 of 8 on", the reload hint shows, one PATCH carries enabled true, and the row reads "Changed"
- When it is switched off again
- Then it reads off and a reload keeps it off

## @critical a failed toggle rolls back the optimistic switch

- Given the PATCH is held and then answers 500
- When Speech studio is switched on
- Then the switch flips on and shows busy before the server answers
- And after the failure it flips back off, the row shows its error, and no reload hint appears

## @high the real admin list shows every registry flag

- Given the e2e user is an admin (read-only, nothing toggled)
- Then every registry flag has a row with a switch

## @critical a non-admin is blocked from /admin/flags

# evidence: apps/web/src/router/adminGuard.ts

- Given the access check answers isAdmin false
- When /admin/flags is opened
- Then the app leaves /admin, no rows render, and no PATCH is sent
