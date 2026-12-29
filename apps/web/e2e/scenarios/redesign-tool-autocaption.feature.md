# Autocaption tool

# evidence: src/pages/ToolAutocaption.vue (/tools/autocaption), src/components/Tools/CaptionOverlay.vue, CaptionResult.vue, TranscriptList.vue, ToolVideoStage.vue, StageTransport.vue, ToolSettingsSheet.vue, src/composables/useVideoToolRun.ts, src/utils/transcript.ts

# harness: the paid POST /generate/tools/autocaption is intercepted by MediaGenerationStub with paidCallGuard on; the library is stubbed in memory and /media/uploads is answered by the spec. The source and result are a 1280x720, 4 s clip (e2e/fixtures/assets/watermark-source.webm) with no captions in its pixels, so "burned in" is shown by the finished file playing on the stage with no overlay. The transcript is a word-level JSON answered by the spec

## @critical generate (mocked) shows burned-in captions and transcript

# evidence: ToolAutocaption.vue media slot, CaptionResult.vue, transcript.ts joinWords

Given a video on the stage, with a sample caption preview over it
When the user presses Add captions
Then the request carries only the upload and the job id
And the finished video is on the stage, marked "Captioned", with no preview drawn over it
And the transcript shows each line with its time, with transcript and video downloads

## @high clicking a transcript line seeks the video

# evidence: TranscriptList.vue, useStagePlayback.ts seek()

Given a finished captioned video with its transcript
When the user chooses a later line, then an earlier one
Then the video moves to that line's time and only that line is marked "Now"

## @high 375 Settings sheet holds caption style and language

# evidence: ToolAutocaption.vue pills and CAPTION_FACTS, ToolSettingsSheet.vue

Given a 375 px wide screen with a video on the stage
Then the caption style, language and Settings pills and the Add captions action with its cost are shown, and no inline inspector
When the user opens Settings
Then a bottom sheet with a grab handle states the caption style and the language, with nothing to choose
And Done closes it

## @high a failed run says no credits were used and keeps the video

# evidence: ToolStage.vue failure card, ToolAutocaption.vue

Given a video on the stage
When the run fails and the user chooses "Back to your video"
Then the error said "No credits were used.", and the video is still there ready to run again

## @high an earlier captioned video reopens with its transcript

# evidence: ToolResultPanel.vue, useVideoToolRun.ts open()

Given a saved captioned video from an earlier visit
When the user opens it from "Captioned before"
Then it is on the stage and its transcript is shown, without a new run

## @medium first run shows the drop zone with the action blocked

# evidence: useStudioLayout.ts hero state, useVideoToolRun.ts disabledReason

Given the user has no captioned videos
Then the stage is a drop zone, Add captions is disabled and the reason is "Add a video first."

## @high keyboard focus stays on the stage through a first run that fails

# evidence: StudioFrame.vue restoreFocus(), useStageFocus.ts

Given a first visit with no earlier output and a complete form
When the user starts the run from the keyboard and it fails
Then focus is on the stage while it runs and after it fails, never on the page body

## @high replacing the video from the keyboard keeps focus on its button, at 1440 and 375

# evidence: ToolSourceFile.vue isLocked

Given a video on the stage
When a keyboard user presses Replace video and chooses another file
Then focus stays on Replace video while the file uploads and afterwards
And pressing it again during the upload does not open the file picker

## @high a refused replacement says why beside the file it kept, at 1440 and 375

# evidence: ToolSourceFile.vue refusal, ToolAutocaption.vue hint slot

Given a video on the stage
When the user presses Replace video and chooses a file that is not a video
Then the reason is announced next to the video field, inside the settings sheet at 375
And the first video is kept
And at 375 the reason is still under the stage once the sheet is closed

## @high the output menu offers only actions that do something here

# evidence: rowMenu.ts FEATURES_WITHOUT_REUSE, RowMenu.vue targets

Given an earlier captioned video
When the user opens its menu
Then it is named as an Autocaption output and can be sent to Video watermark
And it offers neither Reuse nor Use in Autocaption

## @high only deleting the output on the stage takes it off, at 1440 and 375

# evidence: LibraryView.vue `deleted`, useVideoToolRun.ts forget(), useDeleteDialog.ts

Given a finished output on the stage and an earlier one in the pane
When deleting the finished one fails, or the earlier one is deleted
Then the finished one stays on the stage
When the finished one is deleted
Then the source video is back and no toast offers the deleted file
And focus is on the next output, or on the pane heading when none is left

## @high deleting an earlier output that is open empties the stage

# evidence: useVideoToolRun.ts forget()

Given nothing on the stage but an earlier output opened from the pane
When the user deletes it
Then the stage shows the drop zone and focus is on the pane heading

## @high a refused download says so and can be tried again, at 1440 and 375

# evidence: useOutputDownload.ts

Given a finished output and a file host that refuses the first request
When the user presses "Download" on the result toast, or "Video" in the caption panel,
Then a toast reads "Could not download the file." with "Try again"
And "Try again" downloads the file

## @high a result that was not saved can be tried again, at 1440 and 375

# evidence: UnsavedResultNotice.vue, ToolUnsavedNotice.vue, useOutputDownload.ts

Given a finished video the server had no room to store, and a file host that refuses the first request
Then the notice says "this video wasn't saved"
When the user presses "Download video" on it
Then a toast reads "Could not download the file." with "Try again"
And "Try again" downloads the file and the notice stays

## @critical only a confirmed discard drops a result that was not saved

# evidence: ToolUnsavedNotice.vue, stores/unsavedResults.ts

Given a finished result the server had no room to store
When the user changes the source, runs again, or leaves the page and comes back
Then the notice still offers its download, and an older unsaved result keeps its own row
When the user closes the notice
Then a dialog asks first, "Keep" and Escape change nothing, and "Discard" removes that result only

## @critical a reload keeps a result that was not saved, for its owner only

# evidence: stores/unsavedResults.ts, stores/unsavedResultsStorage.ts, ToolUnsavedNotice.vue

Given a finished result the server had no room to store
When the page reloads, as it does on the return from checkout
Then the notice still offers its download until about an hour after it was made
And every row, button and discard dialog names the time that result was made
But another user signing in on the same tab does not see it
And once the hour is over the notice says it can no longer be downloaded and offers only to close
