# Auth & Session (`useAuth` & `AuthProvider`)

Catatan alur autentikasi berbasis HttpOnly Cookie (`valid_ex_token`) dan mekanisme `AuthProvider` di `apps/web`.

---

### Hooks

File: `apps/web/src/features/auth/hooks/useAuth.tsx`

#### 1. Kenapa Pakai `AuthProvider` (React Context) + `useAuth`?
Di proyek ini, backend (`apps/gateway/src/routes/auth.ts`) menyimpan JWT di cookie **`HttpOnly`** (`valid_ex_token`). Karena JavaScript di browser (`localStorage` / `document.cookie`) tidak bisa membaca cookie tersebut:
- Frontend mengecek status login lewat `GET /api/v1/auth/me` (`authApi.me()`), yang otomatis mengirim cookie karena `credentials: 'include'` di `apps/web/src/lib/api.ts`.
- Data sesi yang sama dibutuhkan oleh banyak tempat sekaligus: `AppLayout.tsx` (guard & header user), `LoginPage.tsx`, dan `RegisterPage.tsx`.

Dengan menaruh `AuthProvider` di level paling luar (`apps/web/src/App.tsx`), membungkus `<RouterProvider router={router} />`:
```text
AuthProvider                  ← tetap hidup (tidak unmount saat pindah rute SPA)
  └── RouterProvider
        ├── /login            (LoginPage)
        ├── /register         (RegisterPage)
        └── AppLayout         ← cek user & isLoading, tetap hidup antar menu workspace
              └── <Outlet />  ← hanya bagian ini yang mount/unmount saat pindah rute
```
- `authApi.me()` hanya dipanggil **1 kali** saat aplikasi pertama kali dibuka atau halaman di-refresh (`F5`).
- Saat pindah rute lewat `<Link>` / `<NavLink>` / `navigate()`, `AuthProvider` tidak ikut unmount, sehingga tidak menembak `/auth/me` berulang kali.

---

#### 2. Hubungan `createContext`, `AuthProvider`, dan `useAuth`
Ketiganya bekerja sebagai satu rangkaian (**pipa $\rightarrow$ pengisi $\rightarrow$ pembaca**):

```text
createContext(null)        = bikin saluran/pipanya (AuthContext), default null jika di luar Provider
AuthProvider               = menjalankan state & API, lalu mengisi pipa via <AuthContext.Provider value={value}>
useAuth() (useContext)     = membaca isi value dari pipa di komponen anak + guard jika context === null
```

1. **`createContext` (`const AuthContext = createContext<AuthContextValue | null>(null)`):**
   - **Bukan state** (tidak menyimpan nilai yang berubah sendiri), melainkan membuat saluran penghubung di React.
   - Nilai `null` adalah fallback default jika ada komponen memanggil `useContext(AuthContext)` tanpa dibungkus `<AuthProvider>`.
2. **`AuthProvider` (pengelola state di parent):**
   - Menyimpan dua state asli: `user: UserProfile | null` (awal `null`) dan `isLoading: boolean` (awal `true`, menunggu `/auth/me`).
   - Merangkai `value` berisi state + aksi lalu menyiarkannya lewat `<AuthContext.Provider value={value}>{children}</AuthContext.Provider>`:
     - `user`, `isLoading`
     - `login(payload)` $\rightarrow$ panggil `authApi.login`, update `setUser(res.user)`, lempar error jika gagal agar form menampilkan `ApiError`.
     - `register(payload)` $\rightarrow$ panggil `authApi.register`, update `setUser(res.user)`.
     - `logout()` $\rightarrow$ panggil `authApi.logout()` di dalam `try ... finally { setUser(null); }` agar state lokal tetap bersih meski request gagal.
     - `clearSession()` $\rightarrow$ reset `setUser(null)` (misalnya saat endpoint lain mengembalikan `401` di tengah sesi).
   - Dibungkus sebagai komponen `AuthProvider` agar `App.tsx` tetap bersih dan semua logika auth terisolasi di `useAuth.tsx`.
3. **`useAuth()` (pembaca context):**
   - Memanggil `useContext(AuthContext)` untuk mengambil `value` dari `<AuthContext.Provider>` terdekat di atasnya.
   - Melakukan pengecekan `if (!context) throw new Error(...)`, sehingga halaman luar (`LoginPage`, `RegisterPage`, `AppLayout`) cukup memanggil `const { user, isLoading, login, logout } = useAuth();` dengan jaminan tipe `AuthContextValue` non-null dan tanpa menyentuh `setUser` langsung.

---

