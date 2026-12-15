# Catatan Pengembangan & Pedoman Wajib Sebelum Update — SIM-Nilai PKL SMK (Apps Script + Multi-HTML)

> **ATURAN WAJIB SEBELUM MELAKUKAN UPDATE:**
> 1. **BACA FILE INI PERTAMA KALI** sebelum mengubah kode backend (`backend-gas/`), frontend (`frontend-src/`), atau konfigurasi deployment apa pun.
> 2. **SELALU PERBARUI** `Catatan.md`, `Petunjuk.md`, dan `README.md` setiap kali terjadi penambahan fitur, perubahan skema sheet, perubahan URL `/exec`, atau perbaikan bug agar dokumentasi selalu sinkron dengan kondisi produksi.
> 3. **JANGAN** mengedit langsung file hasil kompilasi di `frontend/*.html` atau `docs/*.html`. Selalu edit di `frontend-src/` lalu jalankan `node scripts/build-frontend.mjs` agar seluruh 27 file di `frontend/` dan `docs/` sinkron 100%.

---

## 1. Identitas Infrastruktur Produksi Aktif

| Komponen | Nilai Aktif |
| :--- | :--- |
| **Google Spreadsheet Database (19 Sheet)** | `1jEXIysMoRSsctJIoGyM3rnwtZ2us4ZO9A7yzqOlIAnQ` |
| **Google Apps Script Project ID** | `1THEWg_axk7e8zqUbN2P-E2JUoTopHRYN2yHho4z13tPNsQA_Y5wcwJ3j` |
| **Deployment ID Aktif (`@3`)** | `AKfycbxbw-ZMyIl1AJ5Ve_ZCgOKiX6YL8zObif1iMRdYo1FbgCsUFNXqWYu3lSaBzwaPgUs5` |
| **Web App URL (`/exec`)** | `https://script.google.com/macros/s/AKfycbxbw-ZMyIl1AJ5Ve_ZCgOKiX6YL8zObif1iMRdYo1FbgCsUFNXqWYu3lSaBzwaPgUs5/exec` |
| **Folder Upload Google Drive** | `1hSIuwB4JjVVROR7eq-WArp_1TumJVoCD` (subfolder otomatis: `avatars`, `signatures`, `branding`, `submissions`) |
| **Logo Default Sekolah (Drive ID)** | `1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-` |
| **Kop Surat Default Sekolah (Drive ID)** | `1vJK6bToB_nc631DX6leYeLRJpwzg8jMy` |
| **Repositori GitHub** | `https://github.com/01dell18-gif/18.-App-Guru-Instruktur-PKL-Apps-Script.git` |
| **URL Hosting GitHub Pages** | `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script` |
| **Zona Waktu Standar** | `Asia/Singapore` (WITA, UTC+8) |

---

## 2. Arsitektur & Peta File Proyek

