import type { CalibrationAdjustments, CalibrationFeedbackInput } from '../types/domain';
import { clamp } from './sensitivityEngine';

export function computeCalibrationAdjustments(
  feedback: CalibrationFeedbackInput,
  isAndroid: boolean
): CalibrationAdjustments {
  const diagnosis: string[] = [];

  // Overshooting reduces general & red dot; undershooting increases upward drag responsiveness
  const netAimBias = feedback.undershooting - feedback.overshooting; // -10..+10
  const stabilityPenalty = Math.max(0, 6 - feedback.aimStability); // 0..6
  const dragPenalty = Math.max(0, 6 - feedback.dragConsistency); // 0..6

  let generalDelta = Math.round(netAimBias * 1.8 - stabilityPenalty * 1.2 + dragPenalty * 0.6);
  let redDotDelta = Math.round(
    netAimBias * 1.5 - Math.max(0, 6 - feedback.redDotControl) * 1.4
  );
  let scope2xDelta = Math.round((feedback.closeRangeScore - 5) * 0.8 + netAimBias * 0.8);
  let scope4xDelta = Math.round((5 - feedback.longRangeScore) * -1.1 + netAimBias * 0.6);
  let sniperDelta = Math.round((feedback.longRangeScore - 5) * 0.7 - stabilityPenalty * 0.8);

  // Fire button size nudged smaller when undershooting (more vertical drag room), larger when unstable
  let fireButtonDelta = Math.round(
    (feedback.overshooting - feedback.undershooting) * 0.4 + stabilityPenalty * 0.5
  );

  let dpiDelta = isAndroid ? Math.round(netAimBias * 6 - stabilityPenalty * 4) : 0;

  // Bounded clamps so calibration refines safely without wild jumps
  generalDelta = clamp(generalDelta, -25, 25);
  redDotDelta = clamp(redDotDelta, -25, 25);
  scope2xDelta = clamp(scope2xDelta, -20, 20);
  scope4xDelta = clamp(scope4xDelta, -20, 20);
  sniperDelta = clamp(sniperDelta, -18, 18);
  fireButtonDelta = clamp(fireButtonDelta, -8, 8);
  dpiDelta = isAndroid ? clamp(dpiDelta, -80, 80) : 0;

  if (feedback.overshooting >= 6) {
    diagnosis.push('High overshoot detected: dampening General and Red Dot to stop reticle passing above the head hitbox.');
  }
  if (feedback.undershooting >= 6) {
    diagnosis.push('Undershoot detected: increasing General drag gain and freeing Fire Button vertical travel.');
  }
  if (feedback.aimStability <= 4) {
    diagnosis.push('Low aim stability: slightly lowering high-velocity multipliers and tightening Sniper tracking.');
  }
  if (feedback.redDotControl <= 4) {
    diagnosis.push('Red Dot tracking drift: softening Red Dot multiplier for tighter close-mid chest-to-head lock.');
  }
  if (feedback.longRangeScore <= 4) {
    diagnosis.push('Long-range micro-tracking instability: dampening 4x Scope multiplier.');
  }
  if (diagnosis.length === 0) {
    diagnosis.push('Aim telemetry is balanced. Applying fine micro-optimization deltas.');
  }

  return {
    generalDelta,
    redDotDelta,
    scope2xDelta,
    scope4xDelta,
    sniperDelta,
    fireButtonDelta,
    dpiDelta,
    diagnosis,
  };
}
