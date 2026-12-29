# Image watermark tool

# evidence: src/pages/ToolImageWatermark.vue (/tools/image-watermark), src/components/Tools/WatermarkStage.vue, WatermarkForm.vue, WatermarkPills.vue, ToolSettingsSheet.vue, ToolStage.vue, ToolDropZone.vue, ToolResultPanel.vue, src/composables/useToolVideoUpload.ts, e2e/fixtures/media.ts

# harness: the paid POST /generate/tools/image-watermark is intercepted by MediaGenerationStub with paidCallGuard on; the library is stubbed in memory and /media/uploads is answered by the spec

## @critical upload, generate (mocked) and output appears in the pane

# evidence: ToolImageWatermark.vue generate(), ToolResultPanel.vue

Given the pane holds one earlier watermarked image
When the user uploads a photo, sets the text, position, size and opacity, and presses Watermark
Then one request carries those settings, the finished file is shown against the original, and it joins the pane as the selected output

## @high live preview follows controls and drag snaps to an anchor

# evidence: WatermarkStage.vue, AnchorGrid.vue, watermarkGeometry.ts

Given a photo on the stage
When the user types a text and changes size and opacity
Then the mark on the photo follows at once, and Before shows the bare photo
When the user drags the mark near the top left corner and lets go
Then the mark settles on the top left anchor

## @high 375 shows the pill bar and Settings opens the bottom sheet with no inline inspector

# evidence: WatermarkPills.vue, ToolSettingsSheet.vue, BottomSheet.vue

Given a 375 px wide screen with a photo on the stage
Then the Text, Position and Settings pills and the Watermark action with its cost are shown, and no inline inspector
When the user opens Settings
Then a bottom sheet with a grab handle holds the text field, the nine positions and both sliders
And what is typed there shows on the Text pill and the photo after Done

## @high file validation copy unchanged

# evidence: useToolVideoUpload.ts VIDEO_UPLOAD_RULES['tool-image']

Given the drop zone states "JPG, PNG or WEBP, up to 5 MB"
When the user picks a file of another type, or an image over 5 MB
Then "Choose a JPG, PNG or WEBP image." or "Image must be 5 MB or smaller." is shown, nothing is attached and nothing is sent

## @high a failed run says no credits were used and keeps the photo and text

# evidence: ToolStage.vue failure card, ToolImageWatermark.vue editAfterError()

Given a photo and a text
When the run fails and the user chooses "Edit watermark"
Then the error said "No credits were used.", and the photo and text are still there with the text field focused

## @medium first run shows the drop zone with the action blocked

# evidence: useStudioLayout.ts hero state, ToolImageWatermark.vue disabledReason

Given the user has no watermarked images
Then the stage is a drop zone, Watermark is disabled and the reason is "Add an image first."

## @high keyboard focus stays on the stage through a first run that fails, at 1440 and 375

# evidence: StudioFrame.vue restoreFocus(), useStageFocus.ts

Given a first visit with no earlier output and a complete form
When the user starts the run from the keyboard and it fails
Then focus is on the stage while it runs and after it fails, never on the page body

## @high dismissing a notice moves keyboard focus to the stage

# evidence: useStageFocus.ts notices, ToolStage.vue notice slot

Given a notice that a file was not found, or that a result was not saved
When the user presses its Dismiss button from the keyboard
Then focus goes to the stage, or to "Choose a file" when the stage is empty

## @high Download on the result toast gives keyboard focus back, at 1440 and 375

# evidence: Toast.vue giveFocusBack()

Given a finished watermark and its toast with Download
When a keyboard user moves to Download and presses it
Then the toast closes and focus is back on the control it came from, never on the page body

## @high closing a sheet opened before the page finished loading returns focus to its pill

# evidence: BottomSheet.vue returnFocus(), StudioFrame.vue

Given a 375 px wide screen with the settings sheet opened while the page is still loading
When loading finishes with no outputs, so the page behind the sheet is rebuilt, and the user presses Done
Then focus is on a settings pill, never on the page body

## @high only deleting the output on the stage takes it off, at 1440 and 375

# evidence: LibraryView.vue `deleted`, ToolImageWatermark.vue forget(), useDeleteDialog.ts

Given a finished output on the stage and an earlier one in the pane
When deleting the finished one fails, or the earlier one is deleted
Then the finished one stays on the stage
When the finished one is deleted
Then the photo is back in the editor and no toast offers the deleted file
And focus is on the next output, or on the pane heading when none is left

## @high deleting an earlier output that is open empties the stage

# evidence: ToolImageWatermark.vue forget()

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

Given a finished image the server had no room to store, and a file host that refuses the first request
Then the notice says "this image wasn't saved"
When the user presses "Download image" on it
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
