import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock } from 'iconoir-react';
import { ApiError, qcProfilesApi, type QCCriteriaProfile } from '@/lib/api';
import { getAuthErrorMessage, useAuth } from '@/features/auth/hooks/useAuth';
import QcProfileCriteriaStep from '../components/QcProfileCriteriaStep';
import QcProfileMetadataStep from '../components/QcProfileMetadataStep';
import { useQcProfiles } from '../hooks/useQcProfiles';
import {
  assignAnalyteToQcGroup,
  createInitialQcProfileGroups,
  fromQcProfileToGroups,
  renameAnalyteInQcGroups,
  splitAnalyteToNewQcGroup,
  syncQcGroupsWithAnalytes,
  toQcProfileInput,
  updateQcGroupCriteria,
  type DraftAnalyteCriteria,
  type QcProfileGroup,
  type QcProfileMetadataInput,
} from '../utils/qcProfileGroups';

function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getSourceProfileFromState(state: unknown): QCCriteriaProfile | undefined {
  if (state && typeof state === 'object' && 'sourceProfile' in state) {
    return (state as { sourceProfile?: QCCriteriaProfile }).sourceProfile;
  }
  return undefined;
}

export default function QcProfileWizardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { clearSession } = useAuth();
  const { createProfile, isCreating } = useQcProfiles({ enabled: false });

  const stateSourceProfile = getSourceProfileFromState(location.state);
  const fromProfileId = searchParams.get('from');
  const sourceName = stateSourceProfile?.name;

  const [step, setStep] = useState<1 | 2>(1);
  const [sourceVersion, setSourceVersion] = useState<number | undefined>(
    stateSourceProfile?.version,
  );
  const [isLoadingSource, setIsLoadingSource] = useState(
    Boolean(!stateSourceProfile && fromProfileId),
  );
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [meta, setMeta] = useState<QcProfileMetadataInput>(() => ({
    name: stateSourceProfile?.name ?? '',
    methodRef: stateSourceProfile?.methodRef ?? '',
    effectiveDate: getTodayLocalDate(),
    solutionConcUnit: stateSourceProfile?.solutionConcUnit ?? null,
    minR: stateSourceProfile?.linearity.minR ?? 0.995,
  }));

  const [analytes, setAnalytes] = useState<string[]>(() =>
    stateSourceProfile
      ? fromQcProfileToGroups(stateSourceProfile).analytes
      : []
  );
  const [groups, setGroups] = useState<QcProfileGroup[]>(() =>
    stateSourceProfile
      ? fromQcProfileToGroups(stateSourceProfile).groups
      : createInitialQcProfileGroups([]),
  );

  const [editingAnalyte, setEditingAnalyte] = useState<string | null>(null);
  const [analyteError, setAnalyteError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (stateSourceProfile || !fromProfileId) return;

    let cancelled = false;
    setIsLoadingSource(true);
    setSourceError(null);

    qcProfilesApi
      .getById(fromProfileId)
      .then((profile) => {
        if (cancelled) return;
        const reconstructed = fromQcProfileToGroups(profile);
        setSourceVersion(profile.version);
        setMeta({
          name: profile.name,
          methodRef: profile.methodRef,
          effectiveDate: getTodayLocalDate(),
          solutionConcUnit: profile.solutionConcUnit ?? null,
          minR: profile.linearity.minR,
        });
        setAnalytes(reconstructed.analytes);
        setGroups(reconstructed.groups);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          return;
        }
        if (!cancelled) {
          setSourceError(getAuthErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSource(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession, fromProfileId, stateSourceProfile]);

  const canProceedToStep2 = analytes.length > 0;

  useEffect(() => {
    if (analytes.length === 0 && step > 1) {
      setStep(1);
    }
  }, [analytes.length, step]);

  const handleAddAnalyte = (rawSymbol: string) => {
    const raw = rawSymbol.trim();
    if (!raw) return;

    setAnalyteError(null);
    const formatted = raw.charAt(0).toUpperCase() + raw.slice(1);
    if (analytes.includes(formatted)) {
      setAnalyteError(`Analyte ${formatted} is already declared in this profile.`);
      return;
    }

    const nextAnalytes = [...analytes, formatted];
    setAnalytes(nextAnalytes);
    setGroups((prev) => syncQcGroupsWithAnalytes(prev, nextAnalytes));
  };

  const handleRenameAnalyte = (oldSymbol: string, newSymbolRaw: string) => {
    const clean = newSymbolRaw.trim();
    if (!clean) {
      setEditingAnalyte(null);
      setAnalyteError(null);
      return;
    }

    const formatted = clean.charAt(0).toUpperCase() + clean.slice(1);
    if (formatted === oldSymbol) {
      setEditingAnalyte(null);
      setAnalyteError(null);
      return;
    }

    if (analytes.includes(formatted)) {
      setAnalyteError(`Analyte ${formatted} is already in the list.`);
      return;
    }

    setAnalyteError(null);
    setAnalytes((prev) => prev.map((a) => (a === oldSymbol ? formatted : a)));
    setGroups((prev) => renameAnalyteInQcGroups(prev, oldSymbol, formatted));
    setEditingAnalyte(null);
  };

  const handleRemoveAnalyte = (symbol: string) => {
    const updated = analytes.filter((a) => a !== symbol);
    setAnalytes(updated);
    setGroups((prev) => syncQcGroupsWithAnalytes(prev, updated));
  };

  const handleUpdateGroupCriteria = (groupId: string, criteria: DraftAnalyteCriteria) => {
    setSubmitError(null);
    setGroups((prev) => updateQcGroupCriteria(prev, groupId, criteria));
  };

  const handleAssignAnalyte = (analyte: string, targetGroupId: string) => {
    setGroups((prev) => assignAnalyteToQcGroup(prev, analyte, targetGroupId));
  };

  const handleSplitAnalyte = (analyte: string) => {
    setGroups((prev) => splitAnalyteToNewQcGroup(prev, analyte));
  };

  const handleSubmitProfile = async () => {
    setSubmitError(null);
    const payload = toQcProfileInput(meta, groups);
    try {
      const created = await createProfile(payload);
      navigate('/qc-profiles', {
        replace: true,
        state: { createdProfile: created },
      });
    } catch (err) {
      setSubmitError(getAuthErrorMessage(err));
    }
  };

  if (isLoadingSource) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs font-mono text-slate-600">
        Loading QC profile template...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <NavLink
            to="/qc-profiles"
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 transition-colors mb-1 font-mono rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to QC Profiles
          </NavLink>
          <span className="block text-[11px] font-mono uppercase tracking-wider text-slate-600">
            GOVERNED QC CRITERIA PROFILE WIZARD
          </span>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 mt-0.5">
            {step === 1
              ? 'Step 1: Profile Metadata & Analytes'
              : 'Step 2: Acceptance Criteria Tables'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`min-h-11 sm:min-h-9 px-3 py-1 rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              step === 1
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-800 hover:text-slate-900'
            }`}
          >
            1. Setup
          </button>
          <span className="text-slate-500" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            onClick={() => canProceedToStep2 && setStep(2)}
            disabled={!canProceedToStep2}
            title={!canProceedToStep2 ? 'Add at least 1 analyte first' : undefined}
            className={`inline-flex items-center gap-1 min-h-11 sm:min-h-9 px-3 py-1 rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              step === 2
                ? 'bg-slate-900 text-white'
                : canProceedToStep2
                  ? 'bg-slate-100 text-slate-800 hover:text-slate-900'
                  : 'bg-slate-100/60 text-slate-600 cursor-not-allowed'
            }`}
          >
            {!canProceedToStep2 && <Lock className="w-3 h-3" aria-hidden="true" />}
            2. Criteria
          </button>
        </div>
      </div>

      {sourceError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Could not load the source profile ({sourceError}). Starting with a blank template.
        </div>
      )}

      {step === 1 && (
        <QcProfileMetadataStep
          meta={meta}
          onChangeMeta={setMeta}
          analytes={analytes}
          editingAnalyte={editingAnalyte}
          setEditingAnalyte={(val) => {
            setEditingAnalyte(val);
            setAnalyteError(null);
          }}
          analyteError={analyteError}
          onAddAnalyte={handleAddAnalyte}
          onRenameAnalyte={handleRenameAnalyte}
          onRemoveAnalyte={handleRemoveAnalyte}
          canProceedToStep2={canProceedToStep2}
          onNext={() => setStep(2)}
          sourceVersion={sourceVersion}
          sourceName={sourceName}
        />
      )}

      {step === 2 && (
        <QcProfileCriteriaStep
          meta={meta}
          onChangeMeta={setMeta}
          analytes={analytes}
          groups={groups}
          onUpdateGroupCriteria={handleUpdateGroupCriteria}
          onAssignAnalyte={handleAssignAnalyte}
          onSplitAnalyte={handleSplitAnalyte}
          onAddAnalyte={handleAddAnalyte}
          onBack={() => setStep(1)}
          onSubmit={handleSubmitProfile}
          isSubmitting={isCreating}
          submitError={submitError}
        />
      )}
    </div>
  );
}
