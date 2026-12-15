# Track rows, grid and detail panel

# evidence: src/components/Library/TrackRow.vue, VisualGrid.vue, LibraryView.vue, TrackDetailPanel.vue, RowMenu.vue, PendingRow.vue; e2e/support/mediaAssetSeed.ts (fixture tracks, long title, 404 audio, fixture MP3)

# harness: needs a route that mounts LibraryView (none exists yet; see report). Every test installs the media generation stub, keeps paidCallGuard on and asserts no paid POST.

## @critical Clicking play on a row loads it in the player and exactly one row has aria-current matching the player title.

## @critical A failing audio URL shows "Couldn't load audio" with Retry.

## @high The waveform shows a placeholder, then real peaks for the fixture MP3.

## @high A long title ellipsizes with the full text in the title attribute.

## @high Row menu actions work and focus returns to the opening control.

## @high Each fixture track has an identical sleeve in the row, detail panel and player.
