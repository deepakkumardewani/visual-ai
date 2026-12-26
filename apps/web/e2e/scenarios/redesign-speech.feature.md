# Speech studio voices and audition

# evidence: src/pages/SpeechStudio.vue (/audio/speech), src/components/Speech/SpeechComposer.vue, VoiceStrip.vue, VoiceCard.vue, VoiceMiniCard.vue, src/composables/useVoicePreview.ts, src/utils/voiceSamples.ts, voiceTraits.ts, src/components/Studio/MediaModelPicker.vue, MediaModelDetails.vue, e2e/fixtures/media.ts

# harness: every paid POST is intercepted by MediaGenerationStub with paidCallGuard on; the library is stubbed in memory, flags are stubbed on, the voice manifest module is rewritten per test and /voice-samples/\* serves a silent clip built in memory

## @critical stubbed manifest voice plays through the bottom player with zero generate or TTS requests

Given the manifest lists a clip for Dennis
When the user presses Preview Dennis
Then the bottom player plays that clip as "Voice preview", the cast voice does not change, and no generate or TTS request is made

## @critical voice without a manifest entry is disabled with "Preview not available"

Given the manifest lists a clip for Dennis only
Then the audition of Alex is disabled with the hint "Preview not available" while Dennis stays enabled

## @high empty manifest renders and every audition is disabled

Given an empty manifest
Then the voice strip shows its four Inworld voices and every audition is disabled

## @high selected voice id reaches the speech request unchanged

When the user casts a voice and generates
Then the speech request carries the catalog voice id, not its display name

## @high voice strip fully visible at 1440x900

Given a long script, with and without a voice preview playing
Then every visible voice card shows its name, traits, audition button and selection above the Generate bar, unclipped

## @high "Use model" on one line at 1440 and 375

When the model picker is open
Then "Use model" is a single unclipped line inside the viewport

## @high the speech model picker details pane shows mini voice cards and live cost with no empty band over 24 px

Given a 1,000 character script
When the user highlights a speech model in the picker
Then the details pane lists its voices and this script's cost, with no vertical gap over 24 px
