import * as THREE from 'three';
import type { LoadedModelResult, ModelStats, SupportedFormat } from '../types/viewer';
import { computeNormalizationScale, detectSupportedFormat, getFileExtension } from './viewerUtils';

const HIGH_POLY_WARNING_THRESHOLD = 500_000;

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
] as const;

export const disposeObject3D = (root: THREE.Object3D): void => {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry && !disposedGeometries.has(mesh.geometry)) {
      mesh.geometry.dispose();
      disposedGeometries.add(mesh.geometry);
    }

    const materialProp = mesh.material;
    if (!materialProp) return;

    const materials = Array.isArray(materialProp) ? materialProp : [materialProp];
    for (const mat of materials) {
      if (disposedMaterials.has(mat)) continue;
      disposedMaterials.add(mat);

      const matRecord = mat as unknown as Record<string, unknown>;
      for (const key of TEXTURE_KEYS) {
        const value = matRecord[key];
        if (value instanceof THREE.Texture && !disposedTextures.has(value)) {
          const sourceData = value.source?.data as { close?: () => void } | undefined;
          if (typeof sourceData?.close === 'function') {
            sourceData.close();
          }
          value.dispose();
          disposedTextures.add(value);
        }
      }

      mat.dispose();
    }
  });
};

export const collectGeometryStats = (
  object: THREE.Object3D,
  fileName: string,
  format: SupportedFormat,
  rawSize: THREE.Vector3,
): ModelStats => {
  let vertexCount = 0;
  let triangleCount = 0;
  let meshCount = 0;

  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    meshCount += 1;

    const geometry = node.geometry;
    if (!(geometry instanceof THREE.BufferGeometry)) return;

    const positionAttr = geometry.getAttribute('position');
    if (positionAttr) {
      vertexCount += positionAttr.count;
    }

    if (geometry.index) {
      triangleCount += Math.floor(geometry.index.count / 3);
    } else if (positionAttr) {
      triangleCount += Math.floor(positionAttr.count / 3);
    }
  });

  return {
    fileName,
    format,
    vertexCount,
    triangleCount,
    meshCount,
    rawSize: {
      x: rawSize.x,
      y: rawSize.y,
      z: rawSize.z,
    },
  };
};

export const normalizeAndCenter = (
  root: THREE.Object3D,
): { pivot: THREE.Object3D; rawSize: THREE.Vector3 } => {
  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(root);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();

  if (rawBox.isEmpty()) {
    return { pivot: root, rawSize };
  }

  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = computeNormalizationScale(rawSize);
  const pivot = new THREE.Group();
  root.position.x -= rawCenter.x;
  root.position.y -= rawBox.min.y;
  root.position.z -= rawCenter.z;
  pivot.add(root);
  pivot.scale.setScalar(scale);

  return { pivot, rawSize };
};

const createFileUrlMap = (
  files: File[],
): { urlMap: Map<string, string>; revokeAll: () => void } => {
  const urlMap = new Map<string, string>();
  const urls: string[] = [];
  let revoked = false;

  for (const file of files) {
    const objectUrl = URL.createObjectURL(file);
    urls.push(objectUrl);
    urlMap.set(file.name.toLowerCase(), objectUrl);
  }

  return {
    urlMap,
    revokeAll: () => {
      if (revoked) return;
      revoked = true;
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    },
  };
};

export const resolveRelativeUrl = (rawUrl: string, urlMap: Map<string, string>): string | null => {
  const clean = rawUrl.split('?')[0]?.split('#')[0] ?? rawUrl;
  const rawBaseName = clean.split('/').pop()?.split('\\').pop() ?? '';
  let decoded = rawBaseName;
  try {
    decoded = decodeURIComponent(rawBaseName);
  } catch {
    // Keep raw name if percent-encoding is malformed
  }
  return urlMap.get(decoded.toLowerCase()) ?? urlMap.get(rawBaseName.toLowerCase()) ?? null;
};

