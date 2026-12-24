import { useState } from 'react';
import { Box, Heart, Layers, Sun, Upload } from 'lucide-react';
import './App.css';

type RenderMode = 'mesh' | 'edge' | 'vertex';
type LightingPreset = 'studio' | 'daylight' | 'moody';

const RENDER_MODES: Array<{ id: RenderMode; label: string }> = [
  { id: 'mesh', label: 'Mesh' },
  { id: 'edge', label: 'Edge' },
  { id: 'vertex', label: 'Vertex' },
];

const LIGHTING_PRESETS: Array<{ id: LightingPreset; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'moody', label: 'Moody' },
];

export default function App() {
  const [renderMode, setRenderMode] = useState<RenderMode>('mesh');
  const [lighting, setLighting] = useState<LightingPreset>('studio');

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b0d12] text-slate-100">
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
          {/* Render Mode Switcher */}
          <div
            role="group"
            aria-label="Render mode"
            className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5"
          >
            <Layers className="mx-2 h-3.5 w-3.5 text-slate-400" />
            {RENDER_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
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
      <main className="polyscope-canvas-host flex min-h-0 flex-1 items-center justify-center bg-[radial-gradient(circle_at_center,_#161b26_0%,_#0b0d12_70%)] p-6">
        <div className="flex max-w-md flex-col items-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/70 p-8 text-center backdrop-blur-xs">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-white">Drop a 3D model to inspect</h2>
          <p className="mt-1.5 text-xs text-slate-400">
            Supports <code className="text-slate-200">.glb</code>,{' '}
            <code className="text-slate-200">.gltf</code>, and{' '}
            <code className="text-slate-200">.obj</code> — processed 100% locally in your browser.
          </p>
          <p className="mt-4 font-mono text-[11px] text-slate-500">
            Mode: {renderMode} • Lighting: {lighting}
          </p>
        </div>
      </main>
    </div>
  );
}