#### 3. Trade-off: `useState` vs `useReducer` (`dispatch`)
- **Kenapa di sini pakai `useState`:** state sesi hanya 2 field (`user` dan `isLoading`) dengan transisi sederhana (*checking* $\rightarrow$ *authenticated* / *unauthenticated*). Memakai `useReducer` (`dispatch({ type: ... })`) untuk 2 field hanya menambah boilerplate yang belum dibutuhkan sesuai skala Valid-Ex.
- **Biaya migrasi (`worst-case scenario`):**
  - Pindah `useState` $\rightarrow$ `useReducer` / Zustand / React Query: **sangat murah**, karena `useAuth()` menjadi *abstraction boundary*—cukup ubah isi `useAuth.tsx` tanpa menyentuh komponen halaman.
  - Ganti protokol auth (misal ke Google OAuth / Bearer token): di frontend cukup terlokalisasi di `lib/api.ts` dan `useAuth.tsx`; biaya terbesar ada di perubahan backend/DB.

---

#### 4. Siklus `useEffect`, Mount/Unmount, dan Flag `cancelled`

```ts
useEffect(() => {
  let cancelled = false;

  authApi
    .me()
    .then((profile) => {
      if (!cancelled) setUser(profile);
    })
    .catch(() => {
      if (!cancelled) setUser(null);
    })
    .finally(() => {
      if (!cancelled) setIsLoading(false);
    });

  return () => {
    cancelled = true;
  };
}, []);
```

- **Saat Mount** (komponen pertama kali dipasang ke DOM):
  1. Nilai awal `user = null`, `isLoading = true` datang dari `useState`.
  2. `useEffect` (dengan dependency `[]`) menjalankan `authApi.me()` secara asinkron dan menyerahkan fungsi `() => { cancelled = true; }` ke React untuk **disimpan** (belum dijalankan).
  3. Saat server membalas, `.then` / `.catch` / `.finally` memperbarui `user` dan `isLoading`.
- **Saat Unmount** (komponen dicabut dari DOM — saat pindah rute, conditional render jadi `false`, tab ditutup, atau simulasi *mount $\rightarrow$ unmount $\rightarrow$ remount* milik `<StrictMode>` di `apps/web/src/main.tsx` saat development):
  - React menjalankan fungsi cleanup yang tadi disimpan sehingga `cancelled = true`.
- **Tujuan `if (!cancelled)`**:
  - Jika server membalas **setelah** komponen sempat di-unmount (misal request ke-1 pada `<StrictMode>`, atau user pindah halaman cepat pada hook fetch di halaman lain), callback tidak memanggil `setUser` / `setIsLoading` dari request yang sudah basi.
  - *Catatan praktis:* untuk `AuthProvider` di root, secara fungsional di production efeknya minimal karena `AuthProvider` baru unmount saat tab ditutup; pola ini terutama penting di development `<StrictMode>` dan untuk hook per-halaman (`useCalibrationList`, `useCalibrationDetail`) yang sering unmount saat pindah halaman.

---

#### 5. Alur Route Guard & Memori `useLocation` (`AppLayout.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`)
1. **`AppLayout.tsx` (halaman terproteksi):**
   - `isLoading === true` $\rightarrow$ tampilkan `Checking session...` (jangan redirect sebelum `/auth/me` selesai, agar user yang sudah login tidak terlempar saat refresh).
   - `if (!user)` $\rightarrow$ `<Navigate to="/login" replace state={{ from: location }} />`:
     - **Route Guard:** karena `isLoading` sudah `false` dan `user` tetap `null`, akses ke layout workspace langsung dihentikan dan dialihkan ke `/login`.
     - **`replace`:** mengganti entry halaman terproteksi di riwayat browser dengan `/login`, supaya tombol **Back** tidak memicu loop balik ke halaman terproteksi lalu dilempar ke `/login` lagi.
     - **`location` (`useLocation()`) & `state={{ from: location }}`:** `location` berisi object URL yang tadinya sedang coba diakses user (misal `{ pathname: '/qc-profiles', search: '' }`). Prop `state={{ from: location }}` menitipkan alamat asal tersebut secara internal di riwayat navigasi React Router ke `/login` tanpa mengotori URL dengan query parameter.
   - `user` ada $\rightarrow$ tampilkan `user.name`, `user.email`, inisial, `authProvider`, dan sambungkan Sign Out ke `logout()`.
