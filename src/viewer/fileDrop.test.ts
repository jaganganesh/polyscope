import { describe, expect, it } from 'vitest';
import {
  extractFilesFromDataTransfer,
  type DropDirectoryEntry,
  type DropEntry,
  type DropFileEntry,
} from './fileDrop';

const mockFileEntry = (name: string, content = ''): DropFileEntry => ({
  isFile: true,
  isDirectory: false,
  name,
  file: (cb) => cb(new File([content], name)),
});

const mockDirEntry = (name: string, batches: DropEntry[][]): DropDirectoryEntry => ({
  isFile: false,
  isDirectory: true,
  name,
  createReader: () => {
    let cursor = 0;
    return {
      readEntries: (cb) => {
        const next = batches[cursor] ?? [];
        cursor += 1;
        cb(next);
      },
    };
  },
});

describe('fileDrop', () => {
  it('recursively collects files across nested directories and paginated readEntries batches', async () => {
    const texturesDir = mockDirEntry('textures', [
      [mockFileEntry('Image_0.jpg')],
      [mockFileEntry('Image_1_roughness.jpg')],
    ]);
    const junkDir = mockDirEntry('__MACOSX', [[mockFileEntry('ghost.obj')]]);
    const dragonDir = mockDirEntry('Dragon', [
      [mockFileEntry('baby-dragon.obj'), mockFileEntry('.DS_Store'), texturesDir, junkDir],
      [mockFileEntry('baby-dragon.mtl')],
    ]);

    const files = await extractFilesFromDataTransfer({
      files: [],
      items: [{ webkitGetAsEntry: () => dragonDir }],
    });

    expect(files.map((f) => f.name)).toEqual([
      'baby-dragon.obj',
      'Image_0.jpg',
      'Image_1_roughness.jpg',
      'baby-dragon.mtl',
    ]);
  });

  it('ignores malformed entries and falls back to dataTransfer.files', async () => {
    const glb = new File(['glb'], 'taxi.glb');
    const dsStore = new File([''], '.DS_Store');

    const files = await extractFilesFromDataTransfer({
      files: [glb, dsStore],
      items: [{ webkitGetAsEntry: () => ({ name: 'broken', isFile: true, isDirectory: false }) }],
    });

    expect(files.map((f) => f.name)).toEqual(['taxi.glb']);
  });

  it('returns an empty list for empty directories', async () => {
    const emptyDir = mockDirEntry('Empty', [[]]);
    const files = await extractFilesFromDataTransfer({
      files: [],
      items: [{ webkitGetAsEntry: () => emptyDir }],
    });

    expect(files).toEqual([]);
  });
});
