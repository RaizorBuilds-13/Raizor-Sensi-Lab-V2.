import React, { useMemo, useState } from 'react';
import { Check, Plus, ScanLine, Search } from 'lucide-react';
import type {
  BrandRecord,
  DeviceProfile,
  DeviceSpec,
  FieldProvenance,
  ScannedHardwareReport,
} from '../types/domain';
import { matchScannedHardwareToCatalog } from '../engine/deviceMatcher';
import { formatDeviceLabel } from '../utils/formatters';

interface ScannerViewProps {
  brands: BrandRecord[];
  devices: DeviceSpec[];
  activeDevice: DeviceSpec;
  onSelectDevice: (device: DeviceSpec) => void;
  scanReport: ScannedHardwareReport | null;
  isScanning: boolean;
  onRunScan: () => void;
  onSaveUnknownProfile: (profile: DeviceProfile, customSpec?: DeviceSpec) => Promise<void>;
}

const PROVENANCE_LABELS: Record<FieldProvenance, { text: string; tone: string }> = {
  detected: { text: 'Detected via OS API', tone: 'text-emerald-400' },
  measured: { text: 'Measured via Frame Timing', tone: 'text-emerald-400' },
  estimated: { text: 'Estimated Match', tone: 'text-amber-400' },
  user_provided: { text: 'User Provided', tone: 'text-zinc-300' },
  unavailable: { text: 'Not Exposed by Browser', tone: 'text-zinc-500' },
};

