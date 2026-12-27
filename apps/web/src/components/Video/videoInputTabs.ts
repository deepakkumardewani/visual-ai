/** What a shot starts from. A tab only shows its input: files attached on another tab still count. */
export const VIDEO_INPUT = { text: 'text', image: 'image', audio: 'audio' } as const;
export type VideoInputTab = (typeof VIDEO_INPUT)[keyof typeof VIDEO_INPUT];

/** 24px stroke paths, drawn at 16px. */
export const VIDEO_INPUT_TABS: readonly { value: VideoInputTab; label: string; icon: string }[] = [
  { value: VIDEO_INPUT.text, label: 'Text', icon: 'M5 7V5h14v2M12 5v14M9 19h6' },
  {
    value: VIDEO_INPUT.image,
    label: 'Image',
    icon: 'M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4.5 17l4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5M9 10.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z',
  },
  { value: VIDEO_INPUT.audio, label: 'Audio', icon: 'M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3' },
];

/** Takes the place of a tab's own icon, so the row of tabs keeps its width. */
export const UPLOAD_FAILED_ICON = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v4.5M12 16h.01';
