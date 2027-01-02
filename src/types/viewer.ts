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

export const MATERIAL_PRESETS = [
  { id: 'original', label: 'Original', color: '#cbd5e1', roughness: 0.48, metalness: 0.12 },
  { id: 'clay', label: 'Clay', color: '#d6d3d1', roughness: 0.88, metalness: 0.02 },
  { id: 'plastic', label: 'Plastic', color: '#6366f1', roughness: 0.35, metalness: 0.05 },
  { id: 'metal', label: 'Metal', color: '#cbd5e1', roughness: 0.22, metalness: 0.92 },
] as const;

export type RenderMode = (typeof RENDER_MODES)[number]['id'];
export type LightingPreset = (typeof LIGHTING_PRESETS)[number]['id'];
export type MaterialPresetId = (typeof MATERIAL_PRESETS)[number]['id'] | 'custom';

export interface MaterialOverrideState {
  enabled: boolean;
  preset: MaterialPresetId;
  color: string;
  roughness: number;
  metalness: number;
}

export const DEFAULT_MATERIAL_OVERRIDE: MaterialOverrideState = {
  enabled: false,
  preset: 'original',
  color: '#d6d3d1',
  roughness: 0.88,
  metalness: 0.02,
};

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
