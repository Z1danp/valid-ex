import { ArrowRight, EditPencil, Plus, Refresh, WarningCircle, WarningTriangle, Xmark } from 'iconoir-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import type {
  CalibrationBatchRequest,
  InputMode,
  InstrumentType,
  MetrologyUnits,
  QCCriteriaProfile,
} from '@/lib/api';

type SolutionConcUnit = MetrologyUnits['solutionConcUnit'];
type SolidResultUnit = MetrologyUnits['solidResultUnit'];
type WeightUnit = MetrologyUnits['weightUnit'];
type VolumeUnit = MetrologyUnits['volumeUnit'];
type SignalUnit = MetrologyUnits['signalUnit'];

interface MetadataWizardProps {
  editingAnalyte: string | null;
  setEditingAnalyte: (val: string | null) => void;
  analyteError?: string | null;
  setStep: (step: 1 | 2 | 3) => void;
  canProceedToStep2: boolean;
  title: CalibrationBatchRequest['title'];
  setTitle: (title: CalibrationBatchRequest['title']) => void;
  instrument: InstrumentType;
  setInstrument: (instrument: InstrumentType) => void;
  inputMode: InputMode;
  setInputMode: (inputMode: InputMode) => void;
  unit: SolutionConcUnit;
  setUnit: (unit: SolutionConcUnit) => void;
  solidResultUnit: SolidResultUnit;
  setSolidResultUnit: (unit: SolidResultUnit) => void;
  weightUnit: WeightUnit;
  setWeightUnit: (unit: WeightUnit) => void;
  volumeUnit: VolumeUnit;
  setVolumeUnit: (unit: VolumeUnit) => void;
  signalUnit: SignalUnit;
  setSignalUnit: (signalUnit: SignalUnit) => void;
  qcProfileId: CalibrationBatchRequest['qcProfileId'];
  setQcProfileId: (id: CalibrationBatchRequest['qcProfileId']) => void;
  qcProfiles: QCCriteriaProfile[];
  qcProfilesLoading?: boolean;
  qcProfilesError?: string | null;
  onRetryQcProfiles?: () => void;
  analytes: CalibrationBatchRequest['analytes'];
  onAddAnalyte: (rawSymbol: string) => void;
  handleRenameAnalyte: (oldSymbol: string, newSymbolRaw: string) => void;
  handleRemoveAnalyte: (symbol: string) => void;
}

