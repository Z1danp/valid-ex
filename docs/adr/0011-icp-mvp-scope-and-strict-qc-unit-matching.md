# ADR-0011: ICP-MS/ICP-OES MVP Scope & Fail-Fast QC Profile Unit Matching

- **Status**: Accepted
- **Date**: 2026-12-30
- **Deciders**: Zidan
- **Consulted**: `docs/INVARIANTS.md`, `docs/adr/0001-design-first-openapi.md`, `docs/adr/0007-governed-qc-criteria-profiles.md`, `docs/math_audit_backlog.md`, `packages/contracts/openapi.yaml`, `packages/db/src/schema/enums.ts`, `packages/math/src/evaluate.ts`

---

## 1. Context & Problem Statement

Dua ketidaksesuaian antara klaim sistem dan perilaku aktual teridentifikasi pada audit `2026-12-30`:

1. **Over-claiming `InstrumentType`:** `openapi.yaml`, `apps/gateway`, `apps/web`, dan enum PostgreSQL `instrument_type` menerima 5 instrumen (`ICP-MS`, `ICP-OES`, `AAS`, `HPLC`, `GC-MS`). Namun `@valid-ex/math` tidak membedakan logika perhitungan maupun aturan QC per instrumen — field `instrument` hanya menjadi metadata dan label nama file ekspor. Fitur QC spesifik `HPLC` (seperti *System Suitability Test* `Rₛ`/`tailing`/`N`, waktu retensi, *carryover* pasca standar tertinggi) maupun `GC-MS` (*MS tuning*, rasio ion kualifier/kuantifier, *surrogate*) belum ada, dan dataset/SOP terverifikasi yang tersedia baru berasal dari `ICP-MS` dan `ICP-OES`.
2. **Ambiguitas satuan pada profil QC ber-band (celah terbuka ADR-0007):** ADR-0007 aturan #6 mewajibkan perbedaan `qcProfile.solutionConcUnit` vs `input.units.solutionConcUnit` ditangani secara eksplisit (dikonversi atau ditolak, bukan *silent*). Pada kode sebelumnya, `evaluateCalibration` langsung membandingkan konsentrasi batch terhadap `band.maxConc` tanpa memeriksa satuan sehingga profil ber-band `ppm` pada batch `ppb` berisiko meleset `1000×`.

---

## 2. Decision Drivers

- **Ground-Truth Integrity:** Setiap klaim dukungan instrumen harus didukung dataset, SOP, dan aturan QC yang terverifikasi — bukan dropdown kosmetik.
- **Auditability & Zero Unit Ambiguity (ISO/IEC 17025):** Nilai `testValue` dan `bandMaxConc` di `appliedCriteria` tidak boleh mencampur satuan tanpa field satuan eksplisit.
- **Design-First OpenAPI SSOT (ADR-0001):** Perubahan enum harus sinkron di OpenAPI, tipe hasil *generate*, Zod gateway, UI web, schema Drizzle, dan migrasi maju PostgreSQL.
- **Kesederhanaan MVP:** Menghindari kompleksitas konversi lintas satuan sebelum kebutuhan nyatanya muncul (dan menghindari jebakan *double rounding* IEEE 754 di batas band).

---

## 3. Considered Options

### A. Lingkup `InstrumentType`

- **Opsi 1: Pertahankan 5 enum (`ICP-MS`, `ICP-OES`, `AAS`, `HPLC`, `GC-MS`) dengan label generik**
  - *Ditolak untuk MVP*: Menyisakan potensi salah tafsir bahwa fitur QC spesifik kromatografi/AAS sudah tersedia, sementara pengujian nyata hanya ada pada `ICP-MS`/`ICP-OES`.
- **Opsi 2: Persempit `InstrumentType` ke `['ICP-MS', 'ICP-OES']`** (**Dipilih**)
  - Selaras dengan dataset dan SOP yang dimiliki saat ini; instrumen lain dapat ditambahkan lewat migrasi maju setelah fitur QC dan dataset terverifikasinya siap.

### B. Penanganan Mismatch `qcProfile.solutionConcUnit` vs `input.units.solutionConcUnit`

- **Opsi 1: Konversi eksplisit di runtime (`convertSolutionConc`)**
  - *Ditunda*: Praktis untuk memakai ulang 1 profil ber-band lintas satuan, tetapi menimbulkan ambiguitas satuan pada `appliedCriteria` (karena belum memiliki field `unit`) serta memerlukan aritmetika eksponen bulat eksak agar bebas *double rounding* di batas band (mis. `(100 * 1e-6) / 1e-3 === 0.09999999999999999`).
