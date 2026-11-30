import type { DpiAnalysisResult, PlatformType } from '../types/domain';

export interface DpiCalcInput {
  platform: PlatformType | 'web';
  widthPx: number;
  heightPx: number;
  screenInches: number;
  ramGb: number;
  originalDpi: number;
  targetDpi: number;
}

export function analyzeDpiConfiguration(input: DpiCalcInput): DpiAnalysisResult {
  const { platform, widthPx, heightPx, screenInches, ramGb, originalDpi, targetDpi } = input;
  const shortSidePx = Math.min(widthPx, heightPx);
  const safeOrig = Math.max(120, Math.round(originalDpi));
  const safeTarget = Math.max(120, Math.round(targetDpi));

  // Smallest Width in Android dp: sw = shortSidePx * 160 / density_dpi
  // Note: Android "Smallest width" developer option IS the target dp value directly.
  const smallestWidthDp = safeTarget;
  const effectiveDensityDpi = Math.round((shortSidePx * 160) / Math.max(120, smallestWidthDp));

  if (platform === 'ios') {
    return {
      platform,
      isDpiModifiable: false,
      originalDpi: safeOrig,
      targetDpi: safeOrig,
      smallestWidthDp: safeOrig,
      safeMinDpi: safeOrig,
      safeMaxDpi: safeOrig,
      warningLevel: 'unsupported',
      warnings: [
        'Apple iOS and iPadOS enforce fixed logical point scaling and do not provide an Android-equivalent Developer Options Smallest Width (DPI) setting.',
        'Adjust sensitivity inside Free Fire OB55 settings or iOS Accessibility Touch Accommodations instead.',
      ],
    };
  }

  const isTablet = screenInches >= 8.5;
  const safeMinDpi = safeOrig;
  const ramCap = ramGb <= 4 ? 540 : ramGb <= 6 ? 640 : 760;
  const safeMaxDpi = Math.min(ramCap, Math.round(safeOrig * (isTablet ? 1.35 : 1.65)));

  const warnings: string[] = [];
  let warningLevel: DpiAnalysisResult['warningLevel'] = 'nominal';

  if (safeTarget < safeMinDpi) {
    warningLevel = 'caution';
    warnings.push(`Target (${safeTarget}dp) is below factory baseline (${safeMinDpi}dp), making system UI oversized.`);
  } else if (safeTarget > safeMaxDpi) {
    warningLevel = 'high_risk';
    warnings.push(
      `Exceeding ${safeMaxDpi}dp on this ${ramGb}GB ${isTablet ? 'tablet' : 'device'} risks SystemUI layout glitches or boot instability.`
    );
  } else if (safeTarget >= 600 && !isTablet) {
    warningLevel = 'caution';
    warnings.push(
      `Setting Smallest Width >= 600dp triggers Android Tablet UI layout mode (effective density ~${effectiveDensityDpi}dpi).`
    );
  }

  if (platform === 'web') {
    warnings.push('Desktop/Web browser detected: DPI calculations target Android Developer Options > Smallest Width.');
  }

  warnings.push('RAIZOR SENSI LAB never modifies protected Android system settings automatically. Apply values manually in Developer Options.');

  return {
    platform,
    isDpiModifiable: platform === 'android',
    originalDpi: safeOrig,
    targetDpi: safeTarget,
    smallestWidthDp,
    safeMinDpi,
    safeMaxDpi,
    warningLevel,
    warnings,
  };
}