export const loadModelFromFiles = async (files: File[]): Promise<LoadedModelResult> => {
  if (files.length === 0) {
    throw new Error('No file selected.');
  }

  let primaryFile: File | null = null;
  let format: SupportedFormat | null = null;
  for (const file of files) {
    const detected = detectSupportedFormat(file.name);
    if (detected !== null) {
      primaryFile = file;
      format = detected;
      break;
    }
  }

  if (!primaryFile || !format) {
    throw new Error('Unsupported format. Drop a .glb, .gltf, .obj, or .stl file.');
  }

  const warnings: string[] = [];
  const { urlMap, revokeAll } = createFileUrlMap(files);

  const manager = new THREE.LoadingManager();
  const missingResources = new Set<string>();
  let pendingItems = 0;

  manager.onStart = (_url, itemsLoaded, itemsTotal) => {
    pendingItems = Math.max(0, itemsTotal - itemsLoaded);
  };
  manager.onProgress = (_url, itemsLoaded, itemsTotal) => {
    pendingItems = Math.max(0, itemsTotal - itemsLoaded);
  };
  manager.onLoad = () => {
    pendingItems = 0;
    revokeAll();
  };

  manager.setURLModifier((url) => {
    if (url.startsWith('blob:') || url.startsWith('data:')) {
      return url;
    }
    const mapped = resolveRelativeUrl(url, urlMap);
    if (mapped) {
      return mapped;
    }
    const missingName = url.split('/').pop()?.split('\\').pop() ?? url;
    missingResources.add(missingName);
    return url;
  });

  try {
    let loadedRoot: THREE.Object3D;

    if (format === 'glb' || format === 'gltf') {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const loader = new GLTFLoader(manager);
      const primaryUrl = urlMap.get(primaryFile.name.toLowerCase())!;
      const gltf = await loader.loadAsync(primaryUrl);
      loadedRoot = gltf.scene;
    } else if (format === 'obj') {
      const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
      const loader = new OBJLoader(manager);
      const mtlFile = files.find((file) => getFileExtension(file.name) === 'mtl');

      if (mtlFile) {
        const { MTLLoader } = await import('three/addons/loaders/MTLLoader.js');
        const mtlLoader = new MTLLoader(manager);
        const mtlText = await mtlFile.text();
        const materials = mtlLoader.parse(mtlText, '');
        materials.preload();
        loader.setMaterials(materials);
      } else {
        warnings.push('Loaded .obj without an .mtl file — using default material.');
      }

      const objText = await primaryFile.text();
      loadedRoot = loader.parse(objText);
    } else {
      const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
      const loader = new STLLoader();
      const buffer = await primaryFile.arrayBuffer();
      const geometry = loader.parse(buffer);

      if (!geometry.getAttribute('normal')) {
        geometry.computeVertexNormals();
      }

      const hasVertexColors = Boolean(
        (geometry as THREE.BufferGeometry & { hasColors?: boolean }).hasColors,
      );
      const material = new THREE.MeshStandardMaterial({
        color: hasVertexColors ? 0xffffff : 0xcbd5e1,
        vertexColors: hasVertexColors,
        roughness: 0.48,
        metalness: 0.12,
      });

      const mesh = new THREE.Mesh(geometry, material);
      // STLs from CAD/slicers are commonly Z-up; rotate into Three.js Y-up
      mesh.rotation.x = -Math.PI / 2;
      loadedRoot = mesh;
    }

    const { pivot: wrappedPivot, rawSize } = normalizeAndCenter(loadedRoot);

    wrappedPivot.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });

    const stats = collectGeometryStats(wrappedPivot, primaryFile.name, format, rawSize);

    if (missingResources.size > 0) {
      warnings.push(
        `Missing companion files: ${Array.from(missingResources).slice(0, 4).join(', ')}`,
      );
    }

    if (stats.triangleCount > HIGH_POLY_WARNING_THRESHOLD) {
      warnings.push(
        `High-poly mesh (${stats.triangleCount.toLocaleString('en-US')} triangles) — orbit performance may vary.`,
      );
    }

    return {
      object: wrappedPivot,
      stats,
      warnings,
    };
  } catch (err) {
    revokeAll();
    throw err;
  } finally {
    if (pendingItems === 0) {
      revokeAll();
    }
  }
};
