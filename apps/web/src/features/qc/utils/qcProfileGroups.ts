import type {
  AnalyteCriteria,
  QCCriteriaProfile,
  QCCriteriaProfileInput,
  RecoveryBand,
  RpdBand,
} from '@/lib/api';

export interface DraftRecoveryBand {
  maxConc: number | null | undefined;
  minRecovery?: number;
  maxRecovery?: number;
}

export interface DraftRpdBand {
  maxConc: number | null | undefined;
  maxRpd?: number;
}

export interface DraftAnalyteCriteria {
  ccv: { bands: DraftRecoveryBand[] };
  spike: { bands: DraftRecoveryBand[] };
  duplicate: { bands: DraftRpdBand[] };
}

export interface QcProfileGroup {
  id: string;
  analytes: string[];
  criteria: DraftAnalyteCriteria;
}

export interface QcProfileMetadataInput {
  name: QCCriteriaProfileInput['name'];
  methodRef: QCCriteriaProfileInput['methodRef'];
  effectiveDate: QCCriteriaProfileInput['effectiveDate'];
  solutionConcUnit: QCCriteriaProfileInput['solutionConcUnit'];
  minR?: number;
}

export interface QcProfileValidationIssue {
  scope: 'metadata' | 'group';
  groupId?: string;
  message: string;
}

export function createDefaultAnalyteCriteria(): DraftAnalyteCriteria {
  return {
    ccv: { bands: [{ maxConc: null, minRecovery: 0, maxRecovery: 0 }] },
    spike: { bands: [{ maxConc: null, minRecovery: 0, maxRecovery: 0 }] },
    duplicate: { bands: [{ maxConc: null, maxRpd: 0 }] },
  };
}

export function cloneCriteria(
  criteria: DraftAnalyteCriteria | AnalyteCriteria,
): DraftAnalyteCriteria {
  return {
    ccv: { bands: criteria.ccv.bands.map((b) => ({ ...b })) },
    spike: { bands: criteria.spike.bands.map((b) => ({ ...b })) },
    duplicate: { bands: criteria.duplicate.bands.map((b) => ({ ...b })) },
  };
}

function nextGroupId(groups: readonly QcProfileGroup[]): string {
  let maxNum = 0;
  for (const g of groups) {
    const match = g.id.match(/^group-(\d+)$/);
    if (match && match[1]) {
      maxNum = Math.max(maxNum, Number.parseInt(match[1], 10));
    }
  }
  return `group-${maxNum + 1}`;
}

export function createInitialQcProfileGroups(analytes: readonly string[]): QcProfileGroup[] {
  return [
    {
      id: 'group-1',
      analytes: [...analytes],
      criteria: createDefaultAnalyteCriteria(),
    },
  ];
}

export function syncQcGroupsWithAnalytes(
  groups: readonly QcProfileGroup[],
  analytes: readonly string[],
): QcProfileGroup[] {
  const analyteSet = new Set(analytes);
  if (groups.length === 0) {
    return createInitialQcProfileGroups(analytes);
  }

  const assigned = new Set<string>();
  const cleaned = groups.map((group) => {
    const keptAnalytes = group.analytes.filter((a) => {
      if (!analyteSet.has(a) || assigned.has(a)) return false;
      assigned.add(a);
      return true;
    });
    return { ...group, analytes: keptAnalytes };
  });

  const missingAnalytes = analytes.filter((a) => !assigned.has(a));
  if (missingAnalytes.length > 0 && cleaned[0]) {
    cleaned[0] = {
      ...cleaned[0],
      analytes: [...cleaned[0].analytes, ...missingAnalytes],
    };
  }

  const nonEmpty = cleaned.filter((g) => g.analytes.length > 0);
  if (nonEmpty.length > 0) return nonEmpty;

  // Keep the first group's criteria template if all analytes were temporarily removed.
  return [{ ...cleaned[0]!, analytes: [] }];
}

