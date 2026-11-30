import type { FieldProvenance, ScannedHardwareReport, ScannerPlatform } from '../types/domain';

interface NavigatorUAData {
  platform?: string;
  mobile?: boolean;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
    architecture?: string;
  }>;
}

function snapRefreshRate(rawHz: number): number {
  const standardRates = [60, 90, 120, 144, 165, 240];
  let best = 60;
  let minDiff = Infinity;
  for (const rate of standardRates) {
    const diff = Math.abs(rawHz - rate);
    if (diff < minDiff) {
      minDiff = diff;
      best = rate;
    }
  }
  return minDiff <= 12 ? best : Math.round(rawHz);
}

export function measureDisplayRefreshRate(durationMs = 360): Promise<number> {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve(60);
  }
  return new Promise((resolve) => {
    const timestamps: number[] = [];
    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      timestamps.push(now);
      if (now - start < durationMs && timestamps.length < 60) {
        rafId = requestAnimationFrame(step);
      } else {
        cancelAnimationFrame(rafId);
        if (timestamps.length < 4) {
          resolve(60);
          return;
        }
        const deltas: number[] = [];
        for (let i = 1; i < timestamps.length; i++) {
          const d = timestamps[i] - timestamps[i - 1];
          if (d > 2 && d < 50) deltas.push(d);
        }
        if (deltas.length === 0) {
          resolve(60);
          return;
        }
        deltas.sort((a, b) => a - b);
        const medianDelta = deltas[Math.floor(deltas.length / 2)];
        const hz = 1000 / medianDelta;
        resolve(snapRefreshRate(hz));
      }
    };

    rafId = requestAnimationFrame(step);
  });
}

function parseUserAgent(ua: string): {
  platform: ScannerPlatform;
  osVersion: string;
  brandHint: string | null;
  modelHint: string | null;
} {
  const lower = ua.toLowerCase();

  if (/iphone|ipad|ipod/.test(lower)) {
    const osMatch = ua.match(/OS (\d+[_\d]*)/i);
    const ver = osMatch ? osMatch[1].replace(/_/g, '.') : 'Unknown';
    const isIpad = /ipad/.test(lower) || (navigator.maxTouchPoints > 1 && /macintosh/.test(lower));
    return {
      platform: 'ios',
      osVersion: `${isIpad ? 'iPadOS' : 'iOS'} ${ver}`,
      brandHint: 'Apple',
      modelHint: isIpad ? 'iPad Family' : 'iPhone Family',
    };
  }

  if (/android/.test(lower)) {
    const osMatch = ua.match(/Android\s+([0-9.]+)/i);
    const androidVer = osMatch ? `Android ${osMatch[1]}` : 'Android';
    // Look for standard Build model token inside parentheses: e.g. "; SM-X216B Build/" or "; SM-S928B)"
    const modelMatch = ua.match(/;\s*([^;)]+?)\s*(?:Build\/|[)])/i);
    let modelHint: string | null = null;
    if (modelMatch && modelMatch[1]) {
      const candidate = modelMatch[1].trim();
      if (candidate !== 'K' && candidate !== 'Mobile' && !/^android/i.test(candidate)) {
        modelHint = candidate;
      }
    }

    let brandHint: string | null = null;
    if (modelHint) {
      if (/^SM-/i.test(modelHint) || /samsung/i.test(modelHint)) brandHint = 'Samsung';
      else if (/honor/i.test(modelHint) || /^GFY-/i.test(modelHint)) brandHint = 'HONOR';
      else if (/tecno/i.test(modelHint)) brandHint = 'TECNO';
      else if (/cph/i.test(modelHint) || /oppo/i.test(modelHint)) brandHint = 'OPPO';
      else if (/pixel/i.test(modelHint)) brandHint = 'Google Pixel';
      else if (/redmi/i.test(modelHint)) brandHint = 'Redmi';
      else if (/poco/i.test(modelHint)) brandHint = 'POCO';
      else if (/infinix/i.test(modelHint)) brandHint = 'Infinix';
    }

    return {
      platform: 'android',
      osVersion: androidVer,
      brandHint,
      modelHint,
    };
  }

  // Check iPadOS desktop-class Safari UA ("Macintosh" with touch points)
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1 && /macintosh/i.test(ua)) {
    return {
      platform: 'ios',
      osVersion: 'iPadOS (Desktop UA)',
      brandHint: 'Apple',
      modelHint: 'iPad Family',
    };
  }

  let desktopOs = 'Web Runtime';
  if (/windows/i.test(ua)) desktopOs = 'Windows';
  else if (/mac os/i.test(ua)) desktopOs = 'macOS';
  else if (/linux/i.test(ua)) desktopOs = 'Linux';

  return {
    platform: 'web',
    osVersion: desktopOs,
    brandHint: null,
    modelHint: null,
  };
}

export async function runRealDeviceScan(): Promise<ScannedHardwareReport> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const parsed = parseUserAgent(ua);
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & {
    userAgentData?: NavigatorUAData;
    deviceMemory?: number;
  };

  let platform: ScannerPlatform = parsed.platform;
  let osVersion = parsed.osVersion;
  let modelHint = parsed.modelHint;
  let brandHint = parsed.brandHint;
  let modelProvenance: FieldProvenance = modelHint ? 'detected' : 'unavailable';
  let osProvenance: FieldProvenance = osVersion !== 'Web Runtime' ? 'detected' : 'estimated';

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const high = await nav.userAgentData.getHighEntropyValues([
        'model',
        'platform',
        'platformVersion',
      ]);
      if (high.platform) {
        if (high.platform.toLowerCase() === 'android') platform = 'android';
        else if (high.platform.toLowerCase() === 'ios') platform = 'ios';
      }
      if (high.platformVersion && high.platform) {
        osVersion = `${high.platform} ${high.platformVersion}`;
        osProvenance = 'detected';
      }
      if (high.model && high.model.trim().length > 0) {
        modelHint = high.model.trim();
        modelProvenance = 'detected';
        if (/^SM-/i.test(modelHint)) brandHint = 'Samsung';
        else if (/pixel/i.test(modelHint)) brandHint = 'Google Pixel';
      }
    } catch {
      // Browser denied high-entropy hints; rely cleanly on parsed UA without fabricating specs
    }
  }

  const screenWidthCss = typeof window !== 'undefined' ? window.screen.width : 1280;
  const screenHeightCss = typeof window !== 'undefined' ? window.screen.height : 720;
  const devicePixelRatio = typeof window !== 'undefined' ? Number((window.devicePixelRatio || 1).toFixed(2)) : 1;
  const physicalWidthPx = Math.round(screenWidthCss * devicePixelRatio);
  const physicalHeightPx = Math.round(screenHeightCss * devicePixelRatio);

  const measuredRefreshRateHz = await measureDisplayRefreshRate();
  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : null;
  const deviceMemoryGb =
    typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null;
  const maxTouchPoints = typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;

  return {
    platform,
    osVersion,
    brandHint,
    modelHint,
    userAgent: ua,
    screenWidthCss,
    screenHeightCss,
    devicePixelRatio,
    physicalWidthPx,
    physicalHeightPx,
    measuredRefreshRateHz,
    hardwareConcurrency,
    deviceMemoryGb,
    maxTouchPoints,
    provenance: {
      platform: 'detected',
      model: modelProvenance,
      osVersion: osProvenance,
      resolution: 'detected',
      refreshRate: 'measured',
      memory: deviceMemoryGb !== null ? 'detected' : 'unavailable',
      cpuCores: hardwareConcurrency !== null ? 'detected' : 'unavailable',
    },
  };
}
