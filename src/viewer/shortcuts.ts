import type { RenderMode } from '../types/viewer';

export type ViewportShortcutAction =
  | { type: 'renderMode'; mode: RenderMode }
  | { type: 'resetCamera' }
  | { type: 'toggleTurntable' }
  | { type: 'toggleBoundingBox' }
  | { type: 'toggleGrid' }
  | { type: 'toggleMaterialPanel' };

export interface ShortcutTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  target?: ShortcutTargetLike | null;
}

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const isTypingTarget = (target: ShortcutTargetLike | null | undefined): boolean => {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase() ?? '';
  return INTERACTIVE_TAGS.has(tag);
};

export const resolveViewportShortcut = (
  event: ShortcutKeyEventLike,
): ViewportShortcutAction | null => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) {
    return null;
  }

  if (isTypingTarget(event.target)) {
    return null;
  }

  switch (event.key.toLowerCase()) {
    case '1':
      return { type: 'renderMode', mode: 'mesh' };
    case '2':
      return { type: 'renderMode', mode: 'edge' };
    case '3':
      return { type: 'renderMode', mode: 'vertex' };
    case 'r':
      return { type: 'resetCamera' };
    case ' ':
      return { type: 'toggleTurntable' };
    case 'b':
      return { type: 'toggleBoundingBox' };
    case 'g':
      return { type: 'toggleGrid' };
    case 'm':
      return { type: 'toggleMaterialPanel' };
    default:
      return null;
  }
};

export const buildSnapshotFileName = (modelFileName?: string | null): string => {
  const trimmed = modelFileName?.trim() ?? '';
  if (!trimmed) {
    return 'polyscope-snapshot.png';
  }

  const dotIndex = trimmed.lastIndexOf('.');
  const stem = dotIndex > 0 ? trimmed.slice(0, dotIndex) : trimmed;
  const sanitized = stem
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return sanitized ? `${sanitized}-polyscope.png` : 'polyscope-snapshot.png';
};
