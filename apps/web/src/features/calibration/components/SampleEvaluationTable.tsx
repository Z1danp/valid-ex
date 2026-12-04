import { Download } from 'iconoir-react';
import type {
  AnalyteSampleResult,
  DetectionZone,
  EvaluatedSampleRow,
  MetrologyUnits,
  QCViolationRecord,
} from '@/lib/api';

const ZONE_LABELS: Record<DetectionZone, string> = {
  NOT_DETECTED: 'Zone 1 (ND)',
  QUALITATIVE_ONLY: 'Zone 2 (< LOQ)',
  VALID_QUANTIFICATION: 'Zone 3 (Valid)',
};

function formatQcCell(
  result: AnalyteSampleResult,
  hasViolation: boolean,
): { text: string; isViolation: boolean } | null {
  const statusTag = hasViolation ? '(OOS)' : '(PASS)';
  if (result.ccvRecovery !== undefined && result.ccvRecovery !== null) {
    return { text: `Rec ${result.ccvRecovery.toFixed(1)}% ${statusTag}`, isViolation: hasViolation };
  }
  if (result.spikeRecovery !== undefined && result.spikeRecovery !== null) {
    return { text: `Rec ${result.spikeRecovery.toFixed(1)}% ${statusTag}`, isViolation: hasViolation };
  }
  if (result.rpd !== undefined && result.rpd !== null) {
    return { text: `RPD ${result.rpd.toFixed(1)}% ${statusTag}`, isViolation: hasViolation };
  }
  if (hasViolation) {
    return { text: 'OOS Violation', isViolation: true };
  }
  return null;
}

export interface SampleEvaluationTableProps {
  analyteSymbol: string;
  units: MetrologyUnits;
  rows: EvaluatedSampleRow[];
  qcViolations: QCViolationRecord[];
  onDownload: (sampleRowId: string, sampleId: string) => void;
}

export default function SampleEvaluationTable({
  analyteSymbol,
  units,
  rows,
  qcViolations,
  onDownload,
}: SampleEvaluationTableProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 font-mono">
            Sample Evaluation Table: {analyteSymbol}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            3-Zone gating is evaluated in solution ({units.solutionConcUnit}) &bull; Official Result
            reports {units.solidResultUnit} (solid samples), ND (method blank), or measured solution
            concentration C_raw (CCV)
          </p>
        </div>
        <span className="text-[11px] font-mono text-slate-600">
          ADR-0008 Export: 1 file = 1 sample row
        </span>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-mono">
            <tr>
              <th scope="col" className="p-2.5 font-semibold">Sample ID</th>
              <th scope="col" className="p-2.5 font-semibold">Lab ID</th>
              <th scope="col" className="p-2.5 font-semibold">Sample Type</th>
              <th scope="col" className="p-2.5 font-semibold">Parent</th>
              <th scope="col" className="p-2.5 font-semibold text-right">
                Weight ({units.weightUnit})
              </th>
              <th scope="col" className="p-2.5 font-semibold text-right">
                Vol ({units.volumeUnit})
              </th>
              <th scope="col" className="p-2.5 font-semibold text-right">dF</th>
              <th scope="col" className="p-2.5 font-semibold text-right">
                C_raw ({units.solutionConcUnit})
              </th>
              <th scope="col" className="p-2.5 font-semibold text-right">
                C_net ({units.solutionConcUnit})
              </th>
              <th scope="col" className="p-2.5 font-semibold text-right">
                LOQ_m ({units.solidResultUnit})
              </th>
              <th scope="col" className="p-2.5 font-semibold text-center">3-Zone Status</th>
              <th scope="col" className="p-2.5 font-semibold text-right">Official Result</th>
              <th scope="col" className="p-2.5 font-semibold text-center">QC Evaluation</th>
              <th scope="col" className="p-2.5 font-semibold text-center w-32">Excel Export</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono">
            {rows.map((row) => {
              const result = row.analytes[analyteSymbol];
              const hasViolation = qcViolations.some(
                (v) => v.analyte === analyteSymbol && v.sampleId === row.sampleId,
              );
              const qcCell = result ? formatQcCell(result, hasViolation) : null;

              return (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="p-2.5 font-bold text-slate-900">{row.sampleId}</td>
                  <td className="p-2.5 text-slate-600">{row.labSampleId || '-'}</td>
                  <td className="p-2.5 text-slate-700">
                    <span className="px-2 py-0.5 rounded text-[11px] bg-slate-100 font-medium">
                      {row.sampleType}
                    </span>
                  </td>
                  <td className="p-2.5 text-slate-600">{row.parentSampleId || '-'}</td>
                  <td className="p-2.5 text-right">
                    {row.weight !== null ? row.weight.toFixed(4) : '-'}
                  </td>
                  <td className="p-2.5 text-right">{row.volume ?? '-'}</td>
                  <td className="p-2.5 text-right">{row.df ?? '-'}</td>
                  <td className="p-2.5 text-right text-slate-700">
                    {result ? result.cRaw.toFixed(3) : '-'}
                  </td>
                  <td className="p-2.5 text-right font-medium text-slate-900">
                    {result ? result.cNet.toFixed(3) : '-'}
                  </td>
                  <td className="p-2.5 text-right text-slate-600">
                    {result && result.loqMethod !== null ? result.loqMethod.toFixed(4) : '-'}
                  </td>
                  <td className="p-2.5 text-center">
                    {result ? (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          result.detectionZone === 'VALID_QUANTIFICATION'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {ZONE_LABELS[result.detectionZone]}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="p-2.5 text-right font-bold text-slate-900">
                    {result ? result.reportedValue : '-'}
                  </td>
                  <td className="p-2.5 text-center">
                    {qcCell ? (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          qcCell.isViolation
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {qcCell.text}
                      </span>
                    ) : (
                      <span className="text-slate-600">-</span>
                    )}
                  </td>
                  <td className="p-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => onDownload(row.id, row.sampleId)}
                      aria-label={`Download ${row.sampleId}.xlsx`}
                      className="inline-flex items-center gap-1.5 min-h-8 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-sans font-medium text-slate-800 transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    >
                      <Download className="w-3 h-3 text-slate-600" aria-hidden="true" />
                      {row.sampleId}.xlsx
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
