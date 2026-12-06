window.DASHBOARD = {
 "kind": "fixes",
 "schema": 1,
 "generatedAt": "2026-12-06T03:26:46.117Z",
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
   "committed": 0,
   "needs-you": 0,
   "building": 0,
   "reviewing": 0,
   "design-qa": 0,
   "verifying": 0,
   "failed": 0,
   "passed": 0,
   "queued": 0,
   "todo": 6
  }
 },
 "costUsd": 2.806,
 "elapsedMs": null,
 "costByRole": {
  "scout": 2.36,
  "issue-writer": 0.4459
 },
 "current": null,
 "nextCommand": "/build-fixes agent_docs/fixes/2026-12-06-coming-soon-product-pages/ISSUES.md",
 "batches": [],
 "issues": [
  {
   "id": "F1",
   "n": 1,
   "title": "Show \"coming soon\" for flagged media studio surfaces",
   "said": "now since ive placed the media studio under the feature flags, see how and where to show the user whats coming soon, should we show in the whats new in v2 modal, and anywgere else, also think on what to show in the coming soon, gif, video, image, etc, think about the design of that.",
   "tier": "design",
   "area": "coming-soon",
   "round": 1,
   "batch": null,
   "status": "todo",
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
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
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
       "done": false
      },
      {
       "text": "A flag without a tagline entry is skipped, never rendered blank",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/utils/comingSoon.test.ts"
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
     "id": "F1.2",
     "title": "Unit: coming-soon helper tests",
     "kind": "unit",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "unit-test-engineer",
     "risk": "low",
     "surfaces": [],
     "files": [
      "apps/web/src/utils/comingSoon.test.ts"
     ],
     "acceptance": [
      {
       "text": "Coverage target met for `comingSoon.ts`",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/utils/comingSoon.test.ts --coverage"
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
     "id": "F1.3",
     "title": "Coming-soon slides in the What's new modal",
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
      "apps/web/src/components/Intro/slides.ts",
      "apps/web/src/components/Intro/WhatsNewModal.vue",
      "apps/web/src/components/Intro/FeatureList.vue",
      "apps/web/src/components/Intro/IntroSlide.vue",
      "apps/web/src/components/Intro/ComingSoonSlide.vue"
     ],
     "acceptance": [
      {
       "text": "With all flags off the modal shows the 10 live slides then the coming-soon slides, labelled \"Soon\" in the list",
       "done": false
      },
      {
       "text": "Turning a flag on removes its slide; with all on, the section is absent",
       "done": false
      },
      {
       "text": "Arrow keys, swipe, focus trap and \"Slide N of M\" announcements still correct",
       "done": false
      },
      {
       "text": "375px and 1440px, light and dark, no layout shift",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/components/Intro",
      "`agent-browser:` open What's new from the user menu at 1440 and 375, step to the last slides, screenshot light and dark"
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
     "id": "F1.4",
     "title": "Soon entries in header nav menus",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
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
       "done": false
      },
      {
       "text": "Flag on gives a normal item; the mobile accordion matches desktop",
       "done": false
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
     "id": "F1.5",
     "title": "Coming-soon destination page instead of silent redirect",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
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
       "done": false
      },
      {
       "text": "Flag on shows the real surface; an unknown path still 404s",
       "done": false
      },
      {
       "text": "Page has an h1 and a focus-visible CTA, in light and dark at 375 and 1440",
       "done": false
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
   "id": "F2",
   "n": 2,
   "title": "Richer empty state for image tools with no creations",
   "said": "also when i switch to tools like colorize, upscaler, etc when there are no creations, the right side3 looks empty with only a hint, see screenshot. think about how can we improve the empty state, what should we show the user so that they have visual idea what to do or expect",
   "tier": "design",
   "area": "tool-empty-state",
   "round": 1,
   "batch": null,
   "status": "todo",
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
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
     "agent": "phase-builder",
     "risk": "low",
     "surfaces": [
      "logic"
     ],
     "files": [
      "apps/web/src/utils/toolEmptyExamples.ts",
      "apps/web/src/utils/landing.ts"
     ],
     "acceptance": [
      {
       "text": "Every `TRANSFORM_FEATURES` entry has an example, and every referenced file exists in `apps/web/public/landing`",
       "done": false
      }
     ],
     "verify": [
      "npx vitest run apps/web/src/utils/toolEmptyExamples.test.ts"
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
     "id": "F2.2",
     "title": "Rebuild ToolFeedEmpty with example and steps",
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
      "apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.vue",
      "apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.test.ts",
      "apps/web/src/components/Dashboard/Canvas/ResultCanvas.vue"
     ],
     "acceptance": [
      {
       "text": "Each of upscale, colorize, revive and remove-bg shows its own example at 1440 and 375, light and dark",
       "done": false
      },
      {
       "text": "The slider is keyboard operable with no layout shift; the example is hidden once a creation exists or while a job is pending",
       "done": false
      },
      {
       "text": "Nothing renders for non-transform features (image generation keeps its starter prompts)",
       "done": false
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
   "id": "F3",
   "n": 3,
   "title": "Model picker menu scroll moves and vanishes at the end",
   "said": "also the scroll of the model picker menu is broken, when i scroll to the end the menu keeps moving upward and disappers, see screenshot, see whats the issue, and make sure there are no any other issues, should work properly",
   "tier": "normal",
   "area": "model-picker",
   "round": 1,
   "batch": null,
   "status": "todo",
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
   "batch": null,
   "status": "todo",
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
   "batch": null,
   "status": "todo",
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
      "apps/web/src/components/Landing/LandingNav.vue",
      "apps/web/src/utils/landing.ts",
      "apps/web/src/pages/FeatureLanding.vue",
      "apps/web/src/components/Landing/FeatureLandingSteps.vue",
      "apps/web/src/utils/landing.test.ts",
      "apps/web/src/components/Landing/LandingNav.test.ts"
     ],
     "acceptance": [
      {
       "text": "On each of the 5 product pages every nav link scrolls to an existing section",
       "done": false
      },
      {
       "text": "No Tools, Showcase, Models or Pricing on those pages; the Home nav is unchanged; the mobile sheet matches",
       "done": false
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
     "id": "F5.2",
     "title": "Show the V logo mark left of the wordmark",
     "kind": "implementation",
     "status": "todo",
     "attempts": 0,
     "model": "sonnet",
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
       "done": false
      },
      {
       "text": "Clicking the logo goes to `/`, and nav height does not shift",
       "done": false
      }
     ],
     "verify": [
      "`agent-browser:` screenshot https://visual-ai.localhost/photo-restorer and `/` at 1440 and 390"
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
   "id": "F6",
   "n": 6,
   "title": "Redesign the five product pages around a hands-on proof moment",
   "said": "also i want to make the product slook 100x better than the current ones, think about it, how can they make a great imjpact to the user, use the opus subagent for this, use the impeccable, layout and any other relevant skills as requried. see if the pages should have any animations or micro interactions as well",
   "tier": "design",
   "area": "feature-landing",
   "round": 1,
   "batch": null,
   "status": "todo",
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
 "questions": [],
 "stuck": [],
 "commits": [],
 "advisories": [],
 "activity": [
  {
   "at": "2026-12-06T03:26:42.972Z",
   "type": "round_added",
   "text": "F1–F6"
  }
 ]
};
