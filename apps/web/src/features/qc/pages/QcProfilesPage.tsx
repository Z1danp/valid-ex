import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  CheckCircle,
  MultiplePages,
  OpenBook,
  Plus,
  Refresh,
  ShieldCheck,
  WarningCircle,
} from 'iconoir-react';
import type { QCCriteriaProfile } from '@/lib/api';
import { useQcProfiles } from '../hooks/useQcProfiles';
import {
  fromQcProfileToGroups,
  type DraftRecoveryBand,
  type DraftRpdBand,
} from '../utils/qcProfileGroups';

function formatRecoverySummary(bands: readonly DraftRecoveryBand[]): string {
  const catchAll = bands.at(-1);
  if (!catchAll || catchAll.minRecovery === undefined || catchAll.maxRecovery === undefined) {
    return '—';
  }
  const base = `${catchAll.minRecovery.toFixed(1)}% – ${catchAll.maxRecovery.toFixed(1)}%`;
  return bands.length > 1 ? `${base} (${bands.length} bands)` : base;
}

function formatRpdSummary(bands: readonly DraftRpdBand[]): string {
  const catchAll = bands.at(-1);
  if (!catchAll || catchAll.maxRpd === undefined) {
    return '—';
  }
  const base = `≤ ${catchAll.maxRpd.toFixed(1)}%`;
  return bands.length > 1 ? `${base} (${bands.length} bands)` : base;
}

function getCreatedProfileFromState(state: unknown): QCCriteriaProfile | null {
  if (state && typeof state === 'object' && 'createdProfile' in state) {
    return (state as { createdProfile?: QCCriteriaProfile }).createdProfile ?? null;
  }
  return null;
}

export default function QcProfilesPage() {
  const location = useLocation();
  const { profiles, isLoading, error, refresh } = useQcProfiles();
  const [dismissedCreatedNotice, setDismissedCreatedNotice] = useState(false);

  const createdProfile = !dismissedCreatedNotice
    ? getCreatedProfileFromState(location.state)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Quality Control (QC) Criteria Profiles
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Versioned, governed ISO/IEC 17025 acceptance criteria profiles with SOP citations
          </p>
        </div>

        <NavLink
          to="/qc-profiles/new"
          className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New QC Profile
        </NavLink>
      </div>

      {createdProfile && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Saved <strong>{createdProfile.name}</strong> (Rev. {createdProfile.version}).
            </span>
          </span>
          <button
            type="button"
            onClick={() => setDismissedCreatedNotice(true)}
            className="text-xs font-medium text-emerald-800 hover:text-emerald-950 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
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
          Loading QC criteria profiles...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-white rounded-xl border border-red-300 p-6 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-red-700">
            <WarningCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Failed to load QC profiles: {error}</span>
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
      ) : profiles.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">No QC criteria profiles yet</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Create your first governed QC profile before submitting a calibration batch. Each
              batch locks onto an immutable snapshot of the selected profile version.
            </p>
          </div>
          <div>
            <NavLink
              to="/qc-profiles/new"
              className="inline-flex items-center gap-1.5 min-h-10 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Create First QC Profile
            </NavLink>
          </div>
        </div>
      ) : (
        profiles.map((profile) => {
          const { groups } = fromQcProfileToGroups(profile);

          return (
            <div
              key={`${profile.id}-${profile.version}`}
              className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800">
                    <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-slate-900">{profile.name}</h2>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        Rev. {profile.version} (Active)
                      </span>
                      <span className="text-[10px] font-mono text-slate-600">
                        Effective {profile.effectiveDate}
                      </span>
                      {profile.solutionConcUnit && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          Band Unit: {profile.solutionConcUnit}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <OpenBook className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                      <span>Citation: {profile.methodRef}</span>
                    </p>
                  </div>
                </div>

                <NavLink
                  to={`/qc-profiles/new?from=${encodeURIComponent(profile.id)}`}
                  state={{ sourceProfile: profile }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-medium transition-colors self-start sm:self-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  New Version
                </NavLink>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="font-sans text-slate-700 font-medium">
                    Global Minimum Linearity (r)
                  </span>
                  <span className="font-bold text-slate-900">
                    &ge; {profile.linearity.minR.toFixed(4)}
                  </span>
                </div>

                {groups.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/30 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-slate-800">
                        Analytes: {group.analytes.join(', ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
                      <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-1">
                        <div className="text-[10px] uppercase font-sans text-slate-600">
                          CCV Recovery Target
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {formatRecoverySummary(group.criteria.ccv.bands)}
                        </div>
                        <div className="text-[10px] text-slate-600 font-sans">
                          Continuing Calibration Verification
                        </div>
                      </div>

                      <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-1">
                        <div className="text-[10px] uppercase font-sans text-slate-600">
                          Matrix Spike Recovery
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {formatRecoverySummary(group.criteria.spike.bands)}
                        </div>
                        <div className="text-[10px] text-slate-600 font-sans">
                          Sample matrix spike recovery
                        </div>
                      </div>

                      <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-1">
                        <div className="text-[10px] uppercase font-sans text-slate-600">
                          Duplicate Max RPD
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {formatRpdSummary(group.criteria.duplicate.bands)}
                        </div>
                        <div className="text-[10px] text-slate-600 font-sans">
                          Relative Percent Difference
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/30 text-xs text-slate-700 flex items-start gap-2.5">
                <MultiplePages
                  className="w-4 h-4 text-slate-600 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  This profile is snapshotted onto each calibration batch on submission. Issuing
                  a new version (Rev. {profile.version + 1}) preserves past batch audit records.
                </p>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
