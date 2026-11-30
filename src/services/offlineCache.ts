import type {
  CalibrationSessionRecord,
  DeviceProfile,
  DpiHistoryEntry,
  SavedConfigurationRecord,
} from '../types/domain';

const KEYS = {
  SAVED_CONFIGS: 'raizor_v2_saved_configs',
  CALIBRATION_SESSIONS: 'raizor_v2_calibration_sessions',
  DPI_HISTORY: 'raizor_v2_dpi_history',
  DEVICE_PROFILES: 'raizor_v2_device_profiles',
  ACTIVE_DEVICE_ID: 'raizor_v2_active_device_id',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota exceeded or restricted; ignore silently without crashing
  }
}

export const offlineCache = {
  getSavedConfigs(): SavedConfigurationRecord[] {
    return readJson<SavedConfigurationRecord[]>(KEYS.SAVED_CONFIGS, []);
  },
  saveConfig(record: SavedConfigurationRecord): SavedConfigurationRecord[] {
    const current = readJson<SavedConfigurationRecord[]>(KEYS.SAVED_CONFIGS, []);
    const next = [record, ...current.filter((c) => c.id !== record.id)].slice(0, 100);
    writeJson(KEYS.SAVED_CONFIGS, next);
    return next;
  },
  replaceConfigs(records: SavedConfigurationRecord[]): void {
    writeJson(KEYS.SAVED_CONFIGS, records.slice(0, 100));
  },
  deleteConfig(id: string): SavedConfigurationRecord[] {
    const next = readJson<SavedConfigurationRecord[]>(KEYS.SAVED_CONFIGS, []).filter(
      (c) => c.id !== id
    );
    writeJson(KEYS.SAVED_CONFIGS, next);
    return next;
  },

  getCalibrations(): CalibrationSessionRecord[] {
    return readJson<CalibrationSessionRecord[]>(KEYS.CALIBRATION_SESSIONS, []);
  },
  saveCalibration(session: CalibrationSessionRecord): CalibrationSessionRecord[] {
    const current = readJson<CalibrationSessionRecord[]>(KEYS.CALIBRATION_SESSIONS, []);
    const next = [session, ...current.filter((s) => s.id !== session.id)].slice(0, 50);
    writeJson(KEYS.CALIBRATION_SESSIONS, next);
    return next;
  },

  getDpiHistory(): DpiHistoryEntry[] {
    return readJson<DpiHistoryEntry[]>(KEYS.DPI_HISTORY, []);
  },
  saveDpiHistory(entry: DpiHistoryEntry): DpiHistoryEntry[] {
    const current = readJson<DpiHistoryEntry[]>(KEYS.DPI_HISTORY, []);
    const next = [entry, ...current].slice(0, 30);
    writeJson(KEYS.DPI_HISTORY, next);
    return next;
  },

  getDeviceProfiles(): DeviceProfile[] {
    return readJson<DeviceProfile[]>(KEYS.DEVICE_PROFILES, []);
  },
  saveDeviceProfile(profile: DeviceProfile): DeviceProfile[] {
    const current = readJson<DeviceProfile[]>(KEYS.DEVICE_PROFILES, []);
    const next = [profile, ...current.filter((p) => p.id !== profile.id)].slice(0, 25);
    writeJson(KEYS.DEVICE_PROFILES, next);
    return next;
  },

  getActiveDeviceId(): string | null {
    try {
      return window.localStorage.getItem(KEYS.ACTIVE_DEVICE_ID);
    } catch {
      return null;
    }
  },
  setActiveDeviceId(id: string): void {
    try {
      window.localStorage.setItem(KEYS.ACTIVE_DEVICE_ID, id);
    } catch {
      // Ignore storage error
    }
  },
};
