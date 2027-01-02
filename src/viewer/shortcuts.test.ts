import { describe, expect, it } from 'vitest';
import {
  buildSnapshotFileName,
  resolveViewportShortcut,
  type ShortcutKeyEventLike,
} from './shortcuts';

const keyEvent = (
  key: string,
  overrides: Partial<ShortcutKeyEventLike> = {},
): ShortcutKeyEventLike => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  isComposing: false,
  target: null,
  ...overrides,
});

describe('shortcuts', () => {
  it('maps render mode, camera, and inspector keys cleanly', () => {
    expect(resolveViewportShortcut(keyEvent('1'))).toEqual({ type: 'renderMode', mode: 'mesh' });
    expect(resolveViewportShortcut(keyEvent('2'))).toEqual({ type: 'renderMode', mode: 'edge' });
    expect(resolveViewportShortcut(keyEvent('3'))).toEqual({ type: 'renderMode', mode: 'vertex' });
    expect(resolveViewportShortcut(keyEvent('R'))).toEqual({ type: 'resetCamera' });
    expect(resolveViewportShortcut(keyEvent(' '))).toEqual({ type: 'toggleTurntable' });
    expect(resolveViewportShortcut(keyEvent('b'))).toEqual({ type: 'toggleBoundingBox' });
    expect(resolveViewportShortcut(keyEvent('G'))).toEqual({ type: 'toggleGrid' });
    expect(resolveViewportShortcut(keyEvent('m'))).toEqual({ type: 'toggleMaterialPanel' });
    expect(resolveViewportShortcut(keyEvent('x'))).toBeNull();
  });

  it('ignores shortcuts with modifiers, repeats, or active text/range inputs', () => {
    expect(resolveViewportShortcut(keyEvent('r', { ctrlKey: true }))).toBeNull();
    expect(resolveViewportShortcut(keyEvent('r', { metaKey: true }))).toBeNull();
    expect(resolveViewportShortcut(keyEvent('g', { altKey: true }))).toBeNull();
    expect(resolveViewportShortcut(keyEvent(' ', { repeat: true }))).toBeNull();
    expect(resolveViewportShortcut(keyEvent('b', { isComposing: true }))).toBeNull();
    expect(resolveViewportShortcut(keyEvent('1', { target: { tagName: 'INPUT' } }))).toBeNull();
    expect(resolveViewportShortcut(keyEvent('r', { target: { tagName: 'TEXTAREA' } }))).toBeNull();
    expect(
      resolveViewportShortcut(keyEvent(' ', { target: { isContentEditable: true } })),
    ).toBeNull();
  });

  it('builds sanitized PNG snapshot filenames', () => {
    expect(buildSnapshotFileName('baby-dragon.obj')).toBe('baby-dragon-polyscope.png');
    expect(buildSnapshotFileName('My Print (v2).STL')).toBe('My-Print-v2-polyscope.png');
    expect(buildSnapshotFileName('')).toBe('polyscope-snapshot.png');
    expect(buildSnapshotFileName(null)).toBe('polyscope-snapshot.png');
    expect(buildSnapshotFileName('...')).toBe('polyscope-snapshot.png');
  });
});
