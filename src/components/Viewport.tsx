import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { LightingPreset, RenderMode } from '../types/viewer';
import { disposeObject3D } from '../viewer/loadModel';

interface ViewportProps {
  model: THREE.Object3D | null;
  renderMode: RenderMode;
  lighting: LightingPreset;
  resetSignal: number;
}

interface LightingConfig {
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

const LIGHTING_CONFIGS: Record<LightingPreset, LightingConfig> = {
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

const DEFAULT_CAMERA_POS = new THREE.Vector3(3.4, 2.4, 3.8);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.9, 0);
const EDGE_OVERLAY_NAME = '__polyscope_edge_overlay__';
const VERTEX_OVERLAY_NAME = '__polyscope_vertex_overlay__';
const EDGE_THRESHOLD_ANGLE = 25;
const MAX_VERTEX_POINTS = 250_000;

function frameCameraAndShadows(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  keyLight: THREE.DirectionalLight | null,
  object: THREE.Object3D | null,
): void {
  if (!object) {
    camera.position.copy(DEFAULT_CAMERA_POS);
    controls.target.copy(DEFAULT_TARGET);
    controls.minDistance = 0.2;
    controls.maxDistance = 80;
    camera.near = 0.05;
    camera.far = 200;
    camera.updateProjectionMatrix();
    controls.update();
    return;
  }

  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) {
    camera.position.copy(DEFAULT_CAMERA_POS);
    controls.target.copy(DEFAULT_TARGET);
    controls.update();
    return;
  }

  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.1);
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const distance = Math.max(radius / Math.sin(fovRad / 2), 0.6) * 1.35;

  const direction = new THREE.Vector3(0.75, 0.45, 0.85).normalize();
  controls.target.copy(sphere.center);
  camera.position.copy(sphere.center).addScaledVector(direction, distance);

  controls.minDistance = Math.max(0.05, radius * 0.25);
  controls.maxDistance = Math.max(25, radius * 16);

  camera.near = Math.max(0.005, distance / 200);
  camera.far = Math.max(150, distance * 30);
  camera.updateProjectionMatrix();
  controls.update();

  if (keyLight) {
    const shadowBound = Math.max(3, radius * 2.2);
    const shadowCam = keyLight.shadow.camera;
    shadowCam.left = -shadowBound;
    shadowCam.right = shadowBound;
    shadowCam.top = shadowBound;
    shadowCam.bottom = -shadowBound;
    shadowCam.near = Math.max(0.5, shadowBound * 0.2);
    shadowCam.far = Math.max(30, shadowBound * 8);
    shadowCam.updateProjectionMatrix();
  }
}

function disposeMaterial(material: THREE.Material | THREE.Material[]): void {
  if (Array.isArray(material)) {
    material.forEach((m) => m.dispose());
  } else {
    material.dispose();
  }
}

function removeOverlays(root: THREE.Object3D, overlayName: string): void {
  const targets: THREE.Object3D[] = [];
  root.traverse((node) => {
    if (node.name === overlayName) {
      targets.push(node);
    }
  });

  for (const target of targets) {
    target.parent?.remove(target);
    if (target instanceof THREE.LineSegments || target instanceof THREE.Points) {
      if (overlayName === EDGE_OVERLAY_NAME) {
        target.geometry.dispose();
      } else if (
        overlayName === VERTEX_OVERLAY_NAME &&
        target.geometry !== (target.parent as THREE.Mesh | null)?.geometry
      ) {
        target.geometry.dispose();
      }
      disposeMaterial(target.material);
    }
  }
}

function setOverlayVisibility(root: THREE.Object3D, overlayName: string, visible: boolean): void {
  root.traverse((node) => {
    if (node.name === overlayName) {
      node.visible = visible;
    }
  });
}

function ensureEdgeOverlays(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && node.name !== EDGE_OVERLAY_NAME) {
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
}

function buildVertexGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const positionAttr = source.getAttribute('position');
  if (!positionAttr || positionAttr.count === 0) return null;

  const total = positionAttr.count;
  const stride = Math.max(1, Math.ceil(total / MAX_VERTEX_POINTS));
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
}

function ensureVertexOverlays(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && node.name !== EDGE_OVERLAY_NAME) {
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
}

