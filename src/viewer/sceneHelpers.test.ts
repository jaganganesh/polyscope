import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  applyRenderMode,
  buildVertexGeometry,
  computeCameraFraming,
  createBoundingBoxHelper,
  DEFAULT_CAMERA_POS,
  disposeBoundingBoxHelper,
  EDGE_OVERLAY_NAME,
  LIGHTING_CONFIGS,
  removeOverlays,
  VERTEX_OVERLAY_NAME,
} from './sceneHelpers';

const createBoxMesh = (w = 1, h = 1, d = 1): THREE.Mesh =>
  new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial());

describe('sceneHelpers', () => {
  it('defines lighting configs for studio, daylight, and moody presets', () => {
    expect(LIGHTING_CONFIGS.studio.exposure).toBeGreaterThan(0);
    expect(LIGHTING_CONFIGS.daylight.keyIntensity).toBeGreaterThan(
      LIGHTING_CONFIGS.studio.keyIntensity,
    );
    expect(LIGHTING_CONFIGS.moody.envIntensity).toBeLessThan(LIGHTING_CONFIGS.studio.envIntensity);
  });

  it('returns default framing for null or empty objects', () => {
    const nullPlan = computeCameraFraming(null, 45);
    expect(nullPlan.position.equals(DEFAULT_CAMERA_POS)).toBe(true);

    const emptyGroup = new THREE.Group();
    const emptyPlan = computeCameraFraming(emptyGroup, 45);
    expect(emptyPlan.position.equals(DEFAULT_CAMERA_POS)).toBe(true);
  });

  it('scales camera near/far, clamps, and shadow bounds across extreme model sizes and bad FOVs', () => {
    const microPart = createBoxMesh(0.01, 0.01, 0.01);
    const microPlan = computeCameraFraming(microPart, 45);
    expect(microPlan.minDistance).toBeGreaterThanOrEqual(0.05);
    expect(microPlan.near).toBeGreaterThanOrEqual(0.005);

    const hugeAssembly = createBoxMesh(200, 4, 4);
    const hugePlan = computeCameraFraming(hugeAssembly, 45);
    expect(hugePlan.maxDistance).toBeGreaterThan(1000);
    expect(hugePlan.shadowBound).toBeGreaterThan(100);
    expect(hugePlan.far).toBeGreaterThan(hugePlan.position.length());

    const invalidFovPlan = computeCameraFraming(microPart, 0);
    expect(Number.isFinite(invalidFovPlan.position.length())).toBe(true);
  });

  it('creates and disposes a Box3Helper cleanly while returning null for empty groups', () => {
    expect(createBoundingBoxHelper(new THREE.Group())).toBeNull();

    const scene = new THREE.Scene();
    const mesh = createBoxMesh(2, 4, 2);
    const helper = createBoundingBoxHelper(mesh);
    expect(helper).toBeInstanceOf(THREE.Box3Helper);

    if (helper) {
      scene.add(helper);
      const disposeSpy = vi.spyOn(helper, 'dispose');
      disposeBoundingBoxHelper(helper);
      expect(scene.children).not.toContain(helper);
      expect(disposeSpy).toHaveBeenCalledTimes(1);
    }

    disposeBoundingBoxHelper(null);
  });

  it('returns source geometry when below vertex cap and samples when above cap', () => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(30 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    expect(buildVertexGeometry(geo, 100)).toBe(geo);

    const sampled = buildVertexGeometry(geo, 10);
    expect(sampled).not.toBeNull();
    expect(sampled).not.toBe(geo);
    expect(sampled?.getAttribute('position').count).toBe(10);
    sampled?.dispose();
    geo.dispose();
  });

  it('toggles Mesh, Edge, and Vertex modes while preserving original mesh visibility', () => {
    const root = new THREE.Group();
    const mesh = createBoxMesh();
    const hiddenMesh = createBoxMesh();
    hiddenMesh.visible = false;
    root.add(mesh, hiddenMesh);

    applyRenderMode(root, 'edge');
    const edgeOverlay = mesh.children.find((c) => c.name === EDGE_OVERLAY_NAME);
    expect(edgeOverlay).toBeInstanceOf(THREE.LineSegments);
    expect(edgeOverlay?.visible).toBe(true);
    expect((mesh.material as THREE.MeshStandardMaterial).polygonOffset).toBe(true);
    expect(hiddenMesh.visible).toBe(false);

    applyRenderMode(root, 'vertex');
    const vertexOverlay = mesh.children.find((c) => c.name === VERTEX_OVERLAY_NAME);
    expect(vertexOverlay).toBeInstanceOf(THREE.Points);
    expect(vertexOverlay?.visible).toBe(true);
    expect(edgeOverlay?.visible).toBe(false);
    expect(mesh.visible).toBe(true);
    expect(hiddenMesh.visible).toBe(false);
    expect((mesh.material as THREE.MeshStandardMaterial).visible).toBe(false);
    expect(mesh.castShadow).toBe(false);

    applyRenderMode(root, 'mesh');
    expect(vertexOverlay?.visible).toBe(false);
    expect((mesh.material as THREE.MeshStandardMaterial).visible).toBe(true);
    expect(mesh.castShadow).toBe(true);
  });

  it('does not dispose shared parent geometry when removing unstrided vertex overlays', () => {
    const root = new THREE.Group();
    const mesh = createBoxMesh();
    root.add(mesh);

    const geoDisposeSpy = vi.spyOn(mesh.geometry, 'dispose');
    applyRenderMode(root, 'vertex');
    removeOverlays(root, VERTEX_OVERLAY_NAME);

    expect(geoDisposeSpy).not.toHaveBeenCalled();
    expect(mesh.children.some((c) => c.name === VERTEX_OVERLAY_NAME)).toBe(false);
  });
});
