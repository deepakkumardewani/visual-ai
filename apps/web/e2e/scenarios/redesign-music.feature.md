# Music studio, frame and persistent player

# evidence: src/pages/Music.vue (/audio/music), src/components/Studio/StudioFrame.vue, StudioHero.vue, MobileGenerateBar.vue, StudioErrorState.vue, src/components/Music/MusicComposer.vue, src/components/Library/LibraryView.vue, TrackRow.vue, JobRow.vue, src/composables/useStudioLayout.ts, useGlobalShortcuts.ts, src/components/Audio/MiniPlayer.vue, src/stores/player.ts, e2e/fixtures/media.ts

# harness: every paid POST is answered by MediaGenerationStub with paidCallGuard on; the library is stubbed in memory, flags are stubbed on, and played tracks are a generated silent WAV

## @critical hero with zero generations settles into split in 350-400 ms with typed text preserved

## @critical returning user with generations sees no hero

## @critical playing track keeps playing across Song, Speech, Video, Library and Create with one audio element

## @high composer column is 520 px at 1440 and 0 px height jump idle to generating

## @high error shows "No credits were used." and Retry

## @high a failed first generation stays split with the error in the pane

## @high 375 sticky bar above the player

## @critical the player title equals the aria-current row title in default, generating and success

## @medium Space toggles play