export function renameAnalyteInQcGroups(
  groups: readonly QcProfileGroup[],
  oldSymbol: string,
  newSymbol: string,
): QcProfileGroup[] {
  return groups.map((group) => ({
    ...group,
    analytes: group.analytes.map((a) => (a === oldSymbol ? newSymbol : a)),
  }));
}

export function assignAnalyteToQcGroup(
  groups: readonly QcProfileGroup[],
  analyte: string,
  targetGroupId: string,
): QcProfileGroup[] {
  const sourceGroup = groups.find((g) => g.analytes.includes(analyte));
  const targetGroup = groups.find((g) => g.id === targetGroupId);
  if (!targetGroup || sourceGroup?.id === targetGroupId) {
    return [...groups];
  }

  const updated = groups.map((group) => {
    if (group.id === sourceGroup?.id) {
      return {
        ...group,
        analytes: group.analytes.filter((a) => a !== analyte),
      };
    }
    if (group.id === targetGroupId) {
      return {
        ...group,
        analytes: [...group.analytes, analyte],
      };
    }
    return group;
  });

  return updated.filter((g) => g.analytes.length > 0);
}

export function splitAnalyteToNewQcGroup(
  groups: readonly QcProfileGroup[],
  analyte: string,
): QcProfileGroup[] {
  const sourceGroup = groups.find((g) => g.analytes.includes(analyte));
  if (!sourceGroup || sourceGroup.analytes.length <= 1) {
    return [...groups];
  }

  const updated = groups.map((group) => {
    if (group.id !== sourceGroup.id) return group;
    return {
      ...group,
      analytes: group.analytes.filter((a) => a !== analyte),
    };
  });

  return [
    ...updated,
    {
      id: nextGroupId(groups),
      analytes: [analyte],
      criteria: cloneCriteria(sourceGroup.criteria),
    },
  ];
}

export function updateQcGroupCriteria(
  groups: readonly QcProfileGroup[],
  groupId: string,
  criteria: DraftAnalyteCriteria,
): QcProfileGroup[] {
  return groups.map((group) => (group.id === groupId ? { ...group, criteria } : group));
}

export function addBandBeforeCatchAll<T extends { maxConc: number | null | undefined }>(
  bands: readonly T[],
  createFiniteBand: (suggestedMaxConc: number) => T,
): T[] {
  const finiteBands = bands.slice(0, -1);
  const catchAll = bands.at(-1);
  const prevMax = finiteBands.at(-1)?.maxConc;
  const suggestedMax =
    typeof prevMax === 'number' && Number.isFinite(prevMax) && prevMax > 0 ? prevMax * 2 : 10;
  const nextBand = createFiniteBand(suggestedMax);

  return catchAll ? [...finiteBands, nextBand, catchAll] : [...bands, nextBand];
}

export function removeBandAt<T extends { maxConc: number | null | undefined }>(
  bands: readonly T[],
  index: number,
): T[] {
  if (bands.length <= 1 || index === bands.length - 1) {
    return [...bands];
  }
  return bands.filter((_, idx) => idx !== index);
}

export function hasFiniteConcentrationBands(groups: readonly QcProfileGroup[]): boolean {
  return groups.some((group) =>
    [...group.criteria.ccv.bands, ...group.criteria.spike.bands, ...group.criteria.duplicate.bands].some(
      (band) => band.maxConc !== null,
    ),
  );
}

