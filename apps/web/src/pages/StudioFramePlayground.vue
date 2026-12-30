<script setup lang="ts">
/**
 * Dev-only full-viewport harness for StudioFrame (/dev/studio-frame?state=...). Drives every
 * mockup state with fixture content and the real compact player, so independent scrolling and
 * the player offset can be checked. Generate in the hero runs the live dock (M18/M19);
 * `?state=loading&resolve=hero|split` resolves the quiet load after a beat (M20).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import StudioFrameDemoComposer from '@/components/dev/StudioFrameDemoComposer.vue';
import StudioFrameDemoLibrary from '@/components/dev/StudioFrameDemoLibrary.vue';
import JobProgress from '@/components/Studio/JobProgress.vue';
import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import { STUDIO_TAB, type StudioTab } from '@/components/Studio/studioFrameTokens';
import StudioHero from '@/components/Studio/StudioHero.vue';

import { useStudioLayout } from '@/composables/useStudioLayout';

import { useAppStore } from '@/stores/app';
import { usePlayerStore } from '@/stores/player';
import { useUserStore } from '@/stores/user';

import { LIBRARY_PATH } from '@/utils/dashboardRoutes';
import { coverSeedOf } from '@/utils/coverArt';
import { MEDIA_FIXTURE_TRACKS } from '@/utils/mediaFixtures';

const RESOLVE_DELAY_MS = 1200;
const SAMPLE_RATE = 8000;
const GENERATE_COST = 4;
const DEMO_CREDITS = 1075;
const PLAYGROUND_STUDIO = 'music';
const SEEDED_PROMPT =
  'Slow lo-fi hip hop for a rainy evening, dusty Rhodes chords, soft vinyl crackle, brushed drums around 80 BPM';
const HERO_TRIES = [
  'Rainy lo-fi study beat',
  'Bollywood brass fanfare',
  'Calm sitar for a yoga intro',
];
const RECENT_PROMPTS = [
  'Synthwave, analog arpeggios, gated reverb drums, 110 BPM',
  'Tense cinematic strings, pulsing low brass, trailer build',
  'Acoustic bossa nova, nylon guitar, brushed snare, light shaker',
];
const FIRST_TAKE_ELAPSED_MS = 3000;
const COMPOSING_ELAPSED_MS = 42000;
const SAVED_TOAST = 'Saved to your Library';
// Long enough to inspect the success state; the app's own toasts keep their default.
const SAVED_TOAST_HOLD_MS = 8000;
const SAVED_TOAST_ACTION = 'Open';
const ERROR_MESSAGE = 'Stable Audio timed out while mastering “Night bus, 90 BPM”.';

const route = useRoute();
const router = useRouter();
const player = usePlayerStore();
const appStore = useAppStore();
const userStore = useUserStore();

const requested = computed(() => String(route.query.state ?? 'default'));
const resolveTo = route.query.resolve;
const isLoadingState = requested.value === 'loading';
// The real layout logic decides loading / hero / split and whether the hero intro plays.
const loadComplete = ref(!isLoadingState);
const isFirstTake = requested.value === 'settling';
const generationsCount = ref(
  requested.value === 'empty' || isFirstTake || (isLoadingState && resolveTo === 'hero')
    ? 0
    : MEDIA_FIXTURE_TRACKS.length,
);
const busy = ref(requested.value === 'generating' || requested.value === 'settling');
const { state: layout, playIntro } = useStudioLayout({
  studio: PLAYGROUND_STUDIO,
  generationsCount,
  loadComplete,
  jobActive: busy,
});
const tab = ref<StudioTab>(
  ['error', 'generating', 'success'].includes(requested.value)
    ? STUDIO_TAB.library
    : STUDIO_TAB.create,
);
const prompt = ref(requested.value === 'empty' ? '' : SEEDED_PROMPT);
const moods = ref<string[]>(requested.value === 'empty' ? [] : ['Mellow', 'Nostalgic']);
const showPlayer = computed(() => requested.value !== 'empty' && requested.value !== 'loading');

/** A silent WAV so the compact player has a real, seekable source without any network call. */
function silentWavUrl(seconds: number) {
  const samples = SAMPLE_RATE * seconds;
  const view = new DataView(new ArrayBuffer(44 + samples));
  const ascii = (offset: number, text: string) =>
    [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, 'data');
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i += 1) view.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

let playerSrc = '';
let resolveTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  // Signed-out dev visits have 0 credits; seed a realistic balance so the bar shows its
  // normal state. The controls sheet keeps the real shortfall line on purpose.
  if (userStore.credits === 0 && requested.value !== 'controls') {
    userStore.setCredits(DEMO_CREDITS);
  }
  if (showPlayer.value) {
    const track = MEDIA_FIXTURE_TRACKS[0];
    playerSrc = silentWavUrl(track.durationSec);
    player.prepare({
      id: track.id,
      title: track.title,
      src: playerSrc,
      artist: 'Music · Stable Audio 2.5',
      coverSeed: coverSeedOf(track),
    });
  }
  if (requested.value === 'success') {
    appStore.snackbarText = SAVED_TOAST;
    appStore.snackbarTimeout = SAVED_TOAST_HOLD_MS;
    appStore.snackbarDetail = {
      tone: 'success',
      action: { label: SAVED_TOAST_ACTION, run: () => void router.push(LIBRARY_PATH) },
    };
    appStore.snackbar = true;
  }
  if (isLoadingState && (resolveTo === 'hero' || resolveTo === 'split')) {
    resolveTimer = setTimeout(() => (loadComplete.value = true), RESOLVE_DELAY_MS);
  }
});

