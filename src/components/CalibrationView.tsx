import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type {
  CalibrationAdjustments,
  CalibrationFeedbackInput,
  CalibrationSessionRecord,
  DeviceSpec,
  OptimizationProfileCode,
} from '../types/domain';
import { computeCalibrationAdjustments } from '../engine/calibrationEngine';
import { formatDeviceLabel } from '../utils/formatters';

interface CalibrationViewProps {
  activeDevice: DeviceSpec;
  selectedProfileCode: OptimizationProfileCode;
  activeCalibration: CalibrationAdjustments | null;
  sessions: CalibrationSessionRecord[];
  onApplyCalibration: (
    feedback: CalibrationFeedbackInput,
    adjustments: CalibrationAdjustments
  ) => Promise<void>;
  onClearCalibration: () => void;
}

const DEFAULT_FEEDBACK: CalibrationFeedbackInput = {
  overshooting: 3,
  undershooting: 3,
  aimStability: 7,
  dragConsistency: 7,
  redDotControl: 7,
  closeRangeScore: 7,
  longRangeScore: 6,
  notes: '',
};

export const CalibrationView: React.FC<CalibrationViewProps> = ({
  activeDevice,
  selectedProfileCode,
  activeCalibration,
  sessions,
  onApplyCalibration,
  onClearCalibration,
}) => {
  const [feedback, setFeedback] = useState<CalibrationFeedbackInput>(DEFAULT_FEEDBACK);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const previewDeltas = useMemo(
    () => computeCalibrationAdjustments(feedback, activeDevice.platform === 'android'),
    [feedback, activeDevice.platform]
  );

  const sliderFields: Array<{
    key: keyof Omit<CalibrationFeedbackInput, 'notes'>;
    label: string;
    hint: string;
  }> = [
    { key: 'overshooting', label: 'Overshooting Frequency', hint: '0 = never passes head · 10 = frequent overshoot' },
    { key: 'undershooting', label: 'Undershooting Frequency', hint: '0 = reaches head · 10 = stuck at chest' },
    { key: 'aimStability', label: 'Aim Stability', hint: '0 = shaky reticle · 10 = steady tracking' },
    { key: 'dragConsistency', label: 'Vertical Drag Consistency', hint: '0 = erratic flicks · 10 = repeatable arc' },
    { key: 'redDotControl', label: 'Red Dot Control', hint: '0 = uncontrolled recoil · 10 = tight burst' },
    { key: 'closeRangeScore', label: 'Close-Range Performance', hint: 'SMG / Shotgun close encounters' },
    { key: 'longRangeScore', label: 'Long-Range Performance', hint: '2x / 4x / Sniper micro-tracking' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await onApplyCalibration(feedback, previewDeltas);
      setStatusMsg('Calibration applied and new version saved to configuration history.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save calibration session.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-white">Personal Calibration Engine</h1>
              <p className="text-xs text-zinc-400 mt-0.5">
                Target: {formatDeviceLabel(activeDevice)} · Profile: {selectedProfileCode}
              </p>
            </div>
            {activeCalibration && (
              <button
                type="button"
                onClick={onClearCalibration}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Active Calibration</span>
              </button>
            )}
          </div>

          <div className="space-y-4">
            {sliderFields.map((field) => (
              <div key={field.key} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor={`cal-${field.key}`} className="text-zinc-200 font-medium">
                    {field.label}
                  </label>
                  <span className="font-mono tabular-nums text-white font-semibold">
                    {feedback[field.key]} / 10
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500">{field.hint}</div>
                <input
                  id={`cal-${field.key}`}
                  type="range"
                  min={0}
                  max={10}
                  value={feedback[field.key]}
                  onChange={(e) =>
                    setFeedback((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                  }
                  className="w-full raizor-slider"
                />
              </div>
            ))}

            <label className="block space-y-1.5 text-xs text-zinc-400">
              <span>Session Notes (Optional)</span>
              <input
                type="text"
                maxLength={300}
                placeholder="e.g. Testing M1887 drag in Clash Squad"
                value={feedback.notes || ''}
                onChange={(e) => setFeedback((prev) => ({ ...prev, notes: e.target.value }))}
                className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-sm text-zinc-100 focus:border-red-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#1e2029]">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>{saving ? 'Applying Calibration...' : 'Apply Calibration & Save Version'}</span>
            </button>
            {statusMsg && (
              <span className="text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </span>
            )}
          </div>
        </form>

        {/* Computed Delta Preview */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Calculated Adjustment Deltas</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'General', delta: previewDeltas.generalDelta },
                { label: 'Red Dot', delta: previewDeltas.redDotDelta },
                { label: '2x Scope', delta: previewDeltas.scope2xDelta },
                { label: '4x Scope', delta: previewDeltas.scope4xDelta },
                { label: 'Sniper Scope', delta: previewDeltas.sniperDelta },
                { label: 'Fire Button', delta: previewDeltas.fireButtonDelta },
                { label: 'Android DPI', delta: previewDeltas.dpiDelta },
              ].map((item) => (
                <div
                  key={item.label}
                  className="bg-[#16181f] border border-[#242630] rounded-lg px-3.5 py-2.5 flex items-center justify-between"
                >
                  <span className="text-xs text-zinc-400">{item.label}</span>
                  <span
                    className={`font-mono tabular-nums text-sm font-semibold ${
                      item.delta > 0
                        ? 'text-emerald-400'
                        : item.delta < 0
                        ? 'text-amber-400'
                        : 'text-zinc-300'
                    }`}
                  >
                    {item.delta > 0 ? `+${item.delta}` : item.delta}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-3 border-t border-[#1e2029]">
              <div className="text-xs font-medium text-zinc-300">Diagnostic Analysis</div>
              <ul className="space-y-1.5 text-xs text-zinc-400 list-disc list-inside">
                {previewDeltas.diagnosis.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">
              Calibration History ({sessions.length})
            </h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No calibration sessions recorded yet. Submit feedback to track aim progression.
              </p>
            ) : (
              <div className="divide-y divide-[#1e2029] max-h-64 overflow-y-auto">
                {sessions.slice(0, 8).map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <div className="text-zinc-200 font-medium truncate">
                        {s.sensProfileCode} · Overshoot {s.overshooting}/10 · Undershoot {s.undershooting}/10
                      </div>
                      <div className="text-zinc-500 truncate">
                        {new Date(s.createdAt).toLocaleString()}
                        {s.notes ? ` · ${s.notes}` : ''}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-zinc-300 shrink-0">
                      Gen {s.generalDelta >= 0 ? `+${s.generalDelta}` : s.generalDelta}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