### A. Backend Google Apps Script (`backend-gas/` — 13 file)
1. `appsscript.json` — Runtime V8, timezone `Asia/Singapore`, `webapp: { executeAs: "USER_DEPLOYING", access: "ANYONE_ANONYMOUS" }`, OAuth scopes (`spreadsheets`, `drive`, `script.external_request`).
2. `Config.gs` — ID Google Workspace target, 19 skema kolom `SHEET_SCHEMAS`, validator URL/tanggal, `todayWitaStr_()`, `formatDateYmdSafe_()`.
3. `Database.gs` — `setupSheets()`, `withScriptLock_()` (25s + `BYPASS_SCRIPT_CACHE_`), dual-layer cache (`DB_CACHE_` per-eksekusi + **`CacheService` terversi per sheet dengan chunking 90KB × 3, TTL 5 menit** & invalidasi otomatis version-bump di setiap mutasi), CRUD atomik (`dbGetAll_`, `dbFindById_`, `dbInsert_`, `dbInsertMany_`, `dbUpdateById_`, `dbDeleteWhere_`, `dbReplaceAllRows_`), `SystemSettings` helpers, `recordAuditLog_()` + `pruneAuditLogs_()`.
4. `DriveStorage.gs` — Upload Data URI ke Google Drive (`uploadDataUriToDrive_`), **verifikasi Magic Bytes biner nyata** (`verifyFileMagicBytes_`), tolak SVG/HTML, dan konversi gambar Drive ke Base64 (`getDriveImageAsDataUri_`) untuk ekspor Word `.doc` offline.
5. `Auth.gs` — `APP_SECRET` (`PropertiesService`), salted iterative SHA-256 password hashing (`sha256_v1:`), SHA-256 CTR + HMAC-SHA256 Encrypt-then-MAC untuk PIN 6-digit & Gemini API Key, HMAC-SHA256 cross-origin bearer tokens (Teacher 7 hari, AI Gate 2 jam, DUDI 12 jam, Murid 12 jam), rate-limiter `CacheService`, RBAC guards, `getFinalizedStudentMap_()` (`O(1)`), proteksi `423 Locked`.
6. `Presets.gs` — 28 Preset Rubrik Resmi 2026 verbatim untuk 8 Konsentrasi Keahlian SMK + `CONCENTRATION_OPTIONS` + `PROFIL_LULUSAN_OPTIONS`.
7. `Scoring.gs` — Mesin skor biner 0/1 tanpa pembulatan ganda, `buildConsolidationContext_()` (`O(1)` shared maps), `getStudentConsolidation_()`, `getAllStudentConsolidations_()`, `matchTeacherObjectivesForDudi_()`, auto-deskripsi non-kontradiktif, validasi 4 jenis tugas murid 2026, `getStudentPortfolioBundle_()`, `getAdminPortalDirectory_()`.
8. `ModulesAI.gs` — Auto-discovery model Gemini, `testGeminiConnection_()`, generator deskripsi rapor (Lokal & Gemini AI), generator Modul Ajar PKL 6 Bulan (Lokal 8 profil jurusan & Gemini AI dengan failover + snapshot `objectives` terkunci).
9. `HandlersCore.gs` — Auth, Profil, Konfigurasi KKM, Dashboard, Murid, Penempatan TRS, Penilaian TP Guru, Absensi/Finalisasi, Review Tugas, Mitra DUDI.
10. `HandlersCurriculum.gs` — Rubrik TP, 28 Preset (`loadPreset`, `syncPreset`, `duplicateRubricToDudi`), Modul Ajar 6 Bulan, Direktori Portal, 5 Laporan Cetak/Word, `getImagesAsDataUri`, `uploadFile`.
11. `HandlersAdminAndPortals.gs` — Panel Admin, Pengaturan Sistem, Reset Data Sekolah Aman, Gerbang Kunci API AI, Master Database (Murid/Guru/DUDI + Claim Guru), Portal DUDI, Portal Murid, `adminImportFullMigration`.
12. `SeedData.gs` — `setupDanSeedAwal()` (inisialisasi 19 sheet + data contoh referensi 2026).
13. `Code.gs` — Router `doGet`, `doPost`, `handleRpcRequest` (Dual-Host), serta `batch` API (`handleBatchCalls_`, maksimal 6 sub-aksi per panggilan dengan `DB_CACHE_` bersama, tolak nested batch `400`).

### B. Skema 19 Sheet Database di Google Spreadsheet
`SystemSettings`, `Teachers`, `AssessmentConfigs`, `DudiPartners`, `Students`, `Placements`, `LearningObjectives`, `Indicators`, `Assessments`, `AssessmentDetails`, `AttendanceAndFinalNotes`, `AuditLogs`, `TeachingModules`, `StudentLogbooks`, `StudentTaskSubmissions`, `MasterStudents`, `MasterTeachers`, `MasterDudis`, `MasterDudiAssignments`.

### C. Frontend Modular → 27 File HTML Mandiri
- Sumber edit tunggal: `frontend-src/shared/styles.css`, `frontend-src/shared/runtime.js`, dan `frontend-src/pages/*.js`.
- Target kompilasi otomatis oleh `node scripts/build-frontend.mjs`:
  - `frontend/` (27 file `.html` + `.nojekyll`)
  - `docs/` (27 file `.html` + `.nojekyll` — untuk GitHub Pages Branch `main` → `/docs` dan GitHub Actions)
  - `index.html` & `.nojekyll` di root (redirect otomatis ke `./docs/index.html` menjaga query/hash bila GitHub Pages disetel ke `/ (root)`)

