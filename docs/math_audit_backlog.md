# Backlog Audit `@valid-ex/math` & Keputusan MVP

> **Tanggal audit:** 2026-12-30  
> **Status verifikasi terakhir:** `pnpm test:math` → **6/6 file, 82 passed (82)**; `pnpm --filter @valid-ex/math typecheck` → **exit 0**.

---

## 1. Sudah Diperbaiki (Kelompok 1 — Kritis)

- [x] **#1 `ssRes` negatif akibat IEEE 754 → `syx = NaN`** (`packages/math/src/regression.ts`, test di `packages/math/test/regression.test.ts`)
  - Mengganti `syy - slope * sxy` dengan loop residual terpusat `Σ((p.y - yMean) - slope * (p.x - xMean))²`.
  - Test falsifikasi memakai `y = 0.31x + 0.1` (`x = 0..5`), yang sebelumnya menghasilkan `ssRes = -2.22e-16` dan `syx = NaN` (membuat `classifyZone` lolos ke `VALID_QUANTIFICATION`).
- [x] **#2 Pemilih band `DUPLICATE_RPD` memakai sinyal mentah** (`packages/math/src/evaluate.ts`, test di `packages/math/test/evaluate.test.ts`)
  - Mengganti `parentSample.readings[analyte] ?? 0` dengan `meanCNet = (cPairNet + cNet) / 2` sesuai `ADR-0007` dan `INVARIANTS.md`.
- [x] **#3 Jejak audit `appliedCriteria` tidak konsisten** (`packages/math/src/evaluate.ts`, test di `packages/math/test/evaluate.test.ts`)
  - `CCV_RECOVERY`: `bandMaxConc` → `band.maxConc` (sebelumnya `null`).
  - `SPIKE_RECOVERY`: `bandMaxConc` → `band.maxConc`, `testValue` → `spikeAdded` (sebelumnya `null` dan `recovery`).
  - `DUPLICATE_RPD`: `testValue` → `meanCNet` (sebelumnya `rpd`).
- [x] **#4 Ketidakcocokan `qcProfile.solutionConcUnit` vs `input.units.solutionConcUnit`** (`packages/math/src/evaluate.ts`, test di `packages/math/test/evaluate.test.ts`)
  - Keputusan MVP: **Opsi B (*fail-fast*)** — jika profil memiliki minimal satu band finit (`maxConc !== null`) dan satuannya berbeda dari satuan batch, lempar `Error`. Profil *flat* (semua `maxConc: null`) tetap diterima lintas satuan.
  - Catatan masa depan: bila kelak 1 SOP *banded* wajib dipakai lintas `ppm`/`ppb`/`ppt`, pertimbangkan konversi eksplisit berbasis eksponen bulat `{ ppm: 0, ppb: -3, ppt: -6 }` (`v * 10**diff` atau `v / 10**-diff`), bukan faktor desimal `1e-3`/`1e-6` yang rawan *double rounding*.
- [x] **#5 `validateRpdBands` lupa cek *catch-all* di band terakhir** (`packages/math/src/criteria.ts`, test di `packages/math/test/criteria.test.ts`)
  - Menambahkan guard `if (band?.maxConc !== null && isLast) throw ...` sejajar dengan `validateRecoveryBands`.
- [x] **#6 `parentSampleId` hilang & fallback `?? 0`** (`packages/math/src/evaluate.ts`, test di `packages/math/test/evaluate.test.ts`)
  - Melempar `Error` eksplisit bila baris `spike`/`duplicate` tidak menemukan `parentSampleId`.
  - Menghapus fallback `?? 0` pada `sample.spikeAdded?.[analyte]` dan `parentSample.readings[analyte]`; diganti validasi `undefined`/`null` dengan pesan menyebut `analyte` dan `sampleId`.

---

## 2. Terbuka (Kelompok 2 — Guard, Edge Case Kimia, & Kerapian)

- [ ] **Level konsentrasi unik di `assertMinNonZeroLevels`** (`packages/math/src/regression.ts`)
  - Saat ini `points.filter((p) => p.x > 0).length` menghitung jumlah titik, bukan level unik (mis. 4 replikat di `10 ppm` + 1 titik di `20 ppm` lolos sebagai 5 level).
- [ ] **Guard `NaN` & angka tidak valid**
  - `packages/math/src/criteria.ts` (`validateProfile`): `NaN <= 0 || NaN > 1` bernilai `false`, sehingga `linearity.minR = NaN` lolos (dan `reg.r < NaN` selalu `false` di `evaluate.ts`). Cek serupa untuk `minRecovery`, `maxRecovery`, `maxRpd`, dan `maxConc`.
  - `packages/math/src/detection.ts`: `instrumentDetectionLimits` belum menolak `syx < 0` atau `NaN` (dan `slope = NaN`); `toSolidConcentration` hanya mengecek `weight <= 0`, belum menolak `volume <= 0` atau `df <= 0` di level fungsi publik.
