# Feature: redesign build-time corrections R84-R98

Spec: e2e/qa/redesign-corrections.spec.ts. Sizes 1440x900 and 375x812, light and dark, unless a scenario says otherwise.
Given the signed-in E2E user and stubbed generation routes (no paid call leaves the browser).

## Scenario: R84 frame default, error and generating: player title equals the aria-current row title @critical

# evidence: src/pages/StudioFramePlayground.vue

When /dev/studio-frame is opened in each state
Then exactly one row is aria-current and the player shows its title, type and cover

## Scenario: R84 Music default, generating and error: player matches the aria-current row @critical

# evidence: src/stores/player.ts, src/components/Library/TrackRow.vue

Given a saved track is playing
When a run is held in progress, then a run fails
Then the player keeps the title, type and cover of the single aria-current row and one audio element plays

## Scenario: R84 Song default and track detail: player matches the aria-current row @critical

# evidence: src/components/Song

Given a saved song is playing
When its detail is opened
Then player, row and detail agree on title and cover

## Scenario: R84 Speech: player matches the aria-current row @critical

# evidence: src/pages/Speech.vue

When a saved read is played
Then the player matches the one aria-current row

## Scenario: R84 Library: player matches the aria-current row @critical

# evidence: src/components/Library/LibraryView.vue

Given two saved tracks
When the second is played
Then only its row is aria-current and the player matches it
And a click half way along its waveform moves the row progress and the player elapsed time together

## Scenario: R85 music composer: no label wraps and 0 px delta idle to generating at 1440 and 375 @critical

# evidence: src/components/Studio, src/components/Song, src/components/Speech, src/components/Video

When Generate is pressed and progress is held
Then composer width and height, the action box and the action label are identical, and no button label wraps

## Scenario: R85 song composer: no label wraps and 0 px delta idle to generating at 1440 and 375 @critical

# evidence: src/components/Studio, src/components/Song, src/components/Speech, src/components/Video

When Generate is pressed and progress is held
Then composer width and height, the action box and the action label are identical, and no button label wraps

## Scenario: R85 speech composer: no label wraps and 0 px delta idle to generating at 1440 and 375 @critical

# evidence: src/components/Studio, src/components/Song, src/components/Speech, src/components/Video

When Generate is pressed and progress is held
Then composer width and height, the action box and the action label are identical, and no button label wraps

## Scenario: R85 video composer: no label wraps and 0 px delta idle to generating at 1440 and 375 @critical

# evidence: src/components/Studio, src/components/Song, src/components/Speech, src/components/Video

When Generate is pressed and progress is held
Then composer width and height, the action box and the action label are identical, and no button label wraps
And the video settings pills (Model, resolution, duration) keep the same one-line, nowrap and min-width rules at 1440

## Scenario: R85 studio frame: no label wraps and 0 px delta idle to generating at 1440 and 375 @critical

# evidence: src/pages/StudioFramePlayground.vue

When Generate is pressed on the frame
Then the same zero-delta and no-wrap rules hold

## Scenario: R86 music model picker: no empty band over 24 px and ProviderIcon marks @critical

# evidence: src/components/Studio/MediaModelPicker.vue

When the picker is open and each model is selected
Then no desktop pane has an empty band over 24 px and every mark is a ProviderIcon logo or glyph

## Scenario: R86 song model picker: no empty band over 24 px and ProviderIcon marks @critical

# evidence: src/components/Studio/MediaModelPicker.vue

When the picker is open and each model is selected
Then no desktop pane has an empty band over 24 px and every mark is a ProviderIcon logo or glyph

## Scenario: R86 speech model picker: no empty band over 24 px and ProviderIcon marks @critical

# evidence: src/components/Studio/MediaModelPicker.vue

When the picker is open and each model is selected
Then no desktop pane has an empty band over 24 px and every mark is a ProviderIcon logo or glyph

## Scenario: R86 video model picker: no empty band over 24 px and ProviderIcon marks @critical

# evidence: src/components/Studio/MediaModelPicker.vue

When the picker is open and each model is selected
Then no desktop pane has an empty band over 24 px and every mark is a ProviderIcon logo or glyph

## Scenario: R87 music with saved work: sticky bar above the player at scroll 0 and at the end of long content @critical

# evidence: src/components/Studio/StudioFrame.vue mobile-generate-bar

Given 375x812, a track in the player and long composer content
Then the bar with model pill, cost and Generate sits on top of the player, 44 px targets, at scroll 0 and at the end

## Scenario: R87 song with saved work: sticky bar above the player at scroll 0 and at the end of long content @critical

# evidence: src/components/Studio/StudioFrame.vue mobile-generate-bar

Given 375x812, a track in the player and long composer content
Then the bar with model pill, cost and Generate sits on top of the player, 44 px targets, at scroll 0 and at the end

## Scenario: R87 speech with saved work: sticky bar above the player at scroll 0 and at the end of long content @critical

