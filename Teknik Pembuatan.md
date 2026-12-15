# Teknik Pembuatan & Panduan Dual-Hosting (GitHub Pages & Google Apps Script)

Dokumen ini menjelaskan teknik arsitektur, pola kode, dan langkah praktis yang digunakan agar aplikasi **Portal Refleksi Pembagian Rapor** dapat dijalankan dari **satu file HTML yang sama (`index.html` / `Index.html`)** baik saat di-hosting di **GitHub Pages** maupun saat ditempel langsung di **Google Apps Script (GAS)**.

---

## 1. Konsep Utama: Arsitektur *Dual-Host Single-File SPA*

Seluruh antarmuka aplikasi (HTML, CSS Tailwind CDN, dan JavaScript logika aplikasi, parser Excel, generator `.docx`, serta generator `.pdf`) digabungkan ke dalam **satu file HTML mandiri** (`index.html`), sementara seluruh penyimpanan data ditangani oleh **`Code.gs`** yang terhubung ke **Google Spreadsheet**.

Agar satu file HTML tersebut bisa berjalan di dua tempat berbeda (**di dalam iframe Google Apps Script** maupun **di domain eksternal seperti GitHub Pages**), digunakan teknik **deteksi lingkungan runtime otomatis**:

```javascript
function isRunningInsideGas() {
  return typeof google !== 'undefined' && google.script && google.script.run;
}
```

### Cara Kerja Jalur Komunikasi Dual-Mode
1. **Saat dibuka lewat URL Google Apps Script (`/exec`)**:
   - Objek `google.script.run` tersedia otomatis.
   - Frontend memanggil fungsi backend di `Code.gs` secara langsung melalui RPC internal GAS (`google.script.run.withSuccessHandler(...).namaFungsi(...)`).
2. **Saat dibuka lewat GitHub Pages (`https://<username>.github.io/<repo>/`)**:
   - Objek `google.script.run` tidak ada (`false`).
   - Frontend otomatis beralih menggunakan `fetch()` HTTP (`GET` & `POST`) menuju konstanta `DEFAULT_WEB_APP_URL` (URL `/exec` Google Apps Script yang sudah di-deploy dengan akses **`Anyone`**).

---

## 2. Teknik Kritis Agar GitHub Pages ↔ Google Apps Script Berjalan Lancar

### A. Menghindari Error CORS Preflight (`OPTIONS`) pada `POST`
Google Apps Script Web App **tidak mendukung preflight CORS `OPTIONS`**. Jika `fetch()` mengirim header `Content-Type: application/json`, browser akan mengirim request `OPTIONS` terlebih dahulu dan langsung diblokir oleh CORS.

**Solusi yang diterapkan di `index.html`:**
- Selalu kirim `POST` menggunakan `Content-Type: text/plain;charset=utf-8` (simple request tanpa preflight) dan `redirect: 'follow'` (karena GAS `/exec` melakukan HTTP `302 Redirect` ke `script.googleusercontent.com`):
  ```javascript
  const resp = await fetch(activeWebAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify(payload)
  });
  ```
- Di sisi backend (`Code.gs`), `doPost(e)` tetap dapat membaca body JSON tersebut melalui:
  ```javascript
  var payload = JSON.parse(e.postData.contents);
  ```

### B. Anti-Cache pada Request `GET` di GitHub Pages
Browser sering menyimpan cache untuk request `GET` ke URL yang sama. Oleh karena itu, setiap pemanggilan `GET` dari GitHub Pages menyertakan parameter waktu (`&_t=${Date.now()}`) agar daftar siswa dan status pengisian refleksi selalu segar (*real-time*).

### C. Pengamanan Timeout & Pemulihan URL (`DEFAULT_WEB_APP_URL`)
- Fungsi `fetchGasJson()` memakai `AbortController` dengan batas waktu **25 detik** agar pengguna seluler tidak terjebak loading tanpa akhir jika sinyal terputus.
- Validasi `isValidGasExecUrl()` memastikan `localStorage` tidak menyimpan URL rusak/kedaluwarsa, dan jika URL cadangan gagal, sistem otomatis kembali ke `DEFAULT_WEB_APP_URL`.

