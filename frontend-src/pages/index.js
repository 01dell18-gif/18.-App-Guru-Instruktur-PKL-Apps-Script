/* Halaman Beranda Publik — index.html */
(async function () {
  var root = document.getElementById("app-root");
  var school = SIM.Auth.getCachedSchool() || {
    schoolName: SIM.CONFIG.DEFAULT_SCHOOL_NAME,
    schoolAddress: "",
    academicYear: "2026/2027",
    logoUrl: SIM.CONFIG.DEFAULT_LOGO_URL,
    studentPortalEnabled: true
  };
  var isLoggedIn = Boolean(SIM.Auth.getToken());
  var cachedUser = SIM.Auth.getCachedUser();

  function render(info, apiOnline) {
    var s = info || school;
    root.innerHTML =
      '<div class="mobile-safe-page morph-enter" style="max-width:1160px;margin:0 auto;padding:24px 18px 56px">' +
        '<header class="flex flex-wrap items-center justify-between gap-3 mb-6" style="background:#ffffff;padding:14px 18px;border-radius:16px;border:1.5px solid #dce7f0">' +
          '<div class="flex items-center gap-3">' +
            '<div style="width:46px;height:46px;border-radius:12px;background:#fff;border:1px solid #cbd5e1;padding:4px;display:flex;align-items:center;justify-content:center">' +
              SIM.renderBrandLogo(s.logoUrl, 38) +
            '</div>' +
            '<div>' +
              '<div class="font-bold text-lg" style="color:#075985">SIM-Nilai PKL SMK</div>' +
              '<div class="text-xs text-muted">' + SIM.escapeHtml(s.schoolName) + ' · TA ' + SIM.escapeHtml(s.academicYear || "2026/2027") + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-2">' +
            (apiOnline === true ? '<span class="badge badge-emerald">● API Terhubung</span>' : (apiOnline === false ? '<button type="button" class="badge badge-amber" id="btn-cfg-top" style="cursor:pointer">⚠ Aktivasi / Setel API Apps Script</button>' : '<span class="badge badge-blue">Memeriksa API...</span>')) +
            (isLoggedIn
              ? '<a href="dashboard.html" class="btn btn-primary btn-sm">Buka Dashboard (' + SIM.escapeHtml((cachedUser && cachedUser.name) || "Masuk") + ') →</a>'
              : '<a href="login.html" class="btn btn-primary btn-sm">Masuk Guru / Admin →</a>') +
          '</div>' +
        '</header>' +

        '<section class="hero-banner mb-6" style="padding:32px 28px">' +
          '<div class="badge" style="background:rgba(255,255,255,0.18);color:#fff;border-color:rgba(255,255,255,0.3);margin-bottom:12px">Panduan Mata Pelajaran PKL SMK · Revisi 27 Agustus 2026</div>' +
          '<h1 style="font-size:28px;line-height:1.25;margin-bottom:10px">Sistem Informasi Penilaian, Modul Ajar 6 Bulan &amp; Portofolio PKL Terpadu</h1>' +
          '<p style="margin:0 0 20px;max-width:760px;color:#e0f2fe;font-size:14.5px">' +
            'Platform kolaboratif antara <strong>Administrator Sekolah</strong>, <strong>Guru Pembimbing</strong>, <strong>Instruktur Dunia Kerja (DUDI)</strong>, dan <strong>Murid PKL</strong> dengan basis data Google Spreadsheet &amp; penyimpanan dokumen Google Drive.' +
          '</p>' +
          '<div class="flex flex-wrap gap-3">' +
            '<a href="' + (isLoggedIn ? "dashboard.html" : "login.html") + '" class="btn btn-lg" style="background:#ffffff;color:#075985">👩‍🏫 Masuk Portal Guru &amp; Admin</a>' +
            (s.studentPortalEnabled !== false ? '<a href="portal-murid.html" class="btn btn-lg" style="background:rgba(255,255,255,0.16);color:#ffffff;border-color:rgba(255,255,255,0.45)">🎓 Masuk Portal Murid (NIS + PIN)</a>' : '') +
            '<a href="guide.html" class="btn btn-lg" style="background:rgba(15,23,42,0.22);color:#ffffff;border-color:rgba(255,255,255,0.3)">📖 Panduan 4 Peran</a>' +
          '</div>' +
        '</section>' +

        '<section class="grid grid-4 mb-6">' +
          '<div class="card">' +
            '<div class="badge badge-amber mb-2">Peran 1</div>' +
            '<h3 class="text-base mb-2">Administrator Sekolah</h3>' +
            '<p class="text-sm text-muted" style="margin:0 0 12px">Kelola Master Database Murid, Guru &amp; DUDI, branding Kop/Logo sekolah, gerbang Kunci API AI Gemini, log audit, dan cetak direktori portal massal.</p>' +
            '<a href="login.html" class="btn btn-outline btn-sm btn-block">Masuk Admin →</a>' +
          '</div>' +
          '<div class="card">' +
            '<div class="badge badge-blue mb-2">Peran 2</div>' +
            '<h3 class="text-base mb-2">Guru Pembimbing PKL</h3>' +
            '<p class="text-sm text-muted" style="margin:0 0 12px">Muat 28 Preset Rubrik 8 Jurusan, susun Modul Ajar 6 Bulan (Lokal/AI), kelola rotasi TRS multi-DUDI, konsolidasi skor biner 0/1, dan finalisasi rapor.</p>' +
            '<a href="login.html" class="btn btn-outline btn-sm btn-block">Masuk Guru →</a>' +
          '</div>' +
          '<div class="card">' +
            '<div class="badge badge-teal mb-2">Peran 3</div>' +
            '<h3 class="text-base mb-2">Instruktur Dunia Kerja</h3>' +
            '<p class="text-sm text-muted" style="margin:0 0 12px">Akses cepat dari HP menggunakan <strong>Magic Link &amp; PIN 6-digit</strong> dari Guru Pembimbing untuk observasi indikator 0/1 tanpa perlu membuat akun.</p>' +
            '<button type="button" class="btn btn-outline btn-sm btn-block" id="btn-open-dudi-slug">Buka Portal DUDI →</button>' +
          '</div>' +
          '<div class="card">' +
            '<div class="badge badge-emerald mb-2">Peran 4</div>' +
            '<h3 class="text-base mb-2">Murid PKL</h3>' +
            '<p class="text-sm text-muted" style="margin:0 0 12px">Masuk dengan <strong>NIS + PIN 6-digit</strong> untuk melihat target TP, modul belajar, mengirim 4 tugas Panduan 2026 + lampiran Google Drive, dan mencetak Portofolio.</p>' +
            (s.studentPortalEnabled !== false
              ? '<a href="portal-murid.html" class="btn btn-emerald btn-sm btn-block">Masuk Portal Murid →</a>'
              : '<span class="badge badge-slate">Portal Murid Nonaktif</span>') +
          '</div>' +
        '</section>' +

        '<section class="card mb-6">' +
          '<h2 class="text-lg mb-3">Keunggulan Arsitektur Panduan PKL SMK 2026</h2>' +
          '<div class="grid grid-3 text-sm">' +
            '<div><strong>✔ Rubrik Biner 0/1 &amp; 28 Preset Resmi</strong><p class="text-muted mt-2 mb-0">Skor objektif tanpa pembulatan ganda, mendukung 8 konsentrasi keahlian SMK serta auto-deskripsi rapor non-kontradiktif.</p></div>' +
            '<div><strong>✔ Rotasi Multi-DUDI (TRS) Terisolasi</strong><p class="text-muted mt-2 mb-0">Satu murid dapat ditempatkan di 2+ DUDI secara berurutan dengan catatan instruktur &amp; penilaian terpisah rapi sebelum dikonsolidasi.</p></div>' +
            '<div><strong>✔ Cetak PDF A4 &amp; Ekspor Word (.doc)</strong><p class="text-muted mt-2 mb-0">Rapor Akhir, Observasi, Rubrik DUDI, Modul Ajar 6 Bulan, Kartu Portal, dan Portofolio Murid siap cetak A4 &amp; unduh Word Arial Narrow 12pt.</p></div>' +
          '</div>' +
        '</section>' +

        '<footer class="flex flex-wrap items-center justify-between gap-2 text-xs text-subtle" style="padding-top:12px;border-top:1px solid #cbd5e1">' +
          '<div>' + SIM.escapeHtml(s.schoolName) + (s.schoolAddress ? ' · ' + SIM.escapeHtml(s.schoolAddress) : '') + '</div>' +
          '<div class="flex flex-wrap items-center gap-3">' +
            '<button type="button" class="btn btn-ghost btn-xs" id="btn-gas-cfg-footer">⚙️ Konfigurasi Endpoint Apps Script</button>' +
          '</div>' +
        '</footer>' +
      '</div>';

    var btnTop = document.getElementById("btn-cfg-top");
    if (btnTop) btnTop.onclick = function () { SIM.openGasConfigModal(); };
    document.getElementById("btn-gas-cfg-footer").onclick = function () { SIM.openGasConfigModal(); };
    document.getElementById("btn-open-dudi-slug").onclick = openDudiModal;
    SIM.renderMobileBottomNav([
      { id: "home", ico: "🏠", label: "Beranda", href: "index.html", active: true },
      { id: "guru", ico: "👩‍🏫", label: isLoggedIn ? "Dashboard" : "Guru/Admin", href: isLoggedIn ? "dashboard.html" : "login.html" },
      { id: "murid", ico: "🎓", label: "Murid", href: "portal-murid.html" },
      { id: "dudi", ico: "🏢", label: "DUDI", onClick: openDudiModal },
      { id: "guide", ico: "📖", label: "Panduan", href: "guide.html" }
    ]);
    function openDudiModal() {
      SIM.openModal({
        title: "Masuk Portal Instruktur DUDI",
        bodyHtml:
          '<p class="text-sm text-muted mb-3">Masukkan kode/tautan akses (slug) DUDI yang dikirim oleh Guru Pembimbing melalui WhatsApp, atau langsung klik tautan Magic Link dari Guru Pembimbing.</p>' +
          '<div class="field-group"><label class="field-label">Kode Akses / Magic Link DUDI</label><input type="text" id="dudi-slug-input" placeholder="contoh: apotek-saras-farma-2026 atau tempel URL lengkap"></div>',
        footerHtml:
          '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
          '<button type="button" class="btn btn-primary" id="btn-go-dudi">Buka Portal DUDI</button>',
        onMount: function (m) {
          m.querySelector("#btn-go-dudi").onclick = function () {
            var v = m.querySelector("#dudi-slug-input").value.trim();
            if (!v) return SIM.toast("Masukkan kode akses atau tautan DUDI.", "warning");
            var match = v.match(/[?&]token=([^&#]+)/i);
            var slug = match ? decodeURIComponent(match[1]) : v.replace(/^.*\/dudi\//i, "").replace(/[/?#].*$/, "");
            window.location.href = "portal-dudi.html?token=" + encodeURIComponent(slug);
          };
        }
      });
    }
  }

  render(school, null);
  try {
    await SIM.apiQuery("getPublicBranding", {}, function (pub) {
      SIM.Auth.setSession(null, null, pub);
      render(pub, true);
    }, { noAuth: true, silent: true, timeoutMs: 18000 });
  } catch (e) {
    render(school, false);
  }
})();