---

## 3. 12 Invarian Kritis yang WAJIB Dijaga Saat Update

1. **Pemisahan Ketat `ADMIN ≠ TEACHER`**: Akun `ADMIN` adalah Administrator Sekolah, bukan Guru Pembimbing. `ADMIN` dilarang muncul di picker Guru Pembimbing, dilarang menjadi `teacherId` pemilik murid/DUDI (`400`), dan dilarang ditarik oleh `adminSyncLiveMasterTeachers`.
2. **Isolasi Kepemilikan DUDI–Murid**: Pada `createStudent`, `createPlacement`, dan `updatePlacement`, `dudi.teacherId` WAJIB sama dengan `student.teacherId` (berlaku ketat bahkan saat Admin yang menginput).
3. **Proteksi Kunci Finalisasi (`423 Locked`)**: Murid yang sudah difinalisasi (`finalizedAt !== ""`) tidak boleh diubah biodata/penempatan/nilai/rubriknya atau dihapus (termasuk bulk delete & penghapusan DUDI terkait) sampai kunci dibuka secara eksplisit (`UNLOCK`).
4. **Anti-Kebocoran Kunci Jawaban Murid**: `handleStudentMe_` WAJIB menghapus properti `expectedAnswer` dari setiap item `asesmenMandiri` di sisi server sebelum dikirim ke browser Murid.
5. **Proteksi Tugas Murid `REVIEWED` (`409 Conflict`)**: Tugas murid yang sudah disetujui Guru (`REVIEWED`) tidak dapat disunting maupun dihapus oleh murid.
6. **Validasi Magic Bytes & Anti-SVG pada Upload Drive**: Seluruh unggahan file wajib melewati pengecekan magic bytes biner nyata (`verifyFileMagicBytes_`) dan menolak keras SVG/HTML/JS.
7. **Deduplikasi TP Guru Wajib Cek `concentration`**: Pada `loadPreset` dan `syncPreset`, TP `TEACHER` (`dudiId = ""`) wajib dideduplikasi berdasarkan pasangan `(title, concentration)` karena 5 jurusan memiliki judul `GURU1` yang identik.
8. **Skor Biner 0/1 Tanpa Pembulatan Ganda**: Rerata penugasan & agregasi lintas TP selalu dihitung dari skor mentah (`calculateTaskScoreRaw_`), dibulatkan sekali di tahap tampilan akhir — konsisten 100% antara Dashboard Guru, Detail Murid, dan Portal DUDI (`handleDudiStudents_`).
9. **Isolasi Catatan Instruktur TRS**: Catatan akhir instruktur disimpan per `Placement` (`placement.instructorNote`), bukan menimpa satu kolom global, lalu dikomposisikan otomatis pada konsolidasi.
10. **Konsistensi Zona Waktu WITA (`Asia/Singapore`)**: Gunakan `todayWitaStr_()` / `formatDateYmdSafe_()` di backend dan `SIM.todayLocalIso()` di frontend; jangan pernah pakai `new Date().toISOString().slice(0,10)` untuk tanggal hari ini.
11. **Standar UI, Privasi & Reset Aman**:
    - Tidak boleh ada hint password/PIN demo di Beranda, Login, maupun Portal.
    - Kartu profil sidebar hanya menampilkan Role Badge + Nama (tanpa nama sekolah/NIP).
    - Border input `1.5px solid #7ea6b5`; saat Kop Surat gambar aktif jangan duplikasi teks nama sekolah.
    - Urutan tugas murid Panduan 2026: `1. Asesmen Mandiri B/S` → `2. Job Sheet` → `3. Jurnal Refleksi` → `4. Alur Bisnis & Wirausaha`. Toggle `Upload Drive ⇄ URL` wajib memakai DOM show/hide (jangan me-render ulang form). Radio Asesmen Mandiri baru tidak boleh pre-checked `BENAR`.
    - Reset Data Sekolah Aman wajib meminta Sandi Admin + ketik `HAPUS DATA`, dan selalu mempertahankan seluruh akun `ADMIN`, `AssessmentConfig` milik Admin, dan seluruh `SystemSettings`.
