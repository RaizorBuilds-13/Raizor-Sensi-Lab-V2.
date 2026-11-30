import React, { useMemo, useState } from 'react';
import type {
  AppVersionBounds,
  DeviceSpec,
  OptimizationProfileCode,
  SensitivityProfilePreset,
} from '../types/domain';
import { calculateOB55Sensitivity } from '../engine/sensitivityEngine';
import { formatDeviceLabel } from '../utils/formatters';

interface CompareViewProps {
  devices: DeviceSpec[];
  presets: SensitivityProfilePreset[];
  bounds: AppVersionBounds;
}

export const CompareView: React.FC<CompareViewProps> = ({ devices, presets, bounds }) => {
  const [deviceAId, setDeviceAId] = useState(devices[0]?.id || '');
  const [deviceBId, setDeviceBId] = useState(devices[1]?.id || devices[0]?.id || '');
  const [deviceCId, setDeviceCId] = useState(devices[4]?.id || '');
  const [profileCode, setProfileCode] = useState<OptimizationProfileCode>('balanced_headshot');

  const selectedPreset = presets.find((p) => p.code === profileCode) || presets[0];

  const compared = useMemo(() => {
    const ids = [deviceAId, deviceBId, deviceCId].filter(Boolean);
    return ids
      .map((id) => devices.find((d) => d.id === id))
      .filter((d): d is DeviceSpec => Boolean(d))
      .map((device) => ({
        device,
        sens: calculateOB55Sensitivity({
          device,
          preset: selectedPreset,
          bounds,
        }),
      }));
  }, [deviceAId, deviceBId, deviceCId, devices, selectedPreset, bounds]);

  return (
    <div className="space-y-6">
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-white">Multi-Device Hardware Comparison</h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Compare processor, memory, panel metrics, and OB55 sensitivity profiles side by side.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span>Profile</span>
            <select
              value={profileCode}
              onChange={(e) => setProfileCode(e.target.value as OptimizationProfileCode)}
              className="rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
            >
              {presets.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: 'Device Slot A', value: deviceAId, setter: setDeviceAId },
            { label: 'Device Slot B', value: deviceBId, setter: setDeviceBId },
            { label: 'Device Slot C (Optional)', value: deviceCId, setter: setDeviceCId, allowEmpty: true },
          ].map((slot) => (
            <label key={slot.label} className="block space-y-1.5 text-xs text-zinc-400">
              <span>{slot.label}</span>
              <select
                value={slot.value}
                onChange={(e) => slot.setter(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                {slot.allowEmpty && <option value="">None</option>}
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatDeviceLabel(d)} ({d.platform.toUpperCase()})
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>

      {compared.length > 0 && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#22242e] text-xs text-zinc-400">
                <th className="pb-3 pr-4 font-medium">Specification / OB55 Channel</th>
                {compared.map(({ device }, idx) => (
                  <th key={`${device.id}-${idx}`} className="pb-3 px-4 font-semibold text-white">
                    {formatDeviceLabel(device)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b1d25]">
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Platform</td>
                {compared.map(({ device }, i) => (
                  <td key={i} className="py-2 px-4 text-zinc-200 uppercase text-xs font-mono">
                    {device.platform}
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Processor / SoC</td>
                {compared.map(({ device }, i) => (
                  <td key={i} className="py-2 px-4 text-zinc-200">
                    {device.processor}
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Memory (RAM)</td>
                {compared.map(({ device }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-zinc-200">
                    {device.ramGb} GB
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Display Dimensions &amp; Resolution</td>
                {compared.map(({ device }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-zinc-200">
                    {device.screenInches}&quot; · {device.widthPx}×{device.heightPx}
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Refresh / Touch Rate</td>
                {compared.map(({ device }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-zinc-200">
                    {device.maxRefreshRateHz} Hz / {device.touchSamplingHz ?? 'N/A'} Hz
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">General Sensitivity</td>
                {compared.map(({ sens }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums font-semibold text-red-400">
                    {sens.general}
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Red Dot Sensitivity</td>
                {compared.map(({ sens }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-white">
                    {sens.redDot}
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">2x / 4x / Sniper</td>
                {compared.map(({ sens }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-zinc-200">
                    {sens.scope2x} / {sens.scope4x} / {sens.sniperScope}
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Fire Button Size</td>
                {compared.map(({ sens }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-zinc-200">
                    {sens.fireButtonSize}%
                  </td>
                ))}
              </tr>
              <tr className="h-10">
                <td className="py-2 pr-4 text-zinc-400">Recommended DPI</td>
                {compared.map(({ sens }, i) => (
                  <td key={i} className="py-2 px-4 font-mono tabular-nums text-zinc-200">
                    {sens.recommendedDpi ? `${sens.recommendedDpi} dp` : 'N/A (iOS)'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
};
