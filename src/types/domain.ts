export type PlatformType = 'android' | 'ios';
export type ScannerPlatform = 'android' | 'ios' | 'web';
export type FieldProvenance = 'detected' | 'measured' | 'estimated' | 'user_provided' | 'unavailable';

export interface BrandRecord {
  id: string;
  name: string;
  slug: string;
  country: string;
  tier: 'flagship' | 'mainstream' | 'regional';
  isActive: boolean;
}

export interface DeviceSpec {
  id: string;
  brandId: string;
  brandName: string;
  modelName: string;
  modelCode: string;
  platform: PlatformType;
  processor: string;
  gpu?: string;
  ramGb: number;
  screenInches: number;
  widthPx: number;
  heightPx: number;
  defaultDpi: number;
  maxRefreshRateHz: number;
  touchSamplingHz?: number;
  isVerified: boolean;
}

export interface ScannedHardwareReport {
  platform: ScannerPlatform;
  osVersion: string;
  brandHint: string | null;
  modelHint: string | null;
  userAgent: string;
  screenWidthCss: number;
  screenHeightCss: number;
  devicePixelRatio: number;
  physicalWidthPx: number;
  physicalHeightPx: number;
  measuredRefreshRateHz: number;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  maxTouchPoints: number;
  provenance: {
    platform: FieldProvenance;
    model: FieldProvenance;
    osVersion: FieldProvenance;
    resolution: FieldProvenance;
    refreshRate: FieldProvenance;
    memory: FieldProvenance;
    cpuCores: FieldProvenance;
  };
}

export interface DeviceProfile {
  id: string;
  userId?: string;
  matchedDeviceId?: string;
  brandName: string;
  modelName: string;
  platform: ScannerPlatform;
  osVersion: string;
  detectionSource: 'detected' | 'user_provided' | 'estimated';
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  measuredRefreshRateHz: number;
  ramGb?: number;
  processor?: string;
  isUnknownDevice: boolean;
  createdAt: string;
  updatedAt: string;
}

export type OptimizationProfileCode =
  | 'balanced_headshot'
  | 'aggressive_drag'
  | 'one_tap_practice'
  | 'close_range'
  | 'long_range'
  | 'battle_royale'
  | 'clash_squad'
  | 'custom_room'
  | 'two_finger'
  | 'custom_profile';

export interface SensitivityProfilePreset {
  code: OptimizationProfileCode;
  name: string;
  playstyle: string;
  gameVersion: string;
  isPremiumOnly: boolean;
  isActive: boolean;
  generalBias: number;
  redDotBias: number;
  scopeBias: number;
  fireButtonBias: number;
  dpiMultiplier: number;
}

export interface AppVersionBounds {
  id: string;
  appVersion: string;
  gamePatch: string;
  minSens: number;
  maxSens: number;
  maxSafeDpi: number;
  releaseNotes: string;
  isCurrent: boolean;
  publishedAt: string;
}

export interface CalibrationFeedbackInput {
  overshooting: number; // 0..10 (higher = overshooting targets more often)
  undershooting: number; // 0..10 (higher = falling short of head level)
  aimStability: number; // 0..10 (higher = steadier)
  dragConsistency: number; // 0..10 (higher = more consistent vertical drag)
  redDotControl: number; // 0..10 (higher = better red dot tracking)
  closeRangeScore: number; // 0..10
  longRangeScore: number; // 0..10
  notes?: string;
}

export interface CalibrationAdjustments {
  generalDelta: number;
  redDotDelta: number;
  scope2xDelta: number;
  scope4xDelta: number;
  sniperDelta: number;
  fireButtonDelta: number;
  dpiDelta: number;
  diagnosis: string[];
}

export interface CalibrationSessionRecord extends CalibrationFeedbackInput, CalibrationAdjustments {
  id: string;
  userId?: string;
  deviceProfileId: string;
  sensProfileCode: OptimizationProfileCode;
  createdAt: string;
}

export interface OB55SensitivityOutput {
  gameVersion: string;
  profileCode: OptimizationProfileCode;
  profileName: string;
  deviceLabel: string;
  general: number;
  redDot: number;
  scope2x: number;
  scope4x: number;
  sniperScope: number;
  freeCamera: number;
  fireButtonSize: number;
  recommendedDpi: number | null;
  dpiNote: string;
  responseCurve: Array<{ dragSpeed: string; outputGain: number }>;
}

export interface SavedConfigurationRecord {
  id: string;
  userId?: string;
  deviceProfileId?: string;
  deviceLabel: string;
  profileCode: OptimizationProfileCode;
  profileName: string;
  gameVersion: string;
  versionNumber: number;
  general: number;
  redDot: number;
  scope2x: number;
  scope4x: number;
  sniperScope: number;
  freeCamera: number;
  fireButtonSize: number;
  recommendedDpi: number | null;
  source: 'engine' | 'calibrated' | 'manual';
  createdAt: string;
  syncState: 'local_only' | 'synced';
}

export interface DpiAnalysisResult {
  platform: PlatformType | 'web';
  isDpiModifiable: boolean;
  originalDpi: number;
  targetDpi: number;
  smallestWidthDp: number;
  safeMinDpi: number;
  safeMaxDpi: number;
  warningLevel: 'nominal' | 'caution' | 'high_risk' | 'unsupported';
  warnings: string[];
}

export interface DpiHistoryEntry {
  id: string;
  deviceLabel: string;
  originalDpi: number;
  targetDpi: number;
  smallestWidthDp: number;
  warningLevel: DpiAnalysisResult['warningLevel'];
  createdAt: string;
}

export interface PurchaseRecord {
  id: string;
  userId: string;
  platform: 'android_play' | 'ios_appstore' | 'web_checkout';
  productId: string;
  storeTransactionId: string;
  status: 'pending_verification' | 'verified' | 'rejected' | 'refunded';
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  isPremium: boolean;
  activeDeviceId?: string;
  createdAt: string;
  updatedAt: string;
}