# evidence: src/components/Studio/StudioFrame.vue mobile-generate-bar

Given 375x812, a track in the player and long composer content
Then the bar with model pill, cost and Generate sits on top of the player, 44 px targets, at scroll 0 and at the end

## Scenario: R87 video with saved work: sticky bar above the player at scroll 0 and at the end of long content @critical

# evidence: src/components/Studio/StudioFrame.vue mobile-generate-bar

Given 375x812, a track in the player and long composer content
Then the bar with model pill, cost and Generate sits on top of the player, 44 px targets, at scroll 0 and at the end

## Scenario: R87 studio frame with saved work: sticky bar above the player at scroll 0 and at the end @critical

# evidence: src/pages/StudioFramePlayground.vue

Given 375x812 and the default frame
Then the sticky bar sits on the player at scroll 0 and at the end

## Scenario: R87 empty heroes: Generate is reachable by scrolling @high

# evidence: src/components/Studio/StudioHero.vue

Given 375x812 and no saved work
Then each hero opens and Generate can be scrolled fully into view

## Scenario: R88 studio frame #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When the frame error state is opened
Then it says "No credits were used."

## Scenario: R88 music #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 song #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 speech #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 video #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 image-watermark #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 video-watermark #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 autocaption #error says "No credits were used." @critical

# evidence: src/components/Studio/StudioErrorState.vue

When a stubbed run fails
Then the error says "No credits were used." and the old copy is absent

## Scenario: R88 "No credits were charged." appears nowhere in the source @critical

# evidence: web, api and shared sources (tests excluded)

Then the old copy is in no source file

## Scenario: R89 structure strip is unclipped at 520 px and a scroller at 375 @critical

# evidence: src/components/Song/StructureStrip.vue

Given eight sections
Then at 1440 every tag and "Add" is unclipped in a 520 px column
And at 375 the row scrolls with a fade and scrolls the current tag into view

## Scenario: R90 voice strip fully visible at 1440x900 @critical

# evidence: src/components/Speech/VoiceStrip.vue

Given a full script
Then each voice card showing has name, traits, audition, selected ring and cast disc uncovered inside the column
And the same holds while a preview plays

## Scenario: R91 "Use model" stays on one line and the speech picker has no dead band @critical

# evidence: src/components/Studio/MediaModelDetails.vue

Given a priced script
Then "Use model" is one line with a minimum width and the details pane has voices, cost and no dead band

## Scenario: R92 composer column is 520 px on all five composers @critical

# evidence: src/components/Studio/StudioFrame.vue

Then the composer column is 520 px at 1440 and fits 375 without horizontal scroll

## Scenario: R93 video watermark layout: crop marks, filmstrip, size ruler, text and size only @critical

# evidence: src/pages/ToolVideoWatermark.vue

Given a clip and text
Then five filmstrip frames, the fixed-crop note and the size ruler show, with no position, opacity or drag control
And each filmstrip mark has the stage mark's relative height and corner insets, and the ruler mark is size/720 of the ruler

## Scenario: R94 video watermark preview intersects no control in #default and #success @critical

# evidence: src/components/Tools

Then neither the preview frame nor the overlay mark intersects a transport control

## Scenario: R95 image-watermark #settings-sheet at 375 @critical

# evidence: src/components/Tools/WatermarkPills.vue, src/components/Studio/BottomSheet.vue

Given 375x812
Then the inspector is replaced by pills and the settings pill opens the sheet

## Scenario: R95 video-watermark #settings-sheet at 375 @critical

# evidence: src/components/Tools/WatermarkPills.vue, src/components/Studio/BottomSheet.vue

Given 375x812
Then the inspector is replaced by pills and the settings pill opens the sheet

## Scenario: R95 autocaption #settings-sheet at 375 @critical

# evidence: src/pages/ToolAutocaption.vue

Given 375x812
Then caption style and language pills open the Captions sheet

## Scenario: R96 sketch sticky pill bar and #settings-sheet at 375 @critical

# evidence: src/pages/ToolSketchToImage.vue

Given 375x812
Then a pinned bar holds the pill and Generate, the rail stays on the stage and the pill opens the settings sheet

## Scenario: R96 sketch pill bar sits directly on the player while a track plays @critical

# evidence: src/pages/ToolSketchToImage.vue

Given a track is playing on Music
When Sketch is opened from the header and viewed at 375
Then the pill bar's bottom edge meets the player's top edge

## Scenario: R97 an empty tab shows no count and the header total equals the sum @critical

# evidence: src/components/Library/LibraryView.vue

Given 2 music and 1 speech asset
Then empty tabs show no count and the header reads 3

## Scenario: R98 each named track has one sleeve in row, detail, player and Media Session @critical

# evidence: src/stores/player.ts Media Session, src/components/Audio/CoverArt.vue

Given the three named tracks
Then each shows the same image in studio row, library row, detail, player and Media Session
