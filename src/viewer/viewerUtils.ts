import type { SupportedFormat, Vector3Dimensions } from '../types/viewer';

const SUPPORTED_FORMATS = new Set<SupportedFormat>(['glb', 'gltf', 'obj', 'stl']);

export const SUPPORTED_FILE_ACCEPT = '.glb,.gltf,.obj,.stl,.mtl,.bin,.png,.jpg,.jpeg,.webp';

export const getFileExtension = (fileName: string): string => {
  const trimmed = fileName.trim();
  const dotIndex = trimmed.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(dotIndex + 1).toLowerCase();
};

export const detectSupportedFormat = (fileName: string): SupportedFormat | null => {
  const ext = getFileExtension(fileName) as SupportedFormat;
  return SUPPORTED_FORMATS.has(ext) ? ext : null;
};

export const computeNormalizationScale = (
  size: Vector3Dimensions,
  targetMaxExtent = 2.4,
): number => {
  const maxExtent = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxExtent) || maxExtent <= 0) {
    return 1;
  }
  return targetMaxExtent / maxExtent;
};

export const formatCount = (value: number): string => {
  if (!Number.isFinite(value) || value < 0) {
    return '0';
  }
  return Math.round(value).toLocaleString('en-US');
};

export const formatDimensions = (size: Vector3Dimensions): string => {
  const round = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '0.00');
  return `${round(size.x)} × ${round(size.y)} × ${round(size.z)}`;
};
