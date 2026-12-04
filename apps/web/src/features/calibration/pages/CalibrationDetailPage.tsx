import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { WarningTriangle, CheckCircle, Download, ArrowLeft, Filter } from 'iconoir-react';
import type { CalibrationBatchResponse } from '@/lib/api';
import { PREVIEW_QC_PROFILES } from '../../qc/previewQcProfiles';
import AnalyteQcBanner from '../components/AnalyteQcBanner';
import CalibrationCurveSection, { type StandardItem } from '../components/CalibrationCurveSection';
import SampleEvaluationTable from '../components/SampleEvaluationTable';

const PREVIEW_STANDARDS: Record<string, StandardItem[]> = {
  Al: [
    { standardName: 'Blank', nominalConc: 0, signal: 5 },
    { standardName: 'Std 10', nominalConc: 10, signal: 25 },
    { standardName: 'Std 50', nominalConc: 50, signal: 105 },
    { standardName: 'Std 100', nominalConc: 100, signal: 205 },
    { standardName: 'Std 300', nominalConc: 300, signal: 605 },
    { standardName: 'Std 500', nominalConc: 500, signal: 1005 },
  ],
  Pb: [
    { standardName: 'Blank', nominalConc: 0, signal: 100 },
    { standardName: 'Std 10', nominalConc: 10, signal: 200 },
    { standardName: 'Std 50', nominalConc: 50, signal: 600 },
    { standardName: 'Std 100', nominalConc: 100, signal: 1100 },
    { standardName: 'Std 300', nominalConc: 300, signal: 3100 },
    { standardName: 'Std 500', nominalConc: 500, signal: 5100 },
  ],
};

const PREVIEW_BATCH: CalibrationBatchResponse = {
  id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
  title: 'ICP-MS Heavy Metals Analysis: White Rice',
  instrument: 'ICP-MS',
  inputMode: 'raw_signal',
  units: {
    solutionConcUnit: 'ppb',
    solidResultUnit: 'mg/kg',
    weightUnit: 'g',
    volumeUnit: 'mL',
    signalUnit: 'cps',
  },
  qcProfileRef: {
    id: PREVIEW_QC_PROFILES[0]!.id,
    version: PREVIEW_QC_PROFILES[0]!.version,
  },
  qcProfileSnapshot: PREVIEW_QC_PROFILES[0]!,
  qcStatus: 'INVALID_QC',
  qcViolations: [
    {
      rule: 'CCV_RECOVERY',
      analyte: 'Al',
      sampleId: 'CCV1',
      expected: '90.0% - 110.0%',
      actual: '120.0%',
      message: 'CCV recovery exceeds SOP tolerance limit.',
      profileVersion: 1,
      appliedCriteria: { testValue: 100, bandMaxConc: null, min: 90, max: 110 },
    },
    {
      rule: 'SPIKE_RECOVERY',
      analyte: 'Al',
      sampleId: 'SP1',
      expected: '60.0% - 115.0%',
      actual: '140.0%',
      message: 'Matrix spike recovery exceeds SOP tolerance limit.',
      profileVersion: 1,
      appliedCriteria: { testValue: 10, bandMaxConc: null, min: 60, max: 115 },
    },
    {
      rule: 'DUPLICATE_RPD',
      analyte: 'Al',
      sampleId: 'D1',
      expected: '≤ 25.0%',
      actual: '80.0%',
      message: 'Duplicate RPD exceeds SOP tolerance limit.',
      profileVersion: 1,
      appliedCriteria: { testValue: 7.5, bandMaxConc: null, min: null, max: 25 },
    },
  ],
  analytesSummary: {
    Al: {
      slope: 2.0,
      intercept: 5.0,
      r: 1.0,
      rSquared: 1.0,
      syx: 0.0,
      lodInstrument: 0.0,
      loqInstrument: 0.0,
    },
    Pb: {
      slope: 10.0,
      intercept: 100.0,
      r: 1.0,
      rSquared: 1.0,
      syx: 0.0,
      lodInstrument: 0.0,
      loqInstrument: 0.0,
    },
  },
  evaluatedSamples: [
    {
      id: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f01',
      sampleId: 'MB',
      labSampleId: null,
      sampleType: 'blank_method',
      parentSampleId: null,
      weight: null,
      volume: null,
      df: null,
      analytes: {
        Al: {
          cRaw: 0.5,
          cNet: 0.0,
          concSolid: null,
          detectionZone: 'NOT_DETECTED',
          reportedValue: 'ND',
          lodMethod: null,
          loqMethod: null,
        },
        Pb: {
          cRaw: 2.0,
          cNet: 0.0,
          concSolid: null,
          detectionZone: 'NOT_DETECTED',
          reportedValue: 'ND',
          lodMethod: null,
          loqMethod: null,
        },
      },
    },
    {
      id: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f02',
      sampleId: 'S1',
      labSampleId: '291843',
      sampleType: 'sample',
      parentSampleId: null,
      weight: 0.2014,
      volume: 50,
      df: 1,
      analytes: {
        Al: {
          cRaw: 11.0,
          cNet: 10.5,
          concSolid: 2.60675,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '2.607 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
        },
        Pb: {
          cRaw: 12.0,
          cNet: 10.0,
          concSolid: 2.48262,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '2.483 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
        },
      },
    },
    {
      id: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f03',
      sampleId: 'S2',
      labSampleId: '291844',
      sampleType: 'sample',
      parentSampleId: null,
      weight: 0.2005,
      volume: 50,
      df: 1,
      analytes: {
        Al: {
          cRaw: 3.0,
          cNet: 2.5,
          concSolid: 0.62344,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '0.623 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
        },
        Pb: {
          cRaw: 1.0,
          cNet: -1.0,
          concSolid: null,
          detectionZone: 'NOT_DETECTED',
          reportedValue: 'ND',
          lodMethod: 0.0,
          loqMethod: 0.0,
        },
      },
    },
    {
      id: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f04',
      sampleId: 'CCV1',
      labSampleId: null,
      sampleType: 'ccv',
      parentSampleId: null,
      weight: null,
      volume: null,
      df: null,
      analytes: {
        Al: {
          cRaw: 120.0,
          cNet: 119.5,
          concSolid: null,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '120.000 ppb',
          lodMethod: null,
          loqMethod: null,
          ccvRecovery: 120.0,
        },
        Pb: {
          cRaw: 50.0,
          cNet: 48.0,
          concSolid: null,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '50.000 ppb',
          lodMethod: null,
          loqMethod: null,
          ccvRecovery: 100.0,
        },
      },
    },
    {
      id: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f05',
      sampleId: 'SP1',
      labSampleId: null,
      sampleType: 'spike',
      parentSampleId: 'S1',
      weight: 0.2,
      volume: 50,
      df: 1,
      analytes: {
        Al: {
          cRaw: 25.0,
          cNet: 24.5,
          concSolid: 6.125,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '6.125 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
          spikeRecovery: 140.0,
        },
        Pb: {
          cRaw: 17.0,
          cNet: 15.0,
          concSolid: 3.75,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '3.750 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
          spikeRecovery: 100.0,
        },
      },
    },
    {
      id: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f06',
      sampleId: 'D1',
      labSampleId: null,
      sampleType: 'duplicate',
      parentSampleId: 'S1',
      weight: 0.201,
      volume: 50,
      df: 1,
      analytes: {
        Al: {
          cRaw: 5.0,
          cNet: 4.5,
          concSolid: 1.1194,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '1.119 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
          rpd: 80.0,
        },
        Pb: {
          cRaw: 12.1,
          cNet: 10.1,
          concSolid: 2.51244,
          detectionZone: 'VALID_QUANTIFICATION',
          reportedValue: '2.512 mg/kg',
          lodMethod: 0.0,
          loqMethod: 0.0,
          rpd: 1.0,
        },
      },
    },
  ],
  createdAt: '2026-11-11T13:45:00.000Z',
  updatedAt: '2026-11-11T13:45:00.000Z',
};

