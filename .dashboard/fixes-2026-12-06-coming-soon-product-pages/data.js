window.DASHBOARD = {
 "kind": "fixes",
 "schema": 1,
 "generatedAt": "2026-12-06T10:16:08.219Z",
 "maxAttempts": 5,
 "list": {
  "slug": "fixes-2026-12-06-coming-soon-product-pages",
  "title": "Coming-soon surfaces, tool empty states, picker scroll, landing FAQ and nav, product pages",
  "state": "open",
  "runState": "idle",
  "rounds": [
   {
    "n": 1,
    "at": "2026-12-06T00:00:00.000Z",
    "range": "F1–F6",
    "note": "after placing media studio behind feature flags, UI testing"
   }
  ]
 },
 "tasksFile": "agent_docs/fixes/2026-12-06-coming-soon-product-pages/ISSUES.md",
 "projectRoot": "/Users/deepakdewani1/Documents/Programs/vue/text-to-image/visual-ai",
 "totals": {
  "issues": 6,
  "items": 20,
  "byStatus": {
   "dropped": 0,
   "committed": 3,
   "needs-you": 0,
   "building": 0,
   "reviewing": 0,
   "design-qa": 0,
   "verifying": 0,
   "failed": 0,
   "passed": 0,
   "queued": 3,
   "todo": 0
  }
 },
 "costUsd": 23.5143,
 "elapsedMs": 20963012,
 "costByRole": {
  "ui-builder": 3.562,
  "design-qa": 5.9433,
  "builder": 1.6938,
  "reviewer-ux": 0.7526,
  "reviewer-code": 1.1616,
  "verifier": 7.0532,
  "unit": 0.3922,
  "issue-writer": 0.5956,
  "scout": 2.36
 },
 "current": null,
 "nextCommand": "/build-fixes agent_docs/fixes/2026-12-06-coming-soon-product-pages/ISSUES.md",
 "batches": [
  {
   "id": "B1",
   "issues": [
    "F1"
   ],
   "status": "committed",
   "stage": null,
   "commit": {
    "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
    "short": "063c976",
    "branch": "fix/misc-issues",
    "pushed": "yes",
    "subject": "fix(coming-soon): show coming soon for flagged studio surfaces (F1)",
    "at": "2026-12-06T10:00:34.481Z",
    "issues": [
     "F1"
    ],
    "batch": "B1"
   },
   "costUsd": 13.136799999999997,
   "elapsedMs": 35415587,
   "startedAt": "2026-12-06T04:19:55.856Z",
   "endedAt": "2026-12-06T10:00:34.481Z"
  },
  {
   "id": "B2",
   "issues": [
    "F2",
    "F5"
   ],
   "status": "committed",
   "stage": null,
   "commit": {
    "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
    "short": "063c976",
    "branch": "fix/misc-issues",
    "pushed": "yes",
    "subject": "fix(web): tool empty-state examples and product-page nav (F2, F5)",
    "at": "2026-12-06T10:16:00.752Z",
    "issues": [
     "F2",
     "F5"
    ],
    "batch": "B2"
   },
   "costUsd": 7.5716,
   "elapsedMs": 752534,
   "startedAt": "2026-12-06T05:57:40.135Z",
   "endedAt": "2026-12-06T10:16:00.752Z"
  },
  {
   "id": "B3",
   "issues": [
    "F6"
   ],
   "status": "queued",
   "stage": null,
   "commit": null,
   "costUsd": null,
   "elapsedMs": null,
   "startedAt": null,
   "endedAt": null
  },
  {
   "id": "B4",
   "issues": [
    "F3",
    "F4"
   ],
   "status": "queued",
   "stage": null,
   "commit": null,
   "costUsd": null,
   "elapsedMs": null,
   "startedAt": null,
   "endedAt": null
  }
 ],
 "issues": [
  {
   "id": "F1",
   "n": 1,
   "title": "Show \"coming soon\" for flagged media studio surfaces",
   "said": "now since ive placed the media studio under the feature flags, see how and where to show the user whats coming soon, should we show in the whats new in v2 modal, and anywgere else, also think on what to show in the coming soon, gif, video, image, etc, think about the design of that.",
   "tier": "design",
   "area": "coming-soon",
   "round": 1,
   "batch": "B1",
   "status": "committed",
   "needsYou": false,
   "decisions": [
    {
     "by": "user",
     "text": "Show coming-soon in BOTH the What's new in V2 modal (coming-soon section/slides) AND as locked \"Soon\" items in the header Audio/Tools nav menus that open a designed coming-soon page; static poster art (no GIF/video); flag-driven."
    },
    {
     "by": "planner",
     "text": "Third surface: mount the existing unused `StudioPlaceholder` (restyled) as the destination of the Soon entries and of deep links to flagged-off routes, instead of the silent bounce to /create. Keep the \"no admin bypass\" rule and the API 404 behaviour."
    },
    {
     "by": "planner",
     "text": "No intro version bump (`CURRENT_INTRO_VERSION` stays), so existing users are not re-shown the modal."
    },
    {
     "by": "planner",
     "text": "Content is one static designed poster per upcoming tool plus one line of value copy, with a reduced-motion safe subtle entrance only; no video or GIF because there is no real product footage yet."
    },
    {
     "by": "planner",
     "text": "Entries are driven by the flag registry (flag off = Soon, flag on = real surface), so flipping a flag needs no copy change."
    }
   ],
   "dropped": null,
   "screenshots": [],
   "tryInUi": [
    "Open user menu, then What's new",
    "step to the last slides and see the Coming soon tools",
    "open the header Tools and Audio menus and see Soon badges that open the coming-soon page",
    "flip a flag on in /admin/flags and the item becomes a normal link"
   ],
   "items": [
    {
     "id": "F1.1",
     "title": "Coming-soon data source tied to the flag registry",
     "kind": "implementation",
     "status": "done",
     "attempts": 2,
     "model": null,
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "logic"
     ],
     "files": [
      "apps/web/src/utils/comingSoon.ts",
      "apps/web/src/utils/dashboardRoutes.ts"
     ],
     "acceptance": [
      {
       "text": "Flag off lists the surface as coming soon; flag on does not list it",
       "done": true
      },
      {
       "text": "A flag without a tagline entry is skipped, never rendered blank",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/utils/comingSoon.test.ts"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-a3-F1.1.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-a4.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-a3.md"
     },
     "evidence": "Both ACs hold. comingSoonEntries() keeps registry order, lists only the off flags and skips any flag without a tagline (comingSoon.ts:27-39). The watermark taglines now read \"Stamp your logo or text on any photo.\" and \"Add your logo to a video clip.\". In the browser, the modal slide 15 and /coming-soon/image-watermark both show the new copy. No old \"removal\" copy is left in the source; only gitign",
     "lastFailure": null,
     "proof": [],
     "costUsd": 0.7837,
     "elapsedMs": 4401765
    },
    {
     "id": "F1.2",
     "title": "Unit: coming-soon helper tests",
     "kind": "unit",
     "status": "done",
     "attempts": 2,
     "model": null,
     "agent": "unit-test-engineer",
     "risk": "low",
     "surfaces": [],
     "files": [
      "apps/web/src/utils/comingSoon.test.ts",
      "apps/web/src/utils/dashboardRoutes.comingSoon.test.ts"
     ],
     "acceptance": [
      {
       "text": "Coverage target met for `comingSoon.ts`",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/utils/comingSoon.test.ts --coverage"
     ],
     "reviewers": [],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-a5.md"
     },
     "evidence": "`vitest run src/utils/comingSoon.test.ts --coverage` (scoped include) gave comingSoon.ts 100% lines 7/7, branches 4/4, functions 4/4, statements 9/9. comingSoon.test.ts plus dashboardRoutes.comingSoon.test.ts: 16/16 tests. dashboardRoutes.ts with both its test files (32/32): 100% lines/stmts/funcs, 97.05% branches (only line 208 uncovered). No skip, only, todo, fails or v8-ignore markers. `vp chec",
     "lastFailure": null,
     "proof": [],
     "costUsd": 0.7876,
     "elapsedMs": 4793011
    },
    {
     "id": "F1.3",
     "title": "Coming-soon slides in the What's new modal",
     "kind": "implementation",
     "status": "done",
     "attempts": 5,
     "model": null,
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/components/Intro/slides.ts",
      "apps/web/src/components/Intro/WhatsNewModal.vue",
      "apps/web/src/components/Intro/FeatureList.vue",
      "apps/web/src/components/Intro/IntroSlide.vue",
      "apps/web/src/components/Intro/ComingSoonSlide.vue"
     ],
     "acceptance": [
      {
       "text": "With all flags off the modal shows the 10 live slides then the coming-soon slides, labelled \"Soon\" in the list",
       "done": true
      },
      {
       "text": "Turning a flag on removes its slide; with all on, the section is absent",
       "done": true
      },
      {
       "text": "Arrow keys, swipe, focus trap and \"Slide N of M\" announcements still correct",
       "done": true
      },
      {
       "text": "375px and 1440px, light and dark, no layout shift",
       "done": true
      },
      {
       "text": "At 1440x900 every slide's feature-list content fits its scroller with no clipped rows, live rows are 24px tall, and the slide-18 title is on one line",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/Intro",
      "`agent-browser:` at 1440x900 on slides 10 and 18, measure the feature-list scroller: scrollHeight <= clientHeight, live row height 24px, slide-18 title on one line",
      "`agent-browser:` open What's new from the user menu at 1440 and 375, step to the last slides, screenshot light and dark"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-a9.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-a9.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-a9.md"
     },
     "evidence": "the a8 blocker is fixed. `tw-flex-nowrap tw-whitespace-nowrap` is now applied only when `activeSlide.soon` (WhatsNewModal.vue:205-208); live titles use `tw-flex-wrap` again. Results at 1440x900 in light and dark: the list scroller measures 383/383 on all 18 slides, 0 rows sit outside it, and every row is 24px. The slide-18 title text is one 28px line box (top 581) with the Soon chip on the same ro",
     "lastFailure": null,
     "proof": [
      {
       "href": "shots/F1/F1.3-1.png",
       "caption": "What's new in V2 modal, 1440 wide, light theme, slide 1: the slide list ends with a COMING SOON eyebrow and a Song studio row with a SOON pill.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-2.png",
       "caption": "What's new in V2 modal, 1440 wide, light theme, slide 11 of 18: Song studio Soon slide with SOON chip, static poster and value line.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-3.png",
       "caption": "What's new in V2 modal, 1440 wide, dark theme, slide 1: the slide list ends with a COMING SOON eyebrow and a Song studio row.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-4.png",
       "caption": "What's new in V2 modal, 1440 wide, dark theme, slide 11 of 18: Song studio Soon slide.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-5.png",
       "caption": "What's new in V2 modal, 375 wide, dark theme, slide 11 of 18: Song studio Soon slide stacked above the title with a SOON chip and pill (mobile uses progress dots, not the list).",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-6.png",
       "caption": "What's new in V2 modal, 375 wide, light theme, slide 11 of 18: Song studio Soon slide.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-7.png",
       "caption": "What's new in V2 modal, 1440x900, light theme, slide 1: the Coming soon 2-column grid shows 6 of 8 entries; Autocaption and Sketch rows are clipped by the list's scroll window (about 13px short), Image watermark label truncates. Honest capture of the current build.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-8.png",
       "caption": "What's new in V2 modal, 1440x900, dark theme, slide 1: the Coming soon 2-column grid shows 6 of 8 entries; last row clipped by the scroll window. Honest capture of the current build.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-9.png",
       "caption": "What's new in V2 modal, 1440 wide, light theme, slide 11 of 18 (Song studio): SOON chip over the poster, title with SOON pill, and the full 8-entry Coming soon grid scrolled into view.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-10.png",
       "caption": "What's new in V2 modal, 1440 wide, dark theme, slide 11 of 18 (Song studio): SOON chip, title with SOON pill, full 8-entry Coming soon grid.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-11.png",
       "caption": "What's new in V2 modal, 375 wide, light theme, slide 11 of 18 (Song studio): SOON chip over poster and title with SOON pill; a tall empty band sits between the progress dots and the title.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-12.png",
       "caption": "What's new in V2 modal, 375 wide, dark theme, slide 11 of 18 (Song studio): SOON chip and title pill; empty band between the progress dots and the title.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-13.png",
       "caption": "What's new slide 1 at 1440x900, light: all 8 Coming soon entries visible, no clipping, no truncated label, no scroll (scrollHeight 407 = clientHeight 407)",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-14.png",
       "caption": "Soon slide (Speech studio) at 375 wide, light: title sits directly under the progress dots, spare space moved above the footer",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-15.png",
       "caption": "What's new slide 1 at 1440x900, dark: all 8 Coming soon entries visible, no clipping, no truncated label, no scroll (scrollHeight 407 = clientHeight 407)",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-16.png",
       "caption": "Soon slide (Speech studio) at 375 wide, dark: title sits directly under the progress dots, spare space moved above the footer",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-17.png",
       "caption": "What's new slide 1, 1440x900, light: Coming soon label and all 8 entries at ink contrast (15.4:1), list 407/407, no truncation",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-18.png",
       "caption": "Soon slide (Image watermark tool), 1440x900, light: SOON chip 10.5:1 or better, title pill 15.4:1, active row label not clipped",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-19.png",
       "caption": "What's new slide 1, 1440x900, light: Coming soon label at ink 15.4:1, 8 Soon rows, list 407/407, no truncation",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-20.png",
       "caption": "What's new slide 1, 1440x900, dark: Coming soon label at ink-muted rgb(186,170,154) 8.6:1, list 407/407",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-21.png",
       "caption": "Soon slide (Song studio), 1440x900, light: chip 16.3:1 on canvas/80, title pill 15.4:1",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-22.png",
       "caption": "Soon slide (Song studio), 1440x900, dark: chip and pill ink-muted 8.2:1, chip background transparent",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-23.png",
       "caption": "Slide 10 at 1440x900, light: 24px live rows, Coming soon list below, nothing clipped.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-24.png",
       "caption": "Slide 18 at 1440x900, dark: Sketch to image tool title on one line with Soon chip, list fully visible.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-25.png",
       "caption": "Slide 6 at 1440x900, dark: long live title wraps again, list fits (383/383), nothing clipped.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-26.png",
       "caption": "Slide 18 at 1440x900, dark: Soon title and chip on one line, list fits (383/383).",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.3-27.png",
       "caption": "Slide 6 at 375px, dark: title wraps, Close and Next stay on screen (right edge 359px).",
       "kind": "proof"
      }
     ],
     "costUsd": 6.9825,
     "elapsedMs": 20142776
    },
    {
     "id": "F1.4",
     "title": "Soon entries in header nav menus",
     "kind": "implementation",
     "status": "done",
     "attempts": 1,
     "model": null,
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui",
      "logic"
     ],
     "files": [
      "apps/web/src/components/Header/NavTabs.vue",
      "apps/web/src/components/Header/NavMenuGroup.vue",
      "apps/web/src/components/Header/NavMobileAccordion.vue",
      "apps/web/src/utils/dashboardRoutes.ts"
     ],
     "acceptance": [
      {
       "text": "Off-flag items render with a Soon badge, are reachable by keyboard, and have an accessible name that says \"coming soon\"",
       "done": true
      },
      {
       "text": "Flag on gives a normal item; the mobile accordion matches desktop",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/Header",
      "`agent-browser:` open the Tools and Audio menus at 1440 and 375, screenshot"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-a1.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-a1.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-a1.md"
     },
     "evidence": "`vitest src/components/Header` passes 144/144 across 12 files. In the browser at 1440 (Tools) and 375 (Audio and Tools accordions), every off item has aria-disabled=true, tabIndex 0, an aria-label ending \", coming soon\" and a SOON badge. Enter on a focused \"Sketch to image, coming soon\" (1440) goes to /coming-soon/sketch, and \"Autocaption\" (375) goes to /coming-soon/autocaption. Flag-on gives a no",
     "lastFailure": null,
     "proof": [
      {
       "href": "shots/F1/F1.4-1.png",
       "caption": "Header Audio menu, 1440 wide, light theme: Song, Music and Speech each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-2.png",
       "caption": "Header Tools menu, 1440 wide, light theme: Image watermark, Video watermark, Autocaption and Sketch to image each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-3.png",
       "caption": "Header Audio menu, 1440 wide, dark theme: Song, Music and Speech each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-4.png",
       "caption": "Header Tools menu, 1440 wide, dark theme: four tools each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-5.png",
       "caption": "Mobile header Audio accordion, 375 wide, dark theme: Song, Music and Speech each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-6.png",
       "caption": "Mobile header Tools accordion, 375 wide, dark theme: four tools each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-7.png",
       "caption": "Mobile header Audio accordion, 375 wide, light theme: Song, Music and Speech each carry a SOON badge.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.4-8.png",
       "caption": "Mobile header Tools accordion, 375 wide, light theme: four tools each carry a SOON badge.",
       "kind": "proof"
      }
     ],
     "costUsd": 2.2915,
     "elapsedMs": 1743972
    },
    {
     "id": "F1.5",
     "title": "Coming-soon destination page instead of silent redirect",
     "kind": "implementation",
     "status": "done",
     "attempts": 2,
     "model": null,
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui",
      "logic"
     ],
     "files": [
      "apps/web/src/router/flagGuard.ts",
      "apps/web/src/router/index.ts",
      "apps/web/src/components/Studio/StudioPlaceholder.vue",
      "apps/web/src/pages/ComingSoon.vue"
     ],
     "acceptance": [
      {
       "text": "/video, /audio/* and /tools/* with the flag off render the coming-soon page, not the live surface and not a blank",
       "done": true
      },
      {
       "text": "Flag on shows the real surface; an unknown path still 404s",
       "done": true
      },
      {
       "text": "Page has an h1 and a focus-visible CTA, in light and dark at 375 and 1440",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/router",
      "`agent-browser:` visit /video with the flag off, screenshot at 1440 and 375"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-a3.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-a4.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-a3.md"
     },
     "evidence": "/video, /audio/song and /tools/image-watermark with flags faked off redirect to /coming-soon/<flag> and render the page: h1 \"<Tool> is coming soon\", the value line, and \"Back to Image\" (href /create). /definitely-not-a-route still renders the 404. The CTA shows a solid 2px rgb(201,138,90) focus-visible outline, and the 375 dark screenshot confirms it. The CTA has active:tw-scale-[0.97] and the til",
     "lastFailure": null,
     "proof": [
      {
       "href": "shots/F1/F1.5-1.png",
       "caption": "Coming-soon page reached by clicking the Autocaption Soon entry in the Tools menu, 1440 wide, light theme: eyebrow, headline, value line, poster and the other upcoming tools.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-2.png",
       "caption": "Deep link /audio/music with the flag off lands on the Music coming-soon page instead of bouncing to /create, 1440 wide, light theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-3.png",
       "caption": "Coming-soon page reached from the Sketch to image Soon entry, 1440 wide, dark theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-4.png",
       "caption": "Deep link /audio/music with the flag off lands on the Music coming-soon page, 1440 wide, dark theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-5.png",
       "caption": "Coming-soon page reached from the Speech Soon entry, 375 wide full page, dark theme: single-column hero, poster, then the poster grid.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-6.png",
       "caption": "Deep link /tools/video-watermark with the flag off lands on the Video watermark coming-soon page, 375 wide full page, dark theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-7.png",
       "caption": "Coming-soon page reached from the Image watermark Soon entry, 375 wide full page, light theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-8.png",
       "caption": "Deep link /audio/song with the flag off lands on the Song coming-soon page, 375 wide full page, light theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-9.png",
       "caption": "Signed-out deep link /video with the video flag off lands on the Video studio coming-soon page (URL /coming-soon/video), 1440 wide, dark theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-10.png",
       "caption": "Deep link /video with the flag off at 375 wide, dark theme: coming-soon hero stacks above the poster with no horizontal scroll.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-11.png",
       "caption": "Image watermark tool coming-soon page, 1440 wide, light theme: new tagline 'Stamp your logo or text on any photo.' and Back to Image CTA.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-12.png",
       "caption": "Image watermark tool coming-soon page, 1440 wide, dark theme: new tagline and Back to Image CTA.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-13.png",
       "caption": "Image watermark tool coming-soon page, 375 wide, light theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-14.png",
       "caption": "Image watermark tool coming-soon page, 375 wide, dark theme: new tagline, Back to Image CTA, poster below.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-15.png",
       "caption": "Music studio coming-soon page, 1440 wide, light theme: tagline 'Compose instrumental tracks from a text prompt.'",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-16.png",
       "caption": "Music studio coming-soon page, 1440 wide, dark theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-17.png",
       "caption": "Music studio coming-soon page, 375 wide, light theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-18.png",
       "caption": "Music studio coming-soon page, 375 wide, dark theme.",
       "kind": "proof"
      },
      {
       "href": "shots/F1/F1.5-19.png",
       "caption": "Back to Image CTA held mouse-down, 1440 wide, light theme: the button scales slightly in and darkens (pressed feedback).",
       "kind": "proof"
      }
     ],
     "costUsd": 2.2915,
     "elapsedMs": 4334063
    }
   ],
   "designQa": {
    "status": "PASS",
    "round": 1,
    "maxChangesRounds": 2,
    "report": "reports/design-qa/fixes-2026-12-06-coming-soon-product-pages-designqa-r1-20261206-152701.md"
   },
   "commit": {
    "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
    "short": "063c976",
    "branch": "fix/misc-issues",
    "pushed": "yes",
    "subject": "fix(coming-soon): show coming soon for flagged studio surfaces (F1)",
    "at": "2026-12-06T10:00:34.481Z",
    "issues": [
     "F1"
    ],
    "batch": "B1"
   },
   "costUsd": 13.136799999999997,
   "elapsedMs": 35415587
  },
  {
   "id": "F2",
   "n": 2,
   "title": "Richer empty state for image tools with no creations",
   "said": "also when i switch to tools like colorize, upscaler, etc when there are no creations, the right side3 looks empty with only a hint, see screenshot. think about how can we improve the empty state, what should we show the user so that they have visual idea what to do or expect",
   "tier": "design",
   "area": "tool-empty-state",
   "round": 1,
   "batch": "B2",
   "status": "committed",
   "needsYou": false,
   "decisions": [
    {
     "by": "planner",
     "text": "Per-tool empty state shows a real before/after example from existing landing assets (upscale, colorize, revive, remove-bg), a 3-step strip (Upload, Run, Result appears here), and keeps the \"Your results will appear here\" line. No new assets."
    },
    {
     "by": "planner",
     "text": "Reuse `Landing/BeforeAfter.vue` (slider) with a static fallback under reduced motion; image-only, no autoplay media. Remove-background shows original vs cutout on a checkerboard using the existing remove-bg pairs."
    }
   ],
   "dropped": null,
   "screenshots": [
    {
     "href": "../../agent_docs/fixes/2026-12-06-coming-soon-product-pages/shots/F2-1.png",
     "caption": "Reported screenshot 1",
     "kind": "reported"
    }
   ],
   "tryInUi": [
    "Open /create/colorize with an account that has 0 creations",
    "the right pane shows an example before/after, the steps and the hint",
    "repeat for upscale, revive and remove background",
    "after a first creation the example disappears"
   ],
   "items": [
    {
     "id": "F2.1",
     "title": "Per-tool example data from existing landing assets",
     "kind": "implementation",
     "status": "done",
     "attempts": 1,
     "model": null,
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "logic"
     ],
     "files": [
      "apps/web/src/utils/toolEmptyExamples.ts",
      "apps/web/src/utils/landing.ts",
      "apps/web/src/utils/toolEmptyExamples.test.ts"
     ],
     "acceptance": [
      {
       "text": "Every `TRANSFORM_FEATURES` entry has an example, and every referenced file exists in `apps/web/public/landing`",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/utils/toolEmptyExamples.test.ts"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-b2-a2.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-b2-a2.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-b2-a2.md"
     },
     "evidence": "`vitest run src/utils/toolEmptyExamples.test.ts` passes. It runs it.each over all 4 TRANSFORM_FEATURES, checks 3 steps and a caption, and checks with existsSync that each before/after file is in apps/web/public. toolEmptyExamples.ts takes its pairs from landing.ts (the TOOLS compare media plus the newly exported REMOVE_BG_PAIRS), so no hashed filename is duplicated. In the browser all 8 images loa",
     "lastFailure": null,
     "proof": [],
     "costUsd": 1.5002,
     "elapsedMs": null
    },
    {
     "id": "F2.2",
     "title": "Rebuild ToolFeedEmpty with example and steps",
     "kind": "implementation",
     "status": "done",
     "attempts": 1,
     "model": null,
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.vue",
      "apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.test.ts",
      "apps/web/src/components/Dashboard/Canvas/ResultCanvas.vue",
      "apps/web/src/components/Dashboard/Canvas/ResultCanvas.test.ts"
     ],
     "acceptance": [
      {
       "text": "Each of upscale, colorize, revive and remove-bg shows its own example at 1440 and 375, light and dark",
       "done": true
      },
      {
       "text": "The slider is keyboard operable with no layout shift; the example is hidden once a creation exists or while a job is pending",
       "done": true
      },
      {
       "text": "Nothing renders for non-transform features (image generation keeps its starter prompts)",
       "done": true
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/Dashboard/Canvas",
      "`agent-browser:` open /create/colorize, /create/upscale, /create/revive and /create/remove-bg with 0 creations (mocked history), screenshot at 1440 and 375, light and dark"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-b2-a2.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-b2-a2.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-b2-a2.md"
     },
     "evidence": "`vitest run src/components/Dashboard/Canvas` is green (in a run of 59 files / 600 tests). ToolFeedEmpty.test covers the per-tool example, steps and hint, distinct headings, and the reduced-motion static fallback. ResultCanvas.test covers hiding when history exists, hiding while pending, and never showing on text-to-image. Browser check (e2e user, 0 creations per tool): /create/{colorize,upscale,re",
     "lastFailure": null,
     "proof": [
      {
       "href": "shots/F2/F2.2-1.png",
       "caption": "Colorize tool, 0 creations: example slider, 3-step strip and hint, 1440 dark",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-2.png",
       "caption": "Upscale tool empty state, 1440 dark",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-3.png",
       "caption": "Remove background empty state with checkerboard cutout, 1440 light",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-4.png",
       "caption": "Revive empty state, 375 light",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-5.png",
       "caption": "Remove background empty state, 375 dark",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-6.png",
       "caption": "Reduced-motion static before/after fallback, colorize, 1440 light",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-7.png",
       "caption": "Colorize empty state, 1440 dark: example, hairline steps and tight heading rhythm",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-8.png",
       "caption": "Slider keyboard focus ring on the frame, colorize 1440 dark",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-9.png",
       "caption": "Revive empty state, 1440 light",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-10.png",
       "caption": "Revive empty state, 375 dark, steps in view",
       "kind": "proof"
      },
      {
       "href": "shots/F2/F2.2-11.png",
       "caption": "Remove-bg reduced-motion static pair, 1440 dark, same subject scale",
       "kind": "proof"
      }
     ],
     "costUsd": 4.7332,
     "elapsedMs": 752534
    }
   ],
   "designQa": {
    "status": "PASS",
    "round": 1,
    "maxChangesRounds": 2,
    "report": "reports/design-qa/fixes-2026-12-06-coming-soon-product-pages-designqa-B2-r1-20261206-154316.md"
   },
   "commit": {
    "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
    "short": "063c976",
    "branch": "fix/misc-issues",
    "pushed": "yes",
    "subject": "fix(web): tool empty-state examples and product-page nav (F2, F5)",
    "at": "2026-12-06T10:16:00.752Z",
    "issues": [
     "F2",
     "F5"
    ],
    "batch": "B2"
   },
   "costUsd": 6.2334,
   "elapsedMs": 752534
  },
  {
   "id": "F3",
   "n": 3,
   "title": "Model picker menu scroll moves and vanishes at the end",
   "said": "also the scroll of the model picker menu is broken, when i scroll to the end the menu keeps moving upward and disappers, see screenshot, see whats the issue, and make sure there are no any other issues, should work properly",
   "tier": "normal",
   "area": "model-picker",
   "round": 1,
   "batch": "B4",
   "status": "queued",
   "needsYou": false,
   "decisions": [
    {
     "by": "planner",
     "text": "Fix in the shared `Popover` (the root cause lives there) while keeping its public props unchanged, and verify the other Popover users do not regress."
    }
   ],
   "dropped": null,
   "screenshots": [
    {
     "href": "../../agent_docs/fixes/2026-12-06-coming-soon-product-pages/shots/F3-1.png",
     "caption": "Reported screenshot 1",
     "kind": "reported"
    }
   ],
   "tryInUi": [
    "Open the Model picker in the sidebar",
    "scroll the list with the wheel or trackpad past the end",
    "the panel stays anchored under the trigger and the page behind does not scroll",
    "type in search and the panel resizes without jumping",
    "Arrow keys, Home and End keep the focused option visible"
   ],
   "items": [
    {
     "id": "F3.1",
     "title": "Stop scroll chaining and repositioning from the panel's own scroll",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "phase-builder",
     "risk": "medium",
     "surfaces": [
      "ui",
      "logic"
     ],
     "files": [
      "apps/web/src/components/primitives/Popover.vue",
      "apps/web/src/components/Dashboard/ModelPicker/ModelPickerPanel.vue"
     ],
     "acceptance": [
      {
       "text": "Wheel or trackpad scrolling to the end of the list (and beyond) leaves the panel anchored under the trigger and does not scroll the sidebar or page",
       "done": false
      },
      {
       "text": "Scrolling the page with the picker open either keeps the panel attached or closes it, never leaving it off screen",
       "done": false
      },
      {
       "text": "Sticky search, tier and company headers stay pinned through the whole scroll",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/primitives apps/web/src/components/Dashboard/ModelPicker",
      "`agent-browser:` open the picker at 1440x700, scroll inside the list to the bottom and wheel 10 more times, screenshot (panel position unchanged, rail scrollTop unchanged)"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F3.2",
     "title": "Reposition on content resize and keep keyboard focus visible",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "ui",
      "logic"
     ],
     "files": [
      "apps/web/src/components/primitives/Popover.vue",
      "apps/web/src/components/Dashboard/ModelPicker/ModelPickerPanel.vue",
      "apps/web/src/components/Dashboard/ModelPicker/ModelPickerSheet.vue"
     ],
     "acceptance": [
      {
       "text": "Typing a query shrinks or grows the panel without it jumping or overflowing the viewport",
       "done": false
      },
      {
       "text": "ArrowDown, ArrowUp, Home and End keep the focused option fully visible below the sticky headers",
       "done": false
      },
      {
       "text": "The mobile (375) sheet scrolls to the last model without scrolling the page behind",
       "done": false
      },
      {
       "text": "Other Popover users (PromptAiMenu, UpscaleModelPicker, saved prompts) are unchanged",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/primitives apps/web/src/components/Dashboard",
      "`agent-browser:` keyboard nav and search at 1440, sheet scroll at 375, screenshots"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F3.3",
     "title": "Unit: regression coverage for picker scroll",
     "kind": "unit",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "unit-test-engineer",
     "risk": "low",
     "surfaces": [],
     "files": [
      "apps/web/src/components/primitives/Popover.test.ts",
      "apps/web/src/components/Dashboard/ModelPicker/ModelPickerPanel.test.ts"
     ],
     "acceptance": [
      {
       "text": "The tests fail on the old behaviour and pass on the fix",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/primitives apps/web/src/components/Dashboard/ModelPicker"
     ],
     "reviewers": [],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    }
   ],
   "designQa": null,
   "commit": null,
   "costUsd": null,
   "elapsedMs": null
  },
  {
   "id": "F4",
   "n": 4,
   "title": "Widen landing FAQ to the shared section width",
   "said": "the faq section on the landing width should match with other section and increased, currents its small",
   "tier": "design",
   "area": "landing-faq",
   "round": 1,
   "batch": "B4",
   "status": "queued",
   "needsYou": false,
   "decisions": [
    {
     "by": "planner",
     "text": "Two-column layout at 900px and wider (heading and eyebrow left and sticky, accordion right with answer measure about 65ch), stacked and centered below 900px as today. Only the landing's centered variant changes; the Pricing page and feature landers use the non-centered 52rem variant and stay unchanged."
    }
   ],
   "dropped": null,
   "screenshots": [
    {
     "href": "../../agent_docs/fixes/2026-12-06-coming-soon-product-pages/shots/F4-1.png",
     "caption": "Reported screenshot 1",
     "kind": "reported"
    }
   ],
   "tryInUi": [
    "Open the landing page and scroll to the FAQ",
    "its left and right edges line up with the Tools and Pricing sections",
    "at 1440 the heading sits left and the accordion right",
    "resize to 390 and it stacks without horizontal scroll"
   ],
   "items": [
    {
     "id": "F4.1",
     "title": "Widen FAQ to the shared container with a two-column desktop layout",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "ui-builder",
     "risk": "low",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/components/Landing/FaqSection.vue",
      "apps/web/src/pages/Home.vue",
      "apps/web/src/components/Landing/FaqSection.test.ts"
     ],
     "acceptance": [
      {
       "text": "FAQ left and right edges align with the Tools and Pricing section edges at 1440 and 1920",
       "done": false
      },
      {
       "text": "Heading left and accordion right at 900px and wider; stacked at 390 and 768 with no horizontal scroll",
       "done": false
      },
      {
       "text": "Accordion open/close and keyboard focus ring unchanged",
       "done": false
      },
      {
       "text": "The Pricing page and feature-lander FAQ look unchanged",
       "done": false
      }
     ],
     "verify": [
      "bunx vitest run apps/web/src/components/Landing/FaqSection.test.ts",
      "`agent-browser:` open https://visual-ai.localhost/#faq at 1440 and 390, compare edges with the #pricing section via bounding boxes, screenshot"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    }
   ],
   "designQa": null,
   "commit": null,
   "costUsd": null,
   "elapsedMs": null
  },
  {
   "id": "F5",
   "n": 5,
   "title": "Marketing nav shows only working items on product pages, with logo mark",
   "said": "also the header nav items like tools, showcase, etc also appear on the product pages like https://visual-ai.localhost/photo-restorer, make sure only nav items that work on those pages should appear, see other product pages as well. also the nav header should show the logo as well left to the visualai text",
   "tier": "normal",
   "area": "landing-nav",
   "round": 1,
   "batch": "B2",
   "status": "committed",
   "needsYou": false,
   "decisions": [
    {
     "by": "planner",
     "text": "Per-page nav config, not a cross-page `/#tools` rewrite: product pages show only \"How it works\" and \"FAQ\" (anchors that exist there); Home keeps all five links. There is no active-state logic, and the underline and box seen in the screenshot are the hover underline and a browser focus ring, so do not add logic."
    }
   ],
   "dropped": null,
   "screenshots": [
    {
     "href": "../../agent_docs/fixes/2026-12-06-coming-soon-product-pages/shots/F5-1.png",
     "caption": "Reported screenshot 1",
     "kind": "reported"
    }
   ],
   "tryInUi": [
    "Open /photo-restorer and the other four product pages",
    "the nav lists only How it works and FAQ and each scrolls to its section",
    "the V mark appears left of the Visual AI text on these pages and on the landing page"
   ],
   "items": [
    {
     "id": "F5.1",
     "title": "Per-page nav links in LandingNav",
     "kind": "implementation",
     "status": "done",
     "attempts": 1,
     "model": null,
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "ui",
      "logic"
     ],
     "files": [
      "apps/web/src/components/Landing/LandingNav.vue",
      "apps/web/src/utils/landing.ts",
      "apps/web/src/pages/FeatureLanding.vue",
      "apps/web/src/components/Landing/FeatureLandingSteps.vue",
      "apps/web/src/utils/landing.test.ts",
      "apps/web/src/components/Landing/LandingNav.test.ts",
      "apps/web/src/pages/FeatureLanding.test.ts",
      "apps/web/src/components/Landing/FeatureLandingSteps.test.ts"
     ],
     "acceptance": [
      {
       "text": "On each of the 5 product pages every nav link scrolls to an existing section",
       "done": true
      },
      {
       "text": "No Tools, Showcase, Models or Pricing on those pages; the Home nav is unchanged; the mobile sheet matches",
       "done": true
      }
     ],
     "verify": [
      "bunx vitest run apps/web/src/components/Landing/LandingNav.test.ts apps/web/src/utils/landing.test.ts",
      "`agent-browser:` on /photo-restorer and the sibling pages click each nav link, assert `document.querySelector(href)` exists and the scroll moves"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-b2-a1.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-b2-a1.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-b2-a1.md"
     },
     "evidence": "On all 5 product pages (photo-restorer, text-to-image, image-upscaler, colorize-photo, remove-background) the header lists only \"How it works\" (#how-<feature>) and \"FAQ\" (#faq). For every link, document.querySelector(href) exists and clicking it from scrollY 0 scrolls the target to top≈8px (scrollY 634–1313). The mobile sheet at 390 lists the same 2 links plus Start free, and its FAQ link scrolls ",
     "lastFailure": null,
     "proof": [
      {
       "href": "shots/F5/F5.1-1.png",
       "caption": "photo-restorer at 1440 dark: nav lists only How it works and FAQ; clicking How it works scrolled to the steps section.",
       "kind": "proof"
      }
     ],
     "costUsd": 0.6691,
     "elapsedMs": null
    },
    {
     "id": "F5.2",
     "title": "Show the V logo mark left of the wordmark",
     "kind": "implementation",
     "status": "done",
     "attempts": 1,
     "model": null,
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/components/Landing/LandingNav.vue",
      "apps/web/src/components/Landing/LandingNav.test.ts"
     ],
     "acceptance": [
      {
       "text": "The V mark is visible left of \"Visual AI\" on Home and all product pages, light and dark, desktop and 390px",
       "done": true
      },
      {
       "text": "Clicking the logo goes to `/`, and nav height does not shift",
       "done": true
      }
     ],
     "verify": [
      "`agent-browser:` screenshot https://visual-ai.localhost/photo-restorer and `/` at 1440 and 390"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-code-sonnet-b2-a1.md"
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "PASS",
       "report": "reports/fixes-2026-12-06-coming-soon-product-pages-review-ux-sonnet-b2-a1.md"
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "PASS",
      "report": "reports/fixes-2026-12-06-coming-soon-product-pages-verifier-b2-a1.md"
     },
     "evidence": "The V mark (34x34) sits left of the wordmark on Home and the product pages at 1440 and 390, and both are vertically centred on y≈38. The light theme was checked on /photo-restorer at 1440 and 390 (new shots F5/F5.2-3.png and F5.2-4.png). Dark is covered by the builder shots, which were verified. Clicking the logo on /image-upscaler goes to `/`. Nav height is 76px whether the mark is hidden or show",
     "lastFailure": null,
     "proof": [
      {
       "href": "shots/F5/F5.2-1.png",
       "caption": "Home at 1440 dark: V mark left of Visual AI, five links unchanged.",
       "kind": "proof"
      },
      {
       "href": "shots/F5/F5.2-2.png",
       "caption": "image-upscaler at 390 dark: V mark left of Visual AI.",
       "kind": "proof"
      },
      {
       "href": "shots/F5/F5.2-3.png",
       "caption": "photo-restorer at 1440 light: V mark left of Visual AI, nav shows only How it works and FAQ.",
       "kind": "proof"
      },
      {
       "href": "shots/F5/F5.2-4.png",
       "caption": "photo-restorer at 390 light: V mark left of Visual AI.",
       "kind": "proof"
      }
     ],
     "costUsd": 0.6691,
     "elapsedMs": null
    }
   ],
   "designQa": null,
   "commit": {
    "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
    "short": "063c976",
    "branch": "fix/misc-issues",
    "pushed": "yes",
    "subject": "fix(web): tool empty-state examples and product-page nav (F2, F5)",
    "at": "2026-12-06T10:16:00.752Z",
    "issues": [
     "F2",
     "F5"
    ],
    "batch": "B2"
   },
   "costUsd": 1.3382,
   "elapsedMs": null
  },
  {
   "id": "F6",
   "n": 6,
   "title": "Redesign the five product pages around a hands-on proof moment",
   "said": "also i want to make the product slook 100x better than the current ones, think about it, how can they make a great imjpact to the user, use the opus subagent for this, use the impeccable, layout and any other relevant skills as requried. see if the pages should have any animations or micro interactions as well",
   "tier": "design",
   "area": "feature-landing",
   "round": 1,
   "batch": "B3",
   "status": "queued",
   "needsYou": false,
   "decisions": [
    {
     "by": "user",
     "text": "The builder writes the new per-page copy (lede, \"What it handles\" list, closing CTA line, more visibly damaged photo-restorer hero sample) from facts already on each page; the user reviews it in the proof screenshots."
    },
    {
     "by": "user",
     "text": "Build with the Opus subagent, using the impeccable, layout and other relevant skills (typeset, animate, micro-interactions, delight, polish, clarify); consider animations and micro-interactions."
    },
    {
     "by": "planner",
     "text": "Direction \"the darkroom table\": a large stage-first hero (copy 5fr, stage 7fr) with a draggable before/after slider (cutout backdrop toggle for remove-bg, prompt card for text-to-image) and a sample strip, then \"In short\" plus \"What it handles\", a steps rail, a results wall, FAQ, a closing CTA band and image-led \"Also in the studio\" tiles."
    },
    {
     "by": "planner",
     "text": "Proof means the real samples only: no invented metrics, testimonials or logo walls. No gradient text (the ui-floor overrides DESIGN.md section 2), tokens only (replace hard-coded #d29467 and #c98a5a), `dvh` instead of `vh`, no new motion library (existing GSAP, ScrollTrigger, Lenis, `v-reveal`)."
    },
    {
     "by": "planner",
     "text": "SEO stays intact: H1, title, description and definition text byte-identical, definition kept as visible text near the top, breadcrumb and FAQPage JSON-LD kept, anchors `#how-<feature>` and `#faq` kept, and the CTA roles and labels that `e2e/marketing.spec.ts` (lines 93 and 224) targets kept stable. F4 owns `FaqSection.vue`; do not fork it."
    },
    {
     "by": "planner",
     "text": "Motion: hero entrance is CSS `motion-safe` only and never hides the H1; one-time slider hint nudge; `v-reveal` once per section; reduced motion is fully static. Prerender fix: emulate `reducedMotion: 'reduce'` in `prerender.mjs`, which removes the baked-in `opacity:0` on FAQ items in static HTML (existing defect, also on Home)."
    }
   ],
   "dropped": null,
   "screenshots": [
    {
     "href": "../../agent_docs/fixes/2026-12-06-coming-soon-product-pages/shots/F5-1.png",
     "caption": "Reported screenshot 1",
     "kind": "reported"
    }
   ],
   "tryInUi": [
    "Open /photo-restorer (shots/F5-1.png shows the current page)",
    "the slider nudges once to show it can be dragged, then drag it",
    "pick another sample thumbnail and the stage cross-fades to it",
    "scroll and the sections arrive in order",
    "turn on reduced motion and everything is static and fully visible"
   ],
   "items": [
    {
     "id": "F6.1",
     "title": "Shared per-tool sample data and new copy fields",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "logic"
     ],
     "files": [
      "apps/web/src/utils/featureSamples.ts",
      "apps/web/src/utils/featureLandings.ts",
      "apps/web/src/utils/landing.ts",
      "apps/web/src/pages/Examples.vue",
      "apps/web/src/utils/featureLandings.test.ts"
     ],
     "acceptance": [
      {
       "text": "Every landing has at least 3 samples, and every path resolves to a file in `public/landing`",
       "done": false
      },
      {
       "text": "Examples.vue renders the same pairs as before",
       "done": false
      },
      {
       "text": "h1, title, description and definition are byte-identical",
       "done": false
      }
     ],
     "verify": [
      "cd apps/web && bunx vitest run src/utils/featureLandings.test.ts",
      "`git diff -U0 apps/web/src/utils/featureLandings.ts | rg \"^-.*(h1|title|description|definition):\"` prints nothing"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F6.2",
     "title": "Hero rebuild, stage-first, with the signature compare slider",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/components/Landing/FeatureLandingHero.vue",
      "apps/web/src/components/Landing/FeatureStage.vue",
      "apps/web/src/components/Landing/BeforeAfter.vue",
      "apps/web/src/components/Landing/LandingToolMedia.vue",
      "apps/web/src/pages/FeatureLanding.vue",
      "apps/web/src/components/Landing/FeatureLandingHero.test.ts",
      "apps/web/src/components/Landing/BeforeAfter.test.ts"
     ],
     "acceptance": [
      {
       "text": "At 1280x800 the H1, lede, primary CTA and at least 80% of the stage are visible without scrolling on all 5 pages",
       "done": false
      },
      {
       "text": "At 375 there is no empty band over 48px between the stage and the next section",
       "done": false
      },
      {
       "text": "Picking a sample thumbnail swaps the stage; arrow keys move the slider and the radiogroup selection",
       "done": false
      },
      {
       "text": "The first stage image has no `loading=\"lazy\"`, and each page has one H1",
       "done": false
      }
     ],
     "verify": [
      "`agent-browser:` open /photo-restorer, /remove-background and /text-to-image at 1440x900 and 375x812, light and dark, and screenshot the hero",
      "`agent-browser:` focus the slider, press ArrowRight 5 times, screenshot; click the 2nd sample thumb, screenshot"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F6.3",
     "title": "Body sections: In short, steps rail, results wall, closing CTA, image-led more tools",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/pages/FeatureLanding.vue",
      "apps/web/src/components/Landing/FeatureLandingSteps.vue",
      "apps/web/src/components/Landing/FeatureLandingMore.vue",
      "apps/web/src/components/Landing/FeatureLandingIntro.vue",
      "apps/web/src/components/Landing/FeatureResultsWall.vue",
      "apps/web/src/components/Landing/FeatureClosingCta.vue",
      "apps/web/src/components/Landing/FeatureLandingSteps.test.ts",
      "apps/web/src/components/Landing/FeatureLandingMore.test.ts",
      "apps/web/src/pages/FeatureLanding.test.ts"
     ],
     "acceptance": [
      {
       "text": "Section order is hero, In short, How it works, Results, FAQ, closing CTA, Also in the studio, and each page shows only real sample images",
       "done": false
      },
      {
       "text": "More-tools tiles show an image and a label and link to the four other pages",
       "done": false
      },
      {
       "text": "The closing CTA goes to `createPath` and uses the same `ctaLabel`",
       "done": false
      },
      {
       "text": "The \"How it works\" title wraps to at most 2 lines at 1440",
       "done": false
      }
     ],
     "verify": [
      "cd apps/web && bunx vitest run src/pages/FeatureLanding.test.ts src/components/Landing",
      "`agent-browser:` full-page screenshot of all 5 pages at 1440 and 375, light and dark"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F6.4",
     "title": "Motion: hero entrance, slider hint, reveals, rail draw, prerender-safe",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "ui-builder",
     "risk": "medium",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/components/Landing/FeatureStage.vue",
      "apps/web/src/components/Landing/FeatureLandingHero.vue",
      "apps/web/src/components/Landing/FeatureLandingSteps.vue",
      "apps/web/src/composables/useSliderHint.ts",
      "apps/web/scripts/prerender.mjs",
      "apps/web/src/directives/reveal.ts"
     ],
     "acceptance": [
      {
       "text": "On first scroll into view the slider nudges once and rests at 50, and does not replay after a sample switch or on revisit within the session",
       "done": false
      },
      {
       "text": "With reduced motion there is no nudge, reveal or rail draw, and all content is visible immediately",
       "done": false
      },
      {
       "text": "Prerendered HTML for all 5 routes contains no inline `opacity: 0`",
       "done": false
      },
      {
       "text": "Hover, press and focus states respond within 150-200ms, with an instant focus ring",
       "done": false
      }
     ],
     "verify": [
      "`cd apps/web && vp build && node scripts/prerender.mjs && rg -c 'style=\"[^\"]*opacity: 0' dist/{text-to-image,image-upscaler,colorize-photo,photo-restorer,remove-background}/index.html` prints no matches (local build only, do not start the server)",
      "`agent-browser:` open /colorize-photo, scroll the stage into view, screenshot at 0ms and 700ms to catch the nudge mid-travel; repeat with reduced motion emulated and confirm the handle is static",
      "`rg -n \"transition-all|transition: all\" apps/web/src/components/Landing` prints nothing"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F6.5",
     "title": "Per-page content and art direction pass",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "ui-builder",
     "risk": "low",
     "surfaces": [
      "ui"
     ],
     "files": [
      "apps/web/src/utils/featureLandings.ts",
      "apps/web/src/utils/featureSamples.ts"
     ],
     "acceptance": [
      {
       "text": "On each page's hero sample the before/after difference is obvious at 375 width",
       "done": false
      },
      {
       "text": "Every sample image has specific alt text, not \"example 1\"",
       "done": false
      },
      {
       "text": "The copy contains no banned words (seamless, supercharge, unlock, world-class)",
       "done": false
      }
     ],
     "verify": [
      "`agent-browser:` screenshot the hero stage of each page at 375 with the handle at 50",
      "`rg -ni \"seamless|supercharge|unlock|world-class\" apps/web/src/utils/featureLandings.ts` prints nothing"
     ],
     "reviewers": [
      {
       "kind": "code",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      },
      {
       "kind": "ux",
       "model": "sonnet",
       "verdict": "pending",
       "report": null
      }
     ],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F6.6",
     "title": "Unit: featureSamples covers every landing with existing assets",
     "kind": "unit",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "unit-test-engineer",
     "risk": "low",
     "surfaces": [],
     "files": [
      "apps/web/src/utils/featureSamples.test.ts"
     ],
     "acceptance": [
      {
       "text": "Coverage target met for `featureSamples.ts`",
       "done": false
      }
     ],
     "verify": [
      "cd apps/web && bunx vitest run src/utils/featureSamples.test.ts --coverage"
     ],
     "reviewers": [],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    },
    {
     "id": "F6.7",
     "title": "E2E: product page stage responds to sample choice and keyboard",
     "kind": "e2e",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "e2e-engineer",
     "risk": "low",
     "surfaces": [],
     "files": [
      "apps/web/e2e/marketing.spec.ts"
     ],
     "acceptance": [
      {
       "text": "All new and existing marketing e2e checks pass",
       "done": false
      }
     ],
     "verify": [
      "cd apps/web && npx playwright test e2e/marketing.spec.ts"
     ],
     "reviewers": [],
     "verifier": {
      "routed": true,
      "verdict": "pending",
      "report": null
     },
     "evidence": null,
     "lastFailure": null,
     "proof": [],
     "costUsd": null,
     "elapsedMs": null
    }
   ],
   "designQa": null,
   "commit": null,
   "costUsd": null,
   "elapsedMs": null
  }
 ],
 "questions": [
  {
   "id": "Q1",
   "issue": "F1",
   "text": "Design-QA cap reached on attempt 5/5: the What's new list still clips rows on slides 10 and 18 at 1440x900 (the scroller is 396 and 342 px tall for 407 px of content). Fix options: compact the live rows to 24px and keep the slide-18 title on one line, add fade masks and scroll-snap, or accept as-is",
   "default": null,
   "alternatives": null,
   "at": "2026-12-06T05:57:30.363Z",
   "answer": "Compact rows: shrink live rows to 24px and keep the slide-18 title on one line so the list fits without clipping at 1440x900."
  }
 ],
 "stuck": [],
 "commits": [
  {
   "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
   "short": "063c976",
   "branch": "fix/misc-issues",
   "pushed": "yes",
   "subject": "fix(web): tool empty-state examples and product-page nav (F2, F5)",
   "at": "2026-12-06T10:16:00.752Z",
   "issues": [
    "F2",
    "F5"
   ],
   "batch": "B2"
  },
  {
   "sha": "063c976632e30ffa3ad5fc82db5e3585f02c8bbe",
   "short": "063c976",
   "branch": "fix/misc-issues",
   "pushed": "yes",
   "subject": "fix(coming-soon): show coming soon for flagged studio surfaces (F1)",
   "at": "2026-12-06T10:00:34.481Z",
   "issues": [
    "F1"
   ],
   "batch": "B1"
  }
 ],
 "advisories": [
  {
   "at": "2026-12-06T10:12:48.013Z",
   "task": "F2.2",
   "text": "Slider keyboard: an instant CDP ArrowRight press (keydown+keyup) does not move the divider (stays 45); holding the key moves it (45->60 in 300ms). Library behaviour; consider a discrete step per tap.",
   "category": null
  },
  {
   "at": "2026-12-06T05:48:26.376Z",
   "task": "F1.3",
   "text": "Inactive list rows ink-muted on panel ~4.34:1 in light (pre-existing)",
   "category": null
  },
  {
   "at": "2026-12-06T05:48:26.314Z",
   "task": "F1.3",
   "text": "FeatureList index \"10\" span overflows tw-w-4 by 1px (not clipped, pre-existing)",
   "category": null
  },
  {
   "at": "2026-12-06T05:40:44.399Z",
   "task": "F1.3",
   "text": "Inactive intro list rows use ink-muted on panel surface (~4.34:1 light); pre-existing",
   "category": null
  },
  {
   "at": "2026-12-06T05:33:11.311Z",
   "task": "F1.5",
   "text": "Eyebrow COMING SOON repeats h1 \"<X> is coming soon\"",
   "category": null
  },
  {
   "at": "2026-12-06T05:33:11.256Z",
   "task": "F1.1",
   "text": "EXTRA packages/shared/src/models/flags.ts watermark descriptions (design-qa sanctioned)",
   "category": null
  },
  {
   "at": "2026-12-06T05:33:11.189Z",
   "task": "F1.3",
   "text": "Active Soon row label truncates at 1440 (Image watermark t...) in FeatureList",
   "category": null
  },
  {
   "at": "2026-12-06T04:49:37.283Z",
   "task": "F1.4",
   "text": "Soon entries render as aria-disabled <button>s that navigate, while Do asked for aria-disabled links; keyboard and accessible name are fine",
   "category": null
  },
  {
   "at": "2026-12-06T04:49:37.216Z",
   "task": "F1.4",
   "text": "NavMobileAccordion.vue Soon rendering (aria-disabled, \"coming soon\" name, badge) has no unit test; verified only in browser at 375",
   "category": null
  }
 ],
 "activity": [
  {
   "at": "2026-12-06T10:16:00.752Z",
   "type": "commit",
   "tasks": [
    "F2.1",
    "F2.2",
    "F5.1",
    "F5.2"
   ],
   "text": "fix(web): tool empty-state examples and product-page nav (F2, F5)",
   "batch": "B2"
  },
  {
   "at": "2026-12-06T10:15:57.904Z",
   "type": "deliverable",
   "tasks": [
    "F2.1",
    "F2.2",
    "F5.1",
    "F5.2"
   ],
   "text": "Per-tool example empty state for image tools; product-page nav shows only working anchors with logo mark"
  },
  {
   "at": "2026-12-06T10:15:46.848Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:13:16.268Z",
   "type": "review_started",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:13:12.707Z",
   "type": "verify_passed",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:13:12.706Z",
   "type": "verify_passed",
   "tasks": [
    "F2.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:12:48.013Z",
   "type": "advisory",
   "tasks": [
    "F2.2"
   ],
   "text": "Slider keyboard: an instant CDP ArrowRight press (keydown+keyup) does not move the divider (stays 45); holding the key moves it (45->60 in 300ms). Library behaviour; consider a discrete step per tap."
  },
  {
   "at": "2026-12-06T10:05:09.555Z",
   "type": "verify_started",
   "tasks": [
    "F2.1",
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:05:07.166Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:05:07.165Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:04:45.523Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:04:45.522Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:03:57.694Z",
   "type": "dirty_snapshot",
   "text": ""
  },
  {
   "at": "2026-12-06T10:03:57.657Z",
   "type": "preflight_passed",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:03:57.657Z",
   "type": "preflight_passed",
   "tasks": [
    "F2.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:03:56.718Z",
   "type": "task_built",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:00:40.173Z",
   "type": "task_started",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:00:40.077Z",
   "type": "build_started",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T10:00:39.915Z",
   "type": "run_started",
   "tasks": [
    "F2.1",
    "F2.2",
    "F5.1",
    "F5.2"
   ],
   "text": "",
   "batch": "B2"
  },
  {
   "at": "2026-12-06T10:00:34.481Z",
   "type": "commit",
   "tasks": [
    "F1.1",
    "F1.2",
    "F1.3",
    "F1.4",
    "F1.5"
   ],
   "text": "fix(coming-soon): show coming soon for flagged studio surfaces (F1)",
   "batch": "B1"
  },
  {
   "at": "2026-12-06T10:00:15.815Z",
   "type": "deliverable",
   "tasks": [
    "F1.1",
    "F1.2",
    "F1.3",
    "F1.4",
    "F1.5"
   ],
   "text": "Coming soon pages, nav Coming soon state, What's new Coming soon slides with compact rows that fit at 1440x900"
  },
  {
   "at": "2026-12-06T09:59:52.736Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:57:01.186Z",
   "type": "review_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:56:58.169Z",
   "type": "verify_passed",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:49:30.889Z",
   "type": "verify_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:49:28.189Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:49:25.237Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:48:47.103Z",
   "type": "dirty_snapshot",
   "text": ""
  },
  {
   "at": "2026-12-06T09:48:47.064Z",
   "type": "preflight_passed",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:48:46.471Z",
   "type": "task_built",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:48:36.303Z",
   "type": "task_built",
   "tasks": [
    "F1.3"
   ],
   "text": "nowrap scoped to Soon title row; live titles wrap; 383/383 on all 18 slides at 1440x900; 375 controls on screen"
  },
  {
   "at": "2026-12-06T09:47:31.971Z",
   "type": "task_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:47:31.877Z",
   "type": "build_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:47:29.117Z",
   "type": "verify_failed",
   "tasks": [
    "F1.3"
   ],
   "text": "[code-bug] · AC \"At 1440x900 ... slide-18 title is on one line\" plus \"375px and 1440px ... no layout shift\"; WhatsNewModal.vue:204 (`tw-whitespace-nowrap tw-flex-nowrap` on the slide title for every slide) · The no-wrap rule now applies to live slides too. Slide 6 \"Improve, generate and save prompts\" at 28px measures scrollWidth 506 against clientWidth 328 at 1440x900, so the text runs to x=1521 a"
  },
  {
   "at": "2026-12-06T09:42:47.924Z",
   "type": "verify_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:42:44.961Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:42:25.501Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:41:42.471Z",
   "type": "dirty_snapshot",
   "text": ""
  },
  {
   "at": "2026-12-06T09:41:42.433Z",
   "type": "preflight_passed",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:41:41.844Z",
   "type": "task_built",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:41:22.018Z",
   "type": "task_built",
   "tasks": [
    "F1.3"
   ],
   "text": "FeatureList rows h-6 (24px); slide-18 title nowrap one line (body-lg/leading-6 for soon); list scroller 383/383 on slides 10 and 18 at 1440x900"
  },
  {
   "at": "2026-12-06T09:36:51.183Z",
   "type": "task_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:36:51.119Z",
   "type": "build_started",
   "tasks": [
    "F1.3"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T09:36:43.029Z",
   "type": "run_started",
   "tasks": [
    "F1.1",
    "F1.2",
    "F1.3",
    "F1.4",
    "F1.5"
   ],
   "text": "",
   "batch": "B1"
  },
  {
   "at": "2026-12-06T09:36:38.526Z",
   "type": "run_started",
   "tasks": [
    "F2.1",
    "F2.2",
    "F5.1",
    "F5.2"
   ],
   "text": "",
   "batch": "B2"
  },
  {
   "at": "2026-12-06T09:36:12.161Z",
   "type": "answered",
   "text": "Compact rows: shrink live rows to 24px and keep the slide-18 title on one line so the list fits without clipping at 1440x900."
  },
  {
   "at": "2026-12-06T09:34:21.750Z",
   "type": "run_started",
   "text": "build-fixes"
  },
  {
   "at": "2026-12-06T06:26:20.377Z",
   "type": "run_stopped",
   "text": "usage limit reached; B2 design-qa r1 CHANGES on F2.2 pending fix, F1.3 parked (Q1)"
  },
  {
   "at": "2026-12-06T06:26:20.296Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.2"
   ],
   "text": "[design] · apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.vue:121-129 (/create/colorize, 1440 dark, slider focused by keyboard) · The `img-comparison-slider` takes focus (tabIndex 0, `:focus-visible` true, ArrowRight moves the divider), but its only focus indicator is the browser's default 2px blue outline on the host. The host fills `.tool-feed-empty__frame`, and `overflow: hidden` on the"
  },
  {
   "at": "2026-12-06T06:18:27.395Z",
   "type": "verify_passed",
   "tasks": [
    "F5.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:18:27.395Z",
   "type": "verify_passed",
   "tasks": [
    "F5.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:18:27.395Z",
   "type": "verify_passed",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:18:27.395Z",
   "type": "verify_passed",
   "tasks": [
    "F2.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:08:02.173Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F5.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:08:02.173Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F5.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:08:02.173Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:08:02.172Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:07:41.542Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F5.2"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:07:41.541Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F5.1"
   ],
   "text": ""
  },
  {
   "at": "2026-12-06T06:07:41.541Z",
   "type": "reviewer_verdict",
   "tasks": [
    "F2.2"
   ],
   "text": ""
  }
 ]
};
