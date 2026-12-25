import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { LightingPreset, RenderMode } from '../types/viewer';
import { disposeObject3D } from '../viewer/loadModel';

interface ViewportProps {
  model: THREE.Object3D | null;
  renderMode: RenderMode;
  lighting: LightingPreset;
  resetSignal: number;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(3.4, 2.4, 3.8);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.9, 0);

function frameCameraToObject(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  object: THREE.Object3D | null,
): void {
  if (!object) {
    camera.position.copy(DEFAULT_CAMERA_POS);
    controls.target.copy(DEFAULT_TARGET);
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
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const distance = Math.max(sphere.radius / Math.sin(fovRad / 2), 1.5) * 1.35;

  const direction = new THREE.Vector3(0.75, 0.45, 0.85).normalize();
  controls.target.copy(sphere.center);
  camera.position.copy(sphere.center).addScaledVector(direction, distance);
  camera.near = Math.max(0.01, distance / 100);
  camera.far = Math.max(100, distance * 25);
  camera.updateProjectionMatrix();
  controls.update();
}

export function Viewport({ model, renderMode, lighting, resetSignal }: ViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const activeModelRef = useRef<THREE.Object3D | null>(null);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);

  // Initialize Three.js scene once (StrictMode-safe cleanup)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0d12');
    sceneRef.current = scene;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 200);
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
    renderer.toneMappingExposure = 1.0;

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.2;
    controls.maxDistance = 80;
    controls.target.copy(DEFAULT_TARGET);
    controls.update();
    controlsRef.current = controls;

    // Baseline lighting (Day 4 expands this with full presets + PMREM reflections)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    const ambient = new THREE.AmbientLight(0xffffff, 0.25);

    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(5, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    const d = 4;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.7);
    fill.position.set(-5, 3, -4);

    scene.add(hemi, ambient, key, fill);
    lightsRef.current = { ambient, key, fill, hemi };

    // Reference grid & subtle shadow-receiving ground plane
    const grid = new THREE.GridHelper(10, 20, 0x334155, 0x1e293b);
    grid.position.y = 0;
    scene.add(grid);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.32 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.001;
    ground.receiveShadow = true;
    scene.add(ground);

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
        scene.remove(activeModelRef.current);
        disposeObject3D(activeModelRef.current);
        activeModelRef.current = null;
      }

      grid.geometry.dispose();
      if (Array.isArray(grid.material)) {
        grid.material.forEach((m) => m.dispose());
      } else {
        grid.material.dispose();
      }
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();

      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }

      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      lightsRef.current = null;
    };
  }, []);

  // Swap loaded model cleanly and dispose previous GPU resources
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !controls) return;

    if (activeModelRef.current && activeModelRef.current !== model) {
      scene.remove(activeModelRef.current);
      disposeObject3D(activeModelRef.current);
      activeModelRef.current = null;
    }

    if (model) {
      scene.add(model);
      activeModelRef.current = model;
      frameCameraToObject(camera, controls, model);
    } else {
      frameCameraToObject(camera, controls, null);
    }
  }, [model]);

  // Basic wireframe toggle for Day 2; Day 3 will add dedicated Edge & Vertex passes
  useEffect(() => {
    const activeModel = activeModelRef.current;
    if (!activeModel) return;

    activeModel.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if ('wireframe' in mat && typeof mat.wireframe === 'boolean') {
          mat.wireframe = renderMode === 'edge';
        }
      }
    });
  }, [renderMode, model]);

  // Baseline lighting mood adjustment (Day 4 adds full HDRI/PMREM presets)
  useEffect(() => {
    const lights = lightsRef.current;
    const scene = sceneRef.current;
    if (!lights || !scene) return;

    if (lighting === 'daylight') {
      scene.background = new THREE.Color('#131926');
      lights.hemi.intensity = 1.25;
      lights.key.color.set(0xfff7ed);
      lights.key.intensity = 2.4;
      lights.fill.intensity = 0.9;
    } else if (lighting === 'moody') {
      scene.background = new THREE.Color('#07080c');
      lights.hemi.intensity = 0.35;
      lights.key.color.set(0xc7d2fe);
      lights.key.intensity = 2.2;
      lights.fill.intensity = 0.3;
    } else {
      scene.background = new THREE.Color('#0b0d12');
      lights.hemi.intensity = 0.85;
      lights.key.color.set(0xffffff);
      lights.key.intensity = 2.0;
      lights.fill.intensity = 0.7;
    }
  }, [lighting]);

  // Reset camera view when requested from toolbar
  useEffect(() => {
    if (resetSignal === 0) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    frameCameraToObject(camera, controls, activeModelRef.current);
  }, [resetSignal]);

  return <div ref={containerRef} className="h-full w-full" />;
}