export const ScannerView: React.FC<ScannerViewProps> = ({
  brands,
  devices,
  activeDevice,
  onSelectDevice,
  scanReport,
  isScanning,
  onRunScan,
  onSaveUnknownProfile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBrandId, setSelectedBrandId] = useState<string>('all');
  const [showUnknownForm, setShowUnknownForm] = useState(false);

  // Unknown device form state
  const [unknownBrand, setUnknownBrand] = useState('Other');
  const [unknownModel, setUnknownModel] = useState('');
  const [unknownPlatform, setUnknownPlatform] = useState<'android' | 'ios'>('android');
  const [unknownRam, setUnknownRam] = useState('6');
  const [unknownInches, setUnknownInches] = useState('6.67');
  const [unknownDpi, setUnknownDpi] = useState('411');
  const [unknownProcessor, setUnknownProcessor] = useState('');
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [savingUnknown, setSavingUnknown] = useState(false);

  const matchResult = useMemo(() => {
    if (!scanReport) return null;
    return matchScannedHardwareToCatalog(scanReport, devices);
  }, [scanReport, devices]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices.filter((d) => {
      const brandOk = selectedBrandId === 'all' || d.brandId === selectedBrandId;
      if (!brandOk) return false;
      if (!q) return true;
      return (
        d.modelName.toLowerCase().includes(q) ||
        d.brandName.toLowerCase().includes(q) ||
        d.modelCode.toLowerCase().includes(q) ||
        d.processor.toLowerCase().includes(q)
      );
    });
  }, [devices, searchQuery, selectedBrandId]);

  const handleSaveUnknown = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMessage(null);
    const trimmedModel = unknownModel.trim();
    if (!trimmedModel) {
      setFormMessage('Enter a device model name before saving.');
      return;
    }

    const ramNum = Math.max(1, Math.min(64, Number(unknownRam) || 4));
    const inchesNum = Math.max(3, Math.min(20, Number(unknownInches) || 6.5));
    const dpiNum = Math.max(120, Math.min(1200, Number(unknownDpi) || 411));
    const widthPx = scanReport?.physicalWidthPx ?? 1080;
    const heightPx = scanReport?.physicalHeightPx ?? 2400;
    const hz = scanReport?.measuredRefreshRateHz ?? 60;
    const now = new Date().toISOString();
    const cleanId = `custom-${unknownBrand.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${trimmedModel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}`.slice(0, 64);

    const profile: DeviceProfile = {
      id: cleanId,
      matchedDeviceId: matchResult?.similarMatches[0]?.device.id,
      brandName: unknownBrand,
      modelName: trimmedModel,
      platform: unknownPlatform,
      osVersion: scanReport?.osVersion || (unknownPlatform === 'ios' ? 'iOS' : 'Android'),
      detectionSource: 'user_provided',
      screenWidth: widthPx,
      screenHeight: heightPx,
      devicePixelRatio: scanReport?.devicePixelRatio ?? 2,
      measuredRefreshRateHz: hz,
      ramGb: ramNum,
      processor: unknownProcessor.trim() || undefined,
      isUnknownDevice: true,
      createdAt: now,
      updatedAt: now,
    };

    const customSpec: DeviceSpec = {
      id: cleanId,
      brandId: brands.find((b) => b.name === unknownBrand)?.id || 'other',
      brandName: unknownBrand,
      modelName: trimmedModel,
      modelCode: 'USER-PROFILE',
      platform: unknownPlatform,
      processor: unknownProcessor.trim() || 'User-Reported SoC',
      ramGb: ramNum,
      screenInches: inchesNum,
      widthPx,
      heightPx,
      defaultDpi: dpiNum,
      maxRefreshRateHz: hz,
      isVerified: false,
    };

    setSavingUnknown(true);
    try {
      await onSaveUnknownProfile(profile, customSpec);
      setFormMessage(`Saved profile for ${unknownBrand} ${trimmedModel} and set as active target.`);
      setUnknownModel('');
      setShowUnknownForm(false);
    } catch (err) {
      setFormMessage(err instanceof Error ? err.message : 'Unable to save unknown device profile.');
    } finally {
      setSavingUnknown(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Real Hardware Scanner Panel */}
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-white">Universal Device Scanner</h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Reads accessible OS, display, and frame-timing APIs with explicit provenance. Never fabricates hidden hardware specs.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowUnknownForm((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-200 hover:border-zinc-500 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-red-500" />
              <span>{showUnknownForm ? 'Hide Unknown Device Form' : 'Add Unknown Device'}</span>
            </button>
            <button
              type="button"
              onClick={onRunScan}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>{isScanning ? 'Scanning...' : 'Run Hardware Scan'}</span>
            </button>
          </div>
        </div>

        {scanReport && (
          <div className="overflow-x-auto border-t border-[#1e2029] pt-4">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#22242e] text-xs text-zinc-500">
                  <th className="pb-2.5 font-medium">Hardware Signal</th>
                  <th className="pb-2.5 font-medium">Captured Value</th>
                  <th className="pb-2.5 font-medium">Provenance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1d25]">
                <tr className="h-10">
                  <td className="py-2 text-zinc-400">OS & Platform</td>
                  <td className="py-2 text-zinc-100 font-mono">
                    {scanReport.platform.toUpperCase()} · {scanReport.osVersion}
                  </td>
                  <td className={`py-2 text-xs ${PROVENANCE_LABELS[scanReport.provenance.osVersion].tone}`}>
                    {PROVENANCE_LABELS[scanReport.provenance.osVersion].text}
                  </td>
                </tr>
                <tr className="h-10">
                  <td className="py-2 text-zinc-400">Model / Device Hint</td>
                  <td className="py-2 text-zinc-100 font-mono">
                    {scanReport.modelHint || 'Not exposed by browser privacy guard'}
                  </td>
                  <td className={`py-2 text-xs ${PROVENANCE_LABELS[scanReport.provenance.model].tone}`}>
                    {PROVENANCE_LABELS[scanReport.provenance.model].text}
                  </td>
                </tr>
                <tr className="h-10">
                  <td className="py-2 text-zinc-400">Physical Resolution & DPR</td>
                  <td className="py-2 text-zinc-100 font-mono tabular-nums">
                    {scanReport.physicalWidthPx}×{scanReport.physicalHeightPx} px (CSS {scanReport.screenWidthCss}×{scanReport.screenHeightCss} @ {scanReport.devicePixelRatio}x)
                  </td>
                  <td className={`py-2 text-xs ${PROVENANCE_LABELS[scanReport.provenance.resolution].tone}`}>
                    {PROVENANCE_LABELS[scanReport.provenance.resolution].text}
                  </td>
                </tr>
                <tr className="h-10">
                  <td className="py-2 text-zinc-400">Refresh Rate</td>
                  <td className="py-2 text-zinc-100 font-mono tabular-nums">
                    {scanReport.measuredRefreshRateHz} Hz
                  </td>
                  <td className={`py-2 text-xs ${PROVENANCE_LABELS[scanReport.provenance.refreshRate].tone}`}>
                    {PROVENANCE_LABELS[scanReport.provenance.refreshRate].text}
                  </td>
                </tr>
                <tr className="h-10">
                  <td className="py-2 text-zinc-400">CPU Logical Cores / Memory</td>
                  <td className="py-2 text-zinc-100 font-mono tabular-nums">
                    {scanReport.hardwareConcurrency ?? 'N/A'} cores ·{' '}
                    {scanReport.deviceMemoryGb ? `${scanReport.deviceMemoryGb} GB` : 'Memory hidden'}
                  </td>
                  <td className={`py-2 text-xs ${PROVENANCE_LABELS[scanReport.provenance.memory].tone}`}>
                    {PROVENANCE_LABELS[scanReport.provenance.memory].text}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Match Summary */}
            {matchResult && (
              <div className="mt-4 pt-4 border-t border-[#1e2029] flex flex-wrap items-center justify-between gap-4">
                {matchResult.exactMatch ? (
                  <div className="text-sm text-emerald-400">
                    Exact catalog match: <strong className="text-white">{formatDeviceLabel(matchResult.exactMatch)}</strong>
                  </div>
                ) : (
                  <div className="text-sm text-amber-300">
                    Exact model not exposed or unlisted. Closest hardware matches:{' '}
                    {matchResult.similarMatches.map((m) => (
                      <button
                        key={m.device.id}
                        type="button"
                        onClick={() => onSelectDevice(m.device)}
                        className="ml-2 underline text-zinc-200 hover:text-red-400"
                      >
                        {formatDeviceLabel(m.device)} ({m.similarityScore}%)
                      </button>
                    ))}
                  </div>
                )}
                {matchResult.exactMatch && (
                  <button
                    type="button"
                    onClick={() => onSelectDevice(matchResult.exactMatch!)}
                    className="px-3 py-1.5 rounded-lg bg-[#191b23] border border-[#2c2f3c] text-xs font-medium text-white hover:border-red-500"
                  >
                    Use Matched Device
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Unknown Device Builder */}
      {showUnknownForm && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">Unknown Device Profile Builder</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Supply missing model or hardware specs to generate calibrated OB55 estimates and store the profile.
            </p>
          </div>
          <form onSubmit={handleSaveUnknown} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>Manufacturer / Brand</span>
              <select
                value={unknownBrand}
                onChange={(e) => setUnknownBrand(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>Device Model Name</span>
              <input
                type="text"
                required
                placeholder="e.g. POCO F6 or Moto G84"
                value={unknownModel}
                onChange={(e) => setUnknownModel(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>Operating System</span>
              <select
                value={unknownPlatform}
                onChange={(e) => setUnknownPlatform(e.target.value as 'android' | 'ios')}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
              >
                <option value="android">Android</option>
                <option value="ios">iOS / iPadOS</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>RAM (GB)</span>
              <input
                type="number"
                min={1}
                max={64}
                value={unknownRam}
                onChange={(e) => setUnknownRam(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono focus:border-red-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>Screen Size (inches)</span>
              <input
                type="number"
                step="0.01"
                min={3}
                max={20}
                value={unknownInches}
                onChange={(e) => setUnknownInches(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono focus:border-red-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>Factory Smallest Width DPI</span>
              <input
                type="number"
                min={120}
                max={1200}
                value={unknownDpi}
                onChange={(e) => setUnknownDpi(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono focus:border-red-500 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs text-zinc-400 sm:col-span-2">
              <span>Processor / SoC (Optional)</span>
              <input
                type="text"
                placeholder="e.g. Snapdragon 7+ Gen 3"
                value={unknownProcessor}
                onChange={(e) => setUnknownProcessor(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
              />
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingUnknown}
                className="w-full px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors disabled:opacity-60"
              >
                {savingUnknown ? 'Saving Profile...' : 'Save Unknown Device'}
              </button>
            </div>
          </form>
          {formMessage && <p className="text-xs text-zinc-300">{formMessage}</p>}
        </section>
      )}

      {/* Universal Device Database Browser */}
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Universal Device Catalog ({devices.length} Models · {brands.length} Brands)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Select any supported Android or Apple device as your active calibration target.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search device models or processors"
              placeholder="Search model, code, or SoC..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Brand Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedBrandId('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedBrandId === 'all'
                ? 'bg-red-600 text-white'
                : 'bg-[#17181f] text-zinc-400 hover:text-zinc-100'
            }`}
          >
            All Brands
          </button>
          {brands.map((brand) => (
            <button
              key={brand.id}
              type="button"
              onClick={() => setSelectedBrandId(brand.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedBrandId === brand.id
                  ? 'bg-red-600 text-white'
                  : 'bg-[#17181f] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {brand.name}
            </button>
          ))}
        </div>

        {filteredDevices.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#262832] rounded-lg space-y-2">
            <p className="text-sm text-zinc-400">No catalog devices matched your filter.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedBrandId('all');
                setSearchQuery('');
                setShowUnknownForm(true);
              }}
              className="px-4 py-2 rounded-lg bg-[#191b23] border border-[#2c2f3c] text-xs font-medium text-white hover:border-red-500"
            >
              Create Unknown Device Profile
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredDevices.map((dev) => {
              const isSelected = dev.id === activeDevice.id;
              return (
                <div
                  key={dev.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                    isSelected
                      ? 'bg-[#171417] border-red-600/70'
                      : 'bg-[#14151b] border-[#242630] hover:border-[#343746]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                      <span>
                        {dev.brandName} · {dev.modelCode}
                      </span>
                      <span className="font-mono tabular-nums">{dev.maxRefreshRateHz}Hz</span>
                    </div>
                    <h3 className="text-base font-semibold text-white">{dev.modelName}</h3>
                    <p className="text-xs text-zinc-400 truncate">
                      {dev.processor} · {dev.ramGb} GB RAM · {dev.screenInches}&quot;
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#20222c] text-xs">
                    <span className="font-mono tabular-nums text-zinc-400">
                      {dev.widthPx}×{dev.heightPx} · {dev.platform === 'ios' ? 'iOS' : `${dev.defaultDpi}dp`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectDevice(dev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                        isSelected
                          ? 'bg-red-600 text-white'
                          : 'bg-[#1d1f27] text-zinc-200 hover:bg-red-600 hover:text-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Active Target' : 'Select Device'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
