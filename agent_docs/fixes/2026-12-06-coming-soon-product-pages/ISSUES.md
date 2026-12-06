# Fixes: Coming-soon surfaces, tool empty states, picker scroll, landing FAQ and nav, product pages
<!-- fix-list: v1 -->
- Round 1 · 2026-12-06 · F1–F6 · after placing media studio behind feature flags, UI testing

## Issue F1: Show "coming soon" for flagged media studio surfaces
**Said:**
> now since ive placed the media studio under the feature flags, see how and where to show the user whats coming soon, should we show in the whats new in v2 modal, and anywgere else, also think on what to show in the coming soon, gif, video, image, etc, think about the design of that.
**Tier:** design
**Area:** coming-soon
**Round:** 1
**Decision (user):** Show coming-soon in BOTH the What's new in V2 modal (coming-soon section/slides) AND as locked "Soon" items in the header Audio/Tools nav menus that open a designed coming-soon page; static poster art (no GIF/video); flag-driven.
**Decision (planner):** Third surface: mount the existing unused `StudioPlaceholder` (restyled) as the destination of the Soon entries and of deep links to flagged-off routes, instead of the silent bounce to /create. Keep the "no admin bypass" rule and the API 404 behaviour.
**Decision (planner):** No intro version bump (`CURRENT_INTRO_VERSION` stays), so existing users are not re-shown the modal.
**Decision (planner):** Content is one static designed poster per upcoming tool plus one line of value copy, with a reduced-motion safe subtle entrance only; no video or GIF because there is no real product footage yet.
**Decision (planner):** Entries are driven by the flag registry (flag off = Soon, flag on = real surface), so flipping a flag needs no copy change.
**Screenshots:** none
**Try in UI:** Open user menu, then What's new ; step to the last slides and see the Coming soon tools ; open the header Tools and Audio menus and see Soon badges that open the coming-soon page ; flip a flag on in /admin/flags and the item becomes a normal link

### ✅ F1.1 Coming-soon data source tied to the flag registry
- **Kind:** implementation
- **Files:** `apps/web/src/utils/comingSoon.ts` (new), `apps/web/src/utils/dashboardRoutes.ts` (edit)
- **Risk:** low
- **Surfaces:** logic
- **Do:** Pure helper returning, for each flagged surface that is currently OFF, `{ flagKey, label, tagline, group }` (labels reuse `FEATURE_FLAGS` in `packages/shared/src/models/flags.ts`, short taglines in a const map). Add a companion to `visibleNavGroups` returning the off items so nav can render them as Soon. The media studio is 8 flags: song, music, speech, video, image-watermark, video-watermark, autocaption, sketch.
- **Acceptance:**
  - [ ] Flag off lists the surface as coming soon; flag on does not list it
  - [ ] A flag without a tagline entry is skipped, never rendered blank
- **Verify:**
  - `npx vitest run apps/web/src/utils/comingSoon.test.ts`

### ✅ F1.2 Unit: coming-soon helper tests
- **Kind:** unit
- **Files:** `apps/web/src/utils/comingSoon.test.ts` (new), `apps/web/src/utils/dashboardRoutes.comingSoon.test.ts` (new)
- **Risk:** low
- **Surfaces:** none
- **Depends on:** F1.1
- **Do:** Cover all-on, all-off, partial and missing-tagline combinations against `FEATURE_FLAGS`.
- **Acceptance:**
  - [ ] Coverage target met for `comingSoon.ts`
- **Verify:**
  - `npx vitest run apps/web/src/utils/comingSoon.test.ts --coverage`

### ✅ F1.3 Coming-soon slides in the What's new modal
- **Kind:** implementation
- **Files:** `apps/web/src/components/Intro/slides.ts` (edit), `apps/web/src/components/Intro/WhatsNewModal.vue` (edit), `apps/web/src/components/Intro/FeatureList.vue` (edit), `apps/web/src/components/Intro/IntroSlide.vue` (edit), `apps/web/src/components/Intro/ComingSoonSlide.vue` (new)
- **Risk:** medium
- **Surfaces:** ui
- **Depends on:** F1.1
- **Do:** Append a separated "Coming soon" section (eyebrow label in the list, slide with a "Soon" chip, no Show-me-around action) built from F1.1's list, so a tool disappears from it when its flag turns on. Poster art: one editorial still per tool in the warm dark style of `apps/web/DESIGN.md`, saved as `apps/web/public/intro/coming-soon-*.webp` (new); no video. Keep carousel counts and aria-live correct (`INTRO_SLIDE_COUNT` is static today, derive it from visible slides) and update `slides.test.ts`, `WhatsNewModal.test.ts` and the e2e `v2-intro.spec.ts` assumptions. Skills: impeccable, layout, polish, typeset, clarify, animate (reduced-motion safe). Also fix the list clipping at 1440x900: shrink the live feature-list rows to 24px and keep the slide-18 title on one line so the list fits its scroller, with no fade masks or scroll-snap.
- **Decision (user):** Compact rows: shrink the live rows to 24px and keep the slide-18 title on one line so the list fits without clipping at 1440x900 (no fade masks/scroll-snap; not accepted as-is).
- **Acceptance:**
  - [ ] With all flags off the modal shows the 10 live slides then the coming-soon slides, labelled "Soon" in the list
  - [ ] Turning a flag on removes its slide; with all on, the section is absent
  - [ ] Arrow keys, swipe, focus trap and "Slide N of M" announcements still correct
  - [ ] 375px and 1440px, light and dark, no layout shift
  - [ ] At 1440x900 every slide's feature-list content fits its scroller with no clipped rows, live rows are 24px tall, and the slide-18 title is on one line
