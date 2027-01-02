import * as THREE from 'three';
import type { MaterialOverrideState } from '../types/viewer';

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const FALLBACK_COLOR = '#d6d3d1';

const originalMaterialsMap = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
const overrideMaterialMap = new WeakMap<THREE.Object3D, THREE.MeshStandardMaterial>();
const activeOverrideRoots = new WeakSet<THREE.Object3D>();

const clampUnit = (value: number, fallback: number): number => {
  if (!Number.isFinite(value)) return fallback;
  return THREE.MathUtils.clamp(value, 0, 1);
};

const resolveColorHex = (value: string): string => {
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : FALLBACK_COLOR;
};

const getOrCreateOverrideMaterial = (
  root: THREE.Object3D,
  state: MaterialOverrideState,
): THREE.MeshStandardMaterial => {
  let overrideMat = overrideMaterialMap.get(root);
  if (!overrideMat) {
    overrideMat = new THREE.MeshStandardMaterial();
    overrideMaterialMap.set(root, overrideMat);
  }

  overrideMat.color.set(resolveColorHex(state.color));
  overrideMat.roughness = clampUnit(state.roughness, 0.5);
  overrideMat.metalness = clampUnit(state.metalness, 0.1);
  return overrideMat;
};

export const applyMaterialOverride = (root: THREE.Object3D, state: MaterialOverrideState): void => {
  if (!state.enabled) {
    if (!activeOverrideRoots.has(root)) return;
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const original = originalMaterialsMap.get(node);
      if (original) {
        node.material = original;
      }
    });
    activeOverrideRoots.delete(root);
    return;
  }

  const overrideMat = getOrCreateOverrideMaterial(root, state);
  if (activeOverrideRoots.has(root)) {
    return;
  }

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (!originalMaterialsMap.has(node)) {
      originalMaterialsMap.set(node, node.material);
    }
    node.material = overrideMat;
  });
  activeOverrideRoots.add(root);
};

export const cleanupMaterialOverride = (root: THREE.Object3D): void => {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const original = originalMaterialsMap.get(node);
    if (original) {
      node.material = original;
      originalMaterialsMap.delete(node);
    }
  });

  activeOverrideRoots.delete(root);
  const overrideMat = overrideMaterialMap.get(root);
  if (overrideMat) {
    overrideMat.dispose();
    overrideMaterialMap.delete(root);
  }
};
