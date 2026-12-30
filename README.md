# valid-ex

Aplikasi web untuk kalibrasi statistik, diagnostik residu, dan ekspor laporan Excel berformula native bagi kimia analitik (target ISO/IEC 17025 & EURACHEM).

## Struktur Monorepo

Workspace dikelola dengan `pnpm` (`packages/*` dan `apps/*`):

- `apps/web/` (`@valid-ex/web`) — Frontend React + TypeScript + Vite (DataGrid, grafik kalibrasi, pratinjau instan).
- `apps/gateway/` (`@valid-ex/gateway`) — Backend API Hono (Node.js / Vercel Serverless) untuk autentikasi, profil QC, persistensi, dan ekspor `.xlsx` via `exceljs`.
- `packages/math/` (`@valid-ex/math`) — Mesin hitung statistik & metrologi murni TypeScript (0 *runtime dependency*, isomorfik untuk browser dan server).
- `packages/db/` (`@valid-ex/db`) — Skema tabel, migrasi Drizzle ORM, dan koneksi PostgreSQL (`@neondatabase/serverless` WebSocket pool).
- `packages/contracts/` (`@valid-ex/contracts`) — Kontrak OpenAPI 3.0+ (`openapi.yaml`) sebagai *Single Source of Truth* dan tipe TypeScript hasil generate.
- `docs/` — Arsitektur, invariants, catatan audit/ringkasan, dan ADR (`0001`–`0011`).

## Prasyarat

- Node.js `>= 20`
- `pnpm`

## Variabel Environment

Salin/siapkan file `.env` di root repo (atau di folder paket terkait; `apps/gateway/src/server.ts` dan `packages/db/drizzle.config.ts` otomatis membaca `.env` lokal lalu `../../.env`). **Jangan pernah commit nilai rahasia ke Git.**

| Nama Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya (untuk fitur DB/API penuh) | Connection string PostgreSQL. Tanpa ini, `/auth`, `/qc-profiles`, dan `/calibrations` tidak di-mount; hanya `/health`, `/openapi.yaml`, dan `/docs` yang aktif. |
| `JWT_SECRET` | Wajib di produksi | Secret penandatanganan cookie JWT `valid_ex_token` (di lokal memiliki fallback `'dev-fallback-secret'`). |
| `PORT` | Tidak | Port backend lokal (default: `3001`). |
| `NODE_ENV` | Tidak | Bila bernilai `'production'`, flag `secure` cookie autentikasi diaktifkan. |
| `VITE_API_BASE_URL` | Tidak | Base URL API di frontend (default: `/api/v1`). |

## Menjalankan di Lokal

1. Instal dependensi dari root repo:

   ```bash
   pnpm install
   ```

2. *(Bila menyiapkan database baru)* jalankan migrasi skema:

   ```bash
   pnpm --filter @valid-ex/db db:migrate
   ```

3. Jalankan backend dan frontend di dua terminal terpisah:

   ```bash
   # Terminal 1 — API Gateway (http://localhost:3001/api/v1)
   pnpm --filter @valid-ex/gateway dev

   # Terminal 2 — Web UI (http://localhost:3000, proxy /api -> localhost:3001)
   pnpm run dev:web
   ```

Endpoint bantu saat gateway berjalan:
- `GET /api/v1/health` — cek status server
- `GET /api/v1/openapi.yaml` — kontrak OpenAPI mentah
- `GET /api/v1/docs` — dokumentasi API interaktif (Swagger UI)

## Perintah Utama

| Perintah | Fungsi |
|---|---|
| `pnpm test` | Menjalankan skrip `test` di paket yang memilikinya (`@valid-ex/math`, `@valid-ex/db`, `@valid-ex/gateway`) |
| `pnpm run test:math` | Menjalankan unit test `@valid-ex/math` saja |
| `pnpm run typecheck` | Cek tipe TypeScript di semua paket (`pnpm -r typecheck`) |
| `pnpm run gen:contracts` | Generate ulang `packages/contracts/src/types.ts` dari `openapi.yaml` |
| `pnpm run dev:web` | Menjalankan dev server `@valid-ex/web` |
| `pnpm --filter @valid-ex/web build` | Build produksi frontend (`tsc -b && vite build`) |
| `pnpm --filter @valid-ex/db db:generate` | Generate file migrasi SQL baru dari skema Drizzle |
| `pnpm --filter @valid-ex/db db:migrate` | Terapkan migrasi SQL ke database |
| `pnpm run format` / `format:check` | Format / cek format file dengan Prettier |

## Peta Bacaan Selanjutnya

- [AGENTS.md](AGENTS.md) — aturan monorepo, batasan runtime, dan ringkasan invariant proyek.
- [docs/CONTEXT.md](docs/CONTEXT.md) — gambaran besar arsitektur dan alur sistem.
- [docs/INVARIANTS.md](docs/INVARIANTS.md) — aturan wajib yang tidak boleh dilanggar lintas lapisan.
- [docs/adr/](docs/adr/) — catatan keputusan arsitektur (`ADR-0001` s.d. `ADR-0011`).
- [packages/contracts/openapi.yaml](packages/contracts/openapi.yaml) — kontrak endpoint dan skema request/response API.