- **Verify:**
  - `npx vitest run apps/web/src/components/Intro`
  - `agent-browser:` at 1440x900 on slides 10 and 18, measure the feature-list scroller: scrollHeight <= clientHeight, live row height 24px, slide-18 title on one line
  - `agent-browser:` open What's new from the user menu at 1440 and 375, step to the last slides, screenshot light and dark

### ✅ F1.4 Soon entries in header nav menus
- **Kind:** implementation
- **Files:** `apps/web/src/components/Header/NavTabs.vue` (edit), `apps/web/src/components/Header/NavMenuGroup.vue` (edit), `apps/web/src/components/Header/NavMobileAccordion.vue` (edit), `apps/web/src/utils/dashboardRoutes.ts` (edit)
- **Risk:** medium
- **Surfaces:** ui, logic
- **Depends on:** F1.1
- **Do:** Show off-flag items inside the existing Audio and Tools menus dimmed with a "Soon" badge, as aria-disabled links to the coming-soon page (not dead controls), live items first. Today a whole group vanishes when all its items are off; keep it visible while it has Soon items. Skills: impeccable, layout, polish, clarify.
- **Acceptance:**
  - [ ] Off-flag items render with a Soon badge, are reachable by keyboard, and have an accessible name that says "coming soon"
  - [ ] Flag on gives a normal item; the mobile accordion matches desktop
- **Verify:**
  - `npx vitest run apps/web/src/components/Header`
  - `agent-browser:` open the Tools and Audio menus at 1440 and 375, screenshot

