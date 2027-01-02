# Cross-screen sweep: motion, accessibility, responsive and unchanged requests

# evidence: src/router/index.ts, src/components/Studio/{StudioFrame,StudioHero,PillButton,MediaModelPicker}.vue, src/components/Audio/MiniPlayer.vue, src/pages/{Music,SongStudio,Speech,Video,ToolImageWatermark,ToolVideoWatermark,ToolAutocaption,ToolSketchToImage}.vue; payload literals checked against the composers at 4ec2a38

# harness: seeded QA user, MediaGenerationStub or GenerationStub answers every paid POST, paidCallGuard stays on. The nine screens are the eight studios and Library (SPEC "Screens in scope").

# accessibility: no axe package (new dependency is ask-first), so role and aria snapshot checks plus an in-page audit of names, alt text, ids and hidden focusable controls

## @critical the motion probe records transform motion when reduced motion is not requested

## @critical reduced motion: no transform motion on Song and its state still changes

## @critical reduced motion: no transform motion on Music and its state still changes

## @critical reduced motion: no transform motion on Speech and its state still changes

## @critical reduced motion: no transform motion on Video and its state still changes

## @critical reduced motion: no transform motion on Image watermark and its state still changes

## @critical reduced motion: no transform motion on Video watermark and its state still changes

## @critical reduced motion: no transform motion on Autocaption and its state still changes

## @critical reduced motion: no transform motion on Sketch and its state still changes

## @critical reduced motion: no transform motion on Library and its state still changes

## @critical keyboard only: reach every pill on Music, Escape returns focus and Use model picks

## @critical keyboard only: reach every pill on Speech, Escape returns focus and Use model picks

## @critical keyboard only: reach every pill on Video, Escape returns focus and Use model picks

## @critical keyboard only: reach every pill on Song and Escape returns focus

## @critical keyboard only: reach every pill on Sketch and Escape returns focus

## @critical keyboard only: change Library tab with arrows, select and bulk delete

## @critical keyboard only: play a track and seek in the player

## @high 375: Song has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Music has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Speech has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Video has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Image watermark has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Video watermark has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Autocaption has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Sketch has no side scroll, 44 px targets and Generate clear of the player

## @high 375: Generate on the empty Video studio scrolls clear of the player

## @high 375: Library has no side scroll and 44 px tabs and player control

## @high 375: the Play control on a Library track row is a 44 px target

## @high 375: the Library Select toggle is a 44 px target

## @high accessibility: Song has named controls, alt text, unique ids and its landmarks

## @high accessibility: Music has named controls, alt text, unique ids and its landmarks

## @high accessibility: Speech has named controls, alt text, unique ids and its landmarks

## @high accessibility: Video has named controls, alt text, unique ids and its landmarks

## @high accessibility: Image watermark has named controls, alt text, unique ids and its landmarks

## @high accessibility: Video watermark has named controls, alt text, unique ids and its landmarks

## @high accessibility: Autocaption has named controls, alt text, unique ids and its landmarks

## @high accessibility: Sketch has named controls, alt text, unique ids and its landmarks

## @high accessibility: Library has named controls, alt text, unique ids and its landmarks

## @high accessibility: the header user menu button has a name when the user has no avatar

## @high contrast: the Song hero composer and pills meet AA in light

## @high contrast: the Song hero composer and pills meet AA in dark

## @high contrast: the Music hero composer and pills meet AA in light

## @high contrast: the Music hero composer and pills meet AA in dark

## @high contrast: the Speech hero composer and pills meet AA in light

## @high contrast: the Speech hero composer and pills meet AA in dark

## @high contrast: the Video hero composer and pills meet AA in light

## @high contrast: the Video hero composer and pills meet AA in dark

## @high contrast: the Image watermark hero composer and pills meet AA in light

## @high contrast: the Image watermark hero composer and pills meet AA in dark

## @high contrast: the Video watermark hero composer and pills meet AA in light

## @high contrast: the Video watermark hero composer and pills meet AA in dark

## @high contrast: the Autocaption hero composer and pills meet AA in light

## @high contrast: the Autocaption hero composer and pills meet AA in dark

## @high contrast: the Sketch hero composer and pills meet AA in light

## @high contrast: the Sketch hero composer and pills meet AA in dark

## @high unchanged request: Song posts the same path and payload as before the redesign

## @high unchanged request: Music posts the same path and payload as before the redesign

## @high unchanged request: Speech posts the same path and payload as before the redesign

## @high unchanged request: Video posts the same path and payload as before the redesign

## @high unchanged request: Image watermark posts the same path and payload as before the redesign

## @high unchanged request: Video watermark posts the same path and payload as before the redesign

## @high unchanged request: Autocaption posts the same path and payload as before the redesign

## @high unchanged request: Sketch posts the same path and payload as before the redesign
