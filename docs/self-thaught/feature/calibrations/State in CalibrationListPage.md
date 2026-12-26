
- `batches` --> `useState<CalibrationListItem[]>
```javascript
  type CalibrationListItem = {  
id: string;  
title: string;  
instrument: "ICP-MS" | "ICP-OES" | "AAS" | "HPLC" | "GC-MS";  
qcStatus: "INVALID_QC" | "PASSED";  
createdAt: string;  
}
```
- `searchTerm` --> `useState`
## Desain ui
```text
# Desain UI (Detail): Analytical Batch History (CalibrationListPage)

1. Tujuan
   Menampilkan daftar riwayat batch kalibrasi agar analis bisa mencari,
   membuka detail, membuat batch baru, atau menghapus batch.

2. Tata letak kasar
   [Judul: Analytical Batch History]              [+ New Batch]
   ------------------------------------------------------------
   [Search: batch title or instrument...]              Total: N
   ------------------------------------------------------------
   Batch Title | Instrument | QC Status | Run Date | [Hapus]

3. Aturan data & tampilan per kolom
   - Urutan default : [TBD — di kode sekarang mengikuti urutan array;
                       putuskan: terbaru di atas?]
   - Total: N       : jumlah baris YANG TAMPIL setelah filter,
                      bukan total seluruh batch di database
   - Batch Title    : tautan ke /calibrations/:id
   - Instrument     : teks apa adanya dari data
   - QC Status      : [TBD — cek tipe lengkap CalibrationListItem di @/lib/api]
                      saat ini PASSED (hijau) & selain itu dianggap INVALID_QC
                      (kuning) — putuskan tampilan jika ada status lain
   - Run Date       : format en-GB (DD MMM YYYY, HH:mm);
                      jika tanggal tidak valid, tampilkan string aslinya
   - Kolom aksi     : ikon hapus punya aria-label berisi judul batch
                      (mis. "Delete batch <title>")

4. Aksi user → perilaku pasti
   - Klik "New Batch"
     → pindah ke /calibrations/new
   - Ketik di Search
     → saring lokal berdasarkan title ATAU instrument (tidak peka huruf besar/kecil)
     → [TBD] spasi di awal/akhir di-trim atau tidak? (sekarang belum di-trim)
   - Klik judul batch
     → pindah ke /calibrations/:id
   - Klik ikon hapus
     → muncul konfirmasi yang menyebut nama batch & peringatan hapus sampel (CASCADE)
     → jika batal: tidak ada perubahan
     → jika setuju:
       - versi sekarang: langsung hapus dari state lokal
       - [TBD saat pakai API]: kunci tombol selama request hapus berjalan;
         jika server menolak/gagal, baris tetap ada (atau dikembalikan) + tampilkan error

5. Kondisi layar (UI states)
   - Ada data             → tampilkan tabel (jika sempit, tabel bisa di-scroll horizontal)
   - Kosong total         → pesan "No analytical batches yet" + tombol "Create New Batch"
   - Kosong karena filter → pesan berisi kata kunci pencarian + tombol "Clear Search"
                            (klik "Clear Search" mengosongkan input & mengembalikan semua baris)
   - Loading (saat API)   → [TBD] skeleton tabel / spinner di area tabel
   - Error (saat API)     → [TBD] pesan gagal + tombol coba lagi;
                            untuk gagal hapus: jangan hapus baris dari layar
```
