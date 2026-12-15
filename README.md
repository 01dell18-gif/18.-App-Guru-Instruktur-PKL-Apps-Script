# SIM-Nilai PKL SMK (Panduan Revisi 27 Agustus 2026) — v2.2

Sistem Informasi Penilaian, Modul Ajar 6 Bulan, dan Portofolio PKL SMK berbasis **Google Apps Script** (backend + Google Spreadsheet 19 Sheet + `CacheService` terversi + `batch` API + Google Drive Upload + Google Gemini AI) dan **27 File HTML Penuh Mandiri** berdesain **Minimalist Flat + Animasi Morph** lengkap dengan **Mobile Bottom Navigation Bar per Peran** siap tayang di **GitHub Pages** maupun **Google Sites**.

## Dokumentasi Penting
- **[Catatan.md](./Catatan.md)** — **Baca pertama kali sebelum update!** Berisi peta arsitektur, 12 invarian keamanan & domain kritis, dan riwayat versi.
- **[Petunjuk.md](./Petunjuk.md)** — Panduan lengkap langkah demi langkah: push ke Apps Script, ganti database Spreadsheet/Drive untuk sekolah lain, hosting GitHub Pages, dan embed Google Sites.

## Infrastruktur Aktif
- **Web App Apps Script (`/exec`)**: `https://script.google.com/macros/s/AKfycbxbw-ZMyIl1AJ5Ve_ZCgOKiX6YL8zObif1iMRdYo1FbgCsUFNXqWYu3lSaBzwaPgUs5/exec`
- **Google Spreadsheet Database (19 Sheet)**: `1jEXIysMoRSsctJIoGyM3rnwtZ2us4ZO9A7yzqOlIAnQ`
- **Folder Upload Google Drive**: `1hSIuwB4JjVVROR7eq-WArp_1TumJVoCD`
- **GitHub Pages URL**: `https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script`

## Struktur Repositori
- `backend-gas/` — 13 file Google Apps Script (`Code.gs`, `Config.gs`, `Database.gs`, `DriveStorage.gs`, `Auth.gs`, `Scoring.gs`, `ModulesAI.gs`, `Presets.gs` [28 preset 8 jurusan], `HandlersCore.gs`, `HandlersCurriculum.gs`, `HandlersAdminAndPortals.gs`, `SeedData.gs`, `appsscript.json`).
- `frontend-src/` — Sumber modular CSS, runtime Dual-Host, dan logika halaman.
- `docs/` & `frontend/` — 27 file HTML penuh mandiri (termasuk `index.html` & `.nojekyll`) hasil kompilasi otomatis.
- `index.html` (root) — Pengalih otomatis ke `./docs/index.html` jika GitHub Pages memakai `/ (root)`.
- `.github/workflows/deploy-pages.yml` — Workflow otomatis GitHub Actions untuk deploy ke GitHub Pages.
- `scripts/` — `build-frontend.mjs`, `set-gas-url.mjs`, `migrate-sqlite-to-gas.mjs`, `test-backend.mjs`.

## Perintah Cepat
```powershell
# Kompilasi ulang 27 file HTML ke frontend/ & docs/ + root index.html
node scripts/build-frontend.mjs

# Jalankan uji integrasi & keamanan backend + frontend
node scripts/test-backend.mjs

# Ganti URL /exec Apps Script di seluruh 27 HTML
node scripts/set-gas-url.mjs "https://script.google.com/macros/s/AKfycb.../exec"
```
