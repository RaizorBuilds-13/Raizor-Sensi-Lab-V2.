import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Info, ShieldAlert } from 'lucide-react';
import type {
  DeviceSpec,
  DpiHistoryEntry,
  ScannedHardwareReport,
} from '../types/domain';
import { analyzeDpiConfiguration } from '../engine/dpiEngine';
import { formatDeviceLabel } from '../utils/formatters';

interface DpiCenterViewProps {
  activeDevice: DeviceSpec;
  scanReport: ScannedHardwareReport | null;
  dpiHistory: DpiHistoryEntry[];
  onSaveDpiEntry: (entry: DpiHistoryEntry) => void;
}

export const DpiCenterView: React.FC<DpiCenterViewProps> = ({
  activeDevice,
  scanReport,
  dpiHistory,
  onSaveDpiEntry,
}) => {
  const [targetDpi, setTargetDpi] = useState<number>(() =>
    activeDevice.platform === 'ios'
      ? activeDevice.defaultDpi
      : Math.min(600, Math.round(activeDevice.defaultDpi * 1.25))
  );

  const analysis = useMemo(
    () =>
      analyzeDpiConfiguration({
        platform: activeDevice.platform,
        widthPx: activeDevice.widthPx,
        heightPx: activeDevice.heightPx,
        screenInches: activeDevice.screenInches,
        ramGb: activeDevice.ramGb,
        originalDpi: activeDevice.defaultDpi,
        targetDpi,
      }),
    [activeDevice, targetDpi]
  );

  const handleLogHistory = () => {
    onSaveDpiEntry({
      id: `dpi-${Date.now()}`,
      deviceLabel: formatDeviceLabel(activeDevice),
      originalDpi: analysis.originalDpi,
      targetDpi: analysis.targetDpi,
      smallestWidthDp: analysis.smallestWidthDp,
      warningLevel: analysis.warningLevel,
      createdAt: new Date().toISOString(),
    });
  };

  const handleExportDpi = () => {
    const payload = {
      device: formatDeviceLabel(activeDevice),
      platform: activeDevice.platform,
      originalSmallestWidthDp: analysis.originalDpi,
      targetSmallestWidthDp: analysis.targetDpi,
      safeRangeDp: [analysis.safeMinDpi, analysis.safeMaxDpi],
      warningLevel: analysis.warningLevel,
      warnings: analysis.warnings,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raizor-dpi-${activeDevice.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusMeta = {
    nominal: { label: 'Nominal Safe Range', cls: 'text-emerald-400', Icon: CheckCircle2 },
    caution: { label: 'Caution — Tablet UI Threshold', cls: 'text-amber-400', Icon: AlertTriangle },
    high_risk: { label: 'High Risk — Exceeds Safe RAM Ceiling', cls: 'text-red-400', Icon: ShieldAlert },
    unsupported: { label: 'Not Modifiable on iOS / iPadOS', cls: 'text-zinc-300', Icon: Info },
  }[analysis.warningLevel];

  const StatusIcon = statusMeta.Icon;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-white">DPI &amp; Display Density Center</h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                {formatDeviceLabel(activeDevice)} · Original Baseline{' '}
                {activeDevice.defaultDpi}dp
              </p>
            </div>
            <div className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusMeta.cls}`}>
              <StatusIcon className="w-4 h-4" />
              <span>{statusMeta.label}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#16181f] border border-[#242630] rounded-lg p-3.5">
              <div className="text-xs text-zinc-400">Original Baseline</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white mt-1">
                {analysis.originalDpi} dp
              </div>
            </div>
            <div className="bg-[#16181f] border border-[#242630] rounded-lg p-3.5">
              <div className="text-xs text-zinc-400">Safe Ceiling</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white mt-1">
                {analysis.safeMaxDpi} dp
              </div>
            </div>
            <div className="bg-[#16181f] border border-[#242630] rounded-lg p-3.5">
              <div className="text-xs text-zinc-400">Detected DPR</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white mt-1">
                {scanReport?.devicePixelRatio ?? 'N/A'}x
              </div>
            </div>
            <div className="bg-[#16181f] border border-[#242630] rounded-lg p-3.5">
              <div className="text-xs text-zinc-400">Device RAM</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white mt-1">
                {activeDevice.ramGb} GB
              </div>
            </div>
          </div>

          {/* Manual DPI Calculator */}
          <div className="space-y-3 pt-2 border-t border-[#1e2029]">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="manual-dpi-input" className="text-zinc-200 font-medium">
                Manual Android Smallest Width (dp)
              </label>
              <span className="font-mono tabular-nums text-white font-semibold">
                {analysis.targetDpi} dp
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                id="manual-dpi-input"
                type="range"
                min={280}
                max={900}
                disabled={!analysis.isDpiModifiable}
                value={analysis.targetDpi}
                onChange={(e) => setTargetDpi(Number(e.target.value))}
                className="flex-1 min-w-[200px] raizor-slider disabled:opacity-40"
              />
              <input
                type="number"
                aria-label="Exact target DPI value"
                min={280}
                max={900}
                disabled={!analysis.isDpiModifiable}
                value={analysis.targetDpi}
                onChange={(e) => setTargetDpi(Number(e.target.value) || activeDevice.defaultDpi)}
                className="w-24 rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-1.5 text-sm font-mono tabular-nums text-white disabled:opacity-40"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleLogHistory}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors"
              >
                Save to DPI History
              </button>
              <button
                type="button"
                onClick={() => setTargetDpi(activeDevice.defaultDpi)}
                disabled={!analysis.isDpiModifiable}
                className="px-3.5 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-40"
              >
                Reset to Original ({activeDevice.defaultDpi}dp)
              </button>
              <button
                type="button"
                onClick={handleExportDpi}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Recommendation</span>
              </button>
            </div>
          </div>
        </div>

        {/* Compatibility Warnings & Platform Rules */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">Safety &amp; Platform Advisories</h2>
            <ul className="space-y-2 text-xs text-zinc-300 list-disc list-inside leading-relaxed">
              {analysis.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
            <div className="pt-3 border-t border-[#1e2029] text-xs text-zinc-400">
              Android path: Settings &rarr; Developer Options &rarr; Drawing &rarr; Smallest width.
              iOS users do not have custom DPI modification and should tune in-game OB55 sliders directly.
            </div>
          </div>

          <div className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">
              DPI History ({dpiHistory.length})
            </h2>
            {dpiHistory.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No DPI entries logged yet. Click Save to DPI History to record your baseline and target values.
              </p>
            ) : (
              <div className="divide-y divide-[#1e2029] max-h-56 overflow-y-auto">
                {dpiHistory.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <div className="text-zinc-200 font-medium truncate">{item.deviceLabel}</div>
                      <div className="text-zinc-500">
                        {new Date(item.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-zinc-100 shrink-0">
                      {item.originalDpi} &rarr; {item.targetDpi}dp
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