### D. Kompatibilitas Penamaan File (`index.html` vs `Index.html`)
- **GitHub Pages (Server Linux, *case-sensitive*)**: mewajibkan file utama bernama **`index.html`** (huruf kecil `i`) dan disarankan menyertakan file kosong **`.nojekyll`** agar GitHub Pages langsung menyajikan HTML statis tanpa diproses Jekyll.
- **Google Apps Script**: file HTML pada editor GAS umumnya bernama **`Index`** (`Index.html`). Pada `Code.gs`, fungsi `createHtmlTemplateSafe_()` mencoba memuat `'Index'` lalu otomatis fallback ke `'index'`:
  ```javascript
  function createHtmlTemplateSafe_() {
    try {
      return HtmlService.createTemplateFromFile('Index');
    } catch (e) {
      return HtmlService.createTemplateFromFile('index');
    }
  }
  ```
  Dengan teknik ini, kode yang sama tetap jalan baik di editor GAS (`Index.html` maupun `index.html`) maupun di GitHub Pages (`index.html`).

---

## 3. Teknik Pemrosesan Sisi Klien (*Client-Side Heavy Lifting*)

Untuk menjaga eksekusi `Code.gs` tetap cepat dan tidak terkena batas waktu eksekusi Google Apps Script (maks. 6 menit / limit payload), seluruh pemrosesan berat dilakukan di browser pengguna:

1. **Parser Leger Excel (`SheetJS / xlsx v0.20.3`)**:
   - Membaca file `.xlsx`/`.xls` langsung di RAM browser menggunakan `FileReader` (`ArrayBuffer`).
   - Memperluas *merged cells* pada header, mendeteksi metadata `Kelas`, `Semester`, `Tahun Pelajaran`, dan membaca daftar `KETERANGAN MAPEL :` menggunakan antrean FIFO agar kode mapel ganda (misalnya `BI` untuk *Bahasa Indonesia* & *Bahasa Inggris*) terpetakan tepat.
2. **Generator Dokumen Word (`docx.js v8.5.0` + `FileSaver.js`)**:
   - Merakit ratusan paragraf, tabel, checkbox, serta menyisipkan gambar tanda tangan digital (`ImageRun` bertipe `png`/`jpg`) ke file `.docx` langsung di browser.
3. **Generator PDF Vektor (`jsPDF v2.5.1`)**:
   - Menggambar teks, tabel nilai, garis putus-putus, checkbox vektor, teks rata kiri-kanan (*justify*), dan gambar TTD digital dalam ukuran presisi milimeter (A4 `210 x 297 mm`), dilengkapi *auto page-break* (`ensurePdfPageSpace`) dan sanitasi karakter non-Latin/emoji (`toPdfSafeText`).
4. **Kompresi Kanvas Tanda Tangan Digital**:
   - Google Spreadsheet memiliki **batas keras 50.000 karakter per sel**.
   - Gambar kanvas TTD pada perangkat berlayar Retina/DPR tinggi (`devicePixelRatio >= 3`) bisa melebihi 50.000 karakter Base64 jika diekspor mentah.
   - Teknik yang dipakai: menormalkan ekspor TTD melalui kanvas offscreen berukuran **`480 x 180` piksel** (`exportNormalizedSignatureDataUrl()`), sehingga ukuran Data URL stabil di kisaran ~5–15 KB (< 20.000 karakter) dan selalu aman disimpan ke Spreadsheet.

---

## 4. Teknik Keamanan & Konkurensi Backend (`Code.gs`)

