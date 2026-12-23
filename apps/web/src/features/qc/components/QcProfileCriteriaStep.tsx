import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Plus,
  ShieldCheck,
  Trash,
  WarningCircle,
  WarningTriangle,
  Xmark,
} from 'iconoir-react';
import type { MetrologyUnits } from '@/lib/api';
import {
  addBandBeforeCatchAll,
  hasFiniteConcentrationBands,
  removeBandAt,
  validateQcProfileForm,
  type DraftAnalyteCriteria,
  type DraftRecoveryBand,
  type DraftRpdBand,
  type QcProfileGroup,
  type QcProfileMetadataInput,
} from '../utils/qcProfileGroups';

type SolutionConcUnit = MetrologyUnits['solutionConcUnit'];

function parseOptionalNumeric(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

interface RecoveryBandEditorProps {
  title: string;
  description: string;
  bands: DraftRecoveryBand[];
  unitLabel: string;
  onChange: (nextBands: DraftRecoveryBand[]) => void;
}

function RecoveryBandEditor({
  title,
  description,
  bands,
  unitLabel,
  onChange,
}: RecoveryBandEditorProps) {
  const handleBandPatch = (index: number, patch: Partial<DraftRecoveryBand>) => {
    onChange(bands.map((band, idx) => (idx === index ? { ...band, ...patch } : band)));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-900">{title}</h4>
          <p className="text-[11px] text-slate-600">{description}</p>
        </div>
        <button
          type="button"
          onClick={() =>
            onChange(
              addBandBeforeCatchAll(bands, (suggestedMaxConc) => ({
                maxConc: suggestedMaxConc,
                minRecovery: 0,
                maxRecovery: 0,
              })),
            )
          }
          className="inline-flex items-center gap-1 min-h-8 px-2.5 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          Add Band
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-[11px] font-mono text-slate-600 border-b border-slate-200">
            <tr>
              <th scope="col" className="py-1.5 pr-2 font-medium">
                Upper Limit ({unitLabel})
              </th>
              <th scope="col" className="py-1.5 px-2 font-medium">
                Min %
              </th>
              <th scope="col" className="py-1.5 px-2 font-medium">
                Max %
              </th>
              <th scope="col" className="py-1.5 pl-2 w-10 text-right">
                <span className="sr-only">Remove band</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono">
            {bands.map((band, idx) => {
              const isCatchAll = idx === bands.length - 1;
              return (
                <tr key={idx}>
                  <td className="py-2 pr-2">
                    {isCatchAll ? (
                      <span className="inline-flex items-center px-2 py-1 rounded bg-slate-100 text-slate-700 text-[11px]">
                        Catch-all (&infin;)
                      </span>
                    ) : (
                      <input
                        type="number"
                        step="any"
                        min="0"
                        aria-label={`${title} band ${idx + 1} upper limit`}
                        value={band.maxConc ?? ''}
                        onChange={(e) =>
                          handleBandPatch(idx, { maxConc: parseOptionalNumeric(e.target.value) })
                        }
                        className="w-20 min-h-8 px-2 py-1 rounded border border-slate-300 bg-white text-slate-900 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                      />
                    )}
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      step="any"
                      aria-label={`${title} band ${idx + 1} minimum recovery`}
                      value={band.minRecovery ?? ''}
                      onChange={(e) =>
                        handleBandPatch(idx, { minRecovery: parseOptionalNumeric(e.target.value) })
                      }
                      className="w-15 min-h-8 px-2 py-1 rounded border border-slate-300 bg-white text-slate-900 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      step="any"
                      aria-label={`${title} band ${idx + 1} maximum recovery`}
                      value={band.maxRecovery ?? ''}
                      onChange={(e) =>
                        handleBandPatch(idx, { maxRecovery: parseOptionalNumeric(e.target.value) })
                      }
                      className="w-15 min-h-8 px-2 py-1 rounded border border-slate-300 bg-white text-slate-900 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    {!isCatchAll && (
                      <button
                        type="button"
                        onClick={() => onChange(removeBandAt(bands, idx))}
                        aria-label={`Remove ${title} band ${idx + 1}`}
                        className="min-h-8 min-w-8 inline-flex items-center justify-center rounded hover:bg-red-50 text-slate-600 hover:text-red-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                      >
                        <Trash className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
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

interface DuplicateBandEditorProps {
  bands: DraftRpdBand[];
  unitLabel: string;
  onChange: (nextBands: DraftRpdBand[]) => void;
}

function DuplicateBandEditor({ bands, unitLabel, onChange }: DuplicateBandEditorProps) {
  const handleBandPatch = (index: number, patch: Partial<DraftRpdBand>) => {
    onChange(bands.map((band, idx) => (idx === index ? { ...band, ...patch } : band)));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-900">Duplicate Max RPD (%)</h4>
          <p className="text-[11px] text-slate-600">
            Maximum Relative Percent Difference between sample and duplicate
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onChange(
              addBandBeforeCatchAll(bands, (suggestedMaxConc) => ({
                maxConc: suggestedMaxConc,
                maxRpd: 25,
              })),
            )
          }
          className="inline-flex items-center gap-1 min-h-8 px-2.5 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          Add Band
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-[11px] font-mono text-slate-600 border-b border-slate-200">
            <tr>
              <th scope="col" className="py-1.5 pr-2 font-medium">
                Upper Limit ({unitLabel})
              </th>
              <th scope="col" className="py-1.5 px-2 font-medium">
                Max RPD %
              </th>
              <th scope="col" className="py-1.5 pl-2 w-10 text-right">
                <span className="sr-only">Remove band</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono">
            {bands.map((band, idx) => {
              const isCatchAll = idx === bands.length - 1;
              return (
                <tr key={idx}>
                  <td className="py-2 pr-2">
                    {isCatchAll ? (
                      <span className="inline-flex items-center px-2 py-1 rounded bg-slate-100 text-slate-700 text-[11px]">
                        Catch-all (&infin;)
                      </span>
                    ) : (
                      <input
                        type="number"
                        step="any"
                        min="0"
                        aria-label={`Duplicate RPD band ${idx + 1} upper limit`}
                        value={band.maxConc ?? ''}
                        onChange={(e) =>
                          handleBandPatch(idx, { maxConc: parseOptionalNumeric(e.target.value) })
                        }
                        className="w-20 min-h-8 px-2 py-1 rounded border border-slate-300 bg-white text-slate-900 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                      />
                    )}
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      aria-label={`Duplicate RPD band ${idx + 1} max RPD`}
                      value={band.maxRpd ?? ''}
                      onChange={(e) =>
                        handleBandPatch(idx, { maxRpd: parseOptionalNumeric(e.target.value) })
                      }
                      className="w-15 min-h-8 px-2 py-1 rounded border border-slate-300 bg-white text-slate-900 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    {!isCatchAll && (
                      <button
                        type="button"
                        onClick={() => onChange(removeBandAt(bands, idx))}
                        aria-label={`Remove Duplicate RPD band ${idx + 1}`}
                        className="min-h-8 min-w-8 inline-flex items-center justify-center rounded hover:bg-red-50 text-slate-600 hover:text-red-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                      >
                        <Trash className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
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

export interface QcProfileCriteriaStepProps {
  meta: QcProfileMetadataInput;
  onChangeMeta: (updated: QcProfileMetadataInput) => void;
  analytes: string[];
  groups: QcProfileGroup[];
  onUpdateGroupCriteria: (groupId: string, criteria: DraftAnalyteCriteria) => void;
  onAssignAnalyte: (analyte: string, targetGroupId: string) => void;
  onSplitAnalyte: (analyte: string) => void;
  onAddAnalyte: (rawSymbol: string) => void;
  onBack: () => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  submitError: string | null;
}

export default function QcProfileCriteriaStep({
  meta,
  onChangeMeta,
  analytes,
  groups,
  onUpdateGroupCriteria,
  onAssignAnalyte,
  onSplitAnalyte,
  onAddAnalyte,
  onBack,
  onSubmit,
  isSubmitting,
  submitError,
}: QcProfileCriteriaStepProps) {
  const [quickAddInput, setQuickAddInput] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const validationBoxRef = useRef<HTMLDivElement>(null);

  const hasFiniteBands = useMemo(() => hasFiniteConcentrationBands(groups), [groups]);
  const validationIssues = useMemo(() => validateQcProfileForm(meta, groups), [meta, groups]);

  const unitLabel = meta.solutionConcUnit ?? 'conc unit';

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    onAddAnalyte(quickAddInput);
    setQuickAddInput('');
    setShowQuickAdd(false);
  };

  const handleSaveClick = () => {
    if (isSubmitting) return;
    if (validationIssues.length > 0) {
      setSubmitAttempted(true);
      window.requestAnimationFrame(() => {
        validationBoxRef.current?.focus();
      });
      return;
    }
    onSubmit();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-300 p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Acceptance Criteria Tables by Analyte Group
            </h2>
            <p className="text-xs text-slate-700 mt-0.5">
              Analytes checked in the same table share identical CCV, Spike, and Duplicate rules.
              Uncheck an analyte to split it into a separate table.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showQuickAdd ? (
              <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  aria-label="New analyte symbol"
                  value={quickAddInput}
                  onChange={(e) => setQuickAddInput(e.target.value)}
                  placeholder="Symbol (e.g. As)"
                  className="w-32 min-h-11 sm:min-h-9 px-2.5 py-1 text-xs rounded-lg border border-slate-500 bg-white text-slate-900 font-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                />
                <button
                  type="submit"
                  disabled={!quickAddInput.trim()}
                  className="min-h-11 sm:min-h-9 px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickAdd(false)}
                  aria-label="Cancel adding analyte"
                  className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center text-slate-700 hover:text-red-800 rounded-lg border border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  <Xmark className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowQuickAdd(true)}
                className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3 py-1.5 text-xs rounded-lg border border-slate-400 bg-white hover:bg-slate-50 font-medium text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Analyte
              </button>
            )}
          </div>
        </div>

        <div className="space-y-5">
          {groups.map((group, idx) => {
            const canSplitOut = group.analytes.length > 1;
            return (
              <section
                key={group.id}
                aria-label={`QC Criteria Table ${idx + 1}`}
                className="rounded-xl border border-slate-300 bg-slate-50/40 p-4 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-slate-200 pb-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-bold tracking-wider text-slate-900 font-mono">
                        Table {idx + 1}: {group.analytes.join(', ') || 'No Analytes'}
                      </h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-800">
                        {group.analytes.length}{' '}
                        {group.analytes.length === 1 ? 'analyte' : 'analytes'}
                      </span>
                    </div>
                    
                  </div>

                  {analytes.length > 1 && (
                    <fieldset className="flex flex-wrap items-center gap-2">
                      <legend className="sr-only">
                        Analytes sharing criteria in Table {idx + 1}
                      </legend>
                      {analytes.map((analyte) => {
                        const isChecked = group.analytes.includes(analyte);
                        const isOnlyAnalyteHere = isChecked && !canSplitOut;
                        return (
                          <label
                            key={`${group.id}-${analyte}`}
                            title={
                              isOnlyAnalyteHere
                                ? 'Keep at least 1 analyte in this table'
                                : isChecked
                                  ? `Uncheck to split ${analyte} into a separate table`
                                  : `Move ${analyte} into Table ${idx + 1}`
                            }
                            className={`inline-flex items-center gap-2 min-h-11 sm:min-h-9 px-3 py-1.5 rounded-lg border text-xs font-mono transition-colors select-none ${
                              isChecked
                                ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                                : 'bg-white text-slate-800 border-slate-400 hover:bg-slate-100'
                            } ${isOnlyAnalyteHere ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isOnlyAnalyteHere}
                              aria-label={`Include ${analyte} in QC Criteria Table ${idx + 1}`}
                              onChange={() => {
                                if (isChecked) {
                                  if (canSplitOut) onSplitAnalyte(analyte);
                                } else {
                                  onAssignAnalyte(analyte, group.id);
                                }
                              }}
                              className="w-4 h-4 accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                            />
                            <span>{analyte}</span>
                          </label>
                        );
                      })}
                    </fieldset>
                  )}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                  <RecoveryBandEditor
                    title="CCV Recovery (%)"
                    description="Continuing Calibration Verification limits"
                    bands={group.criteria.ccv.bands}
                    unitLabel={unitLabel}
                    onChange={(nextBands) =>
                      onUpdateGroupCriteria(group.id, {
                        ...group.criteria,
                        ccv: { bands: nextBands },
                      })
                    }
                  />
                  <RecoveryBandEditor
                    title="Matrix Spike Recovery (%)"
                    description="Spiked matrix recovery tolerance"
                    bands={group.criteria.spike.bands}
                    unitLabel={unitLabel}
                    onChange={(nextBands) =>
                      onUpdateGroupCriteria(group.id, {
                        ...group.criteria,
                        spike: { bands: nextBands },
                      })
                    }
                  />
                  <DuplicateBandEditor
                    bands={group.criteria.duplicate.bands}
                    unitLabel={unitLabel}
                    onChange={(nextBands) =>
                      onUpdateGroupCriteria(group.id, {
                        ...group.criteria,
                        duplicate: { bands: nextBands },
                      })
                    }
                  />
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <div
        ref={validationBoxRef}
        tabIndex={-1}
        role={submitAttempted && validationIssues.length > 0 ? 'alert' : 'status'}
        aria-live="polite"
        className={`rounded-xl border p-4 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
          validationIssues.length === 0
            ? 'bg-emerald-50 border-emerald-700 text-emerald-800'
            : submitAttempted
              ? 'bg-red-50 border-red-700 text-red-700'
              : 'bg-amber-50 border-amber-700 text-amber-800'
        }`}
      >
        {validationIssues.length === 0 ? (
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              QC criteria structure validated ({analytes.length}{' '}
              {analytes.length === 1 ? 'analyte' : 'analytes'} across {groups.length}{' '}
              {groups.length === 1 ? 'table' : 'tables'}).
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              {submitAttempted ? (
                <WarningCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <WarningTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {validationIssues.length}{' '}
                {validationIssues.length === 1 ? 'item requires' : 'items require'} attention before
                saving profile:
              </span>
            </div>
            <ul className="list-disc pl-5 space-y-1">
              {validationIssues.slice(0, 6).map((issue, idx) => (
                <li key={`${issue.scope}-${idx}`}>{issue.message}</li>
              ))}
              {validationIssues.length > 6 && (
                <li className="font-medium">
                  And {validationIssues.length - 6} more validation{' '}
                  {validationIssues.length - 6 === 1 ? 'issue' : 'issues'}.
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      {submitError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-700 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          <WarningCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 rounded-lg border border-slate-500 bg-white hover:bg-slate-50 text-slate-900 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Setup
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleSaveClick}
          className="inline-flex items-center justify-center gap-2 min-h-11 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          {isSubmitting ? 'Saving QC Profile...' : 'Save QC Profile'}
        </button>
      </div>
    </div>
  );
}
