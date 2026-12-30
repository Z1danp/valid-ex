# Peta Modul & Alur Data — valid-ex

File ini adalah panduan orientasi teknis untuk dibaca **sebelum** menyelam ke kode:
- **Peta Modul** (*statis*): file mana memegang tanggung jawab apa.
- **Alur Data** (*dinamis*): perjalanan 1 aksi pengguna dari awal sampai akhir melewati beberapa modul.

> Detail nama field request/response API ada di `packages/contracts/openapi.yaml`. Aturan wajib & alasan desain ada di `docs/INVARIANTS.md` dan `docs/adr/`.

---

## 1. Peta Modul

### A. Frontend (`apps/web/src/`)

| File / Folder | Tanggung Jawab |
|---|---|
| `routes.tsx` | Definisi rute halaman (`/login`, `/register`, `/calibrations`, `/calibrations/new`, `/calibrations/:id`, `/qc-profiles`, `/qc-profiles/new`). |
| `lib/api.ts` | Client HTTP (`fetch` dengan `credentials: 'include'`) ke `/api/v1` untuk `authApi`, `calibrationsApi`, dan `qcProfilesApi`; tipe datanya diambil dari `@valid-ex/contracts`. |
| `features/auth/` | Halaman & hook login/register. |
| `features/qc/` | Halaman, form wizard, dan hook untuk daftar & pembuatan profil kriteria QC. |
| `features/calibration/` | Wizard input batch, daftar batch, halaman detail, validasi input, dan komponen tabel/grafik. |

### B. Backend Gateway (`apps/gateway/`)

| File | Tanggung Jawab |
|---|---|
| `src/server.ts` | Entry point lokal (`@hono/node-server`): baca `.env`, baca `PORT`/`DATABASE_URL`/`JWT_SECRET`, lalu jalankan server (default port `3001`). |
| `api/index.ts` | Entry point produksi untuk Vercel Serverless (`hono/vercel`). |
| `src/app.ts` | Merakit aplikasi Hono (`basePath('/api/v1')`): CORS, `/health`, `/openapi.yaml`, `/docs` (Swagger UI), serta me-mount route `/auth`, `/qc-profiles`, dan `/calibrations` **hanya jika `db` tersedia**. |
| `src/middleware/auth.ts` | `requireAuth`: membaca cookie `valid_ex_token`, memverifikasi JWT (`HS256`), lalu menyimpan `userId` & `userEmail` ke konteks request. |
| `src/middleware/validate.ts` | `validateContract`: membungkus `@hono/zod-validator` agar error validasi selalu kembali HTTP `400` dengan format `ErrorResponse`. |
| `src/routes/auth.ts` | Route `/auth`: `register`, `login`, `google`, `logout`, `me`. Memetakan baris DB ke `UserProfile` agar `passwordHash` tidak pernah ikut terkirim. |
| `src/routes/qc-profiles.ts` | Route `/qc-profiles`: buat profil/versi baru (`POST /`), daftar profil versi terbaru (`GET /`), dan detail profil terbaru (`GET /:id`). |
| `src/routes/calibrations.ts` | Route `/calibrations`: simpan & evaluasi batch (`POST /`), daftar batch (`GET /`), detail (`GET /:id`), hapus (`DELETE /:id`), dan ekspor Excel per sampel (`GET /:id/samples/:sampleRowId/export`). |
| `src/lib/excel.ts` | `generateSampleAuditWorkbook`: menyusun workbook `.xlsx` di memori via `exceljs` (sheet `Summary & QC` + sheet `Curve_<Analyte>`), lengkap dengan `computeUnitConversionFactor` dan `sanitizeExcelText` (anti-CWE-1236). |
| `src/lib/crypto.ts` | Helper `hashPassword` dan `verifyPassword` (dipanggil oleh `routes/auth.ts`). |

### C. Mesin Hitung (`packages/math/src/`)

*Zero runtime dependency* dan isomorfik (dipakai di browser dan di gateway).

