import React from 'react';
import {
  Crosshair,
  GitCompare,
  ScanLine,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';
import type {
  AppVersionBounds,
  DeviceSpec,
  OB55SensitivityOutput,
  SavedConfigurationRecord,
  ScannedHardwareReport,
} from '../types/domain';
import { SensitivityChart } from './SensitivityChart';
import { formatDeviceLabel } from '../utils/formatters';

interface OverviewViewProps {
  activeDevice: DeviceSpec;
  scanReport: ScannedHardwareReport | null;
  isScanning: boolean;
  onRunScan: () => void;
  currentOutput: OB55SensitivityOutput;
  bounds: AppVersionBounds;
  savedConfigs: SavedConfigurationRecord[];
  onNavigate: (tab: 'scanner' | 'sensitivity' | 'calibration' | 'dpi' | 'compare' | 'account' | 'admin') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  activeDevice,
  scanReport,
  isScanning,
  onRunScan,
  currentOutput,
  bounds,
  savedConfigs,
  onNavigate,
}) => {
  const metrics = [
    { label: 'General', value: currentOutput.general },
    { label: 'Red Dot', value: currentOutput.redDot },
    { label: '2x Scope', value: currentOutput.scope2x },
    { label: '4x Scope', value: currentOutput.scope4x },
    { label: 'Sniper Scope', value: currentOutput.sniperScope },
    { label: 'Free Camera', value: currentOutput.freeCamera },
    { label: 'Fire Button', value: `${currentOutput.fireButtonSize}%` },
    {
      label: 'Target DPI',
      value: currentOutput.recommendedDpi ? `${currentOutput.recommendedDpi}dp` : 'N/A (iOS)',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero / Active Device Telemetry Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#111216] border border-[#242630] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>Active Hardware Target</span>
              <span aria-hidden="true">·</span>
              <span>{activeDevice.platform === 'ios' ? 'Apple iOS / iPadOS' : 'Android'}</span>
              <span aria-hidden="true">·</span>
              <span>Free Fire {bounds.gamePatch}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
              {formatDeviceLabel(activeDevice)}
            </h1>
            <p className="text-sm text-zinc-400">
              {activeDevice.processor} · {activeDevice.ramGb} GB RAM · {activeDevice.widthPx}×
              {activeDevice.heightPx} · {activeDevice.maxRefreshRateHz}Hz
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#1e2029]">
            <button
              type="button"
              onClick={() => onNavigate('sensitivity')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Crosshair className="w-4 h-4" />
              <span>Open Sensitivity Lab</span>
            </button>
            <button
              type="button"
              onClick={onRunScan}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#2a2d3a] bg-[#17181e] hover:border-zinc-500 text-zinc-100 text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4 text-red-500" />
              <span>{isScanning ? 'Scanning Hardware...' : 'Scan Current Device'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calibration')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#2a2d3a] bg-[#17181e] hover:border-zinc-500 text-zinc-100 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-zinc-400" />
              <span>Calibrate Aim</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#111216] border border-[#242630] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">Runtime Browser Scan</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Live OS API & frame-timing display probe
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="text-xs font-medium text-red-400 hover:text-red-300 transition-colors whitespace-nowrap"
            >
              Full Scanner
            </button>
          </div>

          {scanReport ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm border-t border-[#1e2029] pt-4">
              <div>
                <dt className="text-xs text-zinc-500">Detected OS</dt>
                <dd className="text-zinc-100 font-medium truncate">{scanReport.osVersion}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Measured Refresh</dt>
                <dd className="text-zinc-100 font-mono tabular-nums">
                  {scanReport.measuredRefreshRateHz} Hz
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Physical Pixels</dt>
                <dd className="text-zinc-100 font-mono tabular-nums">
                  {scanReport.physicalWidthPx}×{scanReport.physicalHeightPx}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Pixel Ratio / Touch</dt>
                <dd className="text-zinc-100 font-mono tabular-nums">
                  {scanReport.devicePixelRatio}x · {scanReport.maxTouchPoints} pts
                </dd>
              </div>
            </dl>
          ) : (
            <div className="py-6 text-sm text-zinc-400 border-t border-[#1e2029]">
              Press Scan Current Device to inspect real screen density, frame rate, and OS hints.
            </div>
          )}
        </div>
      </section>

      {/* Primary OB55 Metrics Strip */}
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Active OB55 Configuration — {currentOutput.profileName}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">{currentOutput.dpiNote}</p>
          </div>
          <div className="text-xs text-zinc-400 font-mono tabular-nums">
            Scale {bounds.minSens}–{bounds.maxSens}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="bg-[#16181f] rounded-lg px-3.5 py-3"
            >
              <div className="text-xs text-zinc-400 truncate">{m.label}</div>
              <div className="text-xl font-semibold text-white font-mono tabular-nums mt-1">
                {m.value}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-[#1e2029]">
          <SensitivityChart points={currentOutput.responseCurve} maxSens={bounds.maxSens} />
        </div>
      </section>

      {/* Bottom Split: Quick Workflows & Recent Configurations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Engineering Modules</h2>
          <div className="divide-y divide-[#1e2029]">
            <button
              type="button"
              onClick={() => onNavigate('dpi')}
              className="w-full py-3 flex items-center justify-between text-left hover:text-red-400 transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-zinc-200">
                <Smartphone className="w-4 h-4 text-red-500" />
                DPI & Display Density Center
              </span>
              <span className="text-xs text-zinc-500">Open</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="w-full py-3 flex items-center justify-between text-left hover:text-red-400 transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-zinc-200">
                <GitCompare className="w-4 h-4 text-red-500" />
                Multi-Device Hardware Comparison
              </span>
              <span className="text-xs text-zinc-500">Open</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="w-full py-3 flex items-center justify-between text-left hover:text-red-400 transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-zinc-200">
                <Crosshair className="w-4 h-4 text-red-500" />
                Saved Profiles &amp; License Status
              </span>
              <span className="text-xs text-zinc-500">Open</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="w-full py-3 flex items-center justify-between text-left hover:text-red-400 transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-zinc-200">
                <SlidersHorizontal className="w-4 h-4 text-red-500" />
                Admin Database Console
              </span>
              <span className="text-xs text-zinc-500">Open</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recent Saved Configurations</h2>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="text-xs font-medium text-red-400 hover:text-red-300 transition-colors"
            >
              View All ({savedConfigs.length})
            </button>
          </div>

          {savedConfigs.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[#262832] rounded-lg space-y-2">
              <p className="text-sm text-zinc-400">
                No saved configurations yet. Generate and save an OB55 preset for offline access.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('sensitivity')}
                className="px-4 py-2 rounded-lg bg-[#191b23] border border-[#2c2f3c] text-xs font-medium text-white hover:border-red-600/60 transition-colors"
              >
                Create First Configuration
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#22242e] text-xs text-zinc-500">
                    <th className="pb-2.5 font-medium">Device</th>
                    <th className="pb-2.5 font-medium">Profile</th>
                    <th className="pb-2.5 font-medium text-right">Gen / RD</th>
                    <th className="pb-2.5 font-medium text-right">DPI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b1d25]">
                  {savedConfigs.slice(0, 4).map((cfg) => (
                    <tr key={cfg.id} className="h-10">
                      <td className="py-2 pr-3 text-zinc-200 truncate max-w-[160px]">
                        {cfg.deviceLabel}
                      </td>
                      <td className="py-2 pr-3 text-zinc-400 truncate max-w-[140px]">
                        {cfg.profileName} · v{cfg.versionNumber}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-zinc-100">
                        {cfg.general} / {cfg.redDot}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-zinc-400">
                        {cfg.recommendedDpi ?? 'iOS'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
