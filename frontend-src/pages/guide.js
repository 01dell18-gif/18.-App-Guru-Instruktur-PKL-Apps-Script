/* Halaman Panduan Pengguna 4 Peran — guide.html (Dapat dibuka baik login maupun publik) */
(async function () {
  var isLoggedIn = Boolean(SIM.Auth.getToken());
  var container = null;

  if (isLoggedIn) {
    var shell = await SIM.TeacherShell.mount({ activePage: "guide", title: "Panduan Pengguna" });
    if (shell) container = shell.contentEl;
  }
  if (!container) {
    var root = document.getElementById("app-root");
    root.innerHTML = '<div class="mobile-safe-page morph-enter" style="max-width:1080px;margin:0 auto;padding:24px 18px 48px">' +
      '<div class="flex items-center justify-between gap-2 mb-4"><a href="index.html" class="btn btn-outline btn-sm">← Beranda</a><a href="login.html" class="btn btn-primary btn-sm">Masuk Guru / Admin →</a></div>' +
      '<div id="pub-guide-body"></div></div>';
    container = document.getElementById("pub-guide-body");
    SIM.renderMobileBottomNav([
      { id: "home", ico: "🏠", label: "Beranda", href: "index.html" },
      { id: "guru", ico: "👩‍🏫", label: "Guru/Admin", href: "login.html" },
      { id: "murid", ico: "🎓", label: "Murid", href: "portal-murid.html" },
      { id: "guide", ico: "📖", label: "Panduan", href: "guide.html", active: true }
    ]);
  }

  var activeRole = "guru";
  var guides = {
    admin: {
      title: "Panduan Administrator Sekolah",
      badge: "badge-amber",
      steps: [
        ["1. Pengaturan Sistem & Branding", "Buka Pengaturan Sistem untuk mengisi Nama Sekolah, Alamat, Kepala Sekolah, NIP, Logo Sekolah, dan Kop Surat (paste link Google Drive atau upload langsung ke Drive). Atur juga Domain Hosting Portal (misal URL GitHub Pages Anda) agar kartu login tercetak dengan alamat resmi."],
        ["2. Master Database Terpusat", "Impor Excel pada menu Master Data Murid, Master Data Guru, dan Master Data DUDI. Gunakan tombol 1-Klik 'Buat Akun Login' di Master Guru, lalu plot Murid & DUDI ke Guru Pembimbing terkait dan klik 'Sinkronkan ke Live'."],
        ["3. Kunci API AI (Google Gemini)", "Buka menu Kunci API AI, atur Kata Sandi Gerbang Khusus (sesi 2 jam), tempel Gemini API Key dari Google AI Studio, lalu klik Uji Koneksi. Fitur Generator Modul 6 Bulan AI & Deskripsi Rapor AI akan otomatis aktif untuk semua guru."],
        ["4. Audit, Direktori Portal & Reset Aman", "Cetak Kartu Login Murid/DUDI seluruh sekolah di Direktori Portal Sekolah. Di akhir tahun ajaran, gunakan Reset Data Sekolah (memerlukan sandi Admin + ketik 'HAPUS DATA') yang selalu menjaga akun Admin & Pengaturan Sistem tetap utuh."]
      ]
    },
    guru: {
      title: "Panduan Guru Pembimbing PKL",
      badge: "badge-blue",
      steps: [
        ["1. Lengkapi Profil & TTD Digital", "Buka menu Profil & Tanda Tangan untuk menandatangani di kanvas (otomatis disimpan ke Google Drive) agar otomatis tercetak di Rapor PKL & Modul Ajar."],
        ["2. Siapkan Mitra DUDI & Murid", "Tambahkan Mitra DUDI & Murid (atau ambil langsung dari Master Database Sekolah / impor Excel). Untuk murid yang berpindah tempat PKL (Rotasi TRS), tambahkan Penempatan Rotasi 2 di halaman Detail Murid."],
        ["3. Muat 28 Preset Rubrik Resmi", "Di menu Rubrik TP, klik 'Muat dari 28 Preset Resmi' untuk langsung mengisi TP Instruktur DUDI (12 indikator) dan TP Guru Pembimbing (8 indikator) sesuai 8 konsentrasi keahlian SMK."],
        ["4. Bagikan Akses Portal & Susun Modul 6 Bulan", "Kirim Magic Link + PIN 6-digit DUDI lewat tombol WhatsApp, dan bagikan PIN Portal Murid. Susun Modul Ajar PKL 6 Bulan di menu Modul Ajar (Lokal atau Gemini AI)."],
        ["5. Nilai TP Guru, Review Tugas & Finalisasi", "Di halaman Detail Murid, nilai TP Guru (0/1), periksa Tugas Panduan 2026 murid (Setujui / Minta Revisi), generate deskripsi rapor, lalu klik Finalisasi & Kunci Rapor (423) sebelum mencetak PDF A4 / Word (.doc)."]
      ]
    },
    dudi: {
      title: "Panduan Instruktur Dunia Kerja (DUDI)",
      badge: "badge-teal",
      steps: [
        ["1. Buka Magic Link dari Guru Pembimbing", "Tidak perlu mendaftar atau mengingat email/password. Cukup klik tautan Magic Link yang dikirim Guru Pembimbing melalui WhatsApp."],
        ["2. Masukkan PIN 6-Digit", "Masukkan 6 digit PIN DUDI Anda. Sistem melindungi akses dengan penguncian sementara 15 menit jika terjadi 5x kesalahan PIN."],
        ["3. Observasi Biner 0/1 Multi-Penugasan", "Pilih nama murid → pilih TP → ketuk tombol 'Ya (1)' bila indikator tercapai atau 'Tidak (0)' bila belum. Draf tersimpan otomatis di HP Anda meski sinyal terputus. Anda dapat mencatat Penugasan #1, #2, #3 untuk memantau perkembangan murid."],
        ["4. Tulis Catatan Akhir Instruktur", "Tuliskan evaluasi singkat murid pada kolom Catatan Akhir. Pada program rotasi multi-DUDI (TRS), catatan Anda terisolasi aman dan tidak akan menimpa catatan instruktur DUDI lain."]
      ]
    },
    murid: {
      title: "Panduan Murid PKL (Panduan 2026)",
      badge: "badge-emerald",
      steps: [
        ["1. Masuk Portal Murid", "Buka halaman Portal Murid lalu masukkan NIS dan PIN 6-digit dari Guru Pembimbing."],
        ["2. Pahami Target TP & Modul Belajar", "Periksa indikator kompetensi pada tab Target TP dan pelajari rencana 6 bulan pada tab Modul Ajar (kunci jawaban asesmen mandiri disaring otomatis oleh server)."],
        ["3. Kerjakan 4 Tugas Panduan 2026 Secara Berurutan", "Kerjakan berurutan: (1) Asesmen Mandiri B/S (Memahami) → (2) Job Sheet (Mengaplikasi) → (3) Jurnal Refleksi (Merefleksi) → (4) Alur Bisnis & Wirausaha (Tahap Akhir). Gunakan sakelar bukti untuk mengunggah Foto/PDF/Word ke Google Drive ATAU menempel tautan URL."],
        ["4. Isi Jurnal Harian & Cetak Portofolio", "Catat aktivitas harian pada tab Jurnal Harian, lengkapi TTD digital di tab Profil, lalu cetak atau unduh Portofolio PKL resmi dalam format PDF A4 atau Microsoft Word (.doc)."]
      ]
    }
  };

  function render() {
    var g = guides[activeRole];
    container.innerHTML =
      '<div class="hero-banner mb-4">' +
        '<h1 class="text-2xl">Panduan Pengguna SIM-Nilai PKL SMK (Revisi 27 Agustus 2026)</h1>' +
        '<p class="text-sm mt-1 mb-0" style="color:#e0f2fe">Pilih peran Anda di bawah untuk melihat alur kerja langkah demi langkah serta rumus penilaian biner 0/1.</p>' +
      '</div>' +

      '<div class="tabs-bar">' +
        '<button type="button" class="tab-btn ' + (activeRole === "admin" ? "active" : "") + '" data-r="admin">🛡️ Administrator Sekolah</button>' +
        '<button type="button" class="tab-btn ' + (activeRole === "guru" ? "active" : "") + '" data-r="guru">👩‍🏫 Guru Pembimbing</button>' +
        '<button type="button" class="tab-btn ' + (activeRole === "dudi" ? "active" : "") + '" data-r="dudi">🏢 Instruktur DUDI</button>' +
        '<button type="button" class="tab-btn ' + (activeRole === "murid" ? "active" : "") + '" data-r="murid">🎓 Murid PKL</button>' +
      '</div>' +

      '<div class="card mb-4">' +
        '<div class="flex items-center gap-2 mb-3"><span class="badge ' + g.badge + '">Panduan Peran</span><h2 class="text-xl">' + SIM.escapeHtml(g.title) + '</h2></div>' +
        '<div class="grid grid-2">' +
          g.steps.map(function (st) {
            return '<div style="padding:14px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fbfe">' +
              '<div class="font-bold text-sm mb-1" style="color:#075985">' + SIM.escapeHtml(st[0]) + '</div>' +
              '<p class="text-sm text-muted" style="margin:0">' + SIM.escapeHtml(st[1]) + '</p>' +
            '</div>';
          }).join("") +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h3 class="text-base mb-2">Rumus Resmi Skor Biner 0/1 &amp; Konsolidasi (Tanpa Pembulatan Ganda)</h3>' +
        '<div class="grid grid-3 text-sm">' +
          '<div style="padding:12px;background:#f0f9ff;border-radius:10px"><strong>1. Skor Penugasan</strong><div class="text-xs text-muted mt-1">Skor = (Jumlah Indikator Ya [1] ÷ Total Indikator TP) × 100. Disimpan mentah agar presisi.</div></div>' +
          '<div style="padding:12px;background:#ecfdf5;border-radius:10px"><strong>2. Rerata Multi-Penugasan TP</strong><div class="text-xs text-muted mt-1">Rerata skor mentah dari Penugasan #1, #2, #3 dst. Deskripsi otomatis membaca hasil penugasan terakhir.</div></div>' +
          '<div style="padding:12px;background:#fef3c7;border-radius:10px"><strong>3. Nilai Akhir PKL</strong><div class="text-xs text-muted mt-1">Agregasi seluruh TP DUDI (lintas rotasi TRS) + TP Guru (Berbobot atau Rata-rata), lalu dibulatkan sekali di akhir.</div></div>' +
        '</div>' +
      '</div>';

    container.querySelectorAll("[data-r]").forEach(function (b) {
      b.onclick = function () { activeRole = this.getAttribute("data-r"); render(); };
    });
  }

  render();
})();