- [ ] **Edge case `formatReportedValue`** (`packages/math/src/quantification.ts`)
  - Cabang `VALID_QUANTIFICATION`: `${concSolid?.toFixed(decimals)} ${solidResultUnit}` menghasilkan string `'undefined mg/kg'` bila `concSolid === null` (seharusnya guard/throw).
  - Cabang `QUALITATIVE_ONLY`: `< ${loqMethod} ${solidResultUnit}` mencetak presisi float mentah (belum ditentukan apakah sengaja penuh atau mengikuti `decimals`).
- [ ] **Asumsi kimia `SPIKE_RECOVERY`: preparasi spike = sampel induk** (`packages/math/src/evaluate.ts`)
  - Saat ini `spikeRecovery(cNet, cUnspikeNet, spikeAdded)` membandingkan konsentrasi di level larutan.
  - Akurat hanya bila `weight`, `volume`, dan `df` tabung spike identik dengan sampel induk. Perlu keputusan domain: wajibkan identik (validasi), atau normalisasi terhadap bobot/volume/pengenceran.
- [ ] **Pesan error, *dead code*, & `blank_method` ganda**
  - `packages/math/src/regression.ts`: `'Titik harus diatas 3'` (seharusnya minimal 3) dan `'pearsonR need at least 3 point'` (seharusnya minimal 2).
  - `packages/math/src/detection.ts` & `packages/math/src/quantification.ts`: `'Slope cannot be 0'` (padahal guard `slope <= 0` juga menolak negatif).
  - `packages/math/src/criteria.ts` (`selectRpdBand`): cabang duplikat `else if (band.maxConc === null)` dan belum ada guard `bands.length < 1`.
  - `packages/math/src/evaluate.ts`: `input.samples.find(...)` hanya mengambil `blank_method` pertama bila ada > 1 blanko; blanko berikutnya diabaikan diam-diam. Juga `ccv` meng-hardcode `toFixed(3)` alih-alih memakai opsi `decimals` bersama.

---

## 3. Keputusan Scope MVP & Deployment (Di Luar `@valid-ex/math`)

- [x] **Persempit `InstrumentType` ke `['ICP-MS', 'ICP-OES']`** (selesai; migrasi `0003_narrow_instrument_type_enum.sql` sudah lulus uji PGlite, tinggal dijalankan ke DB Neon remote saat siap deploy; `signalUnit` (`abs`, `peak_area`) sementara dibiarkan):
  - `packages/contracts/openapi.yaml` + jalankan `pnpm gen:contracts`
  - `apps/gateway/src/routes/calibrations.ts` (Zod enum)
  - `apps/web/src/features/calibration/components/MetadataWizard.tsx` (dropdown `<select>`)
  - `packages/db/src/schema/enums.ts` + migrasi maju baru `0003_...sql` (jangan edit `0000_crazy_synch.sql`; PostgreSQL tidak mendukung `ALTER TYPE ... DROP VALUE`, wajib buat tipe baru → `ALTER COLUMN ... USING` → drop lama → rename). DB saat ini hanya berisi data `ICP-MS`.
  - Tentukan apakah `signalUnit` (`abs`, `peak_area`) ikut dipersempit atau dibiarkan dulu.
- [ ] **Strategi 2 Deployment dari 1 Monorepo (tanpa hapus DB):**
  - Deployment 1 (publik / microtool feedback): *stateless*, *zero DB retention*, tanpa login gate. **Wajib cek** apakah `apps/gateway/src/lib/excel.ts` aman dibundle & dijalankan 100% di browser agar data klien benar-benar *zero-upload*.
  - Deployment 2 (portofolio / *self-hosted* lab mode): stack penuh (`apps/gateway` + `packages/db` + `integrity.sql`).
- [ ] **Dokumentasi eksplisit batas lingkup MVP `ICP-MS`/`ICP-OES`:**
  - Catat item yang ditunda agar jelas bukan kelalaian audit: batas QC `blank_method` (`ICB`/`CCB`), sampel cair langsung (tanpa `weight`), `ICV` (standar sumber kedua), `IS` recovery, WLS (`1/x`, `1/x²`), plot residual/*lack-of-fit*.
- [ ] **Dokumentasi teknis `packages/math`** (3-layer breakdown, invariants, trade-offs, Falsification Lab) setelah item Kelompok 2 yang dipilih selesai.
