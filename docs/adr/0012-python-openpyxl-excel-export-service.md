# ADR-0012: Python `openpyxl` Export Service on Vercel Python Runtime (Chart & Trendline Support)

- **Status**: Proposed *(menunggu verifikasi PoC visual di Microsoft Excel / LibreOffice sebelum menggantikan cakupan ekspor `ADR-0004`)*
- **Date**: 2026-12-30
- **Deciders**: Zidan
- **Supersedes (partial, setelah Accepted)**: Cakupan *tanpa native OpenXML chart* dan pilihan library `exceljs` pada `ADR-0004` (`docs/adr/0004-in-memory-exceljs-export-with-bounded-payload.md`), serta format ekspor per-sampel pada `ADR-0008` (`docs/adr/0008-sample-row-export.md`) — diganti menjadi **1 file `.xlsx` = 1 batch** (1 sheet `Summary & QC` + 1 sheet per analit).
- **Consulted**: `docs/INVARIANTS.md`, `docs/adr/0003-isomorphic-typescript-math-engine.md`, `docs/adr/0004-in-memory-exceljs-export-with-bounded-payload.md`, `docs/adr/0008-sample-row-export.md`, `apps/gateway/src/lib/excel.ts`, `references/Instrumentations/ICP-MS/Olah data ICP-OES.xlsx`

---

## 1. Context & Problem Statement

File referensi lab (`Olah data ICP-OES.xlsx`, sheet `Mo`) menampilkan grafik kalibrasi native Excel berupa **`scatterChart`** (`L21:Q38`) beserta tata letak laporan, *merge cell*, warna pastel, dan format angka. Pengguna menginginkan file `.xlsx` hasil ekspor `valid-ex` juga memuat **native *scatter chart* lengkap dengan garis tren (*trendline*), label persamaan regresi ($y = mx + b$), dan nilai $R^2$** agar laporan lebih mudah dibaca dan diperiksa langsung di Excel.

Keterbatasan saat ini:

1. **`exceljs` tidak mendukung pembuatan native Excel chart & trendline secara bawaan** (sesuai catatan awal `ADR-0004` yang dulu sengaja mengecualikan OpenXML chart).
2. **Paket JS pendamping (`chartsheet`) belum terverifikasi mendukung `<c:trendline>`, `<c:dispEq>`, atau `<c:dispRSqr>`** dan bukan paket mapan di registri npm.
3. **Vercel Serverless Node.js tidak menyediakan binary Python maupun `openpyxl`**, sehingga pemanggilan `child_process.spawn('python', ...)` dari gateway Node.js tidak berjalan langsung di produksi Vercel.

Berbeda dengan `ADR-0003` (yang menolak Python karena kebutuhan *zero-latency live preview* di browser), proses ekspor `.xlsx` memang sudah berjalan di backend melalui request HTTP terpisah.

---

## 2. Decision Drivers

- **Native Editable Calibration Chart:** File `.xlsx` hasil ekspor menyertakan *scatter chart*, *trendline* linear, persamaan garis, dan $R^2$ asli Excel (OpenXML `<c:trendline>`, `<c:dispEq val="1"/>`, `<c:dispRSqr val="1"/>`).
- **Template Flexibility:** Kemampuan membaca/memodifikasi file template `.xlsx` yang sudah didesain di Excel bila kelak diperlukan.
- **Deployability on Vercel:** Solusi harus berjalan native di infrastruktur Vercel tanpa bergantung pada *child process* Node → Python di container Node.js.
- **Single Source of Truth Perhitungan (`ADR-0003` & `Invariant D1–D5`):** Logika metrologi tetap eksklusif di `@valid-ex/math`; layanan Python tidak boleh menghitung ulang atau menyimpang dari aturan domain.
- **Security & Formula Integrity (`Invariant T1`):** Formula native Excel (`=SLOPE`, `=INTERCEPT`, `=STEYX`, `=IF`) dan sanitasi anti-CWE-1236 tetap wajib dipertahankan.

---

## 3. Considered Options

- **Opsi A: Tetap memakai `exceljs` saja (tanpa chart di Excel; grafik hanya di UI web)**
  - *Ditolak*: Tidak memenuhi kebutuhan pengguna untuk memiliki grafik kurva kalibrasi langsung di dalam file `.xlsx`.
- **Opsi B: `exceljs` + library injeksi chart (`chartsheet`)**
  - *Ditolak*: Dukungan `trendline`, `dispEq`, dan `dispRSqr` tidak terverifikasi; risiko perawatan tinggi pada paket kecil.
- **Opsi C: `child_process` dari Hono Node.js ke Python `openpyxl`**
  - *Ditolak untuk target Vercel*: Runtime Node.js serverless Vercel tidak membundel interpreter Python/`openpyxl` (`ENOENT`). Baru relevan bila deployment dipindah ke container/VPS Docker sendiri.