12. **Keamanan Repositori Publik**: Folder `referensi/`, file `*.db`, `.env*`, dan `.clasprc.json` WAJIB tetap masuk `.gitignore` dan tidak boleh di-commit ke GitHub.

---

## 4. Riwayat Pekerjaan & Versi (Changelog)

### v2.2 — Fast Database Cache + Batch API + Mobile Bottom Nav + Minimalist Flat Morph UI (GAS `@3`)
- **Backend Fast Cache & Flexible API**:
  - Menambahkan **Cross-Request Versioned `CacheService`** di `Database.gs` (`readCachedSheetRows_` & `writeCachedSheetRows_` dengan chunking 90 KB × maks 3 chunk per sheet, TTL 5 menit, bypass aman di dalam `withScriptLock_`, serta `bumpSheetCacheVersion_` otomatis pada setiap insert/update/replace/setup).
  - Menambahkan endpoint **`batch`** di `Code.gs` (`<= 6` aksi dalam 1 request berbagi `DB_CACHE_`, menolak nested batch `400`, update `ping` ke `"2.2"`).
  - Menambahkan dukungan parameter paginasi opsional (`limit`, `offset`, `totalCount`) pada `handleListStudents_` di `HandlersCore.gs`.
- **Frontend SWR, Optimistic Shell & Instant Hydration (`runtime.js` + halaman-halaman)**:
  - Menambahkan `SIM.apiQuery` (Stale-While-Revalidate via `sessionStorage` + memori dengan deduplikasi in-flight request & invalidasi otomatis saat mutasi), `SIM.batchCall`, `SIM.setSyncing` (top `.sync-bar`), `SIM.skeletonHtml` (flat wireframe skeletons), serta `TeacherShell.mount` optimistis 0ms.
  - Halaman `admin-system.js` kini menggabungkan `adminGetSystemSettings` + `adminGetResetPreview` menjadi 1 request `SIM.batchCall`.
- **Responsive Mobile Bottom Navigation Bar Per Peran (`styles.css` + `runtime.js` + halaman portal)**:
  - Menambahkan `.mobile-bottom-nav` (fixed bottom di viewport `<= 860px` + safe padding `env(safe-area-inset-bottom)` + bottom-sheet modal pada `<= 640px`):
    - **Admin**: `Dashboard`, `Admin`, `Master` (quick-sheet), `Portal`, `Menu`.
    - **Guru Pembimbing**: `Dashboard`, `Murid`, `DUDI`, `Rubrik`, `Menu`.
    - **Instruktur DUDI**: `Daftar`, `Semua Ya`, `Simpan Nilai` (CTA), `Catatan` (halaman nilai); `Murid`, `Segarkan`, `Panduan`, `Keluar` (daftar murid).
    - **Murid PKL**: `Ringkas`, `TP/Nilai`, `Tugas` (badge jumlah tugas belum disetujui), `Jurnal`, `Profil`.
    - **Publik**: `Beranda`, `Guru/Admin`, `Murid`, `DUDI`, `Panduan`.
- **Minimalist Flat Design + Morph Animations**:
  - Merapikan `styles.css` menjadi flat design tajam tanpa shadow/gradien berlumpur (tetap mempertahankan border input `1.5px solid #7ea6b5`, `.sidebar-profile` bersih, dan print A4), ditambah `.morph-loader`, `.morph-enter`, pill morph active state, dan `@media (prefers-reduced-motion: reduce)`.
