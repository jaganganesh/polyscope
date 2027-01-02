import * as THREE from 'three';
import type { LightingPreset, RenderMode } from '../types/viewer';

export interface LightingConfig {
  background: string;
  fogColor: string;
  exposure: number;
  envIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  ambientIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPosition: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  fillPosition: [number, number, number];
  gridMajor: number;
  gridMinor: number;
  shadowOpacity: number;
}

export interface CameraFramingPlan {
  position: THREE.Vector3;
  target: THREE.Vector3;
  minDistance: number;
  maxDistance: number;
  near: number;
  far: number;
  shadowBound: number;
  shadowNear: number;
  shadowFar: number;
}

export const LIGHTING_CONFIGS: Record<LightingPreset, LightingConfig> = {
  studio: {
    background: '#0b0d12',
    fogColor: '#0b0d12',
    exposure: 1.0,
    envIntensity: 0.55,
    hemiSky: 0xdbeafe,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.85,
    ambientIntensity: 0.22,
    keyColor: 0xffffff,
    keyIntensity: 2.1,
    keyPosition: [5, 8, 5],
    fillColor: 0x93c5fd,
    fillIntensity: 0.75,
    fillPosition: [-5, 3, -4],
    gridMajor: 0x334155,
    gridMinor: 0x1e293b,
    shadowOpacity: 0.34,
  },
  daylight: {
    background: '#162032',
    fogColor: '#162032',
    exposure: 1.12,
    envIntensity: 0.85,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x334155,
    hemiIntensity: 1.35,
    ambientIntensity: 0.32,
    keyColor: 0xfff7ed,
    keyIntensity: 2.55,
    keyPosition: [7, 10, 6],
    fillColor: 0xbae6fd,
    fillIntensity: 1.0,
    fillPosition: [-6, 5, -5],
    gridMajor: 0x475569,
    gridMinor: 0x334155,
    shadowOpacity: 0.28,
  },
  moody: {
    background: '#06070b',
    fogColor: '#06070b',
    exposure: 0.94,
    envIntensity: 0.3,
    hemiSky: 0x818cf8,
    hemiGround: 0x090d16,
    hemiIntensity: 0.35,
    ambientIntensity: 0.12,
    keyColor: 0xc7d2fe,
    keyIntensity: 2.35,
    keyPosition: [6, 6, 3],
    fillColor: 0xf472b6,
    fillIntensity: 0.28,
    fillPosition: [-5, 2, -4],
    gridMajor: 0x1e1b4b,
    gridMinor: 0x111827,
    shadowOpacity: 0.48,
  },
};

export const DEFAULT_CAMERA_POS = new THREE.Vector3(3.4, 2.4, 3.8);
export const DEFAULT_TARGET = new THREE.Vector3(0, 0.9, 0);
export const EDGE_OVERLAY_NAME = '__polyscope_edge_overlay__';
export const VERTEX_OVERLAY_NAME = '__polyscope_vertex_overlay__';
export const EDGE_THRESHOLD_ANGLE = 25;
export const MAX_VERTEX_POINTS = 250_000;

const CAMERA_DIRECTION = new THREE.Vector3(0.75, 0.45, 0.85).normalize();

export const computeCameraFraming = (
  object: THREE.Object3D | null,
  fovDegrees: number,
): CameraFramingPlan => {
  const defaultPlan: CameraFramingPlan = {
    position: DEFAULT_CAMERA_POS.clone(),
    target: DEFAULT_TARGET.clone(),
    minDistance: 0.2,
    maxDistance: 80,
    near: 0.05,
    far: 200,
    shadowBound: 4,
    shadowNear: 0.8,
    shadowFar: 32,
  };

  if (!object) {
    return defaultPlan;
  }

  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) {
    return defaultPlan;
  }

  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.1);
  const clampedFov = THREE.MathUtils.clamp(Number.isFinite(fovDegrees) ? fovDegrees : 45, 10, 120);
  const fovRad = THREE.MathUtils.degToRad(clampedFov);
  const distance = Math.max(radius / Math.sin(fovRad / 2), 0.6) * 1.35;
  const shadowBound = Math.max(3, radius * 2.2);

  return {
    position: sphere.center.clone().addScaledVector(CAMERA_DIRECTION, distance),
    target: sphere.center.clone(),
    minDistance: Math.max(0.05, radius * 0.25),
    maxDistance: Math.max(25, radius * 16),
    near: Math.max(0.005, distance / 200),
    far: Math.max(150, distance * 30),
    shadowBound,
    shadowNear: Math.max(0.5, shadowBound * 0.2),
    shadowFar: Math.max(30, shadowBound * 8),
  };
};

export const disposeMaterial = (material: THREE.Material | THREE.Material[]): void => {
  if (Array.isArray(material)) {
    material.forEach((m) => m.dispose());
  } else {
    material.dispose();
  }
};

export const createBoundingBoxHelper = (
  object: THREE.Object3D,
  color = 0x38bdf8,
): THREE.Box3Helper | null => {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) {
    return null;
  }
  return new THREE.Box3Helper(box, color);
};

export const disposeBoundingBoxHelper = (helper: THREE.Box3Helper | null): void => {
  if (!helper) return;
  helper.parent?.remove(helper);
  helper.dispose();
};

