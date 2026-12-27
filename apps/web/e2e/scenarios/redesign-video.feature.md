# Video studio stage (T4.5)

All paid POSTs are answered by MediaGenerationStub; no real generation runs.

```gherkin
Feature: Video studio stage
  As a signed-in creator
  I want to set up a shot, watch it render and play it on one stage
  So that making a video never moves me around the page

  Background:
    Given I have one saved video

  # evidence: pages/Video.vue, components/Video/{VideoStage,VideoJobCard,VideoResult}.vue
  @critical
  Scenario: text-to-video mocked job shows progress in the stage then plays the result
    Given I am on the Video studio with a prompt written
    When I generate the video
    Then the progress of the job is shown inside the stage
    And once the job finishes the result plays on the same stage

  # evidence: components/Video/VideoResult.vue (player.pause on play, pause on player status)
  @critical
  Scenario: starting a video pauses the audio player and the reverse
    Given a saved audio track is playing in the bottom player
    When I play the video on the stage
    Then the audio is paused while the video plays
    And when I resume the audio the video is paused while the audio plays

  # evidence: components/Studio/StudioFrame.vue (studio-compose)
  @high
  Scenario: Video composer column is 520 px at 1440
    Given my window is 1440 px wide
    When I open the Video studio
    Then the composer column is 520 px wide

  # evidence: components/Video/DraftToggle.vue, pages/Video.vue (draftSaving)
  @high
  Scenario: Try cheap first shows saved credits
    Given I am on the Video studio with the default model
    Then Try cheap first is on and shows 15 saved credits on a 5 credit draft
    And turning it off prices the full render at 20 credits

  # evidence: components/Video/{ImageInput,AttachedFile}.vue, pages/Video.vue (buildBody)
  @medium
  Scenario: image input mode attaches a file
    Given I am on the Video studio with a prompt written
    When I attach a start image in the Image input
    Then the file is shown as attached
    And it is sent with the generate request

  # evidence: components/Video/VideoStage.vue (error), components/Studio/StudioErrorState.vue
  @high
  Scenario: a failed render reports no charge inside the stage
    Given I am on the Video studio with a prompt written
    When the render fails
    Then the stage says no credits were used
    And "Edit prompt" brings my saved video back to the stage
```
