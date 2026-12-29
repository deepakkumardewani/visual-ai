# Video watermark tool

# evidence: src/pages/ToolVideoWatermark.vue (/tools/video-watermark), src/components/Tools/ToolVideoStage.vue, VideoMark.vue, WatermarkFilmstrip.vue, SizeRuler.vue, StageTransport.vue, VideoWatermarkForm.vue, ToolSettingsSheet.vue, src/composables/useVideoToolRun.ts, packages/shared/src/models/media-limits.ts VIDEO_WATERMARK_PLACEMENT

# harness: the paid POST /generate/tools/video-watermark is intercepted by MediaGenerationStub with paidCallGuard on; the library is stubbed in memory and /media/uploads is answered by the spec. The source and result are a 1280x720, 4 s clip (e2e/fixtures/assets/watermark-source.webm)

## @critical preview rect intersects no control rect in #default and #success at 1440 light and dark

# evidence: ToolVideoStage.vue (transport below the frame, R94), StageTransport.vue, VideoMark.vue

Given a video on the stage with a watermark text, at 1440 wide
Then in light and in dark the preview and the mark touch no play button, scrubber, time label or fullscreen icon
And the mark sits inside the frame, 10 px of the video from its bottom right corner
When the user presses Watermark and the finished video is on the stage
Then in light and in dark the preview still touches no transport control

## @critical no draggable position, corner grid or opacity control is rendered

# evidence: VideoWatermarkForm.vue, VideoMark.vue, VideoWatermarkRequestSchema (text and size only)

Given a video and a text
Then the inspector offers one text field and one size field and nothing else to set
When the user drags across the mark
Then the mark stays where it was
When the user presses Watermark
Then the request carries only the upload, the text, the size and the job id

## @high filmstrip shows 4-5 frames and persists in success

# evidence: WatermarkFilmstrip.vue, SizeRuler.vue

Given a video and a text
Then five frames of the video are shown under the stage, each carrying the mark, and choosing one moves the video there
When the run succeeds
Then the five frames stay, taken from the finished video, with no overlaid mark

## @high 375 Settings sheet

# evidence: ToolVideoWatermark.vue pills, ToolSettingsSheet.vue, BottomSheet.vue

Given a 375 px wide screen with a video on the stage
Then the Text, Size and Settings pills and the Watermark action with its cost are shown, and no inline inspector
When the user opens Settings
Then a bottom sheet with a grab handle holds the text field and the size field
And what is set there shows on the pills and the video after Done

## @high a failed run says no credits were used and keeps the video and text

# evidence: ToolStage.vue failure card, ToolVideoWatermark.vue editAfterError()

Given a video and a text
When the run fails and the user chooses "Edit watermark"
Then the error said "No credits were used.", and the video and text are still there with the text field focused

## @medium first run shows the drop zone with the action blocked

# evidence: useStudioLayout.ts hero state, useVideoToolRun.ts disabledReason

Given the user has no watermarked videos
Then the stage is a drop zone, Watermark is disabled and the reason is "Add a video first."

## @high keyboard focus stays on the stage through a first run that fails

# evidence: StudioFrame.vue restoreFocus(), useStageFocus.ts

Given a first visit with no earlier output and a complete form
When the user starts the run from the keyboard and it fails
Then focus is on the stage while it runs and after it fails, never on the page body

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
When the user presses "Download" on the result toast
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
