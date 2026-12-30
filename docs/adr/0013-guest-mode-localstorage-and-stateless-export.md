# ADR-0013: Single-Deployment Guest Mode (Optional Login) with `localStorage` Drafts & Stateless Export Proxy

- **Status**: Accepted *(keputusan arsitektur; implementasi kode menyusul bertahap)*
- **Date**: 2026-12-30
- **Deciders**: Zidan
- **Consulted**: `docs/INVARIANTS.md`, `docs/math_audit_backlog.md`, `docs/adr/0003-isomorphic-typescript-math-engine.md`, `docs/adr/0009-httponly-cookie-jwt-auth.md`, `docs/adr/0012-python-openpyxl-excel-export-service.md`, `apps/web/src/shared/components/AppLayout.tsx`, `apps/web/src/features/qc/previewQcProfiles.ts`, `apps/gateway/src/app.ts`

---

## 1. Context & Problem Statement

Sebelumnya muncul pertimbangan memecah `valid-ex` menjadi **2 deployment terpisah** (project publik *stateless* via flag `VITE_APP_MODE=stateless` vs project *full-stack* dengan DB PostgreSQL).

Setelah meninjau alur kerja yang diinginkan, kebutuhan sebenarnya adalah **1 deployment** yang memungkinkan pengunjung langsung mencoba dan memakai `valid-ex` **tanpa login wajib**, sementara **login bersifat opsional** khusus untuk menyimpan riwayat batch ke database PostgreSQL, memakai profil QC tersimpan, dan memanfaatkan *audit trail* (`integrity.sql`).

Selain itu, karena ekspor `.xlsx` memakai `services/excel-renderer` (`ADR-0012`) yang dilindungi `EXCEL_SERVICE_SECRET`, rahasia tersebut **dilarang** berada di kode browser (`apps/web`).

---

## 2. Decision Drivers

- **Zero Friction Entry:** Pengunjung/analis dapat langsung menginput data, melihat hasil `@valid-ex/math` (`0 ms`), dan mengekspor `.xlsx` tanpa membuat akun.
- **Kesederhanaan Operasional:** 1 URL / 1 project frontend di Vercel lebih ringan dirawat dibanding 2 project web terpisah.
- **Secret Protection:** `EXCEL_SERVICE_SECRET` wajib tetap berada di server (gateway), tidak pernah dikirim ke browser.
- **Kejujuran Klaim Privasi & Audit:** Tidak mengklaim *zero-upload* atau *immutable audit trail* pada fitur mode tamu yang melewati server render Python atau tersimpan di `localStorage`.

---

## 3. Considered Options

- **Opsi A: 2 Deployment Terpisah (`VITE_APP_MODE=stateless` vs `full`)**
  - *Kelebihan*: Isolasi keras (project publik bahkan tidak memegang `DATABASE_URL`).
  - *Ditolak*: Menambah overhead pemeliharaan 2 URL/konfigurasi Vercel sementara kebutuhan utamanya adalah akses opsional login di satu aplikasi.
- **Opsi B: 1 Deployment — *Guest Mode* (Login Opsional) + `localStorage` + Proxy Ekspor Stateless** (**Dipilih**)
  - *Kelebihan*: Satu codebase, satu URL; pengguna tamu bisa langsung bekerja dan menyimpan draft + profil QC lokal di `localStorage`; login tetap membuka persistensi PostgreSQL & *audit trail*.

---

## 4. Decision Outcome

1. **Akses Tanpa Login (*Guest Mode*):**
   - `AppLayout.tsx` dan `routes.tsx` tidak lagi memaksa redirect `/login` untuk halaman kerja kalkulator & profil QC.
   - Kalkulasi dan evaluasi QC dijalankan langsung di browser via `@valid-ex/math` (`evaluateCalibration`).
   - Fitur simpan permanen ke PostgreSQL dan riwayat lintas perangkat tetap berada di balik tombol **Login** opsional (`HttpOnly` cookie JWT `valid_ex_token`, `ADR-0009`).
2. **Penyimpanan Sementara di `localStorage` (Guest Only):**
   - Draft batch yang belum diekspor dan profil QC lokal (dimulai dari `PREVIEW_QC_PROFILES`) disimpan di `localStorage`.
   - **Guardrail wajib:** setiap key `localStorage` harus menyertakan **`schemaVersion`** dan parsing dibungkus `try/catch` (fallback aman + peringatan bila korup atau versi skema berubah).
   - UI wajib menampilkan keterangan jujur bahwa data mode tamu tersimpan lokal di browser ini saja (tidak tersinkron, bukan *audit trail* permanen/immutable).
3. **Proxy Ekspor *Stateless* di `apps/gateway`:**
   - Menambahkan endpoint `POST /api/v1/export-stateless` di **luar** blok `if (deps.db)` (tanpa auth cookie, tanpa akses DB).
   - Gateway memvalidasi payload (`BatchExportRequest`, batas maks. 250 baris, `Invariant T2`), menyisipkan header `X-Excel-Service-Secret` dari env server, dan meneruskan ke `services/excel-renderer` (`ADR-0012`).
   - Wajib memasang batas ukuran payload & *rate limiting* karena endpoint terbuka ke publik.
   - Endpoint DB (`/calibrations`, `/qc-profiles`) tetap terpisah dan wajib melewati `requireAuth`.
4. **Label Privasi Resmi:**
   - Mode tamu diklaim sebagai ***stateless / zero DB retention*** (data tidak disimpan ke database) — **bukan** *zero-upload*, karena JSON tetap melintasi RAM gateway & fungsi Python saat merender `.xlsx`.

---

## 5. Consequences & Trade-offs

- **Positif**:
  - Pengguna baru langsung bisa mencoba fitur inti & ekspor `.xlsx` tanpa hambatan registrasi.
  - Cukup 1 deploy frontend/gateway; pengembangan fitur DB tetap dapat ditunda tanpa menghambat rilis fitur *guest*.
- **Negatif / Risiko yang Disadari**:
  - **Kehilangan data lokal:** `localStorage` (umumnya ~5 MB per origin) terikat pada 1 browser/perangkat dan hilang jika *site data* dihapus atau memakai *Incognito*.
  - **Permukaan abuse publik:** `POST /api/v1/export-stateless` dapat dipanggil tanpa login sehingga berisiko membebani kuota fungsi Vercel Python bila tanpa *rate limiting*.
  - **Gateway tetap memegang `DATABASE_URL`:** tidak se-terisolasi deployment 2 project terpisah; keamanan batas guest vs DB bergantung pada pemisahan tegas route/middleware di `apps/gateway`.

---

## 6. Rencana Implementasi Bertahap

1. Kontrak & backend: definisikan `POST /api/v1/export-stateless` di `packages/contracts/openapi.yaml` + implementasikan handler proxy *stateless* di `apps/gateway` (termasuk env `EXCEL_SERVICE_URL` & `EXCEL_SERVICE_SECRET` + batas ukuran/*rate limit*).
2. Penyimpanan lokal: buat adapter `localStorage` ber-versi (`schemaVersion`) di `apps/web` untuk draft batch & profil QC tamu.
3. UI *Guest Mode*: perbarui `AppLayout.tsx` dan `routes.tsx` agar tamu langsung masuk ke kalkulator, dengan tombol **Login** opsional untuk akses simpan DB & riwayat.
4. Uji end-to-end lokal bersama `services/excel-renderer`, lalu deploy ke Vercel.