- **Opsi 2: Tolak *fail-fast* (`throw`) bila ada band finit dan satuannya berbeda** (**Dipilih**)
  - Nol ambiguitas satuan di `appliedCriteria`, UI, dan ekspor `.xlsx`; tidak memerlukan perubahan skema `AppliedCriteria` di OpenAPI. Profil *flat* (seluruh `maxConc: null`) tetap diterima lintas satuan karena tidak ada batas konsentrasi yang bergantung satuan.

---

## 4. Decision Outcome

1. **`InstrumentType` dipersempit menjadi `['ICP-MS', 'ICP-OES']`:**
   - `packages/contracts/openapi.yaml` (+ regenerasi `packages/contracts/src/types.ts` via `pnpm gen:contracts`).
   - `apps/gateway/src/routes/calibrations.ts` (`z.enum(['ICP-MS', 'ICP-OES'])`).
   - `apps/web/src/features/calibration/components/MetadataWizard.tsx` (hapus opsi `AAS`, `HPLC`, `GC-MS`).
   - `packages/db/src/schema/enums.ts` + migrasi maju manual `packages/db/drizzle/0003_narrow_instrument_type_enum.sql` dan entri di `packages/db/drizzle/meta/_journal.json`. Karena PostgreSQL tidak mendukung `ALTER TYPE ... DROP VALUE`, migrasi memakai pola *swap type* (`DROP INDEX` → `CREATE TYPE instrument_type_new` → `ALTER COLUMN ... USING` → `DROP TYPE` → `RENAME` → `CREATE INDEX`).
2. **Guard *fail-fast* mismatch satuan di `packages/math/src/evaluate.ts` (`PASS 1`):**
   - Jika `criteria` analit memiliki minimal satu band dengan `maxConc !== null` (pada `ccv`, `spike`, atau `duplicate`) dan `input.qcProfile.solutionConcUnit !== input.units.solutionConcUnit`, `evaluateCalibration` melempar `Error` yang menyebut `analyte`, satuan profil, dan satuan batch.
   - Profil *flat* (seluruh band `maxConc: null`) tetap lolos meski `solutionConcUnit` berbeda atau `null`.
3. **Verifikasi (`pnpm gen:contracts && pnpm typecheck && pnpm test`):**
   - `openapi-typescript`: sukses.
   - `pnpm -r typecheck`: `contracts`, `math`, `db`, `web`, `gateway` lulus.
   - `@valid-ex/math`: 6/6 file, 82 passed (termasuk test *reject* mismatch satuan profil ber-band & *allow* profil *flat*).
   - `@valid-ex/db` (PGlite termasuk migrasi `0003`): 1/1 file, 7 passed.
   - `@valid-ex/gateway`: 3/3 file, 14 passed.
   - *(Catatan: `apps/web` tidak tercatat berjalan di bawah `pnpm -r test`.)*

---

## 5. Consequences & Boundaries

- **Positif**:
  - Klaim instrumen pada kontrak, DB, gateway, dan UI jujur sesuai cakupan implementasi dan data terverifikasi.
  - Tidak ada risiko pergeseran batas band `1000×` secara diam-diam pada profil ber-band.
- **Trade-off / Batasan yang Disadari**:
  - Jika suatu lab memakai 1 SOP ber-band lintas satuan (`ppm` pada `ICP-OES`, `ppb` pada `ICP-MS`), untuk MVP analis harus membuat profil terpisah per satuan (konversi eksplisit dapat ditambahkan kembali di ADR baru bila kebutuhan ini benar-benar muncul).
  - Karena `0002` dan `0003` adalah migrasi SQL manual tanpa file snapshot JSON di `drizzle/meta/`, penggunaan `drizzle-kit generate` di masa depan perlu ditinjau agar tidak menduplikasi perubahan keduanya.
  - `0003_narrow_instrument_type_enum.sql` **harus dijalankan manual** ke DB Neon remote (`pnpm --filter @valid-ex/db db:migrate`); baris data existing di luar `ICP-MS`/`ICP-OES` akan menggagalkan migrasi (status yang dikonfirmasi pemilik DB: saat ini hanya ada `ICP-MS`).
- **Sengaja Tidak Termasuk di ADR Ini**:
  - `signalUnit` (`abs`, `peak_area`) sementara dibiarkan.
  - Strategi 2 deployment (*stateless microtool* vs DB *audit portfolio*) ditunda ke ADR terpisah setelah kompatibilitas browser `apps/gateway/src/lib/excel.ts` diperiksa.
  - Cakupan QC `ICP-MS`/`ICP-OES` lanjutan (`blank_method` limit/`ICB`/`CCB`, sampel cair langsung tanpa `weight`, `ICV`, *Internal Standard*, WLS) dicatat di `docs/math_audit_backlog.md`.