export default function MetadataWizard({
  editingAnalyte,
  setEditingAnalyte,
  analyteError,
  setStep,
  canProceedToStep2,
  title,
  setTitle,
  instrument,
  setInstrument,
  inputMode,
  setInputMode,
  unit,
  setUnit,
  solidResultUnit,
  setSolidResultUnit,
  weightUnit,
  setWeightUnit,
  volumeUnit,
  setVolumeUnit,
  signalUnit,
  setSignalUnit,
  qcProfileId,
  setQcProfileId,
  qcProfiles,
  qcProfilesLoading = false,
  qcProfilesError = null,
  onRetryQcProfiles,
  analytes,
  onAddAnalyte,
  handleRenameAnalyte,
  handleRemoveAnalyte,
}: MetadataWizardProps) {
  const [newAnalyteInput, setNewAnalyteInput] = useState('');

  const handleAddAnalyte = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onAddAnalyte(newAnalyteInput);
    setNewAnalyteInput('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
            BATCH INFORMATION
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="batch-title" className="block text-xs font-medium text-slate-700">
              Batch Title
            </label>
            <input
              id="batch-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-9 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 font-sans"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="batch-instrument"
                className="block text-xs font-medium text-slate-700"
              >
                Instrument
              </label>
              <select
                id="batch-instrument"
                value={instrument}
                onChange={(e) => setInstrument(e.target.value as InstrumentType)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="ICP-MS">ICP-MS</option>
                <option value="ICP-OES">ICP-OES</option>
                <option value="AAS">AAS</option>
                <option value="HPLC">HPLC</option>
                <option value="GC-MS">GC-MS</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="batch-input-mode"
                className="block text-xs font-medium text-slate-700"
              >
                Input Mode
              </label>
              <select
                id="batch-input-mode"
                value={inputMode}
                onChange={(e) => setInputMode(e.target.value as InputMode)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="raw_signal">Raw Signal</option>
                <option value="in_vial_concentration">In-Vial Concentration</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="batch-signal-unit"
                className="block text-xs font-medium text-slate-700"
              >
                Raw Signal Unit
              </label>
              <select
                id="batch-signal-unit"
                value={signalUnit}
                onChange={(e) => setSignalUnit(e.target.value as SignalUnit)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="cps">cps</option>
                <option value="abs">absorbance</option>
                <option value="intensity">intensity</option>
                <option value="peak_area">peak area</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="batch-conc-unit"
                className="block text-xs font-medium text-slate-700"
              >
                Solution Conc. Unit
              </label>
              <select
                id="batch-conc-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as SolutionConcUnit)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="ppm">ppm</option>
                <option value="ppb">ppb</option>
                <option value="ppt">ppt</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="batch-solid-unit"
                className="block text-xs font-medium text-slate-700"
              >
                Solid Result Unit
              </label>
              <select
                id="batch-solid-unit"
                value={solidResultUnit}
                onChange={(e) => setSolidResultUnit(e.target.value as SolidResultUnit)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="mg/kg">mg/kg</option>
                <option value="ug/kg">ug/kg</option>
                <option value="percent">percent</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="batch-weight-unit"
                className="block text-xs font-medium text-slate-700"
              >
                Weight Unit
              </label>
              <select
                id="batch-weight-unit"
                value={weightUnit}
                onChange={(e) => setWeightUnit(e.target.value as WeightUnit)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="g">g</option>
                <option value="mg">mg</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="batch-volume-unit"
                className="block text-xs font-medium text-slate-700"
              >
                Volume Unit
              </label>
              <select
                id="batch-volume-unit"
                value={volumeUnit}
                onChange={(e) => setVolumeUnit(e.target.value as VolumeUnit)}
                className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <option value="mL">mL</option>
                <option value="L">L</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="batch-qc-profile"
              className="block text-xs font-medium text-slate-700"
            >
              QC Criteria Profile
            </label>
            <select
              id="batch-qc-profile"
              value={qcProfileId}
              disabled={qcProfilesLoading || qcProfiles.length === 0}
              onChange={(e) => setQcProfileId(e.target.value)}
              className="w-full min-h-9 px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white disabled:bg-slate-50 disabled:text-slate-500 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {qcProfilesLoading ? (
                <option value="">Loading QC profiles...</option>
              ) : qcProfiles.length === 0 ? (
                <option value="">No QC profiles available</option>
              ) : (
                qcProfiles.map((profile) => (
                  <option key={`${profile.id}-${profile.version}`} value={profile.id}>
                    {profile.name} Rev.{profile.version} (r &ge; {profile.linearity.minR},{' '}
                    {profile.methodRef})
                  </option>
                ))
              )}
            </select>
            {qcProfilesError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 text-xs text-red-700 pt-0.5"
              >
                <span className="flex items-center gap-1.5">
                  <WarningCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Failed to load QC profiles: {qcProfilesError}</span>
                </span>
                {onRetryQcProfiles && (
                  <button
                    type="button"
                    onClick={onRetryQcProfiles}
                    className="inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:text-red-900 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <Refresh className="w-3 h-3" aria-hidden="true" />
                    Retry
                  </button>
                )}
              </div>
            ) : !qcProfilesLoading && qcProfiles.length === 0 ? (
              <p className="text-xs text-amber-800 pt-0.5">
                No QC profile found.{' '}
                <NavLink
                  to="/qc-profiles/new"
                  className="font-semibold underline underline-offset-2 hover:text-amber-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  Create a QC profile
                </NavLink>{' '}
                before saving this batch.
              </p>
            ) : null}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 font-mono">
              TARGET ANALYTES (MULTI-ANALYTE)
            </h2>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded ${analytes.length > 0 ? 'bg-slate-100 text-slate-700 font-medium' : 'bg-amber-50 text-amber-800 font-semibold'}`}
            >
              {analytes.length} {analytes.length === 1 ? 'analyte' : 'analytes'} selected
            </span>
          </div>

          <div className="space-y-3">
            <form onSubmit={handleAddAnalyte} className="flex gap-2">
              <input
                type="text"
                aria-label="Add analyte symbol"
                value={newAnalyteInput}
                onChange={(e) => setNewAnalyteInput(e.target.value)}
                placeholder="Enter analyte symbol (e.g., As, Ag, Cd)"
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
                  No analytes added yet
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
                          onBlur={(e) => handleRenameAnalyte(symbol, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter')
                              handleRenameAnalyte(symbol, (e.target as HTMLInputElement).value);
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
                            onClick={() => handleRemoveAnalyte(symbol)}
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
            Add at least 1 analyte before proceeding to Step 2
          </span>
        )}
        <button
          type="button"
          onClick={() => canProceedToStep2 && setStep(2)}
          disabled={!canProceedToStep2}
          className="inline-flex items-center gap-2 min-h-10 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-slate-900 text-white text-xs font-medium transition-colors shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Standards &amp; Curves
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
