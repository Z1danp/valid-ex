import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle,
  Download,
  Filter,
  Refresh,
  WarningCircle,
  WarningTriangle,
} from 'iconoir-react';
import { ApiError, calibrationsApi } from '@/lib/api';
import { getAuthErrorMessage, useAuth } from '@/features/auth/hooks/useAuth';
import AnalyteQcBanner from '../components/AnalyteQcBanner';
import CalibrationCurveSection, { type StandardItem } from '../components/CalibrationCurveSection';
import SampleEvaluationTable from '../components/SampleEvaluationTable';
import { useCalibrationDetail } from '../hooks/useCalibrationDetail';

export default function CalibrationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { clearSession } = useAuth();
  const { detailBatch: batch, error, isLoading, refresh } = useCalibrationDetail(id);

  const analyteSymbols = useMemo(
    () => (batch ? Object.keys(batch.analytesSummary) : []),
    [batch],
  );
  const [selectedAnalyte, setSelectedAnalyte] = useState<string>('');
  const [downloadNotice, setDownloadNotice] = useState<{
    message: string;
    tone: 'info' | 'error';
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (analyteSymbols.length === 0) {
      setSelectedAnalyte('');
      return;
    }
    setSelectedAnalyte((prev) =>
      prev && analyteSymbols.includes(prev) ? prev : analyteSymbols[0]!,
    );
  }, [analyteSymbols]);

  const activeAnalyte =
    selectedAnalyte && analyteSymbols.includes(selectedAnalyte)
      ? selectedAnalyte
      : (analyteSymbols[0] ?? '');

  const metrics = batch && activeAnalyte ? batch.analytesSummary[activeAnalyte] : undefined;

  const selectedStandards = useMemo<StandardItem[]>(() => {
    if (!batch || !activeAnalyte) return [];
    return batch.standards.flatMap((row) => {
      const reading = row.readings[activeAnalyte];
      if (!reading) return [];
      return [
        {
          standardName: row.standardName,
          nominalConc: reading.nominalConc,
          signal: reading.signal,
        },
      ];
    });
  }, [batch, activeAnalyte]);

  const showNotice = (message: string, tone: 'info' | 'error') => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setDownloadNotice({ message, tone });
    noticeTimerRef.current = window.setTimeout(() => {
      setDownloadNotice(null);
      noticeTimerRef.current = null;
    }, 4000);
  };

  const handleDownload = async (sampleRowId: string, sampleId: string) => {
    if (!batch) return;

    try {
      const blob = await calibrationsApi.exportSampleExcel(batch.id, sampleRowId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${sampleId}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showNotice(`Downloaded ${sampleId}.xlsx with native Excel formulas.`, 'info');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        return;
      }
      showNotice(`Export failed for ${sampleId}: ${getAuthErrorMessage(err)}`, 'error');
    }
  };

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs font-mono text-slate-600"
      >
        Loading calibration batch...
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="space-y-4">
        <NavLink
          to="/calibrations"
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 transition-colors font-mono rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Batch List
        </NavLink>

        <div
          role="alert"
          className="bg-white rounded-xl border border-red-300 p-6 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-red-700">
            <WarningCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error ?? 'Calibration batch not found.'}</span>
          </div>
          {id && (
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Refresh className="w-3.5 h-3.5" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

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

      {downloadNotice && (
        <div
          role={downloadNotice.tone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`p-3.5 rounded-lg text-xs flex items-center justify-between shadow-lg ${
            downloadNotice.tone === 'error'
              ? 'bg-red-50 border border-red-300 text-red-800'
              : 'bg-slate-900 text-white'
          }`}
        >
          <div className="flex items-center gap-2">
            {downloadNotice.tone === 'error' ? (
              <WarningCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            )}
            <span className="font-mono">{downloadNotice.message}</span>
          </div>
          <span
            className={`text-[10px] font-mono ${
              downloadNotice.tone === 'error' ? 'text-red-700' : 'text-slate-300'
            }`}
          >
            ADR-0008 Export
          </span>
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
              aria-pressed={activeAnalyte === symbol}
              onClick={() => setSelectedAnalyte(symbol)}
              className={`px-4 py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                activeAnalyte === symbol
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
        analyteSymbol={activeAnalyte}
        violations={batch.qcViolations}
        minR={batch.qcProfileSnapshot.linearity.minR}
        actualR={metrics?.r}
      />

      {metrics && (
        <CalibrationCurveSection
          analyteSymbol={activeAnalyte}
          metrics={metrics}
          units={batch.units}
          standards={selectedStandards}
          minR={batch.qcProfileSnapshot.linearity.minR}
        />
      )}

      <SampleEvaluationTable
        analyteSymbol={activeAnalyte}
        units={batch.units}
        rows={batch.evaluatedSamples}
        qcViolations={batch.qcViolations}
        onDownload={(sampleRowId, sampleId) => {
          void handleDownload(sampleRowId, sampleId);
        }}
      />
    </div>
  );
}
