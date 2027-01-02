import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import type { Object3D } from 'three';
import {
  AlertTriangle,
  Box,
  Camera,
  FolderOpen,
  Grid3x3,
  Heart,
  Layers,
  Loader2,
  Palette,
  RefreshCw,
  RotateCcw,
  Scan,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { MaterialPanel } from './components/MaterialPanel';
import { Viewport } from './components/Viewport';
import {
  DEFAULT_MATERIAL_OVERRIDE,
  LIGHTING_PRESETS,
  RENDER_MODES,
  type LightingPreset,
  type MaterialOverrideState,
  type ModelStats,
  type RenderMode,
} from './types/viewer';
import { extractFilesFromDataTransfer } from './viewer/fileDrop';
import { disposeObject3D, loadModelFromFiles } from './viewer/loadModel';
import { buildSnapshotFileName, resolveViewportShortcut } from './viewer/shortcuts';
import { formatCount, formatDimensions, SUPPORTED_FILE_ACCEPT } from './viewer/viewerUtils';
import './App.css';

export default function App() {
  const [renderMode, setRenderMode] = useState<RenderMode>('mesh');
  const [lighting, setLighting] = useState<LightingPreset>('studio');
  const [materialOverride, setMaterialOverride] =
    useState<MaterialOverrideState>(DEFAULT_MATERIAL_OVERRIDE);
  const [isMaterialOpen, setIsMaterialOpen] = useState(false);
  const [turntable, setTurntable] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showBoundingBox, setShowBoundingBox] = useState(false);
  const [model, setModel] = useState<Object3D | null>(null);
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [snapshotSignal, setSnapshotSignal] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const loadRequestIdRef = useRef(0);
  const hasModelRef = useRef(false);

  useEffect(() => {
    hasModelRef.current = model !== null;
  }, [model]);

  useEffect(() => {
    return () => {
      loadRequestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = resolveViewportShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        repeat: event.repeat,
        isComposing: event.isComposing,
        target: event.target as HTMLElement | null,
      });
      if (!action) return;

      if (action.type === 'toggleTurntable') {
        event.preventDefault();
        setTurntable((prev) => !prev);
      } else if (action.type === 'renderMode') {
        setRenderMode(action.mode);
      } else if (action.type === 'resetCamera') {
        setResetSignal((prev) => prev + 1);
      } else if (action.type === 'toggleBoundingBox') {
        if (!hasModelRef.current) return;
        setShowBoundingBox((prev) => !prev);
      } else if (action.type === 'toggleGrid') {
        setShowGrid((prev) => !prev);
      } else if (action.type === 'toggleMaterialPanel') {
        setIsMaterialOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSnapshotCapture = useCallback(
    (dataUrl: string) => {
      if (!dataUrl) return;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = buildSnapshotFileName(stats?.fileName);
      link.click();
    },
    [stats?.fileName],
  );

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const requestId = ++loadRequestIdRef.current;
    setIsLoading(true);
    setError(null);
    setWarnings([]);

    try {
      const result = await loadModelFromFiles(files);
      if (requestId !== loadRequestIdRef.current) {
        disposeObject3D(result.object);
        return;
      }
      setModel(result.object);
      setStats(result.stats);
      setWarnings(result.warnings);
    } catch (err) {
      if (requestId !== loadRequestIdRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load 3D model.');
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  const onFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void handleFiles(event.target.files);
    }
    event.target.value = '';
  };

  const onDragEnter = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const onDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
  };

  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const dropRequestId = ++loadRequestIdRef.current;
    void extractFilesFromDataTransfer(event.dataTransfer)
      .then((files) => {
        if (dropRequestId !== loadRequestIdRef.current) return;
        if (files.length > 0) {
          void handleFiles(files);
        } else {
          setError('No supported 3D files found in the dropped item.');
        }
      })
      .catch(() => {
        if (dropRequestId !== loadRequestIdRef.current) return;
        setError('Failed to read dropped files.');
      });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b0d12] text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={SUPPORTED_FILE_ACCEPT}
        onChange={onFileInputChange}
        className="hidden"
      />

      {/* Top Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/90 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Box className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white">Polyscope</h1>
            <p className="text-[11px] text-slate-400">Client-side WebGL 3D Inspector</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-indigo-500/60 hover:bg-slate-800"
          >
            <FolderOpen className="h-3.5 w-3.5 text-indigo-400" />
            Open
          </button>

          <button
            type="button"
            onClick={() => setResetSignal((prev) => prev + 1)}
            title="Reset camera view (R)"
            aria-label="Reset camera view"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          {/* Render Mode Switcher */}
          <div
            role="group"
            aria-label="Render mode"
            className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5"
          >
            <Layers className="mx-2 h-3.5 w-3.5 text-slate-400" />
            {RENDER_MODES.map((mode, idx) => (
              <button
                key={mode.id}
                type="button"
                title={`${mode.label} (${idx + 1})`}
                aria-pressed={renderMode === mode.id}
                onClick={() => setRenderMode(mode.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  renderMode === mode.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Lighting Preset Switcher */}
          <div
            role="group"
            aria-label="Lighting preset"
            className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5"
          >
            <Sun className="mx-2 h-3.5 w-3.5 text-slate-400" />
            {LIGHTING_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={lighting === preset.id}
                onClick={() => setLighting(preset.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  lighting === preset.id
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Material Popover Trigger */}
          <button
            type="button"
            title="Toggle PBR material panel (M)"
            aria-expanded={isMaterialOpen}
            onClick={() => setIsMaterialOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              isMaterialOpen || materialOverride.enabled
                ? 'border-indigo-500/70 bg-indigo-600/20 text-white'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
            }`}
          >
            <Palette className="h-3.5 w-3.5 text-indigo-400" />
            Material
            {materialOverride.enabled && (
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
            )}
          </button>

          <a
            href="https://github.com/sponsors/jaganganesh"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-pink-500/50 hover:text-white"
          >
            <Heart className="h-3.5 w-3.5 text-pink-400" />
            Sponsor
          </a>
        </div>
      </header>

      {/* Main 3D Viewport Area */}
      <main
        className="polyscope-canvas-host relative min-h-0 flex-1 overflow-hidden"
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <Viewport
          model={model}
          renderMode={renderMode}
          lighting={lighting}
          materialOverride={materialOverride}
          turntable={turntable}
          showGrid={showGrid}
          showBoundingBox={showBoundingBox}
          resetSignal={resetSignal}
          snapshotSignal={snapshotSignal}
          onSnapshotCapture={handleSnapshotCapture}
        />

        {/* PBR Material Panel */}
        {isMaterialOpen && (
          <MaterialPanel
            value={materialOverride}
            onChange={setMaterialOverride}
            onClose={() => setIsMaterialOpen(false)}
          />
        )}

        {/* Empty-state Drop Zone */}
        {!model && !isLoading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pointer-events-auto flex max-w-md flex-col items-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/75 p-8 text-center backdrop-blur-xs transition hover:border-indigo-500/70"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                <Upload className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-white">Drop a 3D model or folder</h2>
              <p className="mt-1.5 text-xs text-slate-400">
                Supports <code className="text-slate-200">.glb</code>,{' '}
                <code className="text-slate-200">.gltf</code>,{' '}
                <code className="text-slate-200">.obj</code>, and{' '}
                <code className="text-slate-200">.stl</code> — processed 100% locally in your
                browser.
              </p>
              <p className="mt-4 font-mono text-[11px] text-slate-500">
                Click or drag & drop files / folders to open
              </p>
            </button>
          </div>
        )}

        {/* Drag-over highlight */}
        {isDragging && (
          <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-400 bg-indigo-950/40 backdrop-blur-[2px]">
            <p className="rounded-lg bg-slate-950/85 px-4 py-2 text-sm font-medium text-indigo-200">
              Release to load model in Polyscope
            </p>
          </div>
        )}

        {/* Loading indicator */}
        {isLoading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px]">
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-950/90 px-4 py-2.5 text-xs font-medium text-slate-200">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              Loading model locally…
            </div>
          </div>
        )}

        {/* Model Stats HUD */}
        {stats && (
          <aside
            aria-label="Loaded model statistics"
            className="absolute bottom-16 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-xl border border-slate-800 bg-slate-950/85 px-3.5 py-2.5 text-[11px] text-slate-300 backdrop-blur-xs sm:max-w-xs md:bottom-3"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="truncate font-medium text-white" title={stats.fileName}>
                {stats.fileName}
              </span>
              <span className="shrink-0 rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-indigo-300">
                {stats.format}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[10px] text-slate-400">
              <span>Verts: {formatCount(stats.vertexCount)}</span>
              <span>Tris: {formatCount(stats.triangleCount)}</span>
              <span className="col-span-2">Size: {formatDimensions(stats.rawSize)}</span>
            </div>
          </aside>
        )}

        {/* Floating Viewport Inspector Bar */}
        <div
          role="toolbar"
          aria-label="Viewport inspection tools"
          className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/85 p-1 text-xs backdrop-blur-xs"
        >
          <button
            type="button"
            title="Toggle turntable rotation (Space)"
            aria-pressed={turntable}
            onClick={() => setTurntable((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
              turntable
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${turntable ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Turntable</span>
          </button>

          <button
            type="button"
            title="Toggle bounding box (B)"
            aria-pressed={showBoundingBox}
            disabled={!model}
            onClick={() => setShowBoundingBox((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
              showBoundingBox && model
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Scan className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Bounds</span>
          </button>

          <button
            type="button"
            title="Toggle reference grid (G)"
            aria-pressed={showGrid}
            onClick={() => setShowGrid((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
              showGrid
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Grid3x3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Grid</span>
          </button>

          <div className="mx-0.5 h-4 w-px bg-slate-800" />

          <button
            type="button"
            title="Download PNG snapshot"
            disabled={!model}
            onClick={() => setSnapshotSignal((prev) => prev + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Snapshot</span>
          </button>
        </div>

        {/* Warnings & Errors */}
        {(error || warnings.length > 0) && (
          <div
            className={`absolute right-3 z-10 flex max-w-sm flex-col gap-2 ${
              isMaterialOpen ? 'bottom-16 md:bottom-3' : 'top-3'
            }`}
          >
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/90 px-3 py-2 text-xs text-rose-100 backdrop-blur-xs">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span className="flex-1">{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Dismiss error"
                  className="text-rose-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/90 px-3 py-2 text-xs text-amber-100 backdrop-blur-xs">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <div className="flex-1 space-y-1">
                  {warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setWarnings([])}
                  aria-label="Dismiss warnings"
                  className="text-amber-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