### ✅ F1.5 Coming-soon destination page instead of silent redirect
- **Kind:** implementation
- **Files:** `apps/web/src/router/flagGuard.ts` (edit), `apps/web/src/router/index.ts` (edit), `apps/web/src/components/Studio/StudioPlaceholder.vue` (edit), `apps/web/src/pages/ComingSoon.vue` (new)
- **Risk:** medium
- **Surfaces:** ui, logic
- **Depends on:** F1.1
- **Do:** When a user lands on a flagged-off route (deep link, bookmark, Soon nav entry) show the coming-soon page for that surface (poster, one-line value, "Back to Image") rather than bouncing to `FLAG_FALLBACK` (/create). Keep the no-admin-bypass rule and the API 404 behaviour. Mount and restyle the unused `StudioPlaceholder`. Skills: impeccable, layout, typeset, polish, clarify.
- **Acceptance:**
  - [ ] /video, /audio/* and /tools/* with the flag off render the coming-soon page, not the live surface and not a blank
  - [ ] Flag on shows the real surface; an unknown path still 404s
  - [ ] Page has an h1 and a focus-visible CTA, in light and dark at 375 and 1440
- **Verify:**
  - `npx vitest run apps/web/src/router`
  - `agent-browser:` visit /video with the flag off, screenshot at 1440 and 375

## Issue F2: Richer empty state for image tools with no creations
**Said:**
> also when i switch to tools like colorize, upscaler, etc when there are no creations, the right side3 looks empty with only a hint, see screenshot. think about how can we improve the empty state, what should we show the user so that they have visual idea what to do or expect
**Tier:** design
**Area:** tool-empty-state
**Round:** 1
**Decision (planner):** Per-tool empty state shows a real before/after example from existing landing assets (upscale, colorize, revive, remove-bg), a 3-step strip (Upload, Run, Result appears here), and keeps the "Your results will appear here" line. No new assets.
**Decision (planner):** Reuse `Landing/BeforeAfter.vue` (slider) with a static fallback under reduced motion; image-only, no autoplay media. Remove-background shows original vs cutout on a checkerboard using the existing remove-bg pairs.
**Screenshots:** shots/F2-1.png
**Try in UI:** Open /create/colorize with an account that has 0 creations ; the right pane shows an example before/after, the steps and the hint ; repeat for upscale, revive and remove background ; after a first creation the example disappears

### ✅ F2.1 Per-tool example data from existing landing assets
- **Kind:** implementation
- **Files:** `apps/web/src/utils/toolEmptyExamples.ts` (new), `apps/web/src/utils/landing.ts` (edit), `apps/web/src/utils/toolEmptyExamples.test.ts` (new)
- **Risk:** low
- **Surfaces:** logic
- **Do:** Const map `TransformFeature` to `{ before, after, beforeLabel, afterLabel, caption, steps }` pointing at the upscale-1, colorize-1, revive-1 and remove-bg person pair under `apps/web/public/landing/`. Import the pairs already exported from `landing.ts` rather than duplicating hashed filenames.
- **Acceptance:**
  - [ ] Every `TRANSFORM_FEATURES` entry has an example, and every referenced file exists in `apps/web/public/landing`
- **Verify:**
  - `npx vitest run apps/web/src/utils/toolEmptyExamples.test.ts`

### ✅ F2.2 Rebuild ToolFeedEmpty with example and steps
- **Kind:** implementation
- **Files:** `apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.vue` (edit), `apps/web/src/components/Dashboard/Canvas/ToolFeedEmpty.test.ts` (new), `apps/web/src/components/Dashboard/Canvas/ResultCanvas.vue` (edit), `apps/web/src/components/Dashboard/Canvas/ResultCanvas.test.ts` (edit)
- **Risk:** medium
- **Surfaces:** ui
- **Depends on:** F2.1
- **Do:** Replace the two text lines with a tool-specific heading and one sentence (keep the existing `TOOL_HINTS`), a framed before/after (`BeforeAfter`, with a drag hint) and a 3-step strip. Keep the inset aligned with the "Your creations" heading (2.5rem), cap the width, reserve the aspect ratio to avoid layout shift, lazy-load below the fold, add alt/aria labels, a reduced-motion fallback and light/dark tokens only. Skills: impeccable, layout, polish, typeset, clarify, animate.
- **Acceptance:**
  - [ ] Each of upscale, colorize, revive and remove-bg shows its own example at 1440 and 375, light and dark
  - [ ] The slider is keyboard operable with no layout shift; the example is hidden once a creation exists or while a job is pending
  - [ ] Nothing renders for non-transform features (image generation keeps its starter prompts)
- **Verify:**
  - `npx vitest run apps/web/src/components/Dashboard/Canvas`
  - `agent-browser:` open /create/colorize, /create/upscale, /create/revive and /create/remove-bg with 0 creations (mocked history), screenshot at 1440 and 375, light and dark

## Issue F3: Model picker menu scroll moves and vanishes at the end
**Said:**
> also the scroll of the model picker menu is broken, when i scroll to the end the menu keeps moving upward and disappers, see screenshot, see whats the issue, and make sure there are no any other issues, should work properly
**Tier:** normal
**Area:** model-picker
**Round:** 1
**Decision (planner):** Fix in the shared `Popover` (the root cause lives there) while keeping its public props unchanged, and verify the other Popover users do not regress.
**Screenshots:** shots/F3-1.png
**Try in UI:** Open the Model picker in the sidebar ; scroll the list with the wheel or trackpad past the end ; the panel stays anchored under the trigger and the page behind does not scroll ; type in search and the panel resizes without jumping ; Arrow keys, Home and End keep the focused option visible

### ✅ F3.1 Stop scroll chaining and repositioning from the panel's own scroll
- **Kind:** implementation
- **Files:** `apps/web/src/components/primitives/Popover.vue` (edit), `apps/web/src/components/Dashboard/ModelPicker/ModelPickerPanel.vue` (edit)
- **Risk:** medium
- **Surfaces:** ui, logic
- **Do:** Root cause: the capture-phase window `scroll` listener bound to `updatePosition` fires for the panel's own scrolling and is registered even while closed, and neither scroller has `overscroll-behavior: contain`, so at the end of the list momentum chains to the sidebar rail and page, the trigger moves up and the fixed panel follows it off screen. Add `tw-overscroll-contain` to the Popover wrapper and the panel root; ignore scroll events whose target is inside `panelRef`; register the listener only while open (gate `useEventListener` on `isOpen`); if the trigger leaves the viewport while open, close rather than chase. Collapse the nested scrollers (Popover wrapper `overflow-y-auto` plus panel root `max-h-[min(24rem,60vh)] overflow-y-auto`) so only one element scrolls.
- **Acceptance:**
  - [ ] Wheel or trackpad scrolling to the end of the list (and beyond) leaves the panel anchored under the trigger and does not scroll the sidebar or page
  - [ ] Scrolling the page with the picker open either keeps the panel attached or closes it, never leaving it off screen
  - [ ] Sticky search, tier and company headers stay pinned through the whole scroll
- **Verify:**
  - `npx vitest run apps/web/src/components/primitives apps/web/src/components/Dashboard/ModelPicker`
  - `agent-browser:` open the picker at 1440x700, scroll inside the list to the bottom and wheel 10 more times, screenshot (panel position unchanged, rail scrollTop unchanged)

### ✅ F3.2 Reposition on content resize and keep keyboard focus visible
- **Kind:** implementation
- **Files:** `apps/web/src/components/primitives/Popover.vue` (edit), `apps/web/src/components/Dashboard/ModelPicker/ModelPickerPanel.vue` (edit), `apps/web/src/components/Dashboard/ModelPicker/ModelPickerSheet.vue` (edit)
- **Risk:** low
- **Surfaces:** ui, logic
- **Depends on:** F3.1
- **Do:** Re-run `updatePosition` when the content height changes (search filter, `ResizeObserver` on the panel content) so flip direction and maxHeight stay correct, and measure the real content height rather than the capped `firstElementChild.scrollHeight`. Put `scroll-padding-top` on the element that actually scrolls so Arrow, Home and End focus is never under the sticky bars. Check the mobile sheet (`sheet` prop): body scroll locked, list uses overscroll-contain, last option reachable above the safe area.
- **Acceptance:**
  - [ ] Typing a query shrinks or grows the panel without it jumping or overflowing the viewport
  - [ ] ArrowDown, ArrowUp, Home and End keep the focused option fully visible below the sticky headers
  - [ ] The mobile (375) sheet scrolls to the last model without scrolling the page behind
  - [ ] Other Popover users (PromptAiMenu, UpscaleModelPicker, saved prompts) are unchanged
- **Verify:**
  - `npx vitest run apps/web/src/components/primitives apps/web/src/components/Dashboard`
  - `agent-browser:` keyboard nav and search at 1440, sheet scroll at 375, screenshots

### ✅ F3.3 Unit: regression coverage for picker scroll
- **Kind:** unit
- **Files:** `apps/web/src/components/primitives/Popover.test.ts` (edit), `apps/web/src/components/Dashboard/ModelPicker/ModelPickerPanel.test.ts` (edit)
- **Risk:** low
- **Surfaces:** none
- **Depends on:** F3.2
- **Do:** Test that scrolling inside the panel does not reposition, the listener is inactive when closed, and the overscroll-contain class is present on both scrollers. Add to the existing Popover and `ModelPickerPanel` test files.
- **Acceptance:**
  - [ ] The tests fail on the old behaviour and pass on the fix
- **Verify:**
  - `npx vitest run apps/web/src/components/primitives apps/web/src/components/Dashboard/ModelPicker`

## Issue F4: Widen landing FAQ to the shared section width
**Said:**
> the faq section on the landing width should match with other section and increased, currents its small
**Tier:** design
**Area:** landing-faq
**Round:** 1
**Decision (planner):** Two-column layout at 900px and wider (heading and eyebrow left and sticky, accordion right with answer measure about 65ch), stacked and centered below 900px as today. Only the landing's centered variant changes; the Pricing page and feature landers use the non-centered 52rem variant and stay unchanged.
**Screenshots:** shots/F4-1.png
**Try in UI:** Open the landing page and scroll to the FAQ ; its left and right edges line up with the Tools and Pricing sections ; at 1440 the heading sits left and the accordion right ; resize to 390 and it stacks without horizontal scroll

### ✅ F4.1 Widen FAQ to the shared container with a two-column desktop layout
- **Kind:** implementation
- **Files:** `apps/web/src/components/Landing/FaqSection.vue` (edit), `apps/web/src/pages/Home.vue` (edit), `apps/web/src/components/Landing/FaqSection.test.ts` (edit)
- **Risk:** low
- **Surfaces:** ui
- **Do:** Root cause: `.faq--centered .faq__list` is capped at `var(--home-measure)` (62ch) inside a section with no width, so it is far narrower than the `--home-max-width` (82rem) container other scenes use (`width: min(100% - 2*var(--home-gutter), var(--home-max-width))`, see ShowcaseScene.vue and ShowcaseLabel.vue). Give `.faq--centered` that shared width with `margin-inline: auto`, and remove or reduce the Home.vue scoped `.home :deep(.faq)` margin override to vertical padding only. Keep the reveal, aria, reduced-motion and the test hooks `faq--centered`, `.faq__title`, `.faq__q`. Skills: impeccable, layout, typeset, polish.
- **Acceptance:**
  - [ ] FAQ left and right edges align with the Tools and Pricing section edges at 1440 and 1920
  - [ ] Heading left and accordion right at 900px and wider; stacked at 390 and 768 with no horizontal scroll
  - [ ] Accordion open/close and keyboard focus ring unchanged
  - [ ] The Pricing page and feature-lander FAQ look unchanged
- **Verify:**
  - `bunx vitest run apps/web/src/components/Landing/FaqSection.test.ts`
  - `agent-browser:` open https://visual-ai.localhost/#faq at 1440 and 390, compare edges with the #pricing section via bounding boxes, screenshot

## Issue F5: Marketing nav shows only working items on product pages, with logo mark
**Said:**
> also the header nav items like tools, showcase, etc also appear on the product pages like https://visual-ai.localhost/photo-restorer, make sure only nav items that work on those pages should appear, see other product pages as well. also the nav header should show the logo as well left to the visualai text
**Tier:** normal
**Area:** landing-nav
**Round:** 1
**Decision (planner):** Per-page nav config, not a cross-page `/#tools` rewrite: product pages show only "How it works" and "FAQ" (anchors that exist there); Home keeps all five links. There is no active-state logic, and the underline and box seen in the screenshot are the hover underline and a browser focus ring, so do not add logic.
**Screenshots:** shots/F5-1.png
**Try in UI:** Open /photo-restorer and the other four product pages ; the nav lists only How it works and FAQ and each scrolls to its section ; the V mark appears left of the Visual AI text on these pages and on the landing page

### ✅ F5.1 Per-page nav links in LandingNav
- **Kind:** implementation
- **Files:** `apps/web/src/components/Landing/LandingNav.vue` (edit), `apps/web/src/utils/landing.ts` (edit), `apps/web/src/pages/FeatureLanding.vue` (edit), `apps/web/src/components/Landing/FeatureLandingSteps.vue` (edit), `apps/web/src/utils/landing.test.ts` (edit), `apps/web/src/components/Landing/LandingNav.test.ts` (edit), `apps/web/src/pages/FeatureLanding.test.ts` (edit), `apps/web/src/components/Landing/FeatureLandingSteps.test.ts` (edit)
- **Risk:** low
- **Surfaces:** ui, logic
- **Do:** Root cause: `LandingNav` always renders the global `NAV_LINKS` (Tools, Showcase, Models, Pricing, FAQ) in the desktop list and the mobile sheet, and `go(href)` silently no-ops where the id is absent. Add an optional `links` prop (default `NAV_LINKS`) used in both places, export `FEATURE_NAV_LINKS` from `landing.ts` with only anchors present on feature pages, and pass it from `FeatureLanding.vue` (hide the list entirely if empty). `FeatureLandingSteps.vue` has the heading id `how-<feature>` on the h2 only; put the id on the section (F6.3 must keep it). Add a test that every `FEATURE_NAV_LINKS` href resolves to an id in a mounted FeatureLanding. Skills: layout, polish.
- **Acceptance:**
  - [ ] On each of the 5 product pages every nav link scrolls to an existing section
  - [ ] No Tools, Showcase, Models or Pricing on those pages; the Home nav is unchanged; the mobile sheet matches
- **Verify:**
  - `bunx vitest run apps/web/src/components/Landing/LandingNav.test.ts apps/web/src/utils/landing.test.ts`
  - `agent-browser:` on /photo-restorer and the sibling pages click each nav link, assert `document.querySelector(href)` exists and the scroll moves

### ✅ F5.2 Show the V logo mark left of the wordmark
- **Kind:** implementation
- **Files:** `apps/web/src/components/Landing/LandingNav.vue` (edit), `apps/web/src/components/Landing/LandingNav.test.ts` (edit)
- **Risk:** low
- **Surfaces:** ui
- **Do:** `LandingNav` passes `:show-mark="false"` to `Header/Logo.vue`, which is why no mark shows. Remove it (keep `force-wordmark`) so `LogoMark` plus the wordmark render as in the studio `AppHeader.vue`. Check vertical alignment of the 34px mark against the wordmark, no change to nav height (`--home-nav-height`), and mark contrast in both themes (feature pages have a theme toggle; Home is dark-only). Skills: layout, polish.
- **Acceptance:**
  - [ ] The V mark is visible left of "Visual AI" on Home and all product pages, light and dark, desktop and 390px
  - [ ] Clicking the logo goes to `/`, and nav height does not shift
- **Verify:**
  - `agent-browser:` screenshot https://visual-ai.localhost/photo-restorer and `/` at 1440 and 390

## Issue F6: Redesign the five product pages around a hands-on proof moment
**Said:**
> also i want to make the product slook 100x better than the current ones, think about it, how can they make a great imjpact to the user, use the opus subagent for this, use the impeccable, layout and any other relevant skills as requried. see if the pages should have any animations or micro interactions as well
**Tier:** design
**Area:** feature-landing
**Round:** 1
**Decision (user):** The builder writes the new per-page copy (lede, "What it handles" list, closing CTA line, more visibly damaged photo-restorer hero sample) from facts already on each page; the user reviews it in the proof screenshots.
**Decision (user):** Build with the Opus subagent, using the impeccable, layout and other relevant skills (typeset, animate, micro-interactions, delight, polish, clarify); consider animations and micro-interactions.
**Decision (planner):** Direction "the darkroom table": a large stage-first hero (copy 5fr, stage 7fr) with a draggable before/after slider (cutout backdrop toggle for remove-bg, prompt card for text-to-image) and a sample strip, then "In short" plus "What it handles", a steps rail, a results wall, FAQ, a closing CTA band and image-led "Also in the studio" tiles.
**Decision (planner):** Proof means the real samples only: no invented metrics, testimonials or logo walls. No gradient text (the ui-floor overrides DESIGN.md section 2), tokens only (replace hard-coded #d29467 and #c98a5a), `dvh` instead of `vh`, no new motion library (existing GSAP, ScrollTrigger, Lenis, `v-reveal`).
**Decision (planner):** SEO stays intact: H1, title, description and definition text byte-identical, definition kept as visible text near the top, breadcrumb and FAQPage JSON-LD kept, anchors `#how-<feature>` and `#faq` kept, and the CTA roles and labels that `e2e/marketing.spec.ts` (lines 93 and 224) targets kept stable. F4 owns `FaqSection.vue`; do not fork it.
**Decision (planner):** Motion: hero entrance is CSS `motion-safe` only and never hides the H1; one-time slider hint nudge; `v-reveal` once per section; reduced motion is fully static. Prerender fix: emulate `reducedMotion: 'reduce'` in `prerender.mjs`, which removes the baked-in `opacity:0` on FAQ items in static HTML (existing defect, also on Home).
**Screenshots:** shots/F5-1.png
**Try in UI:** Open /photo-restorer (shots/F5-1.png shows the current page) ; the slider nudges once to show it can be dragged, then drag it ; pick another sample thumbnail and the stage cross-fades to it ; scroll and the sections arrive in order ; turn on reduced motion and everything is static and fully visible

### ✅ F6.1 Shared per-tool sample data and new copy fields
- **Kind:** implementation
- **Files:** `apps/web/src/utils/featureSamples.ts` (new), `apps/web/src/utils/featureLandings.ts` (edit), `apps/web/src/utils/landing.ts` (edit), `apps/web/src/pages/Examples.vue` (edit), `apps/web/src/utils/featureLandings.test.ts` (edit)
- **Risk:** low
- **Surfaces:** logic
- **Do:** Create one `FEATURE_SAMPLES` record keyed by `FeatureType`, a discriminated union of `compare` {before, after, alt}, `cutout` (reuse `CutoutPair`) and `prompt` {url, prompt, aspectRatio}. Move the Examples.vue pair arrays and `REMOVE_BG_PAIRS` into it, pick 4 prompt items from `utils/gallery.json`, and have `Examples.vue` and `TOOLS[].media` import from it (single source). Use only the pairs Examples.vue lists, since some files in `public/landing` are hash duplicates. Add `lede` (20 words or fewer) and `handles: string[3]` to `FeatureLandingCopy`, written from facts already in `TOOLS[].points` and the FAQs.
- **Acceptance:**
  - [ ] Every landing has at least 3 samples, and every path resolves to a file in `public/landing`
  - [ ] Examples.vue renders the same pairs as before
  - [ ] h1, title, description and definition are byte-identical
- **Verify:**
  - `cd apps/web && bunx vitest run src/utils/featureLandings.test.ts`
  - `git diff -U0 apps/web/src/utils/featureLandings.ts | rg "^-.*(h1|title|description|definition):"` prints nothing

### ✅ F6.2 Hero rebuild, stage-first, with the signature compare slider
- **Kind:** implementation
- **Files:** `apps/web/src/components/Landing/FeatureLandingHero.vue` (edit), `apps/web/src/components/Landing/FeatureStage.vue` (new), `apps/web/src/components/Landing/BeforeAfter.vue` (edit), `apps/web/src/components/Landing/LandingToolMedia.vue` (delete), `apps/web/src/components/Landing/LandingToolMedia.test.ts` (delete), `apps/web/src/pages/FeatureLanding.vue` (edit), `apps/web/src/components/Landing/FeatureLandingHero.test.ts` (edit), `apps/web/src/components/Landing/BeforeAfter.test.ts` (edit), `apps/web/src/components/Landing/AmbientCanvas.vue` (edit), `apps/web/src/style.scss` (edit), `apps/web/src/components.d.ts` (edit)
- **Risk:** medium
- **Surfaces:** ui
- **Depends on:** F6.1
- **Do:** Hero grid `minmax(0,5fr) minmax(0,7fr)` on desktop: breadcrumb, eyebrow, unchanged H1, one-sentence lede, CTA pair, and a trust line from real facts only ("{cost} per image, free daily credits, no card" via `creditCopy`). `FeatureStage` dispatches on sample kind (compare, cutout backdrop toggle on the `_checkerboard.scss` checkerboard, prompt card with the real prompt) and renders the sample strip as a radiogroup with roving tabindex; switching cross-fades 300ms and resets the handle to 50. `BeforeAfter.vue`: add an `eager` prop (first stage image gets no `loading="lazy"` and `fetchpriority="high"`), a single `<figcaption>` with aria-hidden tags (two figcaptions in one figure is invalid today), a 44px grip hit area, an `aria-label`, verified arrow-key support, and an exposed value for the hint and reset. Fix the 375px dead zone (drop `.hero__media { min-height: 20rem }`, use an aspect-ratio box) and the /text-to-image fold overflow (cap the stage at about `min(70svh, 40rem)`). Move the definition into an "In short" block below the hero. Replace hard-coded hex with tokens and `.fl` `min-height` with `100dvh`. Skills: impeccable, layout, typeset.
- **Acceptance:**
  - [ ] At 1280x800 the H1, lede, primary CTA and at least 80% of the stage are visible without scrolling on all 5 pages
  - [ ] At 375 there is no empty band over 48px between the stage and the next section
  - [ ] Picking a sample thumbnail swaps the stage; arrow keys move the slider and the radiogroup selection
  - [ ] The first stage image has no `loading="lazy"`, and each page has one H1
- **Verify:**
  - `agent-browser:` open /photo-restorer, /remove-background and /text-to-image at 1440x900 and 375x812, light and dark, and screenshot the hero
  - `agent-browser:` focus the slider, press ArrowRight 5 times, screenshot; click the 2nd sample thumb, screenshot

### ✅ F6.3 Body sections: In short, steps rail, results wall, closing CTA, image-led more tools
- **Kind:** implementation
- **Files:** `apps/web/src/pages/FeatureLanding.vue` (edit), `apps/web/src/components/Landing/FeatureLandingSteps.vue` (edit), `apps/web/src/components/Landing/FeatureLandingMore.vue` (edit), `apps/web/src/components/Landing/FeatureLandingIntro.vue` (new), `apps/web/src/components/Landing/FeatureResultsWall.vue` (new), `apps/web/src/components/Landing/FeatureClosingCta.vue` (new), `apps/web/src/components/Landing/FeatureLandingSteps.test.ts` (edit), `apps/web/src/components/Landing/FeatureLandingMore.test.ts` (edit), `apps/web/src/pages/FeatureLanding.test.ts` (edit), `apps/web/src/composables/useLenis.ts` (edit), `apps/web/src/components/Landing/LandingNav.vue` (edit)
- **Risk:** medium
- **Surfaces:** ui
- **Depends on:** F6.2
- **Do:** Section order: hero, In short (definition plus a 3-item "What it handles" editorial list with leading numerals), How it works, Results, FAQ (untouched, F4 owns it), closing CTA, Also in the studio. Steps: horizontal 3-step rail on desktop, vertical on mobile, a copper hairline that draws via `scaleX`, heading column wide enough to wrap to 2 lines or fewer; the steps `<section>` carries `id="how-<feature>"` (F5.1 depends on it) and keeps `aria-labelledby`. Results wall: auto-fit grid of the remaining real samples, after image by default, before on hover or focus (tap toggles on touch); a tile click loads that sample into the stage through a shared `selectedSample` ref owned by `FeatureLanding.vue` and scrolls back (Lenis `scrollTo`, instant under reduced motion); merge into the strip when a tool has fewer than 3 extra samples. Closing CTA band: one sentence reusing `ctaLabel` and the cost line, a primary button to `createPath`, and a faded `aria-hidden` crop of the hero after image. More-tools tiles become image-led using the after image from the sample data, keeping `<nav>` semantics. Optional only if time allows: an upscale loupe or 2x crop. Skills: impeccable, layout, polish, typeset.
- **Acceptance:**
  - [ ] Section order is hero, In short, How it works, Results, FAQ, closing CTA, Also in the studio, and each page shows only real sample images
  - [ ] More-tools tiles show an image and a label and link to the four other pages
  - [ ] The closing CTA goes to `createPath` and uses the same `ctaLabel`
  - [ ] The "How it works" title wraps to at most 2 lines at 1440
- **Verify:**
  - `cd apps/web && bunx vitest run src/pages/FeatureLanding.test.ts src/components/Landing`
  - `agent-browser:` full-page screenshot of all 5 pages at 1440 and 375, light and dark

### ✅ F6.4 Motion: hero entrance, slider hint, reveals, rail draw, prerender-safe
- **Kind:** implementation
- **Files:** `apps/web/src/components/Landing/FeatureStage.vue` (edit), `apps/web/src/components/Landing/FeatureLandingHero.vue` (edit), `apps/web/src/components/Landing/FeatureLandingSteps.vue` (edit), `apps/web/src/composables/useSliderHint.ts` (new), `apps/web/scripts/prerender.mjs` (edit), `apps/web/src/directives/reveal.ts` (edit)
- **Risk:** medium
- **Surfaces:** ui
- **Depends on:** F6.3
- **Do:** `useSliderHint` runs one nudge (50, 38, 62, 50 over about 1.2s, ease-out-expo) on first intersection, cancels on pointerdown or keydown, never replays, and skips under reduced motion. Hero entrance is CSS `motion-safe` only (eyebrow, lede, CTAs rise 12px at 60ms steps; stage fades and scales from 0.98 over 400ms) and the H1 is never hidden. Use `v-reveal` once per section with an 80ms sibling stagger on sections 3, 4, 5, 7 and 8 only. Steps hairline draws on scroll and numerals pick up copper. Every control (buttons, thumbnails, tiles, toggles) gets hover, press and focus feedback in 150-200ms, transform and opacity only, with an instant 2px copper focus ring and no `transition-all`. Reduced motion: no nudge, reveals or draw; the rail is fully drawn; swaps are instant or a 150ms fade. Prerender root-cause fix: call `page.emulateMedia({ reducedMotion: 'reduce' })` before `goto` in `prerender.mjs` so `vReveal` returns early and static HTML is fully visible; edit `reveal.ts` only if that is not enough. Skills: impeccable, animate, micro-interactions, delight.
- **Acceptance:**
  - [ ] On first scroll into view the slider nudges once and rests at 50, and does not replay after a sample switch or on revisit within the session
  - [ ] With reduced motion there is no nudge, reveal or rail draw, and all content is visible immediately
  - [ ] Prerendered HTML for all 5 routes contains no inline `opacity: 0`
  - [ ] Hover, press and focus states respond within 150-200ms, with an instant focus ring
- **Verify:**
  - `cd apps/web && vp build && node scripts/prerender.mjs && rg -c 'style="[^"]*opacity: 0' dist/{text-to-image,image-upscaler,colorize-photo,photo-restorer,remove-background}/index.html` prints no matches (local build only, do not start the server)
  - `agent-browser:` open /colorize-photo, scroll the stage into view, screenshot at 0ms and 700ms to catch the nudge mid-travel; repeat with reduced motion emulated and confirm the handle is static
  - `rg -n "transition-all|transition: all" apps/web/src/components/Landing` prints nothing

### ✅ F6.5 Per-page content and art direction pass
- **Kind:** implementation
- **Files:** `apps/web/src/utils/featureLandings.ts` (edit), `apps/web/src/utils/featureSamples.ts` (edit)
- **Risk:** low
- **Surfaces:** ui
- **Depends on:** F6.4
- **Do:** Per the user decision, write each page's `lede`, `handles` and closing CTA line from facts already on the page (TOOLS points, FAQs, `creditCopy`), with no buzzwords and no invented numbers. Choose the hero sample where the before/after difference is most visible at stage size; for restore prefer a visibly scratched or torn pair over the low-contrast sepia `revive-1`. Order the samples, write specific alt text per sample, and set the remove-bg backdrop colours from tokens. Skills: clarify, copy-editing, impeccable.
- **Acceptance:**
  - [ ] On each page's hero sample the before/after difference is obvious at 375 width
  - [ ] Every sample image has specific alt text, not "example 1"
  - [ ] The copy contains no banned words (seamless, supercharge, unlock, world-class)
- **Verify:**
  - `agent-browser:` screenshot the hero stage of each page at 375 with the handle at 50
  - `rg -ni "seamless|supercharge|unlock|world-class" apps/web/src/utils/featureLandings.ts` prints nothing

### ✅ F6.6 Unit: featureSamples covers every landing with existing assets
- **Kind:** unit
- **Files:** `apps/web/src/utils/featureSamples.test.ts` (new)
- **Risk:** low
- **Surfaces:** none
- **Depends on:** F6.1
- **Do:** For each `FEATURE_LANDINGS` entry assert at least 3 samples, every asset path exists under `public/landing`, no duplicate URLs, and `lede` has 20 words or fewer.
- **Acceptance:**
  - [ ] Coverage target met for `featureSamples.ts`
- **Verify:**
  - `cd apps/web && bunx vitest run src/utils/featureSamples.test.ts --coverage`

### ✅ F6.7 E2E: product page stage responds to sample choice and keyboard
- **Kind:** e2e
- **Files:** `apps/web/e2e/marketing.spec.ts` (edit)
- **Risk:** low
- **Surfaces:** none
- **Depends on:** F6.4
- **Do:** Extend the marketing spec: on /photo-restorer choosing the 2nd sample changes the stage's before image src and focusing the slider and pressing ArrowRight changes its value; on /remove-background the backdrop toggle switches state; on /text-to-image choosing a sample updates the prompt caption; clicking a results-wall tile loads it into the stage; the existing CTA tests (lines 93 and 224) still pass. Marketing routes only, so there are no paid calls.
- **Acceptance:**
  - [ ] All new and existing marketing e2e checks pass
- **Verify:**
  - `cd apps/web && npx playwright test e2e/marketing.spec.ts`
