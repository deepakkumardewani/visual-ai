# Sketch to image tool

# evidence: src/pages/ToolSketchToImage.vue (/tools/sketch), src/components/Tools/SketchPaperStage.vue, SketchUpload.vue, SketchOverlay.vue, SketchToolbar.vue, SketchRecent.vue, ToolSettingsSheet.vue, src/composables/useSketchInput.ts, useSketchRun.ts, src/utils/downscaleImage.ts

# harness: the paid POST /generate/image and /progress are answered by GenerationStub with paidCallGuard on; /generate/reference-images and the media library are answered by the spec; the profile history and balance are replaced in the browser only

## @critical PNG, JPG and WEBP fixtures each produce a mocked generation whose request carries the uploaded file, not the canvas

# evidence: ToolSketchToImage.vue generate(), useSketchInput.ts toFile(), stores/generate.ts uploadReferenceImagesForGenerate()

Given a drawn sketch and, on Upload, a PNG, JPG or WEBP image
When the user describes the picture and presses Generate
Then the reference upload carries that image byte for byte, one generation is requested with it, and the result is shown

## @critical GIF and over-limit files rejected with existing copy

# evidence: useSketchInput.ts uploadProblem(), useToolVideoUpload.ts VIDEO_UPLOAD_RULES['tool-image']

Given the Upload side, empty or with an accepted image
When the user gives it a GIF or an image over 5 MB
Then "Choose a JPG, PNG or WEBP image." or "Image must be 5 MB or smaller." is shown, the previous input stays and nothing is sent

## @high a 6000 px image is sent downscaled to at most SKETCH_CANVAS_SIZE

# evidence: utils/downscaleImage.ts

Given a 6000 x 3000 image on Upload
When the user generates
Then the file sent is 1024 x 1024 with the picture letterboxed on white

## @high Draw/Upload switching keeps both inputs; Clear and Remove are scoped

# evidence: useSketchInput.ts, SketchOverlay.vue, SketchToolbar.vue, SketchUpload.vue

Given a drawing and an uploaded image
When the user switches between Draw and Upload
Then each side still has its content
And Clear canvas removes only the drawing, and Remove image removes only the upload

## @high session sketch results listed first

# evidence: SketchRecent.vue groupsOf(), stores/history.ts addSketchResult()

Given earlier images, dated after the new one
When a sketch is generated
Then "This session" lists it first and the others follow under "Earlier"

## @high 375 sticky pill bar and sheet

# evidence: ToolSketchToImage.vue DefineMobileBar, ToolSettingsSheet.vue

Given a 375 px wide screen
Then the Style pill and Generate stay in view while the page scrolls, with no inline inspector and the tool rail on the paper
And Style opens a bottom sheet with strength and model, in light and dark

## @high nothing covers the drawing square on a phone, at 375x812 and 375x667

# evidence: SketchPaperStage.vue, SketchCanvas.vue, ToolStage.vue --paper-max-height, SketchModeSwitch.vue

Given a phone screen, with the referral banner shown or hidden
Then the Draw / Upload switch sits beside the heading and the tool rail below the square, neither over it
And a line can start near the top and the bottom edge of the square
And resizing the paper leaves the drawing as it was

## @medium a file that cannot be decoded says so and attaches nothing

# evidence: utils/downscaleImage.ts UNREADABLE_IMAGE_COPY, SketchUpload.vue

Given a damaged PNG
When the user picks it
Then "Couldn't read this image" is shown and Generate stays disabled

## @high keyboard focus stays on the stage through a first run that fails, at 1440 and 375

# evidence: StudioFrame.vue restoreFocus(), useStageFocus.ts

Given a first visit with no earlier output and a complete form
When the user starts the run from the keyboard and it fails
Then focus is on the stage while it runs and after it fails, never on the page body

## @high only deleting the output on the stage takes it off, at 1440 and 375

# evidence: LibraryView.vue `deleted`, ToolSketchToImage.vue forget(), useDeleteDialog.ts

Given a finished output on the stage and an earlier one in the pane
When deleting the finished one fails, or the earlier one is deleted
Then the finished one stays on the stage
When the finished one is deleted
Then the drawing is back and no toast offers the deleted file
And focus is on the next output, or on the pane heading when none is left

## @high deleting an earlier output that is open empties the stage

# evidence: ToolSketchToImage.vue forget()

Given nothing on the stage but an earlier output opened from the pane
When the user deletes it
Then the stage shows the empty canvas and focus is on the pane heading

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

## @high recent images start below the tool, at 640, 767 and 768px wide

# evidence: StudioFrame.vue KEEP_HEIGHT_CLASS

Given twelve earlier images and a 900px tall window
Then "Recent images" starts below the paper, the tool rail and the prompt
And the last image can be scrolled into view while the Generate bar stays at the foot