export default function CalibrationDetailPage() {
  const batch = PREVIEW_BATCH;
  const analyteSymbols = Object.keys(batch.analytesSummary);
  const [selectedAnalyte, setSelectedAnalyte] = useState<string>(analyteSymbols[0] ?? '');
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  const metrics = batch.analytesSummary[selectedAnalyte];

  const handleDownload = (sampleRowId: string, sampleId: string) => {
    // Planned endpoint: GET /api/v1/calibrations/{id}/samples/{sampleRowId}/export
    setDownloadToast(
      `Preview export ${sampleId}.xlsx (sampleRowId: ${sampleRowId.slice(0, 8)}…) with native Excel formulas.`,
    );
    setTimeout(() => setDownloadToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <NavLink
            to="/calibrations"
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 transition-colors mb-1 font-mono rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Batch List
          </NavLink>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{batch.title}</h1>
            {batch.qcStatus === 'PASSED' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                PASSED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-300">
                <WarningTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                INVALID_QC (OOS DETECTED)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 mt-1 font-mono">
            Instrument: <strong>{batch.instrument}</strong> &bull; SOP:{' '}
            <strong>
              {batch.qcProfileSnapshot.name} Rev.{batch.qcProfileRef.version}
            </strong>{' '}
            &bull; Run Date: {new Date(batch.createdAt).toLocaleDateString('en-GB')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <NavLink
            to="/calibrations/new"
            className="inline-flex items-center min-h-10 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            + New Batch
          </NavLink>
        </div>
      </div>

      {downloadToast && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-lg bg-slate-900 text-white text-xs flex items-center justify-between shadow-lg"
        >
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="font-mono">{downloadToast}</span>
          </div>
          <span className="text-[10px] font-mono text-slate-300">ADR-0008 Export</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <Filter className="w-4 h-4 text-slate-600" aria-hidden="true" />
          <span className="font-medium text-slate-700">Filter View by Analyte:</span>
        </div>

        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 p-0.5 bg-slate-50 font-mono text-xs">
          {analyteSymbols.map((symbol) => (
            <button
              key={symbol}
              type="button"
              aria-pressed={selectedAnalyte === symbol}
              onClick={() => setSelectedAnalyte(symbol)}
              className={`px-4 py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                selectedAnalyte === symbol
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {symbol}
            </button>
          ))}
        </div>
      </div>

      <AnalyteQcBanner
        analyteSymbol={selectedAnalyte}
        violations={batch.qcViolations}
        minR={batch.qcProfileSnapshot.linearity.minR}
        actualR={metrics?.r}
      />

      {metrics && (
        <CalibrationCurveSection
          analyteSymbol={selectedAnalyte}
          metrics={metrics}
          units={batch.units}
          standards={PREVIEW_STANDARDS[selectedAnalyte]}
          minR={batch.qcProfileSnapshot.linearity.minR}
        />
      )}

      <SampleEvaluationTable
        analyteSymbol={selectedAnalyte}
        units={batch.units}
        rows={batch.evaluatedSamples}
        qcViolations={batch.qcViolations}
        onDownload={handleDownload}
      />
    </div>
  );
}
