# Shared studio frame, bottom player and popovers

# evidence: src/pages/StudioFramePlayground.vue (/dev/studio-frame), src/components/dev/StudioPrimitivesDemo.vue (/dev/primitives), src/components/Studio/StudioFrame.vue, StudioHero.vue, MobileGenerateBar.vue, PillPopover.vue, MediaModelPicker.vue, src/composables/useStudioLayout.ts, src/components/Audio/MiniPlayer.vue, src/stores/player.ts, src/utils/mediaFixtures.ts, e2e/fixtures/media.ts

# harness: both routes are dev-only and make no API call; every test also installs the media generation stub and asserts it intercepted no POST

## @critical The player persists across route changes with one audio element and the page offset follows the player height.

## @critical The pill popover opens, Esc closes it and focus returns to the pill.

## @high The model picker traps focus and Use model keeps carried fields.

## @high Every studio's model picker has no empty band over 24 px in either pane, for any model, with and without a draft.

## @high The hero never shows while loading and a revisit plays no intro.

## @high At 375 the sticky Generate bar sits above the compact player.

## @critical The player title equals the aria-current row title in the harness list.

## @high The frame composer column measures 520 px at 1440.
