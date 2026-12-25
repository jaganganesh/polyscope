import type { Object3D } from 'three';

export const RENDER_MODES = [
  { id: 'mesh', label: 'Mesh' },
  { id: 'edge', label: 'Edge' },
  { id: 'vertex', label: 'Vertex' },
] as const;

export const LIGHTING_PRESETS = [
  { id: 'studio', label: 'Studio' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'moody', label: 'Moody' },
] as const;

export type RenderMode = (typeof RENDER_MODES)[number]['id'];
export type LightingPreset = (typeof LIGHTING_PRESETS)[number]['id'];

export type SupportedFormat = 'glb' | 'gltf' | 'obj' | 'stl';

export interface Vector3Dimensions {
  x: number;
  y: number;
  z: number;
}

export interface ModelStats {
  fileName: string;
  format: SupportedFormat;
  vertexCount: number;
  triangleCount: number;
  meshCount: number;
  rawSize: Vector3Dimensions;
}

export interface LoadedModelResult {
  object: Object3D;
  stats: ModelStats;
  warnings: string[];
}