export function Viewport({ model, renderMode, lighting, resetSignal }: ViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const activeModelRef = useRef<THREE.Object3D | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const groundMatRef = useRef<THREE.ShadowMaterial | null>(null);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialConfig = LIGHTING_CONFIGS.studio;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialConfig.background);
    scene.fog = new THREE.FogExp2(initialConfig.fogColor, 0.025);
    sceneRef.current = scene;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 200);
    camera.position.copy(DEFAULT_CAMERA_POS);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialConfig.exposure;
    rendererRef.current = renderer;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = initialConfig.envIntensity;
    roomEnv.dispose();
    pmremGenerator.dispose();

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.2;
    controls.maxDistance = 80;
    controls.target.copy(DEFAULT_TARGET);
    controls.update();
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight(
      initialConfig.hemiSky,
      initialConfig.hemiGround,
      initialConfig.hemiIntensity,
    );
    const ambient = new THREE.AmbientLight(0xffffff, initialConfig.ambientIntensity);

    const key = new THREE.DirectionalLight(initialConfig.keyColor, initialConfig.keyIntensity);
    key.position.set(...initialConfig.keyPosition);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0005;

    const fill = new THREE.DirectionalLight(initialConfig.fillColor, initialConfig.fillIntensity);
    fill.position.set(...initialConfig.fillPosition);

    scene.add(hemi, ambient, key, fill);
    lightsRef.current = { ambient, key, fill, hemi };

    const grid = new THREE.GridHelper(10, 20, initialConfig.gridMajor, initialConfig.gridMinor);
    grid.position.y = 0;
    scene.add(grid);
    gridRef.current = grid;

    const groundMat = new THREE.ShadowMaterial({ opacity: initialConfig.shadowOpacity });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.001;
    ground.receiveShadow = true;
    scene.add(ground);
    groundMatRef.current = groundMat;

    const handleContextLost = (event: Event) => {
      event.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(1, entry.contentRect.width);
      const nextHeight = Math.max(1, entry.contentRect.height);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      if (activeModelRef.current) {
        removeOverlays(activeModelRef.current, EDGE_OVERLAY_NAME);
        removeOverlays(activeModelRef.current, VERTEX_OVERLAY_NAME);
        scene.remove(activeModelRef.current);
        disposeObject3D(activeModelRef.current);
        activeModelRef.current = null;
      }

      envTarget.dispose();
      grid.geometry.dispose();
      disposeMaterial(grid.material);
      ground.geometry.dispose();
      disposeMaterial(ground.material);

      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }

      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      rendererRef.current = null;
      gridRef.current = null;
      groundMatRef.current = null;
      lightsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const keyLight = lightsRef.current?.key ?? null;
    if (!scene || !camera || !controls) return;

    if (activeModelRef.current && activeModelRef.current !== model) {
      removeOverlays(activeModelRef.current, EDGE_OVERLAY_NAME);
      removeOverlays(activeModelRef.current, VERTEX_OVERLAY_NAME);
      scene.remove(activeModelRef.current);
      disposeObject3D(activeModelRef.current);
      activeModelRef.current = null;
    }

    if (model) {
      scene.add(model);
      activeModelRef.current = model;
      frameCameraAndShadows(camera, controls, keyLight, model);
    } else {
      frameCameraAndShadows(camera, controls, keyLight, null);
    }
  }, [model]);

  useEffect(() => {
    const activeModel = activeModelRef.current;
    if (!activeModel) return;

    const isEdge = renderMode === 'edge';
    const isVertex = renderMode === 'vertex';

    if (isEdge) {
      ensureEdgeOverlays(activeModel);
      setOverlayVisibility(activeModel, EDGE_OVERLAY_NAME, true);
      setOverlayVisibility(activeModel, VERTEX_OVERLAY_NAME, false);
    } else if (isVertex) {
      ensureVertexOverlays(activeModel);
      setOverlayVisibility(activeModel, VERTEX_OVERLAY_NAME, true);
      setOverlayVisibility(activeModel, EDGE_OVERLAY_NAME, false);
    } else {
      setOverlayVisibility(activeModel, EDGE_OVERLAY_NAME, false);
      setOverlayVisibility(activeModel, VERTEX_OVERLAY_NAME, false);
    }

    activeModel.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.visible = true;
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
  }, [renderMode, model]);

  useEffect(() => {
    const lights = lightsRef.current;
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!lights || !scene || !renderer) return;

    const cfg = LIGHTING_CONFIGS[lighting];
    scene.background = new THREE.Color(cfg.background);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(cfg.fogColor);
    }
    renderer.toneMappingExposure = cfg.exposure;
    scene.environmentIntensity = cfg.envIntensity;

    lights.hemi.color.set(cfg.hemiSky);
    lights.hemi.groundColor.set(cfg.hemiGround);
    lights.hemi.intensity = cfg.hemiIntensity;

    lights.ambient.intensity = cfg.ambientIntensity;

    lights.key.color.set(cfg.keyColor);
    lights.key.intensity = cfg.keyIntensity;
    lights.key.position.set(...cfg.keyPosition);

    lights.fill.color.set(cfg.fillColor);
    lights.fill.intensity = cfg.fillIntensity;
    lights.fill.position.set(...cfg.fillPosition);

    if (groundMatRef.current) {
      groundMatRef.current.opacity = cfg.shadowOpacity;
    }

    const grid = gridRef.current;
    if (grid) {
      const materials = Array.isArray(grid.material) ? grid.material : [grid.material];
      const majorMat = materials[0] as THREE.LineBasicMaterial | undefined;
      const minorMat = materials[1] as THREE.LineBasicMaterial | undefined;
      if (majorMat?.color) majorMat.color.set(cfg.gridMajor);
      if (minorMat?.color) minorMat.color.set(cfg.gridMinor);
    }
  }, [lighting]);

  useEffect(() => {
    if (resetSignal === 0) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const keyLight = lightsRef.current?.key ?? null;
    if (!camera || !controls) return;
    frameCameraAndShadows(camera, controls, keyLight, activeModelRef.current);
  }, [resetSignal]);

  return <div ref={containerRef} className="h-full w-full" />;
}