- **Opsi D: `XlsxWriter` di Vercel Python Runtime**
  - *Alternatif kuat*: Lebih hemat memori, cepat, dan sintaks dict `'trendline'` ringkas. Tidak dipilih karena bersifat *write-only* (tidak dapat membuka/mengedit template `.xlsx` maupun membaca balik output saat uji).
- **Opsi E: `openpyxl` di Vercel Python Runtime, dipanggil Hono via HTTP** (**Dipilih**)
  - Native didukung Vercel Python Runtime (`requirements.txt` / `pyproject.toml`), mampu membuat *scatter chart* dengan `Trendline(trendlineType="linear", dispEq=True, dispRSqr=True)`, serta mendukung baca/tulis template `.xlsx`.

---

## 4. Decision Outcome

1. **Runtime & Library:** Menambahkan endpoint ekspor Excel berbasis **Vercel Python Runtime** menggunakan **`openpyxl`**.
2. **Batas Tanggung Jawab (Strict Boundary):**
   - `@valid-ex/math` dan gateway Hono tetap menjadi satu-satunya pemilik validasi, perhitungan metrologi, evaluasi profil QC, dan kontrol akses (`requireAuth`).
   - Endpoint Python bertindak murni sebagai **renderer**: menerima payload JSON tervalidasi dari Hono → mengembalikan binary `.xlsx`. Python **tidak** mengulang logika statistik atau mengakses database langsung.
3. **Kepatuhan Referensi vs Aturan Domain:**
   - Layout laporan dan *scatter chart* mengacu pada `Olah data ICP-OES.xlsx` (sheet `Mo`).
   - Kesalahan rumus pada file lab lama **dilarang ditiru**: tidak boleh meng-hardcode nilai *slope* (`17330`), *intercept* (`292.67`), atau mencetak `"0.00"` untuk nilai negatif. Tetap wajib memakai formula live Excel (`=SLOPE`, `=INTERCEPT`, `=STEYX`, `=IF`), aturan 3-zona `Invariant D3`, dan sanitasi teks anti-CWE-1236 (`Invariant T1`).
4. **Kontrak & Batasan:**
   - Payload JSON antar Hono ↔ Python harus didefinisikan eksplisit (dan diuji bersama) agar tidak terjadi *schema drift*.
   - Batas 250 baris sampel (`Invariant T2`) tetap berlaku.

---

## 5. Consequences & Trade-offs

- **Positif**:
  - Mendukung native Excel *scatter chart*, *trendline* linear, persamaan garis, dan $R^2$.
  - Bisa membaca/memakai ulang file template `.xlsx` bila layout laporan berkembang.
  - Tidak mengganggu `ADR-0003`: live preview di browser tetap 100% TypeScript (`0 ms` tanpa round-trip Python).
- **Negatif / Pajak Arsitektur yang Diterima**:
  - **2 Runtime dalam 1 proyek** (Node.js + Python): menambah dependensi, konfigurasi Vercel, dan pemeliharaan dua ekosistem.
  - **Latensi & *cold start* tambahan**: permintaan ekspor melewati lompatan HTTP tambahan (Browser → Hono → Python Function → Hono → Browser).
  - **Risiko desinkronisasi kontrak & kegagalan parsial**: bila skema JSON atau deploy fungsi Python gagal/timeout, tombol ekspor `.xlsx` dapat mengembalikan `502` meski fitur lain normal.
  - **Konsumsi memori & *formula caching*:** `openpyxl` memuat seluruh pohon workbook ke RAM (lebih berat daripada `XlsxWriter`), dan baik `openpyxl` maupun `XlsxWriter` **tidak mengevaluasi ulang formula Excel** — nilai rumus dihitung saat file dibuka di Excel/LibreOffice.

---

## 6. Rencana Implementasi Bertahap & Pertanyaan Terbuka

1. **PoC terisolasi (berikutnya):** 1 skrip Python `openpyxl` menghasilkan contoh `.xlsx` (data kurva `Mo`) berisi formula live + `ScatterChart` + `Trendline` (`dispEq=True`, `dispRSqr=True`). Buka langsung di **Microsoft Excel dan LibreOffice Calc** untuk memverifikasi tampilan grafik, posisi label persamaan/$R^2$, dan hasil evaluasi rumus.
2. **Desain kontrak internal & keamanan:** menentukan format payload JSON Hono → Python, mekanisme autentikasi internal (agar endpoint Python tidak dapat dipanggil publik tanpa izin), serta penanganan timeout/error.
3. **Integrasi & transisi status:** setelah PoC lolos, integrasikan ke `apps/gateway/src/routes/calibrations.ts`, perbarui status `ADR-0012` menjadi `Accepted`, dan tandai bagian cakupan chart/library di `ADR-0004` sebagai *Superseded by ADR-0012*.
