import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Crosshair,
  Gauge,
  GitCompare,
  LayoutDashboard,
  LogIn,
  ScanLine,
  Shield,
  SlidersHorizontal,
  UserCircle2,
} from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  auth,
  signInWithGoogle,
  testFirestoreConnection,
} from './firebase';
import {
  SEED_APP_VERSION,
  SEED_BRANDS,
  SEED_DEVICES,
  SEED_SENSITIVITY_PROFILES,
} from './data/seedCatalog';
import { calculateOB55Sensitivity } from './engine/sensitivityEngine';
import { runRealDeviceScan } from './utils/deviceScanner';
import { offlineCache } from './services/offlineCache';
import {
  deleteConfigFromFirestore,
  ensureUserDocument,
  fetchCatalogFromFirestore,
  fetchUserConfigs,
  fetchUserPurchases,
  saveCalibrationToFirestore,
  saveConfigToFirestore,
  saveDeviceProfileToFirestore,
} from './services/firestoreSync';
import type {
  AppVersionBounds,
  BrandRecord,
  CalibrationAdjustments,
  CalibrationFeedbackInput,
  CalibrationSessionRecord,
  DeviceProfile,
  DeviceSpec,
  DpiHistoryEntry,
  OptimizationProfileCode,
  PurchaseRecord,
  SavedConfigurationRecord,
  ScannedHardwareReport,
  SensitivityProfilePreset,
  UserProfileRecord,
} from './types/domain';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { ScannerView } from './components/ScannerView';
import { SensitivityLabView } from './components/SensitivityLabView';
import { CalibrationView } from './components/CalibrationView';
import { DpiCenterView } from './components/DpiCenterView';
import { CompareView } from './components/CompareView';
import { AccountBillingView } from './components/AccountBillingView';
import { AdminView } from './components/AdminView';
import { formatDeviceLabel } from './utils/formatters';

