# Petunjuk Penerapan & Deployment — SIM-Nilai PKL SMK (Google Apps Script + GitHub Pages + Google Sites)

Dokumen ini menjelaskan langkah demi langkah cara menerapkan kode ini mulai dari push ke Google Apps Script, mengganti database Google Spreadsheet / Drive untuk sekolah lain, menerbitkan ke GitHub Pages, hingga menyematkannya ke Google Sites.

> **Catatan Pemeliharaan:** Selalu perbarui file `Petunjuk.md` dan `Catatan.md` setiap kali terdapat perubahan alur deployment atau konfigurasi terbaru pada aplikasi.

---

## Daftar Isi
1. [Prasyarat & Struktur File](#1-prasyarat--struktur-file)
2. [Cara Push & Deploy ke Google Apps Script](#2-cara-push--deploy-ke-google-apps-script)
3. [Cara Menerapkan dengan Database Spreadsheet & Drive Lain (Sekolah Baru)](#3-cara-menerapkan-dengan-database-spreadsheet--drive-lain-sekolah-baru)
4. [Cara Menghubungkan URL `/exec` ke Seluruh 27 Halaman HTML](#4-cara-menghubungkan-url-exec-ke-seluruh-27-halaman-html)
5. [Cara Hosting ke GitHub Pages (3 Opsi — Termasuk `index.html`)](#5-cara-hosting-ke-github-pages-3-opsi--termasuk-indexhtml)
6. [Cara Penerapan & Embed di Google Sites](#6-cara-penerapan--embed-di-google-sites)
7. [Akun Login Awal & Pemecahan Masalah (Troubleshooting)](#7-akun-login-awal--pemecahan-masalah-troubleshooting)

---

## 1. Prasyarat & Struktur File

- **Node.js v20+** (untuk menjalankan script build, test, dan `clasp`).
- **Akun Google** yang memiliki akses Editor ke Spreadsheet database, Folder Google Drive upload, dan Google Apps Script.
- **Google Apps Script API aktif** (bila memakai `clasp`): aktifkan di `https://script.google.com/home/usersettings`.
- Folder penting:
  - `backend-gas/` → Seluruh kode backend Apps Script (`.gs` + `appsscript.json`).
  - `frontend-src/` → Sumber kode frontend (edit di sini jika ingin ubah tampilan/logika).
  - `docs/` dan `frontend/` → Hasil kompilasi 27 file HTML penuh mandiri (termasuk `index.html` & `.nojekyll`).
  - `index.html` (root) → Pengalih otomatis ke `./docs/index.html` bila GitHub Pages dipasang di `/ (root)`.

---

## 2. Cara Push & Deploy ke Google Apps Script

### Opsi A — Otomatis via CLI `clasp` (Direkomendasikan)
1. Login `clasp` (cukup 1 kali di komputer Anda):
   ```powershell
   cmd /c "npx.cmd --yes @google/clasp login"
   ```
2. Pastikan `backend-gas/.clasp.json` berisi `scriptId` project Apps Script tujuan Anda:
   ```json
   {
     "scriptId": "1THEWg_axk7e8zqUbN2P-E2JUoTopHRYN2yHho4z13tPNsQA_Y5wcwJ3j",
     "rootDir": "."
   }
   ```
3. Push kode ke Google Apps Script:
   ```powershell
   Set-Location backend-gas
   cmd /c "npx.cmd --yes @google/clasp push --force"
   ```
4. Buat deployment baru (atau perbarui deployment yang sudah ada agar URL `/exec` tetap sama):
   - **Deployment Baru**:
     ```powershell
     cmd /c "npx.cmd --yes @google/clasp deploy --description `"v2.0 SIM-Nilai PKL`""
     ```
   - **Update Deployment Lama (URL `/exec` TIDAK berubah)**:
     ```powershell
     cmd /c "npx.cmd --yes @google/clasp deploy --deploymentId <DEPLOYMENT_ID_LAMA> --description `"v2.x Update`""
     ```
5. **Aktivasi Izin OAuth 1 Kali (WAJIB pada project baru)**:
   - Buka Editor Google Apps Script → pilih fungsi **`setupSheets`** (19 sheet kosong + 1 akun Admin) atau **`setupDanSeedAwal`** (19 sheet + data contoh) → klik **Jalankan (Run)** → klik **Tinjau Izin** → setujui akses Spreadsheet, Drive, dan layanan eksternal.
   - Klik **Terapkan (Deploy)** → **Kelola penerapan** → pastikan:
     - **Jalankan sebagai**: *Saya (Me)*
     - **Yang memiliki akses**: *Siapa saja (Anyone)*
   - Uji URL `/exec` di browser dengan menambahkan `?action=ping` — harus tampil JSON `{"ok":true,...}`.

### Opsi B — Manual Tanpa `clasp` (Via Browser)
1. Buka `https://script.google.com` → **Project Baru**.
2. Di **Pengaturan Project** (ikon gerigi), centang **Tampilkan file manifes "appsscript.json" di editor**.
3. Salin isi `backend-gas/appsscript.json` ke file `appsscript.json` di editor.
4. Buat file skrip untuk setiap file `.gs` di folder `backend-gas/` (nama sama: `Code`, `Config`, `Database`, `DriveStorage`, `Auth`, `Scoring`, `ModulesAI`, `Presets`, `HandlersCore`, `HandlersCurriculum`, `HandlersAdminAndPortals`, `SeedData`) dan tempel isinya.
5. Jalankan `setupSheets` (atau `setupDanSeedAwal`) lalu **Terapkan → Deployment Baru → Aplikasi Web** (*Execute as: Me*, *Who has access: Anyone*) dan salin URL `/exec`.

---

## 3. Cara Menerapkan dengan Database Spreadsheet & Drive Lain (Sekolah Baru)

Jika ingin menduplikasi aplikasi ini untuk sekolah lain atau tahun ajaran dengan Spreadsheet berbeda:

1. **Siapkan 4 aset Google Workspace baru**:
   - Buat 1 **Google Spreadsheet** kosong → salin **Spreadsheet ID** dari URL (`.../d/<SPREADSHEET_ID>/edit`).
   - Buat 1 **Folder Google Drive** untuk menampung file upload → salin **Folder ID** dari URL (`.../folders/<FOLDER_ID>`).
   - Unggah **Logo Sekolah** (PNG/JPG) ke Drive, bagikan *Siapa saja yang memiliki link (Pelihat)* → salin **File ID**.
   - Unggah **Kop Surat Sekolah** (PNG/JPG rasio lebar kop) ke Drive, bagikan *Siapa saja yang memiliki link (Pelihat)* → salin **File ID**.
2. **Edit `backend-gas/Config.gs`** (baris 6–18):
   ```javascript
   var APP_CONFIG = {
     SPREADSHEET_ID: "<SPREADSHEET_ID_BARU>",
     UPLOAD_FOLDER_ID: "<FOLDER_UPLOAD_ID_BARU>",
     DEFAULT_LOGO_DRIVE_ID: "<LOGO_FILE_ID_BARU>",
     DEFAULT_LETTERHEAD_DRIVE_ID: "<KOP_FILE_ID_BARU>",
     DEFAULT_LOGO_URL: "https://drive.google.com/file/d/<LOGO_FILE_ID_BARU>/view?usp=drive_link",
     DEFAULT_LETTERHEAD_URL: "https://drive.google.com/file/d/<KOP_FILE_ID_BARU>/view?usp=drive_link",
     DEFAULT_SCHOOL_NAME: "Nama SMK Anda",
     DEFAULT_SCHOOL_ADDRESS: "Alamat Lengkap SMK Anda",
     DEFAULT_CITY_NAME: "Nama Kota/Kabupaten",
     DEFAULT_ACADEMIC_YEAR: "2026/2027",
     ...
   };
   ```
3. **Edit `frontend-src/shared/runtime.js`** (baris 8–17): perbarui `DEFAULT_LOGO_URL`, `DEFAULT_LETTERHEAD_URL`, `DEFAULT_SCHOOL_NAME`, `GAS_EDITOR_URL`, dan `SPREADSHEET_URL` agar pratinjau awal sebelum login langsung menampilkan identitas sekolah baru.
4. **Ganti `scriptId` di `backend-gas/.clasp.json`** ke Script ID project Apps Script baru Anda (bila memakai project GAS baru), lalu lakukan **Push & Deploy** sesuai Bagian 2.
5. **Jalankan `setupSheets()`** di Editor Apps Script → seluruh **19 sheet database** akan tercipta otomatis lengkap dengan header biru, format plain-text (menjaga leading zero NIS/NIP/HP/PIN), pengaturan default, dan 1 akun Administrator awal (`admin@smk.sch.id` / `AdminPKL#2026`).
6. *(Opsional)* Bila memigrasikan data dari database SQLite lokal (`referensi/prisma/dev.db`), jalankan:
   ```powershell
   node scripts/migrate-sqlite-to-gas.mjs "<URL_EXEC_BARU>" "admin@smk.sch.id" "AdminPKL#2026"
   ```

---

## 4. Cara Menghubungkan URL `/exec` ke Seluruh 27 Halaman HTML

Setiap kali Anda mendapat URL `/exec` baru dari deploy Apps Script, ada **2 cara**:

- **Cara Permanen (Direkomendasikan — memperbarui seluruh 27 HTML sekaligus)**:
  ```powershell
  node scripts/set-gas-url.mjs "https://script.google.com/macros/s/AKfycb.../exec"
  ```
  Perintah ini otomatis mengedit `DEFAULT_WEB_APP_URL` di `frontend-src/shared/runtime.js`, mengompilasi ulang seluruh 27 HTML ke `frontend/` & `docs/`, serta siap di-push ke GitHub.
- **Cara Instan di Browser (Tanpa Edit Kode)**:
  - Klik tombol **⚙️ Konfigurasi Endpoint Apps Script** di halaman Beranda (`index.html`) atau Login (`login.html`), tempel URL `/exec`, klik **Uji Koneksi (Ping)** → **Simpan & Muat Ulang**.
  - Atau buka aplikasi dengan parameter query `?api=https://script.google.com/macros/s/.../exec` satu kali.

---

## 5. Cara Hosting ke GitHub Pages (3 Opsi — Termasuk `index.html`)

Agar halaman utama langsung terbaca di GitHub Pages, repositori ini **sudah menyiapkan `index.html` dan `.nojekyll` di tiga tempat sekaligus** (`docs/index.html`, `frontend/index.html`, dan root `index.html`).

### Langkah Mengaktifkan GitHub Pages
1. Pastikan kode sudah di-push ke repositori GitHub Anda (`https://github.com/01dell18-gif/18.-App-Guru-Instruktur-PKL-Apps-Script`).
2. Buka repositori di GitHub → tab **Settings** → menu kiri **Pages**.
3. Di bagian **Build and deployment**, pilih salah satu opsi berikut:
   - **Opsi 1 — Deploy from a branch → Branch `main` → Folder `/docs` (PALING DIREKOMENDASIKAN)**
     - Klik **Save**. Tunggu 1–2 menit.
     - Alamat web aktif bersih di root domain: `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script/`
     - Seluruh 27 file (`index.html`, `login.html`, `portal-murid.html`, `portal-dudi.html`, dll.) langsung terbaca tanpa prefix subfolder sehingga cocok 100% dengan `portal_base_url`.
   - **Opsi 2 — Source: `GitHub Actions` (Otomatis Setiap Push)**
     - Workflow `.github/workflows/deploy-pages.yml` sudah tersedia dan otomatis menerbitkan isi folder `docs/` ke root URL GitHub Pages setiap kali ada `git push` ke branch `main`.
   - **Opsi 3 — Deploy from a branch → Branch `main` → Folder `/ (root)`**
     - Tetap berfungsi! File `index.html` di root otomatis mengarahkan pengunjung ke `./docs/index.html` sambil mempertahankan parameter query (`?nis=...`, `?token=...`).
     - *Catatan khusus Opsi 3*: Bila memilih `/ (root)`, setel **Domain Hosting Frontend Portal** di menu Admin → Pengaturan Sistem menjadi `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script/docs` agar Magic Link DUDI & Kartu Portal Murid mengarah tepat ke subfolder `/docs`.

---

## 6. Cara Penerapan & Embed di Google Sites

Aplikasi ini dirancang agar berjalan mulus baik diakses langsung melalui GitHub Pages maupun disematkan (embed) di **Google Sites** resmi sekolah:

1. Terbitkan frontend terlebih dahulu di **GitHub Pages** (Bagian 5) hingga mendapatkan URL HTTPS aktif, misalnya:
   `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script/`
2. Buka **Google Sites** (`https://sites.google.com`) → buka atau buat situs sekolah Anda.
3. Di panel kanan pilih **Sisipkan (Insert)** → **Sematkan (Embed)** → tab **Dengan URL (By URL)**.
4. Tempel URL halaman yang diinginkan:
   - **Halaman Utama (Semua Peran)**: `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script/index.html`
   - **Halaman Khusus Portal Murid**: `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script/portal-murid.html`
   - **Halaman Khusus Login Guru/Admin**: `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script/login.html`
5. Pilih **Seluruh halaman (Whole page)** → klik **Sisipkan (Insert)** → tarik pegangan kotak embed selebar 100% halaman dan tinggi minimal 850px–1000px → klik **Publikasikan (Publish)**.
6. **Tips Penting Iframe Google Sites**:
   - Beberapa browser (terutama Safari iPhone / Chrome mode Incognito) memblokir `localStorage` di dalam iframe pihak ketiga. Sistem ini sudah dilengkapi fallback memori otomatis **dan** menampilkan banner ***"Buka di Tab Penuh ↗"*** saat penyimpanan browser diblokir.
   - Untuk **Cetak PDF A4 & Unduh Word (.doc)** maupun **Portal Instruktur DUDI via WhatsApp**, sangat disarankan tetap membagikan URL GitHub Pages langsung (di luar iframe) agar dialog print browser dan unduhan berjalan sempurna di semua HP.

---

## 7. Akun Login Awal & Pemecahan Masalah (Troubleshooting)

### Akun Login Awal (Hasil Migrasi Spreadsheet Aktif)
- **Administrator Sekolah**: `admin@smk.sch.id` / `AdminPKL#2026` *(segera ganti di menu Profil & Tanda Tangan)*
- **Guru Pembimbing (4 akun terimigrasi)**: gunakan email guru terkait (misal `guru@smk.sch.id`) dengan kata sandi awal `GuruPKL#2026` *(atau reset melalui Panel Admin)*.
- **PIN Portal DUDI & Portal Murid**: dienkripsi otomatis saat migrasi — silakan buka menu **Akses Portal & Kartu** atau **Direktori Portal Sekolah** untuk melihat & mencetak PIN 6-digit aktif.

### Pemecahan Masalah Cepat
| Gejala | Penyebab & Solusi |
| :--- | :--- |
| API mengembalikan HTML / `HTTP 403` | OAuth Apps Script belum diotorisasi atau akses Web App belum disetel ke **Siapa saja (Anyone)**. Jalankan `setupSheets` di Editor Apps Script lalu periksa pengaturan Deploy. |
| Gambar Logo / Kop Surat tidak muncul | Pastikan file Google Drive dibagikan ke **Siapa saja yang memiliki link (Pelihat)**. Aplikasi otomatis mencoba 3 endpoint cadangan (`thumbnail`, `lh3`, `uc`). |
| Data baru saja diubah di Spreadsheet secara manual tapi web masih menampilkan data lama | Backend menggunakan `CacheService` v2.2 (TTL maksimal 5 menit) dan browser menggunakan cache SWR `sessionStorage` 90 detik. Klik **Segarkan** atau lakukan perubahan kecil dari web untuk me-refresh versi cache otomatis. |
| Tampilan mobile terpotong oleh bilah navigasi bawah | Pastikan mengedit di `frontend-src/` (kelas `.page-container` / `.mobile-safe-page`) lalu jalankan `node scripts/build-frontend.mjs`. |
| Perubahan kode HTML tidak tampil di GitHub Pages | Pastikan mengedit di `frontend-src/`, lalu menjalankan `node scripts/build-frontend.mjs`, commit, dan `git push`. Tunggu 1–2 menit & tekan `Ctrl+F5`. |
| Fitur AI Gemini nonaktif | Masuk sebagai **Admin** → menu **Kunci API AI (Gemini)** → aktifkan sandi gerbang 2 jam → tempel API Key dari `aistudio.google.com/apikey` → klik **Uji Koneksi Live**. |