function validateBandOrderAndCatchAll(
  bands: readonly { maxConc: number | null | undefined }[],
  groupLabel: string,
  qcType: string,
  groupId: string,
  issues: QcProfileValidationIssue[],
): void {
  if (bands.length === 0) {
    issues.push({
      scope: 'group',
      groupId,
      message: `${groupLabel} (${qcType}): at least 1 band is required.`,
    });
    return;
  }

  let prevMax: number | null = null;
  for (let i = 0; i < bands.length; i++) {
    const band = bands[i]!;
    const isLast = i === bands.length - 1;

    if (isLast) {
      if (band.maxConc !== null) {
        issues.push({
          scope: 'group',
          groupId,
          message: `${groupLabel} (${qcType}): final band must be catch-all (no upper limit).`,
        });
      }
      continue;
    }

    if (band.maxConc === null) {
      issues.push({
        scope: 'group',
        groupId,
        message: `${groupLabel} (${qcType}, band ${i + 1}): only the final band can be catch-all.`,
      });
      continue;
    }

    if (typeof band.maxConc !== 'number' || !Number.isFinite(band.maxConc) || band.maxConc <= 0) {
      issues.push({
        scope: 'group',
        groupId,
        message: `${groupLabel} (${qcType}, band ${i + 1}): maxConc must be greater than 0.`,
      });
      continue;
    }

    if (prevMax !== null && band.maxConc <= prevMax) {
      issues.push({
        scope: 'group',
        groupId,
        message: `${groupLabel} (${qcType}, band ${i + 1}): maxConc must be strictly ascending (> ${prevMax}).`,
      });
    }
    prevMax = band.maxConc;
  }
}

function validateRecoveryBandSet(
  bands: readonly DraftRecoveryBand[],
  groupLabel: string,
  qcType: 'CCV' | 'Spike',
  groupId: string,
  issues: QcProfileValidationIssue[],
): void {
  validateBandOrderAndCatchAll(bands, groupLabel, qcType, groupId, issues);

  for (let i = 0; i < bands.length; i++) {
    const band = bands[i]!;
    const bandTag = `${groupLabel} (${qcType}, band ${i + 1})`;
    if (
      typeof band.minRecovery !== 'number' ||
      !Number.isFinite(band.minRecovery) ||
      typeof band.maxRecovery !== 'number' ||
      !Number.isFinite(band.maxRecovery)
    ) {
      issues.push({
        scope: 'group',
        groupId,
        message: `${bandTag}: enter both Min % and Max % recovery.`,
      });
      continue;
    }

    if (band.minRecovery >= band.maxRecovery) {
      issues.push({
        scope: 'group',
        groupId,
        message: `${bandTag}: Min % (${band.minRecovery}) must be less than Max % (${band.maxRecovery}).`,
      });
    }
  }
}

