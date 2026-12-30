```gherkin
Feature: Managing items in the Library
  As a signed-in creator
  I want to favorite, rename, select and delete what I made
  So that my library stays organised

  # All saved items are seeded in-memory; every delete, rename, favorite and generation is stubbed.

  @critical
  # evidence: components/Library/LibraryView.vue toggleFavorite; utils/helpers.ts toggleImageFavorite; stores/history.ts favoriteMedia (R45)
  Scenario: favorite an image and a media asset persists across reload
    Given my library holds an image and a music track that are not favorites
    When I favorite both and reload the page
    Then both are still shown as favorites

  @critical
  # evidence: components/Library/InlineRename.vue; stores/history.ts renameMedia (R46)
  Scenario: inline rename persists and rejects empty
    Given my library holds a music track
    When I try to rename it to only spaces
    Then I am told the title can't be empty and nothing is saved
    When I rename it to a new title and reload the page
    Then the new title is shown

  @critical
  # evidence: components/Library/BulkBar.vue, ConfirmBulkDelete.vue; utils/helpers.ts bulkDeleteHistoryItems (R47)
  Scenario: select 3 mixed items and bulk delete with a partial-failure toast
    Given my library holds a track, a video and an image
    And deleting images fails
    When I select all three and confirm the delete
    Then I am told 1 item could not be deleted
    And only the image remains, also after a reload

  @critical
  # evidence: composables/useLibraryBulk.ts, components/Library/LibraryView.vue confirm delete; stores/player.ts closeIfPlaying (R79)
  Scenario: deleting the playing track closes the player
    Given a track is playing
    When I delete that track
    Then playback stops and the player closes

  @critical
  # evidence: composables/useLibraryBulk.ts confirmDelete; stores/player.ts closeIfPlaying (R79)
  Scenario: bulk deleting the playing track closes the player
    Given a track is playing
    When I select it and bulk delete it
    Then playback stops and the player closes

  @high
  # evidence: stores/player.ts updateTrackMeta (R80)
  Scenario: renaming the playing track updates the player title
    Given a track is playing
    When I rename that track
    Then the player and the system media controls show the new title while it keeps playing

  @high
  # evidence: components/Library/rowMenu.ts, VisualGrid.vue (R46, R49)
  Scenario: image has no rename action or double-click edit
    Given my library holds an image and a music track
    When I open the image's actions and double-click the image
    Then no rename is offered for the image
    And the music track can still be renamed by double-click

  @critical
  # evidence: components/Library/TrackDetailPanel.vue revealHeading (R46)
  Scenario: double-click renames a track on a phone
    Given a phone-sized screen showing several tracks, on the All tab or the Music tab
    When I double-click a track title, with or without a short pause between the clicks
    Then the title becomes an edit field and my new title is saved

  @high
  # evidence: components/Library/TrackDetailPanel.vue revealHeading (R46)
  Scenario: double-click renames a track below open details
    Given the details of a track higher in the list are open
    When I double-click the title of a track below it
    Then that title becomes an edit field

  @high
  # evidence: components/Library/TrackDetailPanel.vue revealHeading (R46)
  Scenario: one click on a phone opens the details at once and brings them into view
    Given a phone-sized screen showing several tracks
    When I click a track title once
    Then its details open without a wait and their heading scrolls into view

  @high
  # evidence: components/Library/TrackRow.vue track-row-error (R82)
  Scenario: failing audio URL shows "Couldn't load audio" and Retry
    Given one track's audio cannot be loaded and another one can
    When I play the broken track
    Then it shows "Couldn't load audio" with Retry and the other track still plays
    When the audio becomes available and I retry
    Then the error is gone

  @high
  # evidence: components/Library/TrackRow.vue track-row-title (R83)
  Scenario: a very long title is truncated with the full text in title
    Given my library holds a track with a 120 character title and one with a short title
    When I view the library
    Then the long title is cut off, its full text is available as a tooltip, and its row is no taller

  @high
  # evidence: composables/useStudioRun.ts, useMediaJob.ts; pages/Music.vue JobRow (R81)
  Scenario: returning to a studio with a running mocked job shows its pending row
    Given I started a music generation that is still running
    When I leave the Music studio and come back
    Then the pending row for that job is shown again

  @high
  # evidence: components/Library/SelectCheck.vue, BulkBar.vue, ConfirmBulkDelete.vue (R47)
  Scenario: keyboard-only select and delete
    Given my library holds two tracks
    When I select one and delete it using only the keyboard
    Then only the other track remains and focus stays in the library

  @high
  # evidence: stores/history.ts patchMedia rollback (R45, R46)
  Scenario: a failed rename restores the old title with a message
    Given saving changes to my track fails
    When I rename it
    Then the old title comes back and I am told the rename failed

  @medium
  # evidence: components/Library/LibraryEmpty.vue
  Scenario: deleting the last item shows the empty library
    Given my library holds a single track
    When I delete it
    Then the empty library is shown, also after a reload

  @high
  # evidence: composables/useLibraryBulk.ts, components/Library/LibraryView.vue (R47)
  Scenario: Esc leaves select mode with nothing selected
    Given I pressed Select and ticked nothing, or unticked the only item
    When I press Esc
    Then select mode ends and focus stays in the library

  @high
  # evidence: components/Dashboard/Canvas/HistoryFullNote.vue (R52)
  Scenario: the history note on Create is readable and Upgrade answers focus and press
    Given my image history is full or almost full
    When I open Create in the light or dark theme
    Then the warning and Upgrade have at least 4.5:1 contrast and Upgrade shows focus and press states

  @high
  # evidence: components/History/ImageActionButtons.vue
  Scenario: image tile buttons and their More menu match the Library on Create and Account favorites
    Given I have a favorite image
    When I focus its buttons and open More
    Then focus shows the copper ring, the menu opens with the Library menu motion and Delete is readable

  @high
  # evidence: components/History/ImageActionButtons.vue, Dashboard/Feed/UserGenerationsGrid.vue
  Scenario: the image tile More menu works from the keyboard on Create and Account favorites
    Given I have a favorite image
    When I open More with Enter or Space
    Then focus moves to the first item, and arrows, Home and End move between items
    And Esc, Tab, Copy link and cancelling Delete all return focus to More actions

  @high
  # evidence: components/History/ImageActionButtons.vue, utils/focus.ts
  Scenario: deleting image tiles by keyboard keeps focus among them on Create and Account favorites
    Given I have three favorite images
    When I delete them one by one from their More menus
    Then focus moves to the next tile, then the previous one, then the region around them

  @high
  # evidence: utils/helpers.ts (deleteImage)
  Scenario: a failed tile delete says so on Create and Account favorites
    Given deleting an image fails
    When I confirm Delete on its tile
    Then I see "Could not delete. Please try again." and the tile keeps focus

  @high
  # evidence: composables/useMenuKeys.ts, components/Library/RowMenu.vue
  Scenario: keyboard steps scroll a short row menu
    Given the row menu is taller than a short screen
    When I move through it with the arrow keys and Home
    Then the focused item is never clipped or behind Delete

  @medium
  # evidence: components/Library/BulkBar.vue, SelectCheck.vue, LibraryView.vue (M12, M14)
  Scenario: the album button fades its hover like Download
    Given an image is selected in the Library
    When I hover the album button
    Then its background fades in like Download, and reduced motion fades keep the shared easing
```