2. **`LoginPage.tsx` & `RegisterPage.tsx` (halaman publik):**
   - Di `LoginPage.tsx`, `useLocation()` dipanggil lagi untuk **mengambil kembali memori titipan** lewat `location.state`, lalu `getSafeRedirectPath(location.state)` (di `useAuth.tsx`) mengekstrak URL asalnya (default fallback `'/calibrations'` jika user langsung membuka `/login`).
   - Jika `!isAuthLoading && user` (atau setelah login sukses) $\rightarrow$ otomatis diarahkan kembali ke `redirectPath` tersebut (misal balik ke `/qc-profiles` yang tadi coba dibuka sebelum login).
   - Error dari backend ditampilkan lewat helper `getAuthErrorMessage(err)` yang membaca `ApiError`.

---

#### 6. Stabilitas Referensi Fungsi: `useCallback` vs `useState` vs `useMemo`

Di `AuthProvider`, fungsi `login`, `register`, `logout`, dan `clearSession` dibungkus `useCallback(..., [])`. Hook ini **bukan** pengganti `useState`.

| Hook | Yang Disimpan | Memicu Re-render? | Peran di `useAuth.tsx` |
| :--- | :--- | :--- | :--- |
| **`useState`** | **Data** yang berubah (`user`, `isLoading`) | **Ya** | Menyimpan state sesi aktif |
| **`useCallback`** | **Referensi fungsi** (`fn`) itu sendiri | **Tidak** | Menjaga alamat memori fungsi aksi tetap sama antar render |
| **`useMemo`** | **Nilai hasil eksekusi** fungsi | **Tidak** | Meng-cache object `value` Context agar stabil |

Secara teknis di React, `useCallback(fn, deps)` setara dengan `useMemo(() => fn, deps)`.

##### a. Apa maksud "referensi baru di memori" dan apakah fungsi biasa tetap jalan?
- **Fungsi biasa tanpa `useCallback` tetap 100% jalan saat dipanggil** (misalnya saat dioper ke `LoginPage` untuk `onSubmit`).
- Masalahnya bukan soal jalan atau tidak, melainkan soal **perbandingan identitas (`===`)** di JavaScript:
  ```js
  const fn1 = () => {};
  const fn2 = () => {};
  fn1 === fn2; // false — dua fungsi terpisah di alamat memori berbeda
  ```
- Setiap kali `AuthProvider` re-render, fungsi biasa di dalamnya dibuat ulang di alamat baru (`fnRender1 !== fnRender2`), lalu fungsi lama dibuang. Dengan `useCallback(..., [])`, React mengembalikan referensi yang sama (`fnRender1 === fnRender2`) selama komponen masih *mounted* dan dependency array tidak berubah.
- `useCallback` **tidak** menyimpan fungsi selamanya sepanjang situs dibuka—ketika komponen pemiliknya *unmount*, cache-nya ikut dilepas dari memori.
- Fungsi yang di-`export` di luar komponen (misal `authApi.login`, `getAuthErrorMessage`) otomatis dibuat sekali tanpa perlu `useCallback`. Fungsi `login`/`logout` harus di dalam `AuthProvider` karena perlu mengakses `setUser` dari `useState` (dan `setUser` dijamin React selalu stabil referensinya sehingga dependency `useCallback` cukup `[]`).

##### b. Kenapa tetap penting di `AuthProvider`? (Contoh bug `useEffect`)
1. **Menjaga `useMemo` untuk `value` Context**: Tanpa `useCallback`, `login`/`logout` berubah di setiap render sehingga `useMemo(..., [user, isLoading, login, ...])` ikut membuat object `value` baru setiap render.
2. **Mencegah `useEffect` jalan ulang tanpa alasan / *infinite loop*** di komponen lain:
   ```tsx
   useEffect(() => {
     calibrationsApi.list().catch((err) => {
       if (err instanceof ApiError && err.status === 401) {
         clearSession();
       }
     });
   }, [clearSession]);
   ```
   Jika `clearSession` tidak dibungkus `useCallback` lalu `AuthProvider` re-render, `clearSessionLama !== clearSessionBaru` membuat React di `CalibrationListPage` mengira dependency berubah $\rightarrow$ menembak ulang `GET /api/v1/calibrations` tanpa alasan (atau memicu *infinite loop* jika effect itu memicu render ulang di `AuthProvider`).

##### c. Kapan `useCallback` **tidak** perlu dipakai?
Jika fungsi hanya dipakai untuk event handler UI lokal (`handleSubmit` di `LoginPage.tsx`, `handleLogout` di `AppLayout.tsx`) dan **tidak** masuk ke dependency array `useEffect`/`useMemo` maupun props komponen `React.memo`, cukup pakai fungsi biasa tanpa `useCallback`.