export function validateQcProfileForm(
  meta: QcProfileMetadataInput,
  groups: readonly QcProfileGroup[],
): QcProfileValidationIssue[] {
  const issues: QcProfileValidationIssue[] = [];

  if (!meta.name.trim()) {
    issues.push({ scope: 'metadata', message: 'Profile name is required.' });
  }
  if (!meta.methodRef.trim()) {
    issues.push({ scope: 'metadata', message: 'Method / SOP citation is required.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.effectiveDate)) {
    issues.push({ scope: 'metadata', message: 'Effective date must use YYYY-MM-DD format.' });
  }
  if (
    typeof meta.minR !== 'number' ||
    !Number.isFinite(meta.minR) ||
    meta.minR <= 0 ||
    meta.minR > 1
  ) {
    issues.push({
      scope: 'metadata',
      message: 'Minimum linearity (r) must be between 0 (exclusive) and 1 (inclusive).',
    });
  }

  if (hasFiniteConcentrationBands(groups) && !meta.solutionConcUnit) {
    issues.push({
      scope: 'metadata',
      message:
        'Solution concentration unit is required when any concentration band has an upper limit.',
    });
  }

  const totalAnalytes = groups.reduce((sum, g) => sum + g.analytes.length, 0);
  if (totalAnalytes === 0) {
    issues.push({
      scope: 'metadata',
      message: 'Add at least 1 target analyte for this QC profile.',
    });
  }

  groups.forEach((group, idx) => {
    const groupLabel =
      group.analytes.length > 0 ? `Table ${idx + 1} (${group.analytes.join(', ')})` : `Table ${idx + 1}`;

    if (group.analytes.length === 0) {
      issues.push({
        scope: 'group',
        groupId: group.id,
        message: `${groupLabel}: assign at least 1 analyte or remove this table.`,
      });
    }

    validateRecoveryBandSet(group.criteria.ccv.bands, groupLabel, 'CCV', group.id, issues);
    validateRecoveryBandSet(group.criteria.spike.bands, groupLabel, 'Spike', group.id, issues);
    validateBandOrderAndCatchAll(
      group.criteria.duplicate.bands,
      groupLabel,
      'Duplicate RPD',
      group.id,
      issues,
    );

    group.criteria.duplicate.bands.forEach((band, bIdx) => {
      if (typeof band.maxRpd !== 'number' || !Number.isFinite(band.maxRpd) || band.maxRpd <= 0) {
        issues.push({
          scope: 'group',
          groupId: group.id,
          message: `${groupLabel} (Duplicate RPD, band ${bIdx + 1}): Max RPD must be greater than 0.`,
        });
      }
    });
  });

  return issues;
}

function toStrictRecoveryBands(bands: readonly DraftRecoveryBand[]): RecoveryBand[] {
  return bands.map((b) => ({
    maxConc: b.maxConc ?? null,
    minRecovery: b.minRecovery ?? 0,
    maxRecovery: b.maxRecovery ?? 0,
  }));
}

function toStrictRpdBands(bands: readonly DraftRpdBand[]): RpdBand[] {
  return bands.map((b) => ({
    maxConc: b.maxConc ?? null,
    maxRpd: b.maxRpd ?? 0,
  }));
}

export function toQcProfileInput(
  meta: QcProfileMetadataInput,
  groups: readonly QcProfileGroup[],
): QCCriteriaProfileInput {
  const analytesMap: Record<string, AnalyteCriteria> = {};

  for (const group of groups) {
    for (const symbol of group.analytes) {
      const cleanSymbol = symbol.trim();
      if (!cleanSymbol) continue;
      analytesMap[cleanSymbol] = {
        ccv: { bands: toStrictRecoveryBands(group.criteria.ccv.bands) },
        spike: { bands: toStrictRecoveryBands(group.criteria.spike.bands) },
        duplicate: { bands: toStrictRpdBands(group.criteria.duplicate.bands) },
      };
    }
  }

  return {
    name: meta.name.trim(),
    methodRef: meta.methodRef.trim(),
    effectiveDate: meta.effectiveDate,
    solutionConcUnit: meta.solutionConcUnit ?? null,
    linearity: {
      minR: meta.minR ?? 0.995,
    },
    analytes: analytesMap,
  };
}

function canonicalCriteriaKey(criteria: AnalyteCriteria): string {
  return JSON.stringify({
    ccv: criteria.ccv.bands.map((b) => [b.maxConc, b.minRecovery, b.maxRecovery]),
    spike: criteria.spike.bands.map((b) => [b.maxConc, b.minRecovery, b.maxRecovery]),
    duplicate: criteria.duplicate.bands.map((b) => [b.maxConc, b.maxRpd]),
  });
}

/**
 * Reconstructs grouped tables from an existing QCCriteriaProfile so identical analyte
 * criteria stay collapsed into one shared group when authoring a new profile version.
 */
export function fromQcProfileToGroups(profile: QCCriteriaProfile): {
  analytes: string[];
  groups: QcProfileGroup[];
} {
  const entries = Object.entries(profile.analytes);
  if (entries.length === 0) {
    return { analytes: [], groups: createInitialQcProfileGroups([]) };
  }

  const analytes: string[] = [];
  const groupsByKey = new Map<string, QcProfileGroup>();
  const groups: QcProfileGroup[] = [];

  for (const [symbol, criteria] of entries) {
    analytes.push(symbol);
    const key = canonicalCriteriaKey(criteria);
    const existingGroup = groupsByKey.get(key);
    if (existingGroup) {
      existingGroup.analytes.push(symbol);
      continue;
    }

    const newGroup: QcProfileGroup = {
      id: `group-${groups.length + 1}`,
      analytes: [symbol],
      criteria: cloneCriteria(criteria),
    };
    groupsByKey.set(key, newGroup);
    groups.push(newGroup);
  }

  return { analytes, groups };
}
