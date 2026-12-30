import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  CheckCircle,
  Plus,
  Refresh,
  Search,
  Trash,
  WarningCircle,
  WarningTriangle,
} from 'iconoir-react';
import { ApiError, calibrationsApi } from '@/lib/api';
import { getAuthErrorMessage, useAuth } from '@/features/auth/hooks/useAuth';
import { useCalibrationList } from '../hooks/useCalibrationList';

function formatBatchDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function CalibrationListPage() {
  const { clearSession } = useAuth();
  const { batches, setBatches, error, isLoading, refresh } = useCalibrationList();
  const [searchTerm, setSearchTerm] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const batchItems = batches?.data ?? [];

  const filteredBatches = batchItems.filter(
    (b) =>
      b.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.instrument.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const handleDelete = async (id: string, title: string) => {
    if (deletingId) return;
    if (!confirm(`Delete batch "${title}" and all of its samples (CASCADE)?`)) return;

    setDeletingId(id);
    setDeleteError(null);
    try {
      await calibrationsApi.delete(id);
      setBatches((prev) =>
        prev
          ? {
              ...prev,
              data: prev.data.filter((b) => b.id !== id),
              meta: {
                ...prev.meta,
                totalItems: Math.max(0, prev.meta.totalItems - 1),
              },
            }
          : null,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        return;
      }
      setDeleteError(`Failed to delete "${title}": ${getAuthErrorMessage(err)}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Analytical Batch History
          </h1>
        </div>

        <NavLink
          to="/calibrations/new"
          className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New Batch
        </NavLink>
      </div>

      {deleteError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <WarningCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            <span>{deleteError}</span>
          </span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="text-xs font-medium text-red-800 hover:text-red-950 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs font-mono text-slate-600"
        >
          Loading analytical batches...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-white rounded-xl border border-red-300 p-6 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-red-700">
            <WarningCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Failed to load analytical batches: {error}</span>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Refresh className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/50">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-600"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search batch title or instrument"
                placeholder="Search batch title or instrument..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-h-9 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              />
            </div>
            <span className="text-xs font-mono text-slate-600">Total: {filteredBatches.length}</span>
          </div>

          {filteredBatches.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                {batchItems.length === 0
                  ? 'No analytical batches yet'
                  : `No batches match "${searchTerm}"`}
              </p>
              <p className="text-xs text-slate-600">
                {batchItems.length === 0
                  ? 'Create a calibration batch to record standards, samples, and QC evaluations.'
                  : 'Try a different title or instrument keyword, or clear the search filter.'}
              </p>
              <div>
                {batchItems.length === 0 ? (
                  <NavLink
                    to="/calibrations/new"
                    className="inline-flex items-center gap-1.5 min-h-10 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Create New Batch
                  </NavLink>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="inline-flex items-center min-h-10 px-4 py-2 rounded-lg border border-slate-400 bg-white hover:bg-slate-50 text-slate-900 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    Clear Search
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-mono">
                  <tr>
                    <th scope="col" className="p-3 font-semibold">
                      Batch Title
                    </th>
                    <th scope="col" className="p-3 font-semibold">
                      Instrument
                    </th>
                    <th scope="col" className="p-3 font-semibold text-center">
                      QC Status
                    </th>
                    <th scope="col" className="p-3 font-semibold">
                      Run Date
                    </th>
                    <th scope="col" className="p-3 font-semibold text-center">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {filteredBatches.map((batch) => {
                    const isDeleting = deletingId === batch.id;
                    return (
                      <tr key={batch.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-medium text-slate-900">
                          <NavLink
                            to={`/calibrations/${batch.id}`}
                            className="hover:underline rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                          >
                            {batch.title}
                          </NavLink>
                        </td>
                        <td className="p-3 font-mono text-slate-700">
                          <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50">
                            {batch.instrument}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          {batch.qcStatus === 'PASSED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle className="w-3 h-3" aria-hidden="true" />
                              PASSED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-amber-50 text-amber-800 border border-amber-300">
                              <WarningTriangle className="w-3 h-3" aria-hidden="true" />
                              INVALID_QC
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-slate-600 text-[11px]">
                          {formatBatchDate(batch.createdAt)}
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              disabled={isDeleting || deletingId !== null}
                              onClick={() => {
                                void handleDelete(batch.id, batch.title);
                              }}
                              className="min-h-9 min-w-9 inline-flex items-center justify-center p-1.5 rounded hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-600 hover:text-red-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                              title={isDeleting ? 'Deleting...' : 'Delete Batch'}
                              aria-label={`Delete batch ${batch.title}`}
                            >
                              <Trash className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