type NavTab =
  | 'overview'
  | 'scanner'
  | 'sensitivity'
  | 'calibration'
  | 'dpi'
  | 'compare'
  | 'account'
  | 'admin';

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; Icon: React.ElementType }> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Lab', Icon: LayoutDashboard },
  { id: 'scanner', label: 'Scanner & Devices', shortLabel: 'Scan', Icon: ScanLine },
  { id: 'sensitivity', label: 'OB55 Sensitivity', shortLabel: 'Sensi', Icon: Crosshair },
  { id: 'calibration', label: 'Calibration', shortLabel: 'Calib', Icon: SlidersHorizontal },
  { id: 'dpi', label: 'DPI Center', shortLabel: 'DPI', Icon: Gauge },
  { id: 'compare', label: 'Compare Devices', shortLabel: 'Compare', Icon: GitCompare },
  { id: 'account', label: 'Account & Pro', shortLabel: 'Account', Icon: UserCircle2 },
  { id: 'admin', label: 'Admin Console', shortLabel: 'Admin', Icon: Shield },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');

  // Auth & User State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);

  // Catalog State (Seeded immediately, synced with Firestore when available)
  const [brands, setBrands] = useState<BrandRecord[]>(SEED_BRANDS);
  const [devices, setDevices] = useState<DeviceSpec[]>(SEED_DEVICES);
  const [presets, setPresets] = useState<SensitivityProfilePreset[]>(SEED_SENSITIVITY_PROFILES);
  const [appVersion, setAppVersion] = useState<AppVersionBounds>(SEED_APP_VERSION);

  // Active Target & Scanner State
  const [activeDeviceId, setActiveDeviceId] = useState<string>(
    () => offlineCache.getActiveDeviceId() || SEED_DEVICES[0].id
  );
  const [scanReport, setScanReport] = useState<ScannedHardwareReport | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Engine & Calibration State
  const [selectedProfileCode, setSelectedProfileCode] =
    useState<OptimizationProfileCode>('balanced_headshot');
  const [manualOverrides, setManualOverrides] = useState<Record<string, number>>({});
  const [activeCalibration, setActiveCalibration] = useState<CalibrationAdjustments | null>(null);

  // History & Offline Cache State
  const [savedConfigs, setSavedConfigs] = useState<SavedConfigurationRecord[]>(() =>
    offlineCache.getSavedConfigs()
  );
  const [calibrationSessions, setCalibrationSessions] = useState<CalibrationSessionRecord[]>(() =>
    offlineCache.getCalibrations()
  );
  const [dpiHistory, setDpiHistory] = useState<DpiHistoryEntry[]>(() =>
    offlineCache.getDpiHistory()
  );

  // Initialize Firestore connection check & public catalog sync
  useEffect(() => {
    testFirestoreConnection().then((ok) => {
      if (!ok) return;
      fetchCatalogFromFirestore()
        .then((cat) => {
          if (cat.brands.length > 0) setBrands(cat.brands);
          if (cat.devices.length > 0) setDevices(cat.devices);
          if (cat.presets.length > 0) setPresets(cat.presets);
          const currentVer = cat.appVersions.find((v) => v.isCurrent) || cat.appVersions[0];
          if (currentVer) setAppVersion(currentVer);
        })
        .catch(() => {
          // Retain local seed catalog cleanly
        });
    });
  }, []);

  const refreshAccountData = useCallback(async (userOverride?: User | null) => {
    const u = userOverride ?? auth.currentUser;
    if (!u) return;
    const [profile, cloudConfigs, cloudPurchases] = await Promise.all([
      ensureUserDocument(u),
      fetchUserConfigs(u.uid),
      fetchUserPurchases(u.uid),
    ]);
    setUserProfile(profile);
    setPurchases(cloudPurchases);

    // Merge offline & cloud configs without losing local entries
    const local = offlineCache.getSavedConfigs();
    const cloudIds = new Set(cloudConfigs.map((c) => c.id));
    const merged = [...cloudConfigs, ...local.filter((l) => !cloudIds.has(l.id))];
    setSavedConfigs(merged);
    offlineCache.replaceConfigs(merged);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        refreshAccountData(user).catch(() => {
          // Error boundary or UI handler catches permission errors if any
        });
      } else {
        setUserProfile(null);
        setPurchases([]);
      }
    });
    return () => unsub();
  }, [refreshAccountData]);

  // Trigger initial hardware scan on mount for immediate real telemetry
  const handleRunScan = useCallback(async () => {
    setIsScanning(true);
    try {
      const report = await runRealDeviceScan();
      setScanReport(report);
    } finally {
      setIsScanning(false);
    }
  }, []);

  useEffect(() => {
    handleRunScan();
  }, [handleRunScan]);

  const activeDevice = useMemo(
    () => devices.find((d) => d.id === activeDeviceId) || devices[0],
    [devices, activeDeviceId]
  );

  const selectedPreset = useMemo(
    () => presets.find((p) => p.code === selectedProfileCode) || presets[0],
    [presets, selectedProfileCode]
  );

  const currentOutput = useMemo(
    () =>
      calculateOB55Sensitivity({
        device: activeDevice,
        preset: selectedPreset,
        bounds: appVersion,
        calibration: activeCalibration,
        manualOverrides,
      }),
    [activeDevice, selectedPreset, appVersion, activeCalibration, manualOverrides]
  );

  const isPremiumUser = Boolean(
    userProfile?.isPremium ||
      (firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL)
  );

  const handleSelectDevice = (dev: DeviceSpec) => {
    setActiveDeviceId(dev.id);
    offlineCache.setActiveDeviceId(dev.id);
    setManualOverrides({});
  };

  const handleSaveUnknownProfile = async (profile: DeviceProfile, customSpec?: DeviceSpec) => {
    offlineCache.saveDeviceProfile(profile);
    if (customSpec) {
      setDevices((prev) => [customSpec, ...prev.filter((d) => d.id !== customSpec.id)]);
      setActiveDeviceId(customSpec.id);
      offlineCache.setActiveDeviceId(customSpec.id);
    }
    if (firebaseUser) {
      await saveDeviceProfileToFirestore(firebaseUser.uid, profile);
    }
  };

  const handleSaveConfiguration = async (source: 'engine' | 'manual' | 'calibrated') => {
    const versionNumber =
      savedConfigs.filter((c) => c.deviceLabel === currentOutput.deviceLabel).length + 1;
    const record: SavedConfigurationRecord = {
      id: `cfg_${Date.now()}`,
      userId: firebaseUser?.uid,
      deviceProfileId: activeDevice.id,
      deviceLabel: currentOutput.deviceLabel,
      profileCode: currentOutput.profileCode,
      profileName: currentOutput.profileName,
      gameVersion: currentOutput.gameVersion,
      versionNumber,
      general: currentOutput.general,
      redDot: currentOutput.redDot,
      scope2x: currentOutput.scope2x,
      scope4x: currentOutput.scope4x,
      sniperScope: currentOutput.sniperScope,
      freeCamera: currentOutput.freeCamera,
      fireButtonSize: currentOutput.fireButtonSize,
      recommendedDpi: currentOutput.recommendedDpi,
      source,
      createdAt: new Date().toISOString(),
      syncState: firebaseUser ? 'synced' : 'local_only',
    };

    const next = offlineCache.saveConfig(record);
    setSavedConfigs(next);

    if (firebaseUser) {
      await saveConfigToFirestore(firebaseUser.uid, record);
    }
  };

  const handleDeleteConfig = async (id: string) => {
    const next = offlineCache.deleteConfig(id);
    setSavedConfigs(next);
    if (firebaseUser) {
      await deleteConfigFromFirestore(id).catch(() => {
        // Local config may not exist in Firestore yet
      });
    }
  };

  const handleApplyCalibration = async (
    feedback: CalibrationFeedbackInput,
    adjustments: CalibrationAdjustments
  ) => {
    setActiveCalibration(adjustments);
    const session: CalibrationSessionRecord = {
      id: `cal_${Date.now()}`,
      userId: firebaseUser?.uid,
      deviceProfileId: activeDevice.id,
      sensProfileCode: selectedProfileCode,
      ...feedback,
      ...adjustments,
      createdAt: new Date().toISOString(),
    };
    const nextSessions = offlineCache.saveCalibration(session);
    setCalibrationSessions(nextSessions);

    if (firebaseUser) {
      await saveCalibrationToFirestore(firebaseUser.uid, session);
    }

    // Save resulting calibrated snapshot
    const calOutput = calculateOB55Sensitivity({
      device: activeDevice,
      preset: selectedPreset,
      bounds: appVersion,
      calibration: adjustments,
    });
    const versionNumber =
      savedConfigs.filter((c) => c.deviceLabel === calOutput.deviceLabel).length + 1;
    const record: SavedConfigurationRecord = {
      id: `cfg_${Date.now() + 1}`,
      userId: firebaseUser?.uid,
      deviceProfileId: activeDevice.id,
      deviceLabel: calOutput.deviceLabel,
      profileCode: calOutput.profileCode,
      profileName: calOutput.profileName,
      gameVersion: calOutput.gameVersion,
      versionNumber,
      general: calOutput.general,
      redDot: calOutput.redDot,
      scope2x: calOutput.scope2x,
      scope4x: calOutput.scope4x,
      sniperScope: calOutput.sniperScope,
      freeCamera: calOutput.freeCamera,
      fireButtonSize: calOutput.fireButtonSize,
      recommendedDpi: calOutput.recommendedDpi,
      source: 'calibrated',
      createdAt: new Date().toISOString(),
      syncState: firebaseUser ? 'synced' : 'local_only',
    };
    const nextCfgs = offlineCache.saveConfig(record);
    setSavedConfigs(nextCfgs);
    if (firebaseUser) {
      await saveConfigToFirestore(firebaseUser.uid, record);
    }
  };

  const handleSaveDpiEntry = (entry: DpiHistoryEntry) => {
    const next = offlineCache.saveDpiHistory(entry);
    setDpiHistory(next);
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#1c1e26] bg-[#0b0c0f]">
        <div className="px-6 py-5 border-b border-[#1c1e26]">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-left text-base font-bold tracking-tight text-white whitespace-nowrap"
          >
            RAIZOR SENSI LAB <span className="text-red-500">V2</span>
          </button>
        </div>

        <nav aria-label="Primary Sidebar Navigation" className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-red-600 text-white'
                    : 'text-zinc-400 hover:bg-[#14161d] hover:text-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1c1e26] text-xs text-zinc-500 space-y-1">
          <div className="text-zinc-300 font-medium truncate">
            {formatDeviceLabel(activeDevice)}
          </div>
          <div>
            Patch {appVersion.gamePatch} · {savedConfigs.length} Saved
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Strict 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 bg-[#070709]/95 backdrop-blur border-b border-[#1c1e26] px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="lg:hidden text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              RAIZOR <span className="text-red-500">V2</span>
            </button>
            <span className="hidden lg:inline text-xs font-medium text-zinc-400 truncate">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label} · {formatDeviceLabel(activeDevice)}
            </span>
          </div>

          <nav
            aria-label="Quick Top Navigation"
            className="hidden md:flex lg:hidden items-center gap-5 text-xs font-medium text-zinc-400"
          >
            {NAV_ITEMS.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === item.id ? 'text-white underline underline-offset-4' : 'hover:text-zinc-200'
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#161820] border border-[#2a2d3a] text-xs font-medium text-zinc-100 hover:border-red-600/60 transition-colors whitespace-nowrap shrink-0"
              >
                <UserCircle2 className="w-3.5 h-3.5 text-red-500" />
                <span className="max-w-[110px] truncate">
                  {userProfile?.displayName || firebaseUser.displayName || 'Account'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1320px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              activeDevice={activeDevice}
              scanReport={scanReport}
              isScanning={isScanning}
              onRunScan={handleRunScan}
              currentOutput={currentOutput}
              bounds={appVersion}
              savedConfigs={savedConfigs}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'scanner' && (
            <ScannerView
              brands={brands}
              devices={devices}
              activeDevice={activeDevice}
              onSelectDevice={handleSelectDevice}
              scanReport={scanReport}
              isScanning={isScanning}
              onRunScan={handleRunScan}
              onSaveUnknownProfile={handleSaveUnknownProfile}
            />
          )}

          {activeTab === 'sensitivity' && (
            <SensitivityLabView
              activeDevice={activeDevice}
              presets={presets}
              selectedProfileCode={selectedProfileCode}
              onSelectProfile={(code) => {
                setSelectedProfileCode(code);
                setManualOverrides({});
              }}
              bounds={appVersion}
              output={currentOutput}
              calibration={activeCalibration}
              manualOverrides={manualOverrides}
              onChangeOverride={(key, val) =>
                setManualOverrides((prev) => ({ ...prev, [key]: val }))
              }
              onResetOverrides={() => setManualOverrides({})}
              onSaveConfiguration={(src) => handleSaveConfiguration(src)}
              isPremiumUser={isPremiumUser}
              onOpenBilling={() => setActiveTab('account')}
            />
          )}

          {activeTab === 'calibration' && (
            <CalibrationView
              activeDevice={activeDevice}
              selectedProfileCode={selectedProfileCode}
              activeCalibration={activeCalibration}
              sessions={calibrationSessions}
              onApplyCalibration={handleApplyCalibration}
              onClearCalibration={() => setActiveCalibration(null)}
            />
          )}

          {activeTab === 'dpi' && (
            <DpiCenterView
              activeDevice={activeDevice}
              scanReport={scanReport}
              dpiHistory={dpiHistory}
              onSaveDpiEntry={handleSaveDpiEntry}
            />
          )}

          {activeTab === 'compare' && (
            <CompareView devices={devices} presets={presets} bounds={appVersion} />
          )}

          {activeTab === 'account' && (
            <AccountBillingView
              firebaseUser={firebaseUser}
              userProfile={userProfile}
              savedConfigs={savedConfigs}
              purchases={purchases}
              onDeleteConfig={handleDeleteConfig}
              onRefreshAccountData={() => refreshAccountData()}
            />
          )}

          {activeTab === 'admin' && (
            <AdminView
              firebaseUser={firebaseUser}
              userProfile={userProfile}
              brands={brands}
              devices={devices}
              presets={presets}
              appVersion={appVersion}
              onCatalogUpdated={(next) => {
                if (next.brands) setBrands(next.brands);
                if (next.devices) setDevices(next.devices);
                if (next.appVersion) setAppVersion(next.appVersion);
              }}
            />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Nav (< 15% viewport height) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0b0c0f]/95 backdrop-blur border-t border-[#1c1e26] flex items-center justify-around h-14 px-1"
      >
        {[
          NAV_ITEMS[0],
          NAV_ITEMS[1],
          NAV_ITEMS[2],
          NAV_ITEMS[3],
          NAV_ITEMS[4],
          NAV_ITEMS[6],
        ].map(({ id, shortLabel, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center px-2 py-1 text-[11px] font-medium transition-colors ${
                active ? 'text-red-500' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
