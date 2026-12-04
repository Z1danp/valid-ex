import type { AnalyteCriteria, QCCriteriaProfile } from '@/lib/api';

const DEFAULT_ANALYTE_CRITERIA: AnalyteCriteria = {
  ccv: {
    bands: [{ maxConc: null, minRecovery: 90.0, maxRecovery: 110.0 }],
  },
  spike: {
    bands: [{ maxConc: null, minRecovery: 60.0, maxRecovery: 115.0 }],
  },
  duplicate: {
    bands: [{ maxConc: null, maxRpd: 25.0 }],
  },
};

export const PREVIEW_QC_PROFILES: QCCriteriaProfile[] = [
  {
    id: '3f8a1c2e-9b7d-4bad-9bdd-2b0d7b3dcb6d',
    name: 'SOP-LAB-QC-01',
    methodRef: 'Emission & Mass Spectrometry Testing SOP No. MET-04/Rev.3',
    version: 1,
    effectiveDate: '2026-09-27',
    solutionConcUnit: null,
    linearity: {
      minR: 0.995,
    },
    analytes: {
      Al: DEFAULT_ANALYTE_CRITERIA,
      Pb: DEFAULT_ANALYTE_CRITERIA,
      Cd: DEFAULT_ANALYTE_CRITERIA,
      As: DEFAULT_ANALYTE_CRITERIA,
      Hg: DEFAULT_ANALYTE_CRITERIA,
    },
  },
];
