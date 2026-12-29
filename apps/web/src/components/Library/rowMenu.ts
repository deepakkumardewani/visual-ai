import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import type { HandoffTarget } from '@/composables/useStudioHandoff';

export type RowMenuAction =
  | 'play'
  | 'open'
  | 'edit'
  | 'rename'
  | 'favorite'
  | 'download'
  | 'copy-prompt'
  | 'reuse'
  | 'delete';

export interface RowMenuItem {
  id: RowMenuAction | `handoff:${string}`;
  label: string;
  description: string;
  icon: string;
  target?: HandoffTarget;
  danger?: boolean;
}

/** 24px stroke paths, drawn at 16px. */
export const ICON = {
  play: 'M8 5.5v13l10.5-6.5z',
  open: 'M14 4.5h5.5V10M19.5 4.5 11 13M17 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1H10',
  edit: 'M6.5 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm0 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 7.5 20 18M8.5 16.5 20 6',
  rename: 'M4.5 19.5h4l10-10-4-4-10 10zM13 7l4 4',
  favorite:
    'M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z',
  download: 'M12 4.5v11M7.5 11 12 15.5 16.5 11M5 19.5h14',
  copy: 'M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9',
  reuse: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4',
  handoff: 'M5 12h14M13 6l6 6-6 6',
  delete: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7',
} as const;

const STUDIO_LABEL: Record<string, string> = {
  song: 'Song',
  music: 'Music',
  speech: 'Speech',
  video: 'Video',
  watermark_image: 'Image watermark',
  watermark_video: 'Video watermark',
  autocaption: 'Autocaption',
};
/** Takes a file and nothing else, so an output has no prompt to copy or start a new take from. */
const FEATURES_WITHOUT_PROMPT: ReadonlySet<string> = new Set([FeatureType.AUTOCAPTION]);
export const DEFAULT_FORMAT: Record<MediaAssetDto['type'], string> = {
  audio: 'MP3',
  video: 'MP4',
  image: 'PNG',
};

export function studioLabelOf(asset: MediaAssetDto): string {
  return STUDIO_LABEL[asset.feature] ?? (asset.type === 'video' ? 'Video' : 'Image');
}

export function primaryGroup(asset: MediaAssetDto): RowMenuItem[] {
  const favorite: RowMenuItem = asset.favorite
    ? {
        id: 'favorite',
        label: 'Remove favorite',
        description: 'Take it out of Favorites',
        icon: ICON.favorite,
      }
    : {
        id: 'favorite',
        label: 'Favorite',
        description: 'Keep it in Favorites',
        icon: ICON.favorite,
      };
  if (asset.type === 'image') {
    return [
      {
        id: 'open',
        label: 'Open',
        description: 'See it full size',
        icon: ICON.open,
      },
      favorite,
    ];
  }
  const rename: RowMenuItem = {
    id: 'rename',
    label: 'Rename',
    description: 'Change the title',
    icon: ICON.rename,
  };
  if (asset.type === 'video') {
    return [
      {
        id: 'open',
        label: 'Open',
        description: 'Watch it full size',
        icon: ICON.open,
      },
      rename,
      favorite,
    ];
  }
  return [
    {
      id: 'play',
      label: 'Play',
      description: 'Start in the bottom player',
      icon: ICON.play,
    },
    {
      id: 'edit',
      label: 'Open in editor',
      description: 'Trim, fade and export',
      icon: ICON.edit,
    },
    rename,
    favorite,
  ];
}

/** Grouped Play/Open/Rename/Favorite, then file actions, then handoffs, then Delete (R49). */
export function rowMenuGroups(
  asset: MediaAssetDto,
  targets: readonly HandoffTarget[],
  reuseStudio: string = studioLabelOf(asset),
): RowMenuItem[][] {
  const format = (asset.format ?? DEFAULT_FORMAT[asset.type]).toUpperCase();
  const files: RowMenuItem[] = [
    {
      id: 'download',
      label: 'Download',
      description: `${format}, original quality`,
      icon: ICON.download,
    },
  ];
  if (!FEATURES_WITHOUT_PROMPT.has(asset.feature)) {
    files.push(
      {
        id: 'copy-prompt',
        label: 'Copy prompt',
        description: asset.lyrics
          ? 'Put the style and lyrics on your clipboard'
          : 'Put the prompt on your clipboard',
        icon: ICON.copy,
      },
      {
        id: 'reuse',
        label: `Reuse in ${reuseStudio} studio`,
        description: 'Start a new take from this one',
        icon: ICON.reuse,
      },
    );
  }
  const handoffs = targets.map<RowMenuItem>((target) => ({
    id: `handoff:${target.routeName}`,
    label: `Use in ${target.label}`,
    description: 'Opens it there, ready to go',
    icon: ICON.handoff,
    target,
  }));
  const remove: RowMenuItem = {
    id: 'delete',
    label: 'Delete',
    description: 'Removes it from your library',
    icon: ICON.delete,
    danger: true,
  };
  return [primaryGroup(asset), files, handoffs, [remove]].filter((group) => group.length > 0);
}

/** Popover gap below the trigger and the margin kept from the viewport edge. */
export const ANCHOR_GAP_PX = 6;
export const VIEWPORT_MARGIN_PX = 12;
export const DESKTOP_QUERY = '(min-width: 768px)';

export interface MenuPlacement {
  /** Inline styles for the fixed panel; `maxHeight` is set only when neither side fits. */
  style: Record<string, string>;
}

interface AnchorRect {
  top: number;
  bottom: number;
  right: number;
}

interface Size {
  width: number;
  height: number;
}

/**
 * Keeps the menu flush to its trigger and never over it: below when it fits, else above with its
 * bottom at the trigger's top, else on the roomier side with a capped height and internal scroll.
 * Right-aligned to the trigger, shifted right when a trigger near the left edge leaves no width.
 */
export function placeMenu(anchor: AnchorRect, menu: Size, viewport: Size): MenuPlacement {
  const spaceBelow = viewport.height - VIEWPORT_MARGIN_PX - (anchor.bottom + ANCHOR_GAP_PX);
  const spaceAbove = anchor.top - ANCHOR_GAP_PX - VIEWPORT_MARGIN_PX;
  const fitsBelow = menu.height <= spaceBelow;
  const opensBelow = fitsBelow || (menu.height > spaceAbove && spaceBelow >= spaceAbove);
  const furthestRight = viewport.width - VIEWPORT_MARGIN_PX - menu.width;
  const right = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(viewport.width - anchor.right, furthestRight),
  );
  const style: Record<string, string> = { right: `${right}px` };
  if (opensBelow) style.top = `${anchor.bottom + ANCHOR_GAP_PX}px`;
  else style.bottom = `${viewport.height - anchor.top + ANCHOR_GAP_PX}px`;
  const room = opensBelow ? spaceBelow : spaceAbove;
  if (menu.height > room) style.maxHeight = `${Math.max(0, room)}px`;
  return { style };
}