| File | Tanggung Jawab |
|---|---|
| `index.ts` | Pintu ekspor semua tipe dan fungsi publik `@valid-ex/math`. |
| `evaluate.ts` | Orkestrator utama `evaluateCalibration` dalam 2 pass: **Pass 1** (validasi profil QC, kurva OLS & `C_blank` per analit, soft-flag `LINEARITY_R`), **Pass 2** (evaluasi tiap `sample × analyte`, konversi unit padatan, CCV/spike/RPD, soft-flag pelanggaran QC). |
| `regression.ts` | `linearRegression` (OLS terpusat), `pearsonR`, dan `assertMinNonZeroLevels`. |
| `detection.ts` | `instrumentDetectionLimits` (LOD/LOQ instrumen) dan `toSolidConcentration` (konversi satuan eksplisit tanpa hardcode `/1000`). |
| `quantification.ts`, `criteria.ts`, `qc.ts` | Helper yang diekspor ulang oleh `index.ts` dan dipakai `evaluate.ts` untuk `inverseConcentration`, `classifyZone`, `formatReportedValue`, `validateProfile`, pemilihan band kriteria, serta hitung `ccvRecovery`, `spikeRecovery`, dan `relativePercentDifference`. |

### D. Kontrak & Database (`packages/contracts/`, `packages/db/`)

| File / Folder | Tanggung Jawab |
|---|---|
| `packages/contracts/openapi.yaml` | Spesifikasi OpenAPI 3.0+ (*Single Source of Truth* endpoint & skema data). |
| `packages/contracts/src/types.ts` | Tipe TypeScript hasil generate (`pnpm run gen:contracts`). |
| `packages/db/src/client.ts` | `createDb`: membuat pool WebSocket `@neondatabase/serverless` dan instance Drizzle ORM. |
| `packages/db/src/persist.ts` | Transaksi ACID `persistCalibrationBatch` (insert `calibrations` + `sample_rows` + `audit_logs`, batas maks 250 baris) dan `deleteCalibration` (catat audit log lalu hapus batch). |
| `packages/db/src/schema/` | Definisi tabel PostgreSQL: `users`, `qc-profiles`, `calibrations`, `sample-rows`, `audit-logs`. |

---

## 2. Empat Alur Data Utama

### Alur 1 — Simpan & Evaluasi Batch Kalibrasi (`POST /api/v1/calibrations`)

```mermaid
flowchart LR
    Web["apps/web (lib/api.ts)"] --> Auth["middleware/auth.ts"]
    Auth --> Val["middleware/validate.ts"]
    Val --> Route["routes/calibrations.ts"]
    Route --> QCTable[("qc_criteria_profiles")]
    QCTable --> Route
    Route --> Math["@valid-ex/math (evaluateCalibration)"]
    Math --> Route
    Route --> Persist["@valid-ex/db (persistCalibrationBatch)"]
    Persist --> DB[("PostgreSQL: calibrations, sample_rows, audit_logs")]
    DB --> Route
    Route --> Web
```

Langkah singkat:
1. Browser mengirim payload `CalibrationBatchRequest` dengan cookie `valid_ex_token`.
2. `requireAuth` memverifikasi JWT; `validateContract` memvalidasi payload terhadap `CalibrationBatchRequestSchema` (termasuk aturan `weight`/`volume`/`df` wajib `> 0` untuk sampel padatan dan wajib `null` untuk `blank_method`/`ccv`).
3. `calibrations.ts` mengambil **versi terbaru** profil QC milik user dari database.
4. `evaluateCalibration` menghitung regresi, LOD/LOQ, 3-zona, dan evaluasi QC (*soft-flag*: pelanggaran QC dicatat di `qcViolations`, tidak melempar error).
5. `persistCalibrationBatch` menyimpan `calibrations` (beserta `qcProfileSnapshot`), `sample_rows`, dan `audit_logs` dalam **1 transaksi ACID**.
6. Gateway membaca ulang baris tersimpan dan mengembalikan `CalibrationBatchResponse` (`201`).

---

### Alur 2 — Ekspor Laporan Excel 1 Sampel (`GET /api/v1/calibrations/:id/samples/:sampleRowId/export`)

```mermaid
flowchart LR
    Web["apps/web (calibrationsApi)"] --> Route["routes/calibrations.ts"]
    Route --> DB[("PostgreSQL: calibrations & sample_rows")]
    DB --> Route
    Route --> Excel["lib/excel.ts (generateSampleAuditWorkbook)"]
    Excel --> Buffer["Buffer .xlsx (in-memory)"]
    Buffer --> Web
```