export const removeOverlays = (root: THREE.Object3D, overlayName: string): void => {
  const targets: THREE.Object3D[] = [];
  root.traverse((node) => {
    if (node.name === overlayName) {
      targets.push(node);
    }
  });

  for (const target of targets) {
    const parentMesh = target.parent instanceof THREE.Mesh ? target.parent : null;
    target.parent?.remove(target);

    if (target instanceof THREE.LineSegments || target instanceof THREE.Points) {
      const isSharedParentGeometry =
        overlayName === VERTEX_OVERLAY_NAME && target.geometry === parentMesh?.geometry;

      if (!isSharedParentGeometry) {
        target.geometry.dispose();
      }
      disposeMaterial(target.material);
    }
  }
};

export const setOverlayVisibility = (
  root: THREE.Object3D,
  overlayName: string,
  visible: boolean,
): void => {
  root.traverse((node) => {
    if (node.name === overlayName) {
      node.visible = visible;
    }
  });
};

export const buildVertexGeometry = (
  source: THREE.BufferGeometry,
  maxPoints = MAX_VERTEX_POINTS,
): THREE.BufferGeometry | null => {
  const positionAttr = source.getAttribute('position');
  if (!positionAttr || positionAttr.count === 0) return null;

  const total = positionAttr.count;
  const safeMax = Math.max(1, maxPoints);
  const stride = Math.max(1, Math.ceil(total / safeMax));
  if (stride === 1) {
    return source;
  }

  const sampledCount = Math.ceil(total / stride);
  const positions = new Float32Array(sampledCount * 3);
  const colorAttr = source.getAttribute('color');
  const colors = colorAttr ? new Float32Array(sampledCount * 3) : null;

  let writeIdx = 0;
  for (let i = 0; i < total; i += stride) {
    const pOffset = writeIdx * 3;
    positions[pOffset] = positionAttr.getX(i);
    positions[pOffset + 1] = positionAttr.getY(i);
    positions[pOffset + 2] = positionAttr.getZ(i);

    if (colors && colorAttr) {
      colors[pOffset] = colorAttr.getX(i);
      colors[pOffset + 1] = colorAttr.getY(i);
      colors[pOffset + 2] = colorAttr.getZ(i);
    }
    writeIdx += 1;
  }

  const sampled = new THREE.BufferGeometry();
  sampled.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (colors) {
    sampled.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return sampled;
};

export const ensureEdgeOverlays = (root: THREE.Object3D): void => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      meshes.push(node);
    }
  });

  for (const mesh of meshes) {
    const existing = mesh.children.find(
      (child): child is THREE.LineSegments =>
        child instanceof THREE.LineSegments && child.name === EDGE_OVERLAY_NAME,
    );
    if (existing) {
      existing.visible = true;
      continue;
    }

    const edgesGeometry = new THREE.EdgesGeometry(mesh.geometry, EDGE_THRESHOLD_ANGLE);
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });

    const lines = new THREE.LineSegments(edgesGeometry, edgeMaterial);
    lines.name = EDGE_OVERLAY_NAME;
    mesh.add(lines);
  }
};

export const ensureVertexOverlays = (root: THREE.Object3D): void => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      meshes.push(node);
    }
  });

  for (const mesh of meshes) {
    const existing = mesh.children.find(
      (child): child is THREE.Points =>
        child instanceof THREE.Points && child.name === VERTEX_OVERLAY_NAME,
    );
    if (existing) {
      existing.visible = true;
      continue;
    }

    const vertexGeometry = buildVertexGeometry(mesh.geometry);
    if (!vertexGeometry) continue;

    const hasVertexColors = Boolean(vertexGeometry.getAttribute('color'));
    const pointsMaterial = new THREE.PointsMaterial({
      color: hasVertexColors ? 0xffffff : 0x818cf8,
      vertexColors: hasVertexColors,
      size: 3,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.95,
    });

    const points = new THREE.Points(vertexGeometry, pointsMaterial);
    points.name = VERTEX_OVERLAY_NAME;
    mesh.add(points);
  }
};

export const applyRenderMode = (root: THREE.Object3D, renderMode: RenderMode): void => {
  const isEdge = renderMode === 'edge';
  const isVertex = renderMode === 'vertex';

  if (isEdge) {
    ensureEdgeOverlays(root);
    setOverlayVisibility(root, EDGE_OVERLAY_NAME, true);
    setOverlayVisibility(root, VERTEX_OVERLAY_NAME, false);
  } else if (isVertex) {
    ensureVertexOverlays(root);
    setOverlayVisibility(root, VERTEX_OVERLAY_NAME, true);
    setOverlayVisibility(root, EDGE_OVERLAY_NAME, false);
  } else {
    setOverlayVisibility(root, EDGE_OVERLAY_NAME, false);
    setOverlayVisibility(root, VERTEX_OVERLAY_NAME, false);
  }

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = !isVertex;

    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      mat.visible = !isVertex;
      if ('polygonOffset' in mat && typeof mat.polygonOffset === 'boolean') {
        mat.polygonOffset = isEdge;
        mat.polygonOffsetFactor = isEdge ? 1 : 0;
        mat.polygonOffsetUnits = isEdge ? 1 : 0;
      }
      if ('wireframe' in mat && typeof mat.wireframe === 'boolean') {
        mat.wireframe = false;
      }
    }
  });
};
