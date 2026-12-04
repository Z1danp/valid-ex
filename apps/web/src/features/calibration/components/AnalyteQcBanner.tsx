import { WarningTriangle, CheckCircle } from 'iconoir-react';
import type { AnalyteCurveMetrics, QCCriteriaProfile, QCViolationRecord } from '@/lib/api';

export interface AnalyteQcBannerProps {
  analyteSymbol: string;
  violations: QCViolationRecord[];
  minR?: QCCriteriaProfile['linearity']['minR'];
  actualR?: AnalyteCurveMetrics['r'];
}

export default function AnalyteQcBanner({
  analyteSymbol,
  violations,
  minR,
  actualR,
}: AnalyteQcBannerProps) {
  const analyteViolations = violations.filter((v) => v.analyte === analyteSymbol);

  if (analyteViolations.length > 0) {
    return (
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs text-amber-900 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 font-semibold">
            <WarningTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>
              Quality Control Deviations for {analyteSymbol} ({analyteViolations.length})
            </span>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
            Soft-Flag Audit Trail
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-[11px]">
          {analyteViolations.map((violation, idx) => (
            <div
              key={`${violation.rule}-${violation.sampleId ?? 'curve'}-${idx}`}
              className="p-2.5 rounded-lg bg-white/90 border border-amber-200 space-y-0.5"
            >
              <div className="font-bold text-amber-900">
                {violation.rule}
                {violation.sampleId ? ` (${violation.sampleId})` : ''}: {violation.actual}
              </div>
              <div className="text-amber-800 text-[10px]">
                Expected: {violation.expected} &bull; v{violation.profileVersion}
              </div>
              <div className="text-amber-900/90 text-[10px] font-sans">{violation.message}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 text-xs text-emerald-900 flex items-center justify-between gap-2 flex-wrap">
      <div className="flex items-center gap-2 font-medium">
        <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
        <span>
          All quality control criteria for {analyteSymbol} meet SOP limits
          {actualR !== undefined && minR !== undefined
            ? ` (r = ${actualR.toFixed(6)} ≥ ${minR.toFixed(4)}).`
            : '.'}
        </span>
      </div>
      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold">
        QC PASSED ({analyteSymbol})
      </span>
    </div>
  );
}
