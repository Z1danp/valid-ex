import type {
  InputMode,
  InstrumentType,
  MetrologyUnits,
  QCCriteriaProfile,
  QCCriteriaProfileInput,
} from './api';
import type { SampleRowState } from '../features/calibration/utils/sampleValidation';
import type { StandardGroup } from '../features/calibration/utils/standardGroups';

export const GUEST_BATCH_DRAFT_KEY = 'valid-ex:guest:batch-draft';
export const GUEST_QC_PROFILES_KEY = 'valid-ex:guest:qc-profiles';

export const BATCH_DRAFT_SCHEMA_VERSION = 1;
export const QC_PROFILES_SCHEMA_VERSION = 1;
export const DEFAULT_GUEST_SAVE_DEBOUNCE_MS = 400;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface StorageEnvelope<T> {
  schemaVersion: number;
  data: T;
}

export interface GuestBatchDraft {
  step: 1 | 2 | 3;
  title: string;
  instrument: InstrumentType;
  inputMode: InputMode;
  unit: MetrologyUnits['solutionConcUnit'];
  solidResultUnit: MetrologyUnits['solidResultUnit'];
  weightUnit: MetrologyUnits['weightUnit'];
  volumeUnit: MetrologyUnits['volumeUnit'];
  signalUnit: MetrologyUnits['signalUnit'];
  qcProfileId: string;
  analytes: string[];
  standardGroups: StandardGroup[];
  sampleRows: SampleRowState[];
  qcRows: SampleRowState[];
}

export interface DebouncedSaver<T> {
  schedule(value: T): void;
  flush(): void;
  cancel(): void;
}

const VALID_INSTRUMENTS = new Set<string>(['ICP-MS', 'ICP-OES']);
const VALID_INPUT_MODES = new Set<string>(['raw_signal', 'in_vial_concentration']);
const VALID_SOL_UNITS = new Set<string>(['ppb', 'ppm', 'ppt']);
const VALID_SOLID_UNITS = new Set<string>(['mg/kg', 'ug/kg', 'percent']);
const VALID_WEIGHT_UNITS = new Set<string>(['g', 'mg']);
const VALID_VOLUME_UNITS = new Set<string>(['mL', 'L']);
const VALID_SIGNAL_UNITS = new Set<string>(['cps', 'intensity', 'peak_area', 'abs']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isGuestBatchDraft(value: unknown): value is GuestBatchDraft {
  if (!isRecord(value)) return false;
  return (
    (value.step === 1 || value.step === 2 || value.step === 3) &&
    typeof value.title === 'string' &&
    typeof value.instrument === 'string' &&
    VALID_INSTRUMENTS.has(value.instrument) &&
    typeof value.inputMode === 'string' &&
    VALID_INPUT_MODES.has(value.inputMode) &&
    typeof value.unit === 'string' &&
    VALID_SOL_UNITS.has(value.unit) &&
    typeof value.solidResultUnit === 'string' &&
    VALID_SOLID_UNITS.has(value.solidResultUnit) &&
    typeof value.weightUnit === 'string' &&
    VALID_WEIGHT_UNITS.has(value.weightUnit) &&
    typeof value.volumeUnit === 'string' &&
    VALID_VOLUME_UNITS.has(value.volumeUnit) &&
    typeof value.signalUnit === 'string' &&
    VALID_SIGNAL_UNITS.has(value.signalUnit) &&
    typeof value.qcProfileId === 'string' &&
    isStringArray(value.analytes) &&
    Array.isArray(value.standardGroups) &&
    Array.isArray(value.sampleRows) &&
    Array.isArray(value.qcRows)
  );
}

function isQcProfile(value: unknown): value is QCCriteriaProfile {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.methodRef === 'string' &&
    typeof value.version === 'number' &&
    Number.isInteger(value.version) &&
    value.version >= 1 &&
    typeof value.effectiveDate === 'string' &&
    isRecord(value.linearity) &&
    typeof value.linearity.minR === 'number' &&
    Number.isFinite(value.linearity.minR) &&
    isRecord(value.analytes)
  );
}

function isQcProfileArray(value: unknown): value is QCCriteriaProfile[] {
  return Array.isArray(value) && value.every(isQcProfile);
}

function resolveStorage(explicit?: StorageLike): StorageLike | null {
  if (explicit) return explicit;
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeRemove(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Abaikan kegagalan pembersihan saat browser memblokir storage.
  }
}