- **Pengujian**: 13/13 tes otomatis `scripts/test-backend.mjs` (termasuk Tes #12 CacheService hit + invalidasi dan Tes #13 Batch API + integritas `docs/`) lolos 100%.

### v2.1 — Live Migration Spreadsheet, GitHub Pages Ready & Dokumentasi (15 Desember 2026)
- Memverifikasi endpoint live GAS `/exec` merespons `200 OK JSON` pasca otorisasi OAuth.
- Memigrasikan seluruh data aktual referensi SMK Negeri 1 Klungkung ke Spreadsheet `1jEXIysMoRSsctJIoGyM3rnwtZ2us4ZO9A7yzqOlIAnQ`:
  - `Teachers: 4`, `DudiPartners: 3`, `Students: 8`, `AssessmentConfigs: 4`, `Placements: 8`, `LearningObjectives: 10`, `Indicators: 100`, `Assessments: 18`, `AssessmentDetails: 180`, `AttendanceAndFinalNotes: 8`, `AuditLogs: 22`, `TeachingModules: 3`, `MasterStudents: 8`, `MasterTeachers: 3`, `MasterDudis: 3`, `MasterDudiAssignments: 3`, `SystemSettings: 18`.
  - Logo default aktif `1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-`, Kop default aktif `1vJK6bToB_nc631DX6leYeLRJpwzg8jMy`, `portal_base_url` disetel ke `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script`, dan `gas_web_app_url` disetel ke URL `/exec` aktif.
- Menambahkan dukungan GitHub Pages lengkap: output ganda `frontend/` & `docs/`, root `index.html` (auto-redirect aman), `.nojekyll`, `.github/workflows/deploy-pages.yml`, dan `.gitignore` ketat.
- Menyusun `Catatan.md`, `Petunjuk.md`, dan memperbarui `README.md`, lalu push ke GitHub `01dell18-gif/18.-App-Guru-Instruktur-PKL-Apps-Script`.

### v2.0 — Audit Kritis Multi-Peran & Versi Final (GAS Deployment `@2`)
- Menutup celah DoS `doGet?action=setupDatabase` (`405`), menambahkan validasi Magic Bytes upload Drive, memperbaiki mapping field `Presets.gs` (`shortTitle`/`dudiSector`/`sourceNote`), mengoptimalkan konsolidasi `O(N²)` → `O(1)` (`buildConsolidationContext_` & `getFinalizedStudentMap_`), memperbaiki pergeseran tanggal WITA, menyelaraskan skor Portal DUDI tanpa pembulatan ganda, mengunci kepemilikan `dudi.teacherId === student.teacherId` & `learningObjectiveId` murid.
- Peningkatan UX & 2x efektivitas: Edit Penempatan TRS inline, Reorder Indikator ▲/▼ & Salin TP antar-DUDI, Edit PIN Kustom & PIN Massal di Portal, Simulator KKM Live, Tabbed Full Editor + Fullscreen Preview Modul 6 Bulan, Chip Filter Cepat Dashboard, Draf Auto-Save + Catatan Indikator `0` Portal DUDI, 4-Step Stepper + Checklist K3LH + Zero-Loss Toggle Portal Murid, In-Memory Storage Fallback iframe Google Sites, dan injeksi dinamis `@page { size: A4 landscape }` di `report-portals.html`.
- Seluruh 11 test suite otomatis (`scripts/test-backend.mjs`) lolos 100%.

### v1.0 — Pembangunan Awal & Push/Deploy GAS `@1`
- Analisis mendalam proyek Next.js + Prisma referensi & `Teknik Pembuatan.md`.
- Pembangunan 12 file backend GAS (termasuk 28 preset verbatim 8 jurusan) & 27 file frontend HTML mandiri.

---

## 5. Prosedur Wajib Setiap Kali Melakukan Update

```powershell
# 1. Edit kode di backend-gas/ atau frontend-src/ (JANGAN edit langsung frontend/*.html atau docs/*.html)
# 2. Kompilasi ulang seluruh 27 HTML ke frontend/ dan docs/
node scripts/build-frontend.mjs

# 3. Jalankan test suite integrasi & keamanan
node scripts/test-backend.mjs

# 4. Push & perbarui deployment Apps Script yang SAMA (agar URL /exec tidak berubah!)
Set-Location backend-gas
cmd /c "npx.cmd --yes @google/clasp push --force"
cmd /c "npx.cmd --yes @google/clasp deploy --deploymentId AKfycbxbw-ZMyIl1AJ5Ve_ZCgOKiX6YL8zObif1iMRdYo1FbgCsUFNXqWYu3lSaBzwaPgUs5 --description `"v2.x Deskripsi Update`""
Set-Location ..

# 5. WAJIB: Perbarui Catatan.md, Petunjuk.md (bila ada perubahan alur), dan README.md
# 6. Commit & push ke GitHub
git add .
git commit -m "feat/fix: ringkasan update"
git push origin main
```
