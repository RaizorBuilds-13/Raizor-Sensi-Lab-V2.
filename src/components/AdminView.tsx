import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Database, Lock, Plus, ShieldCheck, UploadCloud } from 'lucide-react';
import type {
  AppVersionBounds,
  BrandRecord,
  DeviceSpec,
  PurchaseRecord,
  SensitivityProfilePreset,
  UserProfileRecord,
} from '../types/domain';
import { BOOTSTRAP_ADMIN_EMAIL, signInWithGoogle } from '../firebase';
import {
  adminFetchAllPurchases,
  adminFetchAllUsers,
  adminSeedCatalogToFirestore,
  adminUpdatePurchaseStatus,
  adminUpsertAppVersion,
  adminUpsertBrand,
  adminUpsertDevice,
} from '../services/firestoreSync';

interface AdminViewProps {
  firebaseUser: User | null;
  userProfile: UserProfileRecord | null;
  brands: BrandRecord[];
  devices: DeviceSpec[];
  presets: SensitivityProfilePreset[];
  appVersion: AppVersionBounds;
  onCatalogUpdated: (next: {
    brands?: BrandRecord[];
    devices?: DeviceSpec[];
    appVersion?: AppVersionBounds;
  }) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  firebaseUser,
  userProfile,
  brands,
  devices,
  presets,
  appVersion,
  onCatalogUpdated,
}) => {
  const isAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    (firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL || userProfile?.role === 'admin');

  const [adminTab, setAdminTab] = useState<'devices' | 'brands' | 'versions' | 'purchases' | 'users'>(
    'devices'
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<UserProfileRecord[]>([]);
  const [purchasesList, setPurchasesList] = useState<PurchaseRecord[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  // New brand form
  const [brandName, setBrandName] = useState('');
  const [brandCountry, setBrandCountry] = useState('');
  const [brandTier, setBrandTier] = useState<'flagship' | 'mainstream' | 'regional'>('mainstream');

  // New device form
  const [devBrandId, setDevBrandId] = useState(brands[0]?.id || 'samsung');
  const [devModel, setDevModel] = useState('');
  const [devCode, setDevCode] = useState('');
  const [devPlatform, setDevPlatform] = useState<'android' | 'ios'>('android');
  const [devSoc, setDevSoc] = useState('');
  const [devRam, setDevRam] = useState('8');
  const [devInches, setDevInches] = useState('6.7');
  const [devW, setDevW] = useState('1080');
  const [devH, setDevH] = useState('2400');
  const [devDpi, setDevDpi] = useState('411');
  const [devHz, setDevHz] = useState('120');

  // Version bounds form
  const [verString, setVerString] = useState(appVersion.appVersion);
  const [patchString, setPatchString] = useState(appVersion.gamePatch);
  const [maxSens, setMaxSens] = useState(String(appVersion.maxSens));
  const [maxSafeDpi, setMaxSafeDpi] = useState(String(appVersion.maxSafeDpi));
  const [releaseNotes, setReleaseNotes] = useState(appVersion.releaseNotes);

  useEffect(() => {
    if (!isAdmin) return;
    setLoadingAdminData(true);
    Promise.all([adminFetchAllUsers(), adminFetchAllPurchases()])
      .then(([u, p]) => {
        setUsersList(u);
        setPurchasesList(p);
      })
      .catch(() => {
        // Handled cleanly in UI
      })
      .finally(() => setLoadingAdminData(false));
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-8 max-w-xl mx-auto text-center space-y-4">
        <Lock className="w-8 h-8 text-red-500 mx-auto" />
        <h1 className="text-xl font-semibold text-white">Administrator Access Required</h1>
        <p className="text-sm text-zinc-400">
          This console is protected by Firestore role-based access rules. Sign in with an authorized administrator Google account to manage brands, devices, game patch limits, and purchase verifications.
        </p>
        {!firebaseUser && (
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors"
          >
            Sign In with Google
          </button>
        )}
      </section>
    );
  }

  const handlePublishSeed = async () => {
    setStatusMessage(null);
    try {
      await adminSeedCatalogToFirestore(brands, devices, presets, appVersion);
      setStatusMessage('Published full brand, device, sensitivity profile, and OB55 version catalog to Firestore.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to publish catalog.');
    }
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    const slug = brandName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const newBrand: BrandRecord = {
      id: slug,
      name: brandName.trim(),
      slug,
      country: brandCountry.trim() || 'Global',
      tier: brandTier,
      isActive: true,
    };
    await adminUpsertBrand(newBrand);
    onCatalogUpdated({ brands: [...brands.filter((b) => b.id !== newBrand.id), newBrand] });
    setBrandName('');
    setBrandCountry('');
    setStatusMessage(`Saved brand ${newBrand.name} to Firestore.`);
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devModel.trim() || !devCode.trim()) return;
    const brandObj = brands.find((b) => b.id === devBrandId) || brands[0];
    const id = `${brandObj.id}-${devModel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const newDevice: DeviceSpec = {
      id,
      brandId: brandObj.id,
      brandName: brandObj.name,
      modelName: devModel.trim(),
      modelCode: devCode.trim(),
      platform: devPlatform,
      processor: devSoc.trim() || 'Standard Mobile SoC',
      ramGb: Number(devRam) || 8,
      screenInches: Number(devInches) || 6.67,
      widthPx: Number(devW) || 1080,
      heightPx: Number(devH) || 2400,
      defaultDpi: Number(devDpi) || 411,
      maxRefreshRateHz: Number(devHz) || 120,
      isVerified: true,
    };
    await adminUpsertBrand(brandObj);
    await adminUpsertDevice(newDevice);
    onCatalogUpdated({ devices: [newDevice, ...devices.filter((d) => d.id !== newDevice.id)] });
    setDevModel('');
    setDevCode('');
    setDevSoc('');
    setStatusMessage(`Added ${newDevice.brandName} ${newDevice.modelName} to Firestore catalog.`);
  };

  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: AppVersionBounds = {
      ...appVersion,
      appVersion: verString.trim() || '2.0.0',
      gamePatch: patchString.trim() || 'OB55',
      maxSens: Math.max(100, Math.min(200, Number(maxSens) || 200)),
      maxSafeDpi: Math.max(320, Math.min(1000, Number(maxSafeDpi) || 800)),
      releaseNotes: releaseNotes.trim() || 'Updated patch limits.',
      publishedAt: new Date().toISOString(),
    };
    await adminUpsertAppVersion(updated);
    onCatalogUpdated({ appVersion: updated });
    setStatusMessage(`Updated active patch bounds (${updated.gamePatch}, max ${updated.maxSens}).`);
  };

  return (
    <div className="space-y-6">
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-white">Administrator Control Center</h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Signed in as {firebaseUser?.email} · {brands.length} Brands · {devices.length} Devices · {usersList.length} Users
            </p>
          </div>
          <button
            type="button"
            onClick={handlePublishSeed}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Sync Catalog to Firestore</span>
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#1e2029] pt-4">
          {[
            { id: 'devices', label: 'Add Device Model' },
            { id: 'brands', label: 'Manage Brands' },
            { id: 'versions', label: 'OB55 Bounds & Versions' },
            { id: 'purchases', label: `Verify Purchases (${purchasesList.length})` },
            { id: 'users', label: `Users (${usersList.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminTab(tab.id as typeof adminTab)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                adminTab === tab.id
                  ? 'bg-red-600 text-white'
                  : 'bg-[#17181f] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {statusMessage && (
          <p role="status" className="text-xs text-emerald-400">
            {statusMessage}
          </p>
        )}
      </section>

      {adminTab === 'devices' && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Add or Update Device Model</h2>
          <form onSubmit={handleAddDevice} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Brand</span>
              <select
                value={devBrandId}
                onChange={(e) => setDevBrandId(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Model Name</span>
              <input
                type="text"
                required
                placeholder="e.g. Galaxy A55 5G"
                value={devModel}
                onChange={(e) => setDevModel(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Model Code</span>
              <input
                type="text"
                required
                placeholder="e.g. SM-A556B"
                value={devCode}
                onChange={(e) => setDevCode(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Platform</span>
              <select
                value={devPlatform}
                onChange={(e) => setDevPlatform(e.target.value as 'android' | 'ios')}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
              >
                <option value="android">Android</option>
                <option value="ios">iOS / iPadOS</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Processor</span>
              <input
                type="text"
                placeholder="Exynos 1480"
                value={devSoc}
                onChange={(e) => setDevSoc(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>RAM (GB)</span>
              <input
                type="number"
                value={devRam}
                onChange={(e) => setDevRam(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Screen (Inches)</span>
              <input
                type="number"
                step="0.01"
                value={devInches}
                onChange={(e) => setDevInches(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Refresh Rate (Hz)</span>
              <input
                type="number"
                value={devHz}
                onChange={(e) => setDevHz(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Width (px)</span>
              <input
                type="number"
                value={devW}
                onChange={(e) => setDevW(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Height (px)</span>
              <input
                type="number"
                value={devH}
                onChange={(e) => setDevH(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Factory DPI</span>
              <input
                type="number"
                value={devDpi}
                onChange={(e) => setDevDpi(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>Add Device</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {adminTab === 'brands' && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Add Manufacturer Brand</h2>
          <form onSubmit={handleAddBrand} className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <input
              type="text"
              required
              placeholder="Brand Name (e.g. RedMagic)"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
            />
            <input
              type="text"
              placeholder="Country"
              value={brandCountry}
              onChange={(e) => setBrandCountry(e.target.value)}
              className="rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
            />
            <select
              value={brandTier}
              onChange={(e) => setBrandTier(e.target.value as 'flagship' | 'mainstream' | 'regional')}
              className="rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
            >
              <option value="flagship">Flagship</option>
              <option value="mainstream">Mainstream</option>
              <option value="regional">Regional</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium"
            >
              Save Brand
            </button>
          </form>
        </section>
      )}

      {adminTab === 'versions' && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Manage Game Patch &amp; OB55 Bounds</h2>
          <form onSubmit={handleSaveVersion} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>App Version</span>
              <input
                type="text"
                value={verString}
                onChange={(e) => setVerString(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Game Patch</span>
              <input
                type="text"
                value={patchString}
                onChange={(e) => setPatchString(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Max Sensitivity Scale</span>
              <input
                type="number"
                min={100}
                max={200}
                value={maxSens}
                onChange={(e) => setMaxSens(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Max Safe DPI</span>
              <input
                type="number"
                min={320}
                max={1000}
                value={maxSafeDpi}
                onChange={(e) => setMaxSafeDpi(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-400 sm:col-span-3">
              <span>Release Notes</span>
              <input
                type="text"
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100"
              />
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium"
              >
                Publish Bounds
              </button>
            </div>
          </form>
        </section>
      )}

      {adminTab === 'purchases' && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Store Purchase Audit Queue</h2>
          {loadingAdminData ? (
            <p className="text-xs text-zinc-400">Loading purchase records...</p>
          ) : purchasesList.length === 0 ? (
            <p className="text-xs text-zinc-400">No purchase records in Firestore yet.</p>
          ) : (
            <div className="divide-y divide-[#1e2029]">
              {purchasesList.map((p) => (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="text-zinc-200 font-mono">
                      {p.platform} · {p.storeTransactionId}
                    </div>
                    <div className="text-zinc-500">
                      User: {p.userId} · Status: {p.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdatePurchaseStatus(p.id, 'verified', p.userId);
                        setPurchasesList((prev) =>
                          prev.map((x) => (x.id === p.id ? { ...x, status: 'verified' } : x))
                        );
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdatePurchaseStatus(p.id, 'rejected', p.userId);
                        setPurchasesList((prev) =>
                          prev.map((x) => (x.id === p.id ? { ...x, status: 'rejected' } : x))
                        );
                      }}
                      className="px-3 py-1.5 rounded bg-[#232530] hover:bg-red-700 text-zinc-200"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {adminTab === 'users' && (
        <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-red-500" />
            <h2 className="text-base font-semibold text-white">Registered Users</h2>
          </div>
          {loadingAdminData ? (
            <p className="text-xs text-zinc-400">Loading users...</p>
          ) : usersList.length === 0 ? (
            <p className="text-xs text-zinc-400">No users registered in Firestore yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#22242e] text-zinc-500">
                    <th className="pb-2">Email</th>
                    <th className="pb-2">Display Name</th>
                    <th className="pb-2">Role</th>
                    <th className="pb-2">Pro Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b1d25]">
                  {usersList.map((u) => (
                    <tr key={u.uid} className="h-9">
                      <td className="py-1.5 text-zinc-200">{u.email}</td>
                      <td className="py-1.5 text-zinc-300">{u.displayName}</td>
                      <td className="py-1.5 font-mono text-zinc-400">{u.role}</td>
                      <td className="py-1.5 text-zinc-300">
                        {u.isPremium ? 'Verified Pro' : 'Free'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
