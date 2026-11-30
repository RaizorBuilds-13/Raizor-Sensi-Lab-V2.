import type {
  AppVersionBounds,
  CalibrationAdjustments,
  DeviceSpec,
  OB55SensitivityOutput,
  SensitivityProfilePreset,
} from '../types/domain';
import { formatDeviceLabel } from '../utils/formatters';

export interface SensitivityEngineInput {
  device: DeviceSpec;
  preset: SensitivityProfilePreset;
  bounds: AppVersionBounds;
  calibration?: Partial<CalibrationAdjustments> | null;
  manualOverrides?: Partial<{
    general: number;
    redDot: number;
    scope2x: number;
    scope4x: number;
    sniperScope: number;
    freeCamera: number;
    fireButtonSize: number;
  }>;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Computes hardware responsiveness index deterministically from physical panel & SoC tier.
 * Larger screens and lower refresh rates need higher in-game sensitivity to achieve equivalent angular turn speed.
 */
export function computeHardwareFactor(device: DeviceSpec): number {
  const isTablet = device.screenInches >= 8.5;
  const screenFactor = isTablet ? 0.94 : Math.max(0.92, Math.min(1.08, 6.6 / device.screenInches));
  const refreshFactor =
    device.maxRefreshRateHz >= 120
      ? 0.97
      : device.maxRefreshRateHz >= 90
      ? 1.01
      : 1.06;
  const ramFactor = device.ramGb <= 4 ? 1.04 : device.ramGb >= 12 ? 0.98 : 1.0;
  const ppi = Math.hypot(device.widthPx, device.heightPx) / device.screenInches;
  const densityFactor = ppi < 300 ? 1.03 : ppi > 430 ? 0.98 : 1.0;

  return Number((screenFactor * refreshFactor * ramFactor * densityFactor).toFixed(4));
}

export function calculateAndroidRecommendedDpi(
  device: DeviceSpec,
  preset: SensitivityProfilePreset,
  bounds: AppVersionBounds,
  dpiDelta = 0
): { recommendedDpi: number | null; dpiNote: string } {
  if (device.platform === 'ios') {
    return {
      recommendedDpi: null,
      dpiNote: 'iOS / iPadOS does not expose or permit Android-style custom smallest-width DPI overrides.',
    };
  }

  const isTablet = device.screenInches >= 8.5;
  const baseDpi = device.defaultDpi || 411;
  // Tablets already use higher logical smallest-width dp; apply conservative scaling
  const effectiveMultiplier = isTablet ? 1 + (preset.dpiMultiplier - 1) * 0.45 : preset.dpiMultiplier;
  const ramCeiling = device.ramGb <= 4 ? 540 : device.ramGb <= 6 ? 640 : bounds.maxSafeDpi;
  const maxAllowed = Math.min(bounds.maxSafeDpi, ramCeiling, Math.round(baseDpi * 1.68));
  const rawDpi = baseDpi * effectiveMultiplier + dpiDelta;
  const clamped = clamp(rawDpi, baseDpi, maxAllowed);

  return {
    recommendedDpi: clamped,
    dpiNote: `Safe Android Smallest Width target (${baseDpi}dp baseline -> ${clamped}dp, ceiling ${maxAllowed}dp).`,
  };
}

export function calculateOB55Sensitivity(input: SensitivityEngineInput): OB55SensitivityOutput {
  const { device, preset, bounds, calibration, manualOverrides } = input;
  const hw = computeHardwareFactor(device);
  const { minSens, maxSens } = bounds;

  // Baseline OB55 anchor on 0-200 extended scale
  const baseGeneral = 158 * hw * preset.generalBias;
  const baseRedDot = 148 * hw * preset.redDotBias;
  const base2x = 134 * hw * preset.scopeBias;
  const base4x = 118 * hw * preset.scopeBias;
  const baseSniper = 92 * (device.platform === 'ios' ? 0.96 : 1.0) * preset.scopeBias;
  const baseFreeCam = 142 * preset.generalBias;

  const isTablet = device.screenInches >= 8.5;
  const baseFireButton = (isTablet ? 52 : 44) + preset.fireButtonBias;

  const general = clamp(
    manualOverrides?.general ?? baseGeneral + (calibration?.generalDelta ?? 0),
    minSens,
    maxSens
  );
  const redDot = clamp(
    manualOverrides?.redDot ?? baseRedDot + (calibration?.redDotDelta ?? 0),
    minSens,
    maxSens
  );
  const scope2x = clamp(
    manualOverrides?.scope2x ?? base2x + (calibration?.scope2xDelta ?? 0),
    minSens,
    maxSens
  );
  const scope4x = clamp(
    manualOverrides?.scope4x ?? base4x + (calibration?.scope4xDelta ?? 0),
    minSens,
    maxSens
  );
  const sniperScope = clamp(
    manualOverrides?.sniperScope ?? baseSniper + (calibration?.sniperDelta ?? 0),
    minSens,
    maxSens
  );
  const freeCamera = clamp(manualOverrides?.freeCamera ?? baseFreeCam, minSens, maxSens);
  const fireButtonSize = clamp(
    manualOverrides?.fireButtonSize ?? baseFireButton + (calibration?.fireButtonDelta ?? 0),
    25,
    80
  );

  const dpiResult = calculateAndroidRecommendedDpi(
    device,
    preset,
    bounds,
    calibration?.dpiDelta ?? 0
  );

  const responseCurve = [
    { dragSpeed: 'Micro', outputGain: clamp(redDot * 0.45, 10, maxSens) },
    { dragSpeed: 'Short', outputGain: clamp(redDot * 0.72, 20, maxSens) },
    { dragSpeed: 'Mid Drag', outputGain: clamp(general * 0.92, 30, maxSens) },
    { dragSpeed: 'Fast Flick', outputGain: clamp(general * 1.06, 40, maxSens) },
    { dragSpeed: '360 Turn', outputGain: clamp((general + freeCamera) * 0.55, 40, maxSens) },
  ];

  return {
    gameVersion: bounds.gamePatch,
    profileCode: preset.code,
    profileName: preset.name,
    deviceLabel: formatDeviceLabel(device),
    general,
    redDot,
    scope2x,
    scope4x,
    sniperScope,
    freeCamera,
    fireButtonSize,
    recommendedDpi: dpiResult.recommendedDpi,
    dpiNote: dpiResult.dpiNote,
    responseCurve,
  };
}
