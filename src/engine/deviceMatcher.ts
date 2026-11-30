import type { DeviceProfile, DeviceSpec, ScannedHardwareReport } from '../types/domain';

export interface DeviceMatchResult {
  exactMatch: DeviceSpec | null;
  similarMatches: Array<{ device: DeviceSpec; similarityScore: number; matchReasons: string[] }>;
  estimatedProfile: DeviceProfile;
}

export function matchScannedHardwareToCatalog(
  scan: ScannedHardwareReport,
  catalog: DeviceSpec[]
): DeviceMatchResult {
  const modelHintLower = (scan.modelHint || '').trim().toLowerCase();
  const brandHintLower = (scan.brandHint || '').trim().toLowerCase();

  let exactMatch: DeviceSpec | null = null;
  if (modelHintLower) {
    exactMatch =
      catalog.find(
        (d) =>
          d.modelName.toLowerCase() === modelHintLower ||
          d.modelCode.toLowerCase() === modelHintLower ||
          modelHintLower.includes(d.modelCode.toLowerCase()) ||
          modelHintLower.includes(d.modelName.toLowerCase())
      ) || null;
  }

  const scanShort = Math.min(scan.physicalWidthPx, scan.physicalHeightPx);
  const scanLong = Math.max(scan.physicalWidthPx, scan.physicalHeightPx);

  const scored = catalog
    .filter((d) => scan.platform === 'web' || d.platform === scan.platform)
    .map((device) => {
      let score = 0;
      const reasons: string[] = [];

      if (brandHintLower && device.brandName.toLowerCase().includes(brandHintLower)) {
        score += 30;
        reasons.push('Brand match');
      }

      const devShort = Math.min(device.widthPx, device.heightPx);
      const devLong = Math.max(device.widthPx, device.heightPx);
      const resDiff = Math.abs(devShort - scanShort) + Math.abs(devLong - scanLong);
      if (resDiff < 80) {
        score += 35;
        reasons.push('Resolution match');
      } else if (resDiff < 400) {
        score += 18;
        reasons.push('Similar display resolution');
      }

      if (Math.abs(device.maxRefreshRateHz - scan.measuredRefreshRateHz) <= 10) {
        score += 20;
        reasons.push(`${device.maxRefreshRateHz}Hz refresh tier`);
      }

      if (scan.deviceMemoryGb && Math.abs(device.ramGb - scan.deviceMemoryGb) <= 2) {
        score += 15;
        reasons.push(`${device.ramGb}GB RAM tier`);
      }

      return { device, similarityScore: Math.min(100, score), matchReasons: reasons };
    })
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, 3);

  const now = new Date().toISOString();
  const bestSimilar = scored[0]?.device;

  const estimatedProfile: DeviceProfile = exactMatch
    ? {
        id: `profile-${exactMatch.id}`,
        matchedDeviceId: exactMatch.id,
        brandName: exactMatch.brandName,
        modelName: exactMatch.modelName,
        platform: exactMatch.platform,
        osVersion: scan.osVersion,
        detectionSource: 'detected',
        screenWidth: scan.physicalWidthPx,
        screenHeight: scan.physicalHeightPx,
        devicePixelRatio: scan.devicePixelRatio,
        measuredRefreshRateHz: scan.measuredRefreshRateHz,
        ramGb: exactMatch.ramGb,
        processor: exactMatch.processor,
        isUnknownDevice: false,
        createdAt: now,
        updatedAt: now,
      }
    : {
        id: `profile-unknown-${scanShort}x${scanLong}`,
        matchedDeviceId: bestSimilar?.id,
        brandName: scan.brandHint || 'Unknown Manufacturer',
        modelName: scan.modelHint || `Unregistered ${scan.platform.toUpperCase()} Device`,
        platform: scan.platform,
        osVersion: scan.osVersion,
        detectionSource: 'estimated',
        screenWidth: scan.physicalWidthPx,
        screenHeight: scan.physicalHeightPx,
        devicePixelRatio: scan.devicePixelRatio,
        measuredRefreshRateHz: scan.measuredRefreshRateHz,
        ramGb: scan.deviceMemoryGb ?? undefined,
        processor: undefined,
        isUnknownDevice: true,
        createdAt: now,
        updatedAt: now,
      };

  return {
    exactMatch,
    similarMatches: scored,
    estimatedProfile,
  };
}
