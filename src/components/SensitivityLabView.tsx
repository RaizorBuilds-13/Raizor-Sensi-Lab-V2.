import React, { useState } from 'react';
import { Copy, Download, Lock, RotateCcw, Save } from 'lucide-react';
import type {
  AppVersionBounds,
  CalibrationAdjustments,
  DeviceSpec,
  OB55SensitivityOutput,
  OptimizationProfileCode,
  SensitivityProfilePreset,
} from '../types/domain';
import { SensitivityChart } from './SensitivityChart';
import { formatDeviceLabel } from '../utils/formatters';

interface SensitivityLabViewProps {
  activeDevice: DeviceSpec;
  presets: SensitivityProfilePreset[];
  selectedProfileCode: OptimizationProfileCode;
  onSelectProfile: (code: OptimizationProfileCode) => void;
  bounds: AppVersionBounds;
  output: OB55SensitivityOutput;
  calibration: CalibrationAdjustments | null;
  manualOverrides: Record<string, number>;
  onChangeOverride: (key: string, value: number) => void;
  onResetOverrides: () => void;
  onSaveConfiguration: (source: 'engine' | 'manual') => Promise<void>;
  isPremiumUser: boolean;
  onOpenBilling: () => void;
}

export const SensitivityLabView: React.FC<SensitivityLabViewProps> = ({
  activeDevice,
  presets,
  selectedProfileCode,
  onSelectProfile,
  bounds,
  output,
  calibration,
  manualOverrides,
  onChangeOverride,
  onResetOverrides,
  onSaveConfiguration,
  isPremiumUser,
  onOpenBilling,
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const selectedPreset = presets.find((p) => p.code === selectedProfileCode) || presets[0];
  const isLocked = Boolean(selectedPreset?.isPremiumOnly && !isPremiumUser);

  const sliders: Array<{
    key: 'general' | 'redDot' | 'scope2x' | 'scope4x' | 'sniperScope' | 'freeCamera' | 'fireButtonSize';
    label: string;
    min: number;
    max: number;
    unit: string;
    value: number;
  }> = [
    { key: 'general', label: 'General', min: bounds.minSens, max: bounds.maxSens, unit: '', value: output.general },
    { key: 'redDot', label: 'Red Dot', min: bounds.minSens, max: bounds.maxSens, unit: '', value: output.redDot },
    { key: 'scope2x', label: '2x Scope', min: bounds.minSens, max: bounds.maxSens, unit: '', value: output.scope2x },
    { key: 'scope4x', label: '4x Scope', min: bounds.minSens, max: bounds.maxSens, unit: '', value: output.scope4x },
    { key: 'sniperScope', label: 'Sniper Scope', min: bounds.minSens, max: bounds.maxSens, unit: '', value: output.sniperScope },
    { key: 'freeCamera', label: 'Free Camera', min: bounds.minSens, max: bounds.maxSens, unit: '', value: output.freeCamera },
    { key: 'fireButtonSize', label: 'Fire Button Size', min: 25, max: 80, unit: '%', value: output.fireButtonSize },
  ];

  const handleCopy = async () => {
    const text = [
      `RAIZOR SENSI LAB V2 (${output.gameVersion})`,
      `Device: ${output.deviceLabel}`,
      `Profile: ${output.profileName}`,
      `General: ${output.general}`,
      `Red Dot: ${output.redDot}`,
      `2x Scope: ${output.scope2x}`,
      `4x Scope: ${output.scope4x}`,
      `Sniper Scope: ${output.sniperScope}`,
      `Free Camera: ${output.freeCamera}`,
      `Fire Button Size: ${output.fireButtonSize}%`,
      `Recommended DPI: ${output.recommendedDpi ?? 'Not applicable (iOS)'}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setStatusMessage('OB55 configuration copied to clipboard.');
    } catch {
      setStatusMessage('Clipboard unavailable in this context.');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raizor-${output.gameVersion.toLowerCase()}-${output.profileCode}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported OB55 configuration JSON.');
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const hasManual = Object.keys(manualOverrides).length > 0;
      await onSaveConfiguration(hasManual ? 'manual' : 'engine');
      setStatusMessage('Configuration saved to history and offline cache.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Free Fire {bounds.gamePatch} Engine</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatDeviceLabel(activeDevice)}
              </span>
              {calibration && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-400">Personal Calibration Active</span>
                </>
              )}
            </div>
            <h1 className="text-xl font-semibold text-white mt-1">
              Sensitivity & DPI Configuration Lab
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onResetOverrides}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Engine</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              disabled={isSaving || isLocked}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Config'}</span>
            </button>
          </div>
        </div>

        {/* 10 Optimization Profile Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {presets.map((preset) => {
            const active = preset.code === selectedProfileCode;
            return (
              <button
                key={preset.code}
                type="button"
                onClick={() => onSelectProfile(preset.code)}
                className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${
                  active
                    ? 'bg-red-600/15 border-red-600 text-white'
                    : 'bg-[#16181f] border-[#242630] text-zinc-300 hover:border-zinc-500'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-semibold truncate">
                  <span className="truncate">{preset.name}</span>
                  {preset.isPremiumOnly && !isPremiumUser && (
                    <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {preset.isPremiumOnly ? 'Pro Tournament Preset' : 'Standard OB55'}
                </div>
              </button>
            );
          })}
        </div>

        {selectedPreset && (
          <p className="text-xs text-zinc-400 border-t border-[#1e2029] pt-3">
            {selectedPreset.playstyle}
          </p>
        )}

        {statusMessage && (
          <div role="status" className="text-xs text-emerald-400">
            {statusMessage}
          </div>
        )}
      </section>

      {isLocked ? (
        <section className="bg-[#111216] border border-amber-500/40 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
            <Lock className="w-4 h-4" />
            <span>{selectedPreset.name} requires a verified Pro License</span>
          </div>
          <p className="text-sm text-zinc-400">
            Unlock tournament-grade Custom Room presets and full store-verified commercial features via Account &amp; Pro License.
          </p>
          <button
            type="button"
            onClick={onOpenBilling}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors"
          >
            Go to Pro License Verification
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive Sliders */}
          <div className="lg:col-span-7 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">OB55 Sensitivity Channels</h2>
            <div className="space-y-4">
              {sliders.map((s) => (
                <div key={s.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor={`slider-${s.key}`} className="text-zinc-300 font-medium">
                      {s.label}
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-white">
                      {s.value}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    id={`slider-${s.key}`}
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.value}
                    onChange={(e) => onChangeOverride(s.key, Number(e.target.value))}
                    className="w-full raizor-slider"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* DPI & Response Curve */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-white">Platform DPI Recommendation</h2>
              <div className="text-3xl font-semibold font-mono tabular-nums text-white">
                {output.recommendedDpi ? `${output.recommendedDpi} dp` : 'Not Supported on iOS'}
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{output.dpiNote}</p>
            </div>

            <div className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-white">Drag Velocity Response Curve</h2>
              <SensitivityChart points={output.responseCurve} maxSens={bounds.maxSens} />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
