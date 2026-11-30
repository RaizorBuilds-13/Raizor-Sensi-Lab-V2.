import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_APP_VERSION, SEED_DEVICES, SEED_SENSITIVITY_PROFILES } from '../data/seedCatalog';
import { calculateOB55Sensitivity } from './sensitivityEngine';
import { computeCalibrationAdjustments } from './calibrationEngine';
import { analyzeDpiConfiguration } from './dpiEngine';
import { matchScannedHardwareToCatalog } from './deviceMatcher';
import type { ScannedHardwareReport } from '../types/domain';

test('sensitivity engine is deterministic and respects OB55 bounds', () => {
  const honor = SEED_DEVICES.find((d) => d.id === 'honor-x5b')!;
  const aggressive = SEED_SENSITIVITY_PROFILES.find((p) => p.code === 'aggressive_drag')!;

  const run1 = calculateOB55Sensitivity({ device: honor, preset: aggressive, bounds: SEED_APP_VERSION });
  const run2 = calculateOB55Sensitivity({ device: honor, preset: aggressive, bounds: SEED_APP_VERSION });

  assert.deepEqual(run1, run2);
  assert.ok(run1.general >= SEED_APP_VERSION.minSens && run1.general <= SEED_APP_VERSION.maxSens);
  assert.ok(run1.redDot >= SEED_APP_VERSION.minSens && run1.redDot <= SEED_APP_VERSION.maxSens);
  assert.ok(run1.recommendedDpi !== null && run1.recommendedDpi >= honor.defaultDpi);
});

test('iOS devices never receive Android custom DPI recommendations', () => {
  const iphone = SEED_DEVICES.find((d) => d.id === 'apple-iphone-15-pro-max')!;
  const preset = SEED_SENSITIVITY_PROFILES[0];

  const result = calculateOB55Sensitivity({ device: iphone, preset, bounds: SEED_APP_VERSION });
  assert.equal(result.recommendedDpi, null);
  assert.match(result.dpiNote, /iOS/i);

  const dpiAnalysis = analyzeDpiConfiguration({
    platform: 'ios',
    widthPx: iphone.widthPx,
    heightPx: iphone.heightPx,
    screenInches: iphone.screenInches,
    ramGb: iphone.ramGb,
    originalDpi: iphone.defaultDpi,
    targetDpi: 600,
  });
  assert.equal(dpiAnalysis.isDpiModifiable, false);
  assert.equal(dpiAnalysis.warningLevel, 'unsupported');
});

test('calibration engine reduces general & red dot when overshooting is high', () => {
  const deltas = computeCalibrationAdjustments(
    {
      overshooting: 9,
      undershooting: 1,
      aimStability: 4,
      dragConsistency: 5,
      redDotControl: 3,
      closeRangeScore: 5,
      longRangeScore: 4,
    },
    true
  );

  assert.ok(deltas.generalDelta < 0);
  assert.ok(deltas.redDotDelta < 0);
  assert.ok(deltas.dpiDelta < 0);
  assert.ok(deltas.diagnosis.length >= 1);
});

test('DPI engine flags tablet-UI threshold and high-risk RAM ceiling', () => {
  const analysis = analyzeDpiConfiguration({
    platform: 'android',
    widthPx: 720,
    heightPx: 1612,
    screenInches: 6.56,
    ramGb: 4,
    originalDpi: 360,
    targetDpi: 680,
  });

  assert.equal(analysis.warningLevel, 'high_risk');
  assert.ok(analysis.warnings.some((w) => w.includes('boot instability')));
});

test('device matcher identifies exact device and falls back to unknown profile without fake processor', () => {
  const exactScan: ScannedHardwareReport = {
    platform: 'android',
    osVersion: 'Android 14',
    brandHint: 'Samsung',
    modelHint: 'SM-X216B',
    userAgent: 'TestUA',
    screenWidthCss: 800,
    screenHeightCss: 1280,
    devicePixelRatio: 1.5,
    physicalWidthPx: 1200,
    physicalHeightPx: 1920,
    measuredRefreshRateHz: 90,
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
    maxTouchPoints: 10,
    provenance: {
      platform: 'detected',
      model: 'detected',
      osVersion: 'detected',
      resolution: 'detected',
      refreshRate: 'measured',
      memory: 'detected',
      cpuCores: 'detected',
    },
  };

  const exactRes = matchScannedHardwareToCatalog(exactScan, SEED_DEVICES);
  assert.equal(exactRes.exactMatch?.id, 'samsung-galaxy-tab-a9-plus-5g');
  assert.equal(exactRes.estimatedProfile.isUnknownDevice, false);

  const unknownScan: ScannedHardwareReport = {
    ...exactScan,
    brandHint: null,
    modelHint: null,
    physicalWidthPx: 1080,
    physicalHeightPx: 2400,
  };
  const unknownRes = matchScannedHardwareToCatalog(unknownScan, SEED_DEVICES);
  assert.equal(unknownRes.exactMatch, null);
  assert.equal(unknownRes.estimatedProfile.isUnknownDevice, true);
  assert.equal(unknownRes.estimatedProfile.processor, undefined);
});