1. **Isolasi Data Publik vs Wali Kelas**:
   - Pengunjung publik (`getPublicDataForClient`) **hanya** menerima daftar siswa dasar (`NIS`, `NISN`, `Nama`, `Kelas`, `Semester`, `Tahun Pelajaran`) dan peta status boolean (`filledStatus`), **tanpa** nilai leger, esai refleksi, maupun gambar TTD orang tua lain.
   - Saat Orang Tua mengirim refleksi, server mengembalikan `studentProfile` **khusus 1 anak tersebut saja** agar auto-unduh PDF Profil Capaian Belajar tetap berjalan aman.
   - Data lengkap (`fullStudents`, `subjects`, seluruh `reflections` & `ttdDataUrl`) hanya dikirim setelah password Wali Kelas tervalidasi (`verifyPassword` / `getAdminData`).
2. **Autentikasi Penuh pada Semua Operasi Tulis Admin**:
   - `syncStudents` dan `clearAllDatabase` wajib menyertakan password dan diverifikasi ulang oleh `isPasswordValid(settings, password)` di server.
3. **Kunci Konkurensi (`LockService.getScriptLock()`)**:
   - Seluruh operasi tulis (`submitReflection`, `syncStudents`, `clearAllDatabase`) dibungkus dengan `withScriptLock_()` (`tryLock(15000)` + `SpreadsheetApp.flush()`), mencegah baris saling menimpa atau duplikat saat puluhan siswa/orang tua mengirim refleksi di saat bersamaan.
4. **Kunci Komposit Anti-Tabrakan**:
   - Identitas refleksi dipetakan dengan kunci komposit `nk:<NIS>|<kelas>` dan `mk:<nama>|<kelas>` sebelum fallback, serta validasi server `hasReflectionSubmitted()` membedakan siswa bernama sama berdasarkan NIS.

---

## 5. Panduan Penerapan (*Deployment*)

### A. Penerapan di Google Apps Script
1. Buka proyek Apps Script yang terhubung ke Spreadsheet database (`SPREADSHEET_ID`).
2. Tempel isi **`Code.gs`** ke file `Code.gs` di editor Apps Script.
3. Buat/buka file HTML bernama **`Index`** (`Index.html`) di editor Apps Script, lalu tempel seluruh isi **`index.html`**.
4. Pastikan file **`appsscript.json`** memiliki konfigurasi Web App:
   ```json
   "webapp": {
     "executeAs": "USER_DEPLOYING",
     "access": "ANYONE_ANONYMOUS"
   }
   ```
5. Jalankan fungsi **`setupSheets()`** satu kali di editor Apps Script untuk memastikan 6 sheet beserta header tersedia.
6. Klik **Deploy → Manage deployments** (atau **New deployment** jika baru pertama kali):
   - **Execute as**: *Me* (`USER_DEPLOYING`)
   - **Who has access**: *Anyone* (`ANYONE_ANONYMOUS`)
   - **PENTING**: Setiap kali memperbarui kode di Apps Script, selalu pilih **New version** pada deployment yang sama agar URL `/exec` tetap sama namun menyajikan kode terbaru!
7. Salin URL `/exec` ke:
   - Konstanta `DEFAULT_WEB_APP_URL` di `index.html`.
   - Sel `A2` pada sheet `Pengaturan` di Google Spreadsheet.

### B. Penerapan di GitHub Pages
1. Pastikan `DEFAULT_WEB_APP_URL` di dalam `index.html` sudah diisi dengan URL `/exec` Apps Script yang aktif dan berstatus **Anyone**.
2. Pastikan file di root repository GitHub bernama **`index.html`** (huruf kecil) beserta file **`.nojekyll`**.
3. Push seluruh file ke repository GitHub (`branch` utama, misalnya `main` atau `master`).
4. Buka **Settings → Pages** di repository GitHub Anda:
   - **Source**: *Deploy from a branch*
   - **Branch**: pilih branch utama (`main` / `master`) dan folder **`/ (root)`**, lalu klik **Save**.
5. Tunggu 1–2 menit hingga GitHub Pages selesai membangun halaman; portal siap diakses lewat URL `https://<username>.github.io/<nama-repo>/` dan langsung terhubung ke database Google Spreadsheet melalui API Apps Script.
