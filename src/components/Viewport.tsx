import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { LightingPreset, MaterialOverrideState, RenderMode } from '../types/viewer';
import { disposeObject3D } from '../viewer/loadModel';
import { applyMaterialOverride, cleanupMaterialOverride } from '../viewer/materialOverrides';
import {
  applyRenderMode,
  computeCameraFraming,
  createBoundingBoxHelper,
  DEFAULT_CAMERA_POS,
  DEFAULT_TARGET,
  disposeBoundingBoxHelper,
  disposeMaterial,
  EDGE_OVERLAY_NAME,
  LIGHTING_CONFIGS,
  removeOverlays,
  VERTEX_OVERLAY_NAME,
} from '../viewer/sceneHelpers';

interface ViewportProps {
  model: THREE.Object3D | null;
  renderMode: RenderMode;
  lighting: LightingPreset;
  materialOverride: MaterialOverrideState;
  turntable: boolean;
  showGrid: boolean;
  showBoundingBox: boolean;
  resetSignal: number;
  snapshotSignal: number;
  onSnapshotCapture?: (dataUrl: string) => void;
}

function frameCameraAndShadows(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  keyLight: THREE.DirectionalLight | null,
  object: THREE.Object3D | null,
): void {
  const plan = computeCameraFraming(object, camera.fov);

  camera.position.copy(plan.position);
  controls.target.copy(plan.target);
  controls.minDistance = plan.minDistance;
  controls.maxDistance = plan.maxDistance;
  camera.near = plan.near;
  camera.far = plan.far;
  camera.updateProjectionMatrix();
  controls.update();

  if (keyLight) {
    const shadowCam = keyLight.shadow.camera;
    shadowCam.left = -plan.shadowBound;
    shadowCam.right = plan.shadowBound;
    shadowCam.top = plan.shadowBound;
    shadowCam.bottom = -plan.shadowBound;
    shadowCam.near = plan.shadowNear;
    shadowCam.far = plan.shadowFar;
    shadowCam.updateProjectionMatrix();
  }
}

export function Viewport({
  model,
  renderMode,
  lighting,
  materialOverride,
  turntable,
  showGrid,
  showBoundingBox,
  resetSignal,
  snapshotSignal,
  onSnapshotCapture,
}: ViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const activeModelRef = useRef<THREE.Object3D | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const bboxHelperRef = useRef<THREE.Box3Helper | null>(null);
  const groundMatRef = useRef<THREE.ShadowMaterial | null>(null);
  const isContextLostRef = useRef(false);
  const showGridRef = useRef(showGrid);
  const onSnapshotCaptureRef = useRef(onSnapshotCapture);
  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);

  useEffect(() => {
    onSnapshotCaptureRef.current = onSnapshotCapture;
  }, [onSnapshotCapture]);

  useEffect(() => {
    showGridRef.current = showGrid;
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialConfig = LIGHTING_CONFIGS.studio;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialConfig.background);
    scene.fog = new THREE.FogExp2(initialConfig.fogColor, 0.025);
    sceneRef.current = scene;

    let lastWidth = Math.max(1, container.clientWidth);
    let lastHeight = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(45, lastWidth / lastHeight, 0.05, 200);
    camera.position.copy(DEFAULT_CAMERA_POS);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(lastWidth, lastHeight);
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
    controls.autoRotateSpeed = 1.6;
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

    const groundMat = new THREE.ShadowMaterial({ opacity: initialConfig.shadowOpacity });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.001;
    ground.receiveShadow = true;
    scene.add(ground);
    groundMatRef.current = groundMat;

    let rafId = 0;
    isContextLostRef.current = false;

    const animate = () => {
      if (isContextLostRef.current) return;
      rafId = window.requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      isContextLostRef.current = true;
      window.cancelAnimationFrame(rafId);
    };

    const handleContextRestored = () => {
      isContextLostRef.current = false;
      animate();
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(1, Math.round(entry.contentRect.width));
      const nextHeight = Math.max(1, Math.round(entry.contentRect.height));
      if (nextWidth === lastWidth && nextHeight === lastHeight) return;
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    });
    resizeObserver.observe(container);

    animate();

    return () => {
      isContextLostRef.current = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      disposeBoundingBoxHelper(bboxHelperRef.current);
      bboxHelperRef.current = null;

      if (activeModelRef.current) {
        cleanupMaterialOverride(activeModelRef.current);
        removeOverlays(activeModelRef.current, EDGE_OVERLAY_NAME);
        removeOverlays(activeModelRef.current, VERTEX_OVERLAY_NAME);
        scene.remove(activeModelRef.current);
        disposeObject3D(activeModelRef.current);
        activeModelRef.current = null;
      }

      if (gridRef.current) {
        scene.remove(gridRef.current);
        gridRef.current.geometry.dispose();
        disposeMaterial(gridRef.current.material);
        gridRef.current = null;
      }

      envTarget.dispose();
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

    disposeBoundingBoxHelper(bboxHelperRef.current);
    bboxHelperRef.current = null;

    if (activeModelRef.current && activeModelRef.current !== model) {
      cleanupMaterialOverride(activeModelRef.current);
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
    const scene = sceneRef.current;
    const activeModel = activeModelRef.current;
    if (!scene || !activeModel) return;

    if (!showBoundingBox) {
      if (bboxHelperRef.current) {
        bboxHelperRef.current.visible = false;
      }
      return;
    }

    if (!bboxHelperRef.current) {
      const helper = createBoundingBoxHelper(activeModel);
      if (!helper) return;
      scene.add(helper);
      bboxHelperRef.current = helper;
    } else {
      bboxHelperRef.current.visible = true;
    }
  }, [showBoundingBox, model]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = turntable;
    }
  }, [turntable]);

  useEffect(() => {
    const activeModel = activeModelRef.current;
    if (!activeModel) return;
    applyMaterialOverride(activeModel, materialOverride);
  }, [materialOverride, model]);

  useEffect(() => {
    const activeModel = activeModelRef.current;
    if (!activeModel) return;
    applyRenderMode(activeModel, renderMode);
  }, [renderMode, materialOverride.enabled, model]);

  useEffect(() => {
    const lights = lightsRef.current;
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!lights || !scene || !renderer) return;

    const cfg = LIGHTING_CONFIGS[lighting];
    if (scene.background instanceof THREE.Color) {
      scene.background.set(cfg.background);
    } else {
      scene.background = new THREE.Color(cfg.background);
    }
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

    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      disposeMaterial(gridRef.current.material);
    }
    const nextGrid = new THREE.GridHelper(10, 20, cfg.gridMajor, cfg.gridMinor);
    nextGrid.position.y = 0;
    nextGrid.visible = showGridRef.current;
    scene.add(nextGrid);
    gridRef.current = nextGrid;
  }, [lighting]);

  useEffect(() => {
    if (resetSignal === 0) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const keyLight = lightsRef.current?.key ?? null;
    if (!camera || !controls) return;
    frameCameraAndShadows(camera, controls, keyLight, activeModelRef.current);
  }, [resetSignal]);

  useEffect(() => {
    if (snapshotSignal === 0 || isContextLostRef.current) return;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const onCapture = onSnapshotCaptureRef.current;
    if (!renderer || !scene || !camera || !controls || !onCapture) return;

    try {
      controls.update();
      renderer.render(scene, camera);
      onCapture(renderer.domElement.toDataURL('image/png'));
    } catch {
      // Ignore snapshot failures when canvas export is blocked or context is unavailable
    }
  }, [snapshotSignal]);

  return <div ref={containerRef} className="h-full w-full" />;
}
