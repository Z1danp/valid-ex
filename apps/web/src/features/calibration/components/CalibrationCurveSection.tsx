import { useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Scatter,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { CheckCircle, WarningTriangle } from 'iconoir-react';
import type {
  AnalyteCurveMetrics,
  MetrologyUnits,
  QCCriteriaProfile,
  StandardPointReading,
  StandardRowInput,
} from '@/lib/api';

export type StandardItem = Pick<StandardRowInput, 'standardName'> & StandardPointReading;

interface ChartPoint {
  nominalConc: number;
  actualSignal?: number;
  fittedSignal: number;
  standardName: string;
}

export interface CalibrationCurveSectionProps {
  analyteSymbol: string;
  metrics: AnalyteCurveMetrics;
  units: MetrologyUnits;
  standards?: StandardItem[];
  minR?: QCCriteriaProfile['linearity']['minR'];
}

export default function CalibrationCurveSection({
  analyteSymbol,
  metrics,
  units,
  standards = [],
  minR,
}: CalibrationCurveSectionProps) {
  const hasStandards = standards.length > 0;
  const rPasses = minR === undefined || metrics.r >= minR;

  const chartData = useMemo<ChartPoint[]>(() => {
    if (standards.length > 0) {
      return standards.map((s) => ({
        nominalConc: s.nominalConc,
        actualSignal: s.signal,
        fittedSignal: Number((metrics.slope * s.nominalConc + metrics.intercept).toFixed(4)),
        standardName: s.standardName,
      }));
    }

    const maxConc = metrics.loqInstrument > 0 ? metrics.loqInstrument * 20 : 100;
    return [
      {
        nominalConc: 0,
        fittedSignal: Number(metrics.intercept.toFixed(4)),
        standardName: 'Origin (0)',
      },
      {
        nominalConc: Number(maxConc.toFixed(4)),
        fittedSignal: Number((metrics.slope * maxConc + metrics.intercept).toFixed(4)),
        standardName: 'Range Top',
      },
    ];
  }, [metrics, standards]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold uppercase">
              Calibration Curve: {analyteSymbol}
            </span>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900 font-mono mt-1">
              OLS Regression: y = {metrics.slope.toFixed(4)}x + {metrics.intercept.toFixed(4)}
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1 text-[11px] font-mono font-medium px-2 py-0.5 rounded border ${
              rPasses
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            {rPasses ? (
              <CheckCircle className="w-3 h-3" aria-hidden="true" />
            ) : (
              <WarningTriangle className="w-3 h-3" aria-hidden="true" />
            )}
            r = {metrics.r.toFixed(6)}
          </span>
        </div>

        <div className="h-60 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="nominalConc"
                type="number"
                unit={` ${units.solutionConcUnit}`}
                tick={{ fontSize: 10, fill: '#475569' }}
              />
              <YAxis
                dataKey={hasStandards ? 'actualSignal' : 'fittedSignal'}
                type="number"
                unit={` ${units.signalUnit}`}
                tick={{ fontSize: 10, fill: '#475569' }}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0]?.payload as ChartPoint | undefined;
                  if (!point) return null;

                  return (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] shadow-sm space-y-1">
                      <div className="font-semibold text-slate-900">
                        {point.standardName} ({point.nominalConc} {units.solutionConcUnit})
                      </div>
                      {point.actualSignal !== undefined && (
                        <div className="text-slate-700 font-mono">
                          Actual Signal: {point.actualSignal.toFixed(2)} {units.signalUnit}
                        </div>
                      )}
                      <div className="text-sky-700 font-mono">
                        Regression Line: {point.fittedSignal.toFixed(2)} {units.signalUnit}
                      </div>
                    </div>
                  );
                }}
              />
              {hasStandards && (
                <Scatter name="actualSignal" dataKey="actualSignal" fill="#0f172a" shape="circle" />
              )}
              <Line
                name="fittedSignal"
                type="linear"
                dataKey="fittedSignal"
                stroke="#0284c7"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs font-mono">
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
            <div className="text-[10px] text-slate-600 uppercase font-sans">Slope (m)</div>
            <div className="text-xs font-bold text-slate-900 mt-0.5">{metrics.slope.toFixed(4)}</div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
            <div className="text-[10px] text-slate-600 uppercase font-sans">Intercept (c)</div>
            <div className="text-xs font-bold text-slate-900 mt-0.5">
              {metrics.intercept.toFixed(4)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
            <div className="text-[10px] text-slate-600 uppercase font-sans">Det. Coeff. (R&sup2;)</div>
            <div className="text-xs font-bold text-slate-900 mt-0.5">
              {metrics.rSquared.toFixed(6)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
            <div className="text-[10px] text-slate-600 uppercase font-sans">Residual SD (s_y/x)</div>
            <div className="text-xs font-bold text-slate-900 mt-0.5">{metrics.syx.toFixed(4)}</div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
            <div className="text-[10px] text-slate-600 uppercase font-sans">
              LOD ({units.solutionConcUnit})
            </div>
            <div className="text-xs font-bold text-slate-900 mt-0.5">
              {metrics.lodInstrument.toFixed(4)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
            <div className="text-[10px] text-slate-600 uppercase font-sans">
              LOQ ({units.solutionConcUnit})
            </div>
            <div className="text-xs font-bold text-slate-900 mt-0.5">
              {metrics.loqInstrument.toFixed(4)}
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 font-mono">
            Calibration Standards: {analyteSymbol}
          </h2>
          <span className="text-[11px] font-mono text-slate-600">
            {hasStandards ? `${standards.length} standard points` : 'Summary from API'}
          </span>
        </div>

        {hasStandards ? (
          <>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-mono">
                  <tr>
                    <th scope="col" className="p-2">Label</th>
                    <th scope="col" className="p-2 text-right">
                      Nominal ({units.solutionConcUnit})
                    </th>
                    <th scope="col" className="p-2 text-right">Signal ({units.signalUnit})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {standards.map((s) => (
                    <tr key={s.standardName} className="hover:bg-slate-50/80">
                      <td className="p-2 font-medium text-slate-700">{s.standardName}</td>
                      <td className="p-2 text-right">{s.nominalConc}</td>
                      <td className="p-2 text-right text-slate-900 font-semibold">{s.signal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700 font-mono">
              Standard Blank ({analyteSymbol}): {standards[0]?.signal ?? '—'} {units.signalUnit}
            </div>
          </>
        ) : (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
            <p className="font-medium text-slate-900">Regression summary loaded</p>
            <p className="leading-relaxed">
              The batch response (`CalibrationBatchResponse`) stores the evaluated OLS regression
              metrics (`analytesSummary`). Individual calibration standard points are included in the
              exported Excel audit worksheet.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
