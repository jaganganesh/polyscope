import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { MaterialOverrideState } from '../types/viewer';
import { applyMaterialOverride, cleanupMaterialOverride } from './materialOverrides';

const makeModel = () => {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: 0xff0000 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
  const meshA = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
  const meshB = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB);
  root.add(meshA, meshB);
  return { root, meshA, meshB, matA, matB };
};

describe('materialOverrides', () => {
  it('applies a single shared PBR override material and updates properties in O(1) without re-traversing', () => {
    const { root, meshA, meshB, matA, matB } = makeModel();

    const clayState: MaterialOverrideState = {
      enabled: true,
      preset: 'clay',
      color: '#d6d3d1',
      roughness: 0.88,
      metalness: 0.02,
    };

    applyMaterialOverride(root, clayState);
    expect(meshA.material).not.toBe(matA);
    expect(meshA.material).toBe(meshB.material);

    const sharedMat = meshA.material as THREE.MeshStandardMaterial;
    expect(sharedMat.roughness).toBeCloseTo(0.88);
    expect(sharedMat.metalness).toBeCloseTo(0.02);

    const traverseSpy = vi.spyOn(root, 'traverse');
    applyMaterialOverride(root, {
      ...clayState,
      preset: 'custom',
      color: 'not-a-color',
      roughness: 1.5,
      metalness: -0.2,
    });

    expect(traverseSpy).not.toHaveBeenCalled();
    expect(meshA.material).toBe(sharedMat);
    expect(sharedMat.roughness).toBe(1);
    expect(sharedMat.metalness).toBe(0);
    expect(sharedMat.color.getHexString()).toBe('d6d3d1');

    applyMaterialOverride(root, { ...clayState, enabled: false, preset: 'original' });
    expect(meshA.material).toBe(matA);
    expect(meshB.material).toBe(matB);

    cleanupMaterialOverride(root);
  });

  it('restores original materials and disposes the shared override on cleanup', () => {
    const { root, meshA, matA } = makeModel();

    applyMaterialOverride(root, {
      enabled: true,
      preset: 'metal',
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.92,
    });

    const overrideMat = meshA.material as THREE.MeshStandardMaterial;
    const disposeSpy = vi.spyOn(overrideMat, 'dispose');

    cleanupMaterialOverride(root);
    expect(meshA.material).toBe(matA);
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });
});
