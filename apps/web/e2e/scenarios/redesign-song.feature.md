# Song studio, lyrics and structure

# evidence: src/pages/SongStudio.vue (/audio/song), src/components/Song/LyricsEditor.vue, LyricsBlocks.vue, LyricsBlock.vue, StructureStrip.vue, AddSectionMenu.vue, SongComposer.vue, songPresets.ts (songDisabledReason), src/composables/useLyricsSections.ts, src/components/Studio/MobileGenerateBar.vue, src/components/Library/TrackRow.vue, TrackDetailPanel.vue, e2e/fixtures/media.ts

# harness: every paid POST (generate and the lyrics prompt) is intercepted by MediaGenerationStub with paidCallGuard on; the library is stubbed in memory and flags are stubbed on

## @critical add, reorder, delete a section and undo/redo 50 steps

## @high structure strip unclipped at 520 px in a 1440 viewport

## @high 375 Generate bar inside viewport at the end of long lyrics

## @high budget counter and over-budget message

## @high over-budget message is visible on desktop

## @high over-budget counter stays readable

## @medium open track detail by Enter

## @medium lyric sections survive a reload
