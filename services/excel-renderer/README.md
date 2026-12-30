# `services/excel-renderer`

Layanan Python (`FastAPI` + `openpyxl`) untuk merender laporan **1 batch = 1 file `.xlsx`** dengan native Excel *scatter chart*, *trendline* linear, persamaan garis, dan $R^2$ (`ADR-0012`).

Folder ini sengaja ditaruh di `services/` (bukan `apps/`) agar tetap di luar glob workspace `pnpm` (`packages/*`, `apps/*`).

## Isi File
- `generate_report.py` — renderer murni (`stdlib` + `openpyxl`) yang menghasilkan sheet `Summary & QC` dan 1 sheet per analit lengkap dengan formula live (`=SLOPE`, `=INTERCEPT`, `=CORREL`, `=RSQ`, `=STEYX`, `=IF` 3-zona) serta sanitasi anti-CWE-1236.
- `main.py` — endpoint FastAPI (`GET /health`, `POST /render`) yang dilindungi header `X-Excel-Service-Secret`.
- `requirements.txt` — dependensi Python untuk Vercel Python Runtime.

## Environment Variable
| Nama | Wajib | Keterangan |
|---|---|---|
| `EXCEL_SERVICE_SECRET` | Ya | Secret bersama antara `apps/gateway` dan layanan ini. Bila kosong, `POST /render` mengembalikan HTTP `503` (*fail-closed*). |

## Deploy di Vercel
1. Buat project Vercel baru dari repo yang sama (`valid-ex`).
2. Set **Root Directory** = `services/excel-renderer`.
3. Isi Environment Variable `EXCEL_SERVICE_SECRET` (nilai yang sama dengan yang nanti dipakai `apps/gateway`).
4. Vercel otomatis mendeteksi FastAPI + `requirements.txt` dan entrypoint `main.py` (`app`).

## Menjalankan Lokal
```powershell
uv run --with-requirements services/excel-renderer/requirements.txt --with uvicorn uvicorn main:app --app-dir services/excel-renderer --port 8000 --reload
```

*(Integrasi dengan `apps/gateway`, pembaruan `openapi.yaml`, dan transisi dari `ADR-0008` dikerjakan pada langkah berikutnya.)*
