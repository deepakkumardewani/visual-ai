import type { TtsDoc } from '@visual-ai/shared';

export interface SpeechExample {
  label: string;
  /** Written with cues, so an example also shows what the script can do. */
  doc: TtsDoc;
}

export const SPEECH_EXAMPLES: readonly SpeechExample[] = [
  {
    label: 'Podcast intro',
    doc: [
      {
        type: 'text',
        text: 'Welcome back to Small Rooms, the podcast about the places we grow up in. ',
      },
      { type: 'pause', seconds: 0.5 },
      {
        type: 'text',
        text: ' This week we are in a one-bedroom flat that has held three generations.',
      },
    ],
  },
  {
    label: 'Voicemail greeting',
    doc: [
      { type: 'text', text: 'Hi, you have reached Meera. I am away from my desk right now. ' },
      { type: 'pause', seconds: 0.5 },
      { type: 'text', text: ' Leave your name and number, and I will call you back today.' },
    ],
  },
  {
    label: 'Bedtime story opening',
    doc: [
      {
        type: 'text',
        text: 'Once, on a very rainy Tuesday, a paper boat set out to find the sea. ',
      },
      { type: 'pause', seconds: 1 },
      { type: 'text', text: ' Nobody had told it how far away the sea was.' },
    ],
  },
];