Langkah singkat:
1. Gateway memverifikasi kepemilikan batch berdasarkan `calibrationId` + `userId`.
2. Mengambil `targetSample`, `blankSample` (`sampleType === 'blank_method'`), dan `parentSample` (bila `parentSampleId` terisi).
3. `generateSampleAuditWorkbook` membentuk workbook `.xlsx` di memori:
   - Sheet `Summary & QC` (metadata, status QC, ringkasan hasil lintas analit).
   - Sheet `Curve_<Analyte>` per analit (deret standar & referensi formula).
   - Semua teks input pengguna melewati `sanitizeExcelText` (anti-CWE-1236).
4. Gateway mengirim `Buffer` sebagai response biner `.xlsx` (`Content-Disposition: attachment`).

---

### Alur 3 — Membuat / Menaikkan Versi Profil QC (`POST /api/v1/qc-profiles`)

```mermaid
flowchart LR
    Web["apps/web (qcProfilesApi)"] --> Route["routes/qc-profiles.ts"]
    Route --> Check[("Cek nama & versi tertinggi di qc_criteria_profiles")]
    Check --> Math["@valid-ex/math (validateProfile)"]
    Math --> Insert[("Insert versi baru (v1 atau v+1)")]
    Insert --> Web
```

Hal penting yang tidak kelihatan hanya dari nama endpoint:
- Jika user mengirim `name` yang **sudah ada**, gateway **tidak menimpa** versi lama — ia memakai `id` yang sama dan menyimpan baris baru dengan `version + 1`.
- Validasi aturan band dilakukan di `@valid-ex/math` (`validateProfile`); kegagalan mengembalikan HTTP `422`.

---

### Alur 4 — Login & Akses Route Terproteksi

```mermaid
sequenceDiagram
    participant W as "apps/web (authApi)"
    participant R as "routes/auth.ts"
    participant DB as "users table"
    participant M as "middleware/auth.ts"

    W->>R: "POST /api/v1/auth/login (email, password)"
    R->>DB: "Cari user by email (lowercase)"
    DB-->>R: "Row user (cek passwordHash via verifyPassword)"
    R-->>W: "200 + Set-Cookie: valid_ex_token (HttpOnly, JWT 24 jam)"
    W->>M: "Request berikutnya (credentials: include)"
    M->>M: "Verify JWT HS256 -> set userId & userEmail"
```

---

## 3. Mau Ubah X, Mulai Buka File Mana?

- **Bentuk endpoint / DTO API:** `packages/contracts/openapi.yaml` → jalankan `pnpm run gen:contracts` → sesuaikan skema Zod di `apps/gateway/src/routes/` dan pemanggil di `apps/web/src/lib/api.ts`.
- **Rumus kalibrasi, LOD/LOQ, atau kriteria QC:** `packages/math/src/` → jalankan `pnpm run test:math`.
- **Layout atau formula Excel:** `apps/gateway/src/lib/excel.ts`.
- **Tabel, kolom, atau transaksi DB:** `packages/db/src/schema/` & `packages/db/src/persist.ts`.
- **Alur halaman / form di browser:** `apps/web/src/routes.tsx` lalu masuk ke folder `features/` terkait.

---

## 4. Catatan Teknis Kecil Saat Pembacaan Kode

Beberapa hal kecil yang terlihat saat menyusun peta ini *(hanya catatan orientasi, bukan daftar tugas)*:
- Di `packages/math/src/evaluate.ts` dan `apps/gateway/src/lib/excel.ts`, masih ada komentar `TODO` / status `WIP` lama padahal implementasinya sudah berjalan di bawah komentar tersebut.
- Di `apps/gateway/api/index.ts`, bila `JWT_SECRET` belum diset di environment, nilainya jatuh ke string kosong `''` (di `src/app.ts` fallback `'dev-fallback-secret'` hanya terpakai bila `deps.jwtSecret` bernilai `undefined`/`null`, bukan `''`).
- Di `apps/gateway/src/routes/qc-profiles.ts`, pesan `404` pada `GET /:id` masih tertulis `'QC Profile note found'`.
