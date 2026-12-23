import { useState } from 'react';
import {
  ArrowRight,
  EditPencil,
  InfoCircle,
  Plus,
  WarningTriangle,
  Xmark,
} from 'iconoir-react';
import type { MetrologyUnits } from '@/lib/api';
import type { QcProfileMetadataInput } from '../utils/qcProfileGroups';

type SolutionConcUnit = MetrologyUnits['solutionConcUnit'];

interface QcProfileMetadataStepProps {
  meta: QcProfileMetadataInput;
  onChangeMeta: (updated: QcProfileMetadataInput) => void;
  analytes: string[];
  editingAnalyte: string | null;
  setEditingAnalyte: (val: string | null) => void;
  analyteError: string | null;
  onAddAnalyte: (rawSymbol: string) => void;
  onRenameAnalyte: (oldSymbol: string, newSymbolRaw: string) => void;
  onRemoveAnalyte: (symbol: string) => void;
  canProceedToStep2: boolean;
  onNext: () => void;
  sourceVersion?: number;
  sourceName?: string;
}

export default function QcProfileMetadataStep({
  meta,
  onChangeMeta,
  analytes,
  editingAnalyte,
  setEditingAnalyte,
  analyteError,
  onAddAnalyte,
  onRenameAnalyte,
  onRemoveAnalyte,
  canProceedToStep2,
  onNext,
  sourceVersion,
  sourceName,
}: QcProfileMetadataStepProps) {
  const [newAnalyteInput, setNewAnalyteInput] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    onAddAnalyte(newAnalyteInput);
    setNewAnalyteInput('');
  };

  const handleMinRChange = (raw: string) => {
    if (raw.trim() === '') {
      onChangeMeta({ ...meta, minR: undefined });
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onChangeMeta({ ...meta, minR: parsed });
    }
  };

  return (
    <div className="space-y-6">
      {sourceVersion !== undefined && (
        <div className="rounded-xl border border-slate-300 bg-slate-100/80 px-4 py-3 text-xs text-slate-800 flex items-start gap-2.5">
          <InfoCircle className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            {sourceVersion && sourceName && meta.name == sourceName ?( 
            <>
            Creating a new version based on <strong>{sourceName}</strong> (currently Rev.{' '}
            {sourceVersion}). Keeping the same Profile Name will automatically issue{' '}
            <strong className="font-mono">Rev. {sourceVersion + 1}</strong> without altering past
            batch snapshots.
            </>
            ): (<>New profile <strong>{meta.name}</strong> (Rev. 1) cloned from {sourceName}</>)}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
            PROFILE METADATA &amp; LINEARITY
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="qc-profile-name" className="block text-xs font-medium text-slate-700">
              Profile Name
            </label>
            <input
              id="qc-profile-name"
              type="text"
              placeholder="e.g., SOP-LAB-QC-01"
              value={meta.name}
              onChange={(e) => onChangeMeta({ ...meta, name: e.target.value })}
              className="w-full min-h-9 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 font-sans"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="qc-method-ref" className="block text-xs font-medium text-slate-700">
              Method / SOP Citation
            </label>
            <input
              id="qc-method-ref"
              type="text"
              placeholder="e.g., EPA 200.8 / SOP MET-04 Rev.3"
              value={meta.methodRef}
              onChange={(e) => onChangeMeta({ ...meta, methodRef: e.target.value })}
              className="w-full min-h-9 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 font-sans"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="qc-effective-date"
                className="block text-xs font-medium text-slate-700"
              >
                Effective Date
              </label>
              <input
                id="qc-effective-date"
                type="date"
                value={meta.effectiveDate}
                onChange={(e) => onChangeMeta({ ...meta, effectiveDate: e.target.value })}
                className="w-full min-h-9 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 font-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="qc-min-r" className="block text-xs font-medium text-slate-700">
                Minimum Linearity (r)
              </label>
              <input
                id="qc-min-r"
                type="number"
                step="0.0001"
                min="0.0001"
                max="1"
                placeholder="0.995"
                value={meta.minR ?? ''}
                onChange={(e) => handleMinRChange(e.target.value)}
                className="w-full min-h-9 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 font-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="qc-conc-unit" className="block text-xs font-medium text-slate-700">
              Band Concentration Unit
            </label>
            <select
              id="qc-conc-unit"
              value={meta.solutionConcUnit ?? ''}
              onChange={(e) =>
                onChangeMeta({
                  ...meta,
                  solutionConcUnit: e.target.value
                    ? (e.target.value as SolutionConcUnit)
                    : null,
                })
              }
              className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <option value="">None (Flat criteria / no concentration bands)</option>
              <option value="ppb">ppb (ug/L)</option>
              <option value="ppm">ppm (mg/L)</option>
              <option value="ppt">ppt (ng/L)</option>
            </select>
            <p className="text-[11px] text-slate-600">
              Required only when any analyte table defines finite concentration band thresholds.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
              PROFILE ANALYTES
            </h2>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                analytes.length > 0
                  ? 'bg-slate-100 text-slate-700 font-medium'
                  : 'bg-amber-50 text-amber-800 font-semibold'
              }`}
            >
              {analytes.length} {analytes.length === 1 ? 'analyte' : 'analytes'}
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Every analyte used in a calibration batch must be declared in the selected QC profile.
          </p>

          <div className="space-y-3">
            <form onSubmit={handleAdd} className="flex gap-2">
              <input
                type="text"
                aria-label="Add analyte symbol"
                value={newAnalyteInput}
                onChange={(e) => setNewAnalyteInput(e.target.value)}
                placeholder="Enter analyte symbol (e.g., Al, Pb, Cd)"
                className="flex-1 min-h-9 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 font-mono"
              />
              <button
                type="submit"
                disabled={!newAnalyteInput.trim()}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add
              </button>
            </form>

            {analyteError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {analyteError}
              </p>
            )}

            {analytes.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 rounded-lg border border-dashed border-slate-300 bg-slate-50/50 text-center space-y-1 min-h-20">
                <span className="text-xs font-mono font-medium text-slate-600">
                  No analytes declared yet
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50/50 min-h-20 items-center">
                {analytes.map((symbol) => {
                  const isEditing = editingAnalyte === symbol;
                  return (
                    <span
                      key={symbol}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-300 text-xs font-mono font-medium text-slate-800 shadow-2xs"
                    >
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          aria-label={`Rename analyte ${symbol}`}
                          defaultValue={symbol}
                          onBlur={(e) => onRenameAnalyte(symbol, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onRenameAnalyte(symbol, (e.target as HTMLInputElement).value);
                            }
                            if (e.key === 'Escape') setEditingAnalyte(null);
                          }}
                          className="w-16 px-1 py-0.5 border border-blue-600 rounded text-xs bg-white focus:outline-none"
                        />
                      ) : (
                        <>
                          <span>{symbol}</span>
                          <button
                            type="button"
                            onClick={() => setEditingAnalyte(symbol)}
                            className="text-slate-600 hover:text-blue-700 transition-colors rounded focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                            title={`Rename ${symbol}`}
                            aria-label={`Rename ${symbol}`}
                          >
                            <EditPencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveAnalyte(symbol)}
                            className="text-slate-600 hover:text-red-700 transition-colors rounded focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900"
                            title={`Remove ${symbol}`}
                            aria-label={`Remove ${symbol}`}
                          >
                            <Xmark className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-end sm:items-center justify-end gap-3">
        {!canProceedToStep2 && (
          <span className="text-[11px] text-amber-800 font-mono flex items-center gap-1">
            <WarningTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
            Add at least 1 analyte before configuring criteria tables
          </span>
        )}
        <button
          type="button"
          onClick={() => canProceedToStep2 && onNext()}
          disabled={!canProceedToStep2}
          className="inline-flex items-center gap-2 min-h-10 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-slate-900 text-white text-xs font-medium transition-colors shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Acceptance Criteria Tables
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