onBeforeUnmount(() => {
  clearTimeout(resolveTimer);
  if (playerSrc) URL.revokeObjectURL(playerSrc);
});

function startJob() {
  busy.value = true;
}
</script>

<template>
  <section
    v-if="requested === 'controls'"
    class="tw-mx-auto tw-max-w-5xl tw-px-4 tw-py-10 md:tw-px-10"
  >
    <h1 class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-text-ink-primary">
      Frame controls
    </h1>
    <p class="tw-mb-8 tw-mt-1 tw-text-ink-muted">
      Generate at rest, busy and disabled; setting pill at rest, open and disabled. Hover, press and
      focus are live.
    </p>
    <div class="tw-grid tw-gap-8" data-studio="music">
      <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-4">
        <GenerateButton :cost="GENERATE_COST" />
        <GenerateButton :cost="GENERATE_COST" busy />
        <GenerateButton :cost="GENERATE_COST" disabled />
      </div>
      <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-4" data-testid="controls-pills">
        <PillButton name="Duration" label="2:00" />
        <PillButton name="Duration" label="2:00" expanded />
        <PillButton name="Duration" label="2:00" disabled-reason="This model has a fixed length" />
      </div>
      <StudioHero
        eyebrow="Music"
        heading="Try chips"
        lede="Example prompts press and fill the composer."
        :tries="HERO_TRIES"
      />
      <StudioErrorState :message="ERROR_MESSAGE" secondary-label="Edit prompt" />
      <div class="tw-max-w-sm">
        <MobileGenerateBar :cost="GENERATE_COST" model-label="Stable Audio 2.5" />
      </div>
    </div>
  </section>

  <StudioFrame
    v-else
    v-model:tab="tab"
    studio="music"
    :state="layout"
    :busy="busy"
    loading-label="Loading your music"
    stage-label="Library"
  >
    <template #hero>
      <StudioHero
        eyebrow="Music"
        heading="What should it sound like?"
        lede="Describe a mood, a place or a scene. You get an instrumental you can trim and download."
        :tries="HERO_TRIES"
        :intro="playIntro"
        @try="prompt = $event"
      >
        <StudioFrameDemoComposer
          v-model:prompt="prompt"
          v-model:moods="moods"
          hero
          @generate="startJob"
        />
      </StudioHero>
    </template>

    <template #composer>
      <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent">Audio studio</span>
      <h1 class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-text-ink-primary">
        Music
      </h1>
      <p class="tw-mb-5 tw-mt-1 tw-text-sm tw-text-ink-muted">
        Instrumentals from a few words. Pick a mood, set a length.
      </p>
      <StudioFrameDemoComposer
        v-model:prompt="prompt"
        v-model:moods="moods"
        :busy="busy"
        @generate="startJob"
      />
      <p class="tw-mb-2 tw-mt-7 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-faint">
        Your recent prompts
      </p>
      <ul class="tw-m-0 tw-grid tw-list-none tw-gap-0.5 tw-p-0">
        <li v-for="recent in RECENT_PROMPTS" :key="recent">
          <button
            type="button"
            class="tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-rounded-xl tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-left tw-text-sm tw-text-ink tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-[0.98] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
            @click="prompt = recent"
          >
            {{ recent }}
          </button>
        </li>
      </ul>
    </template>

    <template #loading-header>
      <h2
        class="tw-m-0 tw-mb-4 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary"
      >
        Your music
      </h2>
    </template>

    <template #stage>
      <StudioFrameDemoLibrary :highlight-first="requested === 'success'" :first-take="isFirstTake">
        <template #top>
          <JobProgress
            v-if="busy"
            :stage="isFirstTake ? 'queued' : 'composing'"
            :elapsed-ms="isFirstTake ? FIRST_TAKE_ELAPSED_MS : COMPOSING_ELAPSED_MS"
          />
          <StudioErrorState
            v-if="requested === 'error'"
            :message="ERROR_MESSAGE"
            secondary-label="Edit prompt"
            @secondary="tab = STUDIO_TAB.create"
          />
        </template>
      </StudioFrameDemoLibrary>
    </template>

    <template #mobile-bar>
      <MobileGenerateBar
        :cost="GENERATE_COST"
        model-label="Stable Audio 2.5"
        :busy="busy"
        :disabled-reason="prompt.trim() ? '' : 'Describe the music first.'"
        @generate="startJob"
      />
    </template>
  </StudioFrame>
</template>
