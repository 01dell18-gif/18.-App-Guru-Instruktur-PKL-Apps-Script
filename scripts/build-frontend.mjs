#!/usr/bin/env node
/**
 * Build Script: Mengompilasi frontend-src/ menjadi 27 file HTML penuh mandiri di folder frontend/
 * Setiap menu adalah 1 file .html utuh (CSS + Runtime + Logika Menu) siap upload ke GitHub Pages / Google Sites.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "frontend-src");
const OUT_DIRS = [
  path.join(ROOT, "frontend"),
  path.join(ROOT, "docs")
];

const css = fs.readFileSync(path.join(SRC, "shared", "styles.css"), "utf8");
const runtime = fs.readFileSync(path.join(SRC, "shared", "runtime.js"), "utf8");

// Validasi sintaksis runtime.js sebelum build
new vm.Script(runtime, { filename: "runtime.js" });

const PAGES = [
  { file: "index.html", page: "index.js", title: "SIM-Nilai PKL SMK — Beranda", bodyClass: "page-gradient" },
  { file: "login.html", page: "login.js", title: "Masuk Guru & Admin — SIM-Nilai PKL SMK", bodyClass: "page-gradient" },
  { file: "dashboard.html", page: "dashboard.js", title: "Dashboard — SIM-Nilai PKL SMK" },
  { file: "students.html", page: "students.js", title: "Murid & Penempatan — SIM-Nilai PKL SMK" },
  { file: "student-detail.html", page: "student-detail.js", title: "Detail & Konsolidasi Murid — SIM-Nilai PKL SMK" },
  { file: "dudi.html", page: "dudi.js", title: "Mitra DUDI & Portal — SIM-Nilai PKL SMK" },
  { file: "portals.html", page: "portals.js", title: "Akses Portal & Kartu — SIM-Nilai PKL SMK" },
  { file: "rubrics.html", page: "rubrics.js", title: "Rubrik TP & 28 Preset — SIM-Nilai PKL SMK" },
  { file: "modules.html", page: "modules.js", title: "Modul Ajar PKL 6 Bulan — SIM-Nilai PKL SMK" },
  { file: "settings.html", page: "settings.js", title: "Konfigurasi KKM — SIM-Nilai PKL SMK" },
  { file: "profile.html", page: "profile.js", title: "Profil & Tanda Tangan — SIM-Nilai PKL SMK" },
  { file: "guide.html", page: "guide.js", title: "Panduan Pengguna 4 Peran — SIM-Nilai PKL SMK" },
  { file: "admin.html", page: "admin.js", title: "Panel Admin Sekolah — SIM-Nilai PKL SMK" },
  { file: "admin-portals.html", page: "portals.js", title: "Direktori Portal Sekolah — SIM-Nilai PKL SMK", bodyAttrs: 'data-admin-scope="1"' },
  { file: "admin-ai.html", page: "admin-ai.js", title: "Kunci API AI (Gemini) — SIM-Nilai PKL SMK" },
  { file: "admin-system.html", page: "admin-system.js", title: "Pengaturan Sistem & Reset — SIM-Nilai PKL SMK" },
  { file: "db-students.html", page: "db-students.js", title: "Master Data Murid — SIM-Nilai PKL SMK" },
  { file: "db-teachers.html", page: "db-teachers.js", title: "Master Data Guru — SIM-Nilai PKL SMK" },
  { file: "db-dudi.html", page: "db-dudi.js", title: "Master Data DUDI — SIM-Nilai PKL SMK" },
  { file: "portal-dudi.html", page: "portal-dudi.js", title: "Portal Instruktur DUDI — SIM-Nilai PKL SMK", bodyClass: "page-gradient" },
  { file: "portal-dudi-assess.html", page: "portal-dudi-assess.js", title: "Observasi 0/1 Instruktur DUDI — SIM-Nilai PKL SMK" },
  { file: "portal-murid.html", page: "portal-murid.js", title: "Portal Murid PKL (Panduan 2026) — SIM-Nilai PKL SMK", bodyClass: "page-gradient" },
  { file: "report-student.html", page: "report-student.js", title: "Cetak & Word Rapor PKL — SIM-Nilai PKL SMK" },
  { file: "report-dudi-rubric.html", page: "report-dudi-rubric.js", title: "Cetak & Word Rubrik DUDI — SIM-Nilai PKL SMK" },
  { file: "report-module.html", page: "report-module.js", title: "Cetak & Word Modul Ajar PKL — SIM-Nilai PKL SMK" },
  { file: "report-portfolio.html", page: "report-portfolio.js", title: "Cetak & Word Portofolio Murid — SIM-Nilai PKL SMK" },
  { file: "report-portals.html", page: "report-portals.js", title: "Cetak & Word Kartu Portal — SIM-Nilai PKL SMK" }
];

for (const outDir of OUT_DIRS) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Pastikan aman dari tag </script> di dalam literal JS
function safeInlineScript(js) {
  return js.replace(/<\/script>/gi, "<\\/script>");
}

let builtCount = 0;
for (const spec of PAGES) {
  const pageJs = fs.readFileSync(path.join(SRC, "pages", spec.page), "utf8");
  new vm.Script(pageJs, { filename: spec.page });

  const bodyClassAttr = spec.bodyClass ? ` class="${spec.bodyClass}"` : "";
  const extraAttrs = spec.bodyAttrs ? ` ${spec.bodyAttrs}` : "";

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>${spec.title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
${css}
  </style>
</head>
<body${bodyClassAttr}${extraAttrs}>
  <div id="app-root">
    <div class="loading-box" style="min-height:60vh">
      <div class="morph-loader"></div>
      <div>Memuat SIM-Nilai PKL SMK...</div>
    </div>
  </div>
  <script>
${safeInlineScript(runtime)}
  </script>
  <script>
${safeInlineScript(pageJs)}
  </script>
</body>
</html>
`;

  for (const outDir of OUT_DIRS) {
    fs.writeFileSync(path.join(outDir, spec.file), html, "utf8");
  }
  builtCount++;
}

// Wajib untuk GitHub Pages agar file/folder statis disajikan langsung tanpa Jekyll
for (const outDir of OUT_DIRS) {
  fs.writeFileSync(path.join(outDir, ".nojekyll"), "", "utf8");
}
fs.writeFileSync(path.join(ROOT, ".nojekyll"), "", "utf8");

// Root index.html fallback: jika GitHub Pages disetel ke "/ (root)", langsung arahkan ke ./docs/index.html sambil menjaga query & hash
const rootIndexHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SIM-Nilai PKL SMK — Mengalihkan...</title>
  <meta http-equiv="refresh" content="0; url=./docs/index.html">
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: linear-gradient(145deg, #e0f2fe, #f8fafc, #dcfce7); color: #0f172a; }
    .box { background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; padding: 24px 28px; text-align: center; box-shadow: 0 12px 32px rgba(7,89,133,.1); max-width: 420px; }
    a { display: inline-block; margin-top: 12px; padding: 10px 18px; border-radius: 10px; background: #0369a1; color: #fff; text-decoration: none; font-weight: 700; }
  </style>
  <script>
    (function () {
      var target = "./docs/index.html" + (window.location.search || "") + (window.location.hash || "");
      window.location.replace(target);
    })();
  </script>
</head>
<body>
  <div class="box">
    <h2 style="margin:0 0 8px;color:#075985">SIM-Nilai PKL SMK</h2>
    <p style="margin:0;color:#475569;font-size:14px">Mengalihkan ke halaman utama aplikasi...</p>
    <a href="./docs/index.html">Buka Aplikasi Sekarang →</a>
  </div>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, "index.html"), rootIndexHtml, "utf8");

console.log(`Built ${builtCount} standalone full HTML files into frontend/ and docs/ + root index.html & .nojekyll`);
