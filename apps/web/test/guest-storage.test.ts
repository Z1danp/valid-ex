import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BATCH_DRAFT_SCHEMA_VERSION,
  GUEST_BATCH_DRAFT_KEY,
  GUEST_QC_PROFILES_KEY,
  QC_PROFILES_SCHEMA_VERSION,
  clearGuestBatchDraft,
  createDebouncedSaver,
  loadGuestBatchDraft,
  loadGuestQcProfiles,
  saveGuestBatchDraft,
  saveGuestQcProfiles,
  upsertGuestQcProfile,
  type GuestBatchDraft,
  type StorageLike,
} from '../src/lib/guestStorage.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

const SAMPLE_DRAFT: GuestBatchDraft = {
  step: 2,
  title: 'Batch Mo',
  instrument: 'ICP-OES',
  inputMode: 'in_vial_concentration',
  unit: 'ppm',
  solidResultUnit: 'mg/kg',
  weightUnit: 'g',
  volumeUnit: 'mL',
  signalUnit: 'cps',
  qcProfileId: '3f8a1c2e-9b7d-4bad-9bdd-2b0d7b3dcb6d',
  analytes: ['Mo'],
  standardGroups: [
    {
      id: 'g1',
      analytes: ['Mo'],
      rows: [{ standardName: 'Blank', nominalConc: 0, signals: { Mo: 33.25 } }],
    },
  ],
  sampleRows: [],
  qcRows: [],
};

const SAMPLE_PROFILE = {
  id: '3f8a1c2e-9b7d-4bad-9bdd-2b0d7b3dcb6d',
  name: 'SOP-LAB-QC-01',
  methodRef: 'SOP-01',
  version: 1,
  effectiveDate: '2026-12-30',
  solutionConcUnit: 'ppm' as const,
  linearity: { minR: 0.995 },
  analytes: {
    Mo: {
      ccv: { bands: [{ maxConc: null, minRecovery: 90, maxRecovery: 110 }] },
      spike: { bands: [{ maxConc: null, minRecovery: 60, maxRecovery: 115 }] },
      duplicate: { bands: [{ maxConc: null, maxRpd: 25 }] },
    },
  },
};

test('save and load guest batch draft and QC profiles round-trip with envelopes', () => {
  const storage = createMemoryStorage();
  assert.equal(saveGuestBatchDraft(SAMPLE_DRAFT, storage), true);
  assert.equal(saveGuestQcProfiles([SAMPLE_PROFILE], storage), true);

  assert.deepEqual(loadGuestBatchDraft(storage), SAMPLE_DRAFT);
  assert.deepEqual(loadGuestQcProfiles(storage), [SAMPLE_PROFILE]);

  clearGuestBatchDraft(storage);
  assert.equal(loadGuestBatchDraft(storage), null);
  assert.deepEqual(loadGuestQcProfiles(storage), [SAMPLE_PROFILE]);
});

test('corrupted JSON is silently removed and returns null', () => {
  const storage = createMemoryStorage();
  storage.setItem(GUEST_BATCH_DRAFT_KEY, '{not-valid-json');
  assert.equal(loadGuestBatchDraft(storage), null);
  assert.equal(storage.getItem(GUEST_BATCH_DRAFT_KEY), null);
});

test('schemaVersion mismatch on batch draft resets only the draft and preserves QC profiles', () => {
  const storage = createMemoryStorage();
  saveGuestQcProfiles([SAMPLE_PROFILE], storage);
  storage.setItem(
    GUEST_BATCH_DRAFT_KEY,
    JSON.stringify({ schemaVersion: BATCH_DRAFT_SCHEMA_VERSION + 1, data: SAMPLE_DRAFT }),
  );

  assert.equal(loadGuestBatchDraft(storage), null);
  assert.equal(storage.getItem(GUEST_BATCH_DRAFT_KEY), null);
  assert.deepEqual(loadGuestQcProfiles(storage), [SAMPLE_PROFILE]);
});

test('matching schemaVersion with invalid data shape is silently removed', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    GUEST_QC_PROFILES_KEY,
    JSON.stringify({ schemaVersion: QC_PROFILES_SCHEMA_VERSION, data: 'oops' }),
  );
  assert.equal(loadGuestQcProfiles(storage), null);
  assert.equal(storage.getItem(GUEST_QC_PROFILES_KEY), null);
});

test('save returns false without throwing when storage throws QuotaExceededError', () => {
  const fullStorage: StorageLike = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {},
  };
  assert.equal(saveGuestBatchDraft(SAMPLE_DRAFT, fullStorage), false);
});

test('upsertGuestQcProfile creates v1 then increments version keeping the same id', () => {
  const storage = createMemoryStorage();
  const first = upsertGuestQcProfile(
    {
      name: 'SOP Custom',
      methodRef: 'MET-1',
      effectiveDate: '2026-12-30',
      solutionConcUnit: 'ppm',
      linearity: { minR: 0.995 },
      analytes: SAMPLE_PROFILE.analytes,
    },
    [],
    storage,
    () => '11111111-1111-4111-8111-111111111111',
  );
  assert.equal(first.saved, true);
  assert.equal(first.created.version, 1);
  assert.equal(first.created.id, '11111111-1111-4111-8111-111111111111');

  const second = upsertGuestQcProfile(
    {
      name: 'SOP Custom',
      methodRef: 'MET-2',
      effectiveDate: '2026-12-31',
      solutionConcUnit: 'ppm',
      linearity: { minR: 0.999 },
      analytes: SAMPLE_PROFILE.analytes,
    },
    first.profiles,
    storage,
    () => '22222222-2222-4222-8222-222222222222',
  );
  assert.equal(second.created.version, 2);
  assert.equal(second.created.id, '11111111-1111-4111-8111-111111111111');
  assert.equal(second.profiles.length, 1);
  assert.deepEqual(loadGuestQcProfiles(storage), second.profiles);
});

test('createDebouncedSaver collapses rapid calls, supports flush and cancel', async () => {
  const saved: number[] = [];
  const saver = createDebouncedSaver<number>((v) => saved.push(v), 30);

  saver.schedule(1);
  saver.schedule(2);
  saver.schedule(3);
  assert.deepEqual(saved, []);

  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(saved, [3]);

  saver.schedule(4);
  saver.flush();
  assert.deepEqual(saved, [3, 4]);

  saver.schedule(5);
  saver.cancel();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(saved, [3, 4]);
});
