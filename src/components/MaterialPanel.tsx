import { RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_MATERIAL_OVERRIDE,
  MATERIAL_PRESETS,
  type MaterialOverrideState,
} from '../types/viewer';

interface MaterialPanelProps {
  value: MaterialOverrideState;
  onChange: (next: MaterialOverrideState) => void;
  onClose: () => void;
}

type MaterialPreset = (typeof MATERIAL_PRESETS)[number];

export function MaterialPanel({ value, onChange, onClose }: MaterialPanelProps) {
  const selectPreset = (preset: MaterialPreset) => {
    if (preset.id === 'original') {
      onChange({
        ...value,
        enabled: false,
        preset: 'original',
      });
      return;
    }

    onChange({
      enabled: true,
      preset: preset.id,
      color: preset.color,
      roughness: preset.roughness,
      metalness: preset.metalness,
    });
  };

  return (
    <section
      aria-label="Material override controls"
      className="absolute right-3 top-3 z-20 w-64 rounded-xl border border-slate-800 bg-slate-950/95 p-3.5 text-xs text-slate-200 shadow-xl backdrop-blur-xs"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-white">PBR Material</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_MATERIAL_OVERRIDE)}
            title="Reset to original material"
            aria-label="Reset to original material"
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close material panel"
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {MATERIAL_PRESETS.map((preset) => {
          const isActive =
            preset.id === 'original' ? !value.enabled : value.enabled && value.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectPreset(preset)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                isActive
                  ? 'border-indigo-500 bg-indigo-600/25 text-white'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Custom PBR Controls */}
      <div className="mt-3.5 space-y-3 border-t border-slate-800 pt-3">
        <label className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">Base Color</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase text-slate-400">{value.color}</span>
            <input
              type="color"
              aria-label="Base color"
              value={value.color}
              onChange={(e) =>
                onChange({
                  ...value,
                  enabled: true,
                  preset: 'custom',
                  color: e.target.value,
                })
              }
              className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
            />
          </div>
        </label>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Roughness</span>
            <span className="font-mono text-[10px] text-slate-300">
              {value.roughness.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={value.roughness}
            onChange={(e) =>
              onChange({
                ...value,
                enabled: true,
                preset: 'custom',
                roughness: Number(e.target.value),
              })
            }
            className="w-full accent-indigo-500"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Metalness</span>
            <span className="font-mono text-[10px] text-slate-300">
              {value.metalness.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={value.metalness}
            onChange={(e) =>
              onChange({
                ...value,
                enabled: true,
                preset: 'custom',
                metalness: Number(e.target.value),
              })
            }
            className="w-full accent-indigo-500"
          />
        </label>
      </div>
    </section>
  );
}