function readVersioned<T>(
  key: string,
  expectedVersion: number,
  isValid: (value: unknown) => value is T,
  explicitStorage?: StorageLike,
): T | null {
  const storage = resolveStorage(explicitStorage);
  if (!storage) return null;

  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.schemaVersion !== expectedVersion || !isValid(parsed.data)) {
      safeRemove(storage, key);
      return null;
    }
    return parsed.data;
  } catch {
    safeRemove(storage, key);
    return null;
  }
}

function writeVersioned<T>(
  key: string,
  schemaVersion: number,
  data: T,
  explicitStorage?: StorageLike,
): boolean {
  const storage = resolveStorage(explicitStorage);
  if (!storage) return false;

  const envelope: StorageEnvelope<T> = { schemaVersion, data };
  try {
    storage.setItem(key, JSON.stringify(envelope));
    return true;
  } catch {
    // QuotaExceededError / SecurityError: jangan sampai merusak tampilan UI.
    return false;
  }
}

export function loadGuestBatchDraft(storage?: StorageLike): GuestBatchDraft | null {
  return readVersioned(
    GUEST_BATCH_DRAFT_KEY,
    BATCH_DRAFT_SCHEMA_VERSION,
    isGuestBatchDraft,
    storage,
  );
}

export function saveGuestBatchDraft(draft: GuestBatchDraft, storage?: StorageLike): boolean {
  return writeVersioned(GUEST_BATCH_DRAFT_KEY, BATCH_DRAFT_SCHEMA_VERSION, draft, storage);
}

export function clearGuestBatchDraft(storage?: StorageLike): void {
  const target = resolveStorage(storage);
  if (!target) return;
  safeRemove(target, GUEST_BATCH_DRAFT_KEY);
}

export function loadGuestQcProfiles(storage?: StorageLike): QCCriteriaProfile[] | null {
  return readVersioned(
    GUEST_QC_PROFILES_KEY,
    QC_PROFILES_SCHEMA_VERSION,
    isQcProfileArray,
    storage,
  );
}

export function saveGuestQcProfiles(
  profiles: QCCriteriaProfile[],
  storage?: StorageLike,
): boolean {
  return writeVersioned(GUEST_QC_PROFILES_KEY, QC_PROFILES_SCHEMA_VERSION, profiles, storage);
}

export function clearGuestQcProfiles(storage?: StorageLike): void {
  const target = resolveStorage(storage);
  if (!target) return;
  safeRemove(target, GUEST_QC_PROFILES_KEY);
}

export function upsertGuestQcProfile(
  input: QCCriteriaProfileInput,
  currentProfiles: QCCriteriaProfile[],
  storage?: StorageLike,
  idFactory: () => string = () => globalThis.crypto.randomUUID(),
): { created: QCCriteriaProfile; profiles: QCCriteriaProfile[]; saved: boolean } {
  const trimmedName = input.name.trim();
  const latest = currentProfiles
    .filter((p) => p.name === trimmedName)
    .sort((a, b) => b.version - a.version)[0];

  const created: QCCriteriaProfile = {
    id: latest?.id ?? idFactory(),
    name: trimmedName,
    methodRef: input.methodRef.trim(),
    version: latest ? latest.version + 1 : 1,
    effectiveDate: input.effectiveDate,
    solutionConcUnit: input.solutionConcUnit ?? null,
    linearity: { minR: input.linearity.minR },
    analytes: input.analytes,
  };

  const exists = currentProfiles.some((p) => p.id === created.id);
  const profiles = exists
    ? currentProfiles.map((p) => (p.id === created.id ? created : p))
    : [created, ...currentProfiles];

  const saved = saveGuestQcProfiles(profiles, storage);
  return { created, profiles, saved };
}

export function createDebouncedSaver<T>(
  save: (value: T) => void,
  delayMs: number = DEFAULT_GUEST_SAVE_DEBOUNCE_MS,
): DebouncedSaver<T> {
  let timer: ReturnType<typeof globalThis.setTimeout> | null = null;
  let hasPending = false;
  let pendingValue: T;

  const cancel = () => {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
      timer = null;
    }
    hasPending = false;
  };

  const flush = () => {
    if (!hasPending) return;
    const value = pendingValue;
    cancel();
    save(value);
  };

  const schedule = (value: T) => {
    pendingValue = value;
    hasPending = true;
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
    timer = globalThis.setTimeout(() => {
      flush();
    }, delayMs);
  };

  return { schedule, flush, cancel };
}
