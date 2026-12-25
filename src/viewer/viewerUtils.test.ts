import { describe, expect, it } from 'vitest';
import {
  computeNormalizationScale,
  detectSupportedFormat,
  formatCount,
  formatDimensions,
  getFileExtension,
} from './viewerUtils';

describe('viewerUtils', () => {
  it('extracts lowercase file extensions', () => {
    expect(getFileExtension('benchy.STL')).toBe('stl');
    expect(getFileExtension(' scene.glb ')).toBe('glb');
    expect(getFileExtension('README')).toBe('');
    expect(getFileExtension('.gitignore')).toBe('');
  });

  it('detects supported 3D formats only', () => {
    expect(detectSupportedFormat('model.glb')).toBe('glb');
    expect(detectSupportedFormat('model.gltf')).toBe('gltf');
    expect(detectSupportedFormat('part.OBJ')).toBe('obj');
    expect(detectSupportedFormat('print.stl')).toBe('stl');
    expect(detectSupportedFormat('texture.png')).toBeNull();
  });

  it('computes normalization scale safely', () => {
    expect(computeNormalizationScale({ x: 10, y: 20, z: 5 }, 2)).toBeCloseTo(0.1);
    expect(computeNormalizationScale({ x: 0, y: 0, z: 0 }, 2)).toBe(1);
    expect(computeNormalizationScale({ x: Number.NaN, y: 1, z: 1 }, 2)).toBeCloseTo(1);
  });

  it('formats counts and dimensions for the stats HUD', () => {
    expect(formatCount(12345.6)).toBe('12,346');
    expect(formatCount(-5)).toBe('0');
    expect(formatDimensions({ x: 12.345, y: 6, z: 0.5 })).toBe('12.35 × 6.00 × 0.50');
  });
});
