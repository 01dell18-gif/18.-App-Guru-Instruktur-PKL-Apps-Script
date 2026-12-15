/* Portal Murid PKL (Panduan 2026) — portal-murid.html */
(async function () {
  var root = document.getElementById("app-root");
  var prefillNis = SIM.getQueryParam("nis");
  var state = { tab: "ringkasan", taskTab: "SELF_ASSESSMENT", data: null, editingSub: null, proofMode: "UPLOAD", pendingFile: null, clearExistingAttachment: false };

  async function init() {
    if (SIM.Auth.getStudentToken()) {
      await loadPortal();
    } else {
      var pub = SIM.Auth.getCachedSchool() || { schoolName: SIM.CONFIG.DEFAULT_SCHOOL_NAME, logoUrl: SIM.CONFIG.DEFAULT_LOGO_URL };
      renderLogin(pub);
      try {
        await SIM.apiQuery("getPublicBranding", {}, function (p) {
          pub = p;
          SIM.Auth.setSession(null, null, pub);
          renderLogin(pub);
        }, { noAuth: true, silent: true, timeoutMs: 15000 });
      } catch (e) {}
    }
  }

  function renderLogin(school, errMsg) {
    SIM.renderMobileBottomNav([]);
    root.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px">' +
        '<div style="width:100%;max-width:430px">' +
          '<div class="card" style="padding:28px 24px">' +
            '<div style="text-align:center;margin-bottom:20px">' +
              '<div style="width:60px;height:60px;margin:0 auto 10px;border-radius:14px;background:#f8fbfe;border:1.5px solid #a7f3d0;padding:5px;display:flex;align-items:center;justify-content:center">' + SIM.renderBrandLogo(school.logoUrl, 48) + '</div>' +
              '<span class="badge badge-emerald mb-2">Portal Murid PKL · Panduan 2026</span>' +
              '<h1 class="text-xl" style="color:#075985">Masuk Portal Murid</h1>' +
              '<div class="text-xs text-muted mt-1">' + SIM.escapeHtml(school.schoolName || SIM.CONFIG.DEFAULT_SCHOOL_NAME) + '</div>' +
            '</div>' +
            (SIM.Auth.isStorageBlocked() ? '<div class="alert alert-warning mb-3"><div>Browser membatasi penyimpanan di mode embed (Google Sites). <a href="' + SIM.escapeHtml(window.location.href) + '" target="_blank" rel="noopener"><strong>Buka di Tab Penuh ↗</strong></a> agar sesi login tidak terputus.</div></div>' : '') +
            (school.studentPortalEnabled === false ? '<div class="alert alert-warning mb-3">Portal Murid sedang dinonaktifkan sementara oleh Administrator Sekolah.</div>' : '') +
            (errMsg ? '<div class="alert alert-danger mb-3">' + SIM.escapeHtml(errMsg) + '</div>' : '') +
            '<form id="stu-login-form">' +
              '<div class="field-group"><label class="field-label">NIS (Nomor Induk Siswa) *</label><input type="text" id="sl-nis" required value="' + SIM.escapeHtml(prefillNis) + '" placeholder="Masukkan NIS Anda"></div>' +
              '<div class="field-group"><label class="field-label">PIN 6-Digit Portal Murid *</label><input type="password" inputmode="numeric" maxlength="6" id="sl-pin" required placeholder="••••••" style="text-align:center;font-size:20px;letter-spacing:0.3em;font-weight:800"></div>' +
              '<button type="submit" class="btn btn-emerald btn-lg btn-block" id="btn-sl-go" ' + (school.studentPortalEnabled === false ? "disabled" : "") + '>🎓 Masuk Portal Murid</button>' +
            '</form>' +
            '<div class="flex justify-between mt-4 text-xs" style="border-top:1px solid #e2ecf4;padding-top:12px">' +
              '<a href="index.html">← Beranda</a>' +
              '<a href="login.html">Login Guru / Admin →</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById("stu-login-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var b = document.getElementById("btn-sl-go"); b.disabled = true; b.textContent = "Memverifikasi...";
      try {
        var r = await SIM.apiCall("studentLogin", {
          nis: document.getElementById("sl-nis").value.trim(),
          pin: document.getElementById("sl-pin").value.trim()
        }, { noAuth: true, skipAuthRedirect: true });
        SIM.Auth.setStudentToken(r.studentToken);
        SIM.toast("Selamat datang, " + r.student.name + "!", "success");
        await loadPortal();
      } catch (e) {
        renderLogin(school, e.message);
      }
    };
  }

  async function loadPortal() {
    if (!state.data) root.innerHTML = SIM.skeletonHtml("dashboard");
    try {
      await SIM.apiQuery("studentMe", {}, function (d) {
        state.data = d;
        renderPortal();
      }, { portalType: "STUDENT", skipAuthRedirect: true });
    } catch (e) {
      SIM.Auth.clearStudent();
      renderLogin(SIM.Auth.getCachedSchool() || {}, e.message);
    }
  }

  function renderPortal() {
    var d = state.data;
    var s = d.student;
    var reviewedCount = (d.submissions || []).filter(function (x) { return x.status === "REVIEWED"; }).length;
    var remainingTasks = Math.max(0, 4 - reviewedCount);
    root.innerHTML =
      '<div class="mobile-safe-page morph-enter" style="max-width:1060px;margin:0 auto;padding:18px 14px 56px">' +
        '<div class="hero-banner mb-4">' +
          '<div class="flex flex-wrap items-center justify-between gap-3">' +
            '<div class="flex items-center gap-3">' +
              '<div style="width:46px;height:46px;border-radius:999px;overflow:hidden;background:rgba(255,255,255,0.22);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px">' +
                (s.avatarUrl ? SIM.renderDriveImg(s.avatarUrl, { size: "w200", style: "width:100%;height:100%;object-fit:cover" }) : SIM.escapeHtml(s.name.charAt(0).toUpperCase())) +
              '</div>' +
              '<div>' +
                '<div class="text-xs" style="color:#bae6fd;font-weight:700">' + SIM.escapeHtml(d.school.schoolName) + ' · PORTAL MURID PKL 2026</div>' +
                '<h1 class="text-xl">' + SIM.escapeHtml(s.name) + '</h1>' +
                '<div class="text-xs" style="color:#e0f2fe">NIS ' + SIM.escapeHtml(s.nis) + ' · ' + SIM.escapeHtml(s.className) + ' · ' + SIM.escapeHtml(s.concentration) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="flex flex-wrap gap-2">' +
              '<a href="report-portfolio.html" target="_blank" class="btn btn-sm" style="background:#fff;color:#075985">🖨️ Cetak / Word Portofolio</a>' +
              '<button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff" id="btn-stu-out">🚪 Keluar</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="tabs-bar">' +
          '<button type="button" class="tab-btn ' + (state.tab === "ringkasan" ? "active" : "") + '" data-stab="ringkasan">📊 Ringkasan</button>' +
          '<button type="button" class="tab-btn ' + (state.tab === "tp" ? "active" : "") + '" data-stab="tp">🎯 Target TP &amp; Nilai</button>' +
          '<button type="button" class="tab-btn ' + (state.tab === "modul" ? "active" : "") + '" data-stab="modul">📘 Modul Ajar (' + d.modules.length + ')</button>' +
          '<button type="button" class="tab-btn ' + (state.tab === "tugas" ? "active" : "") + '" data-stab="tugas">📝 Tugas 2026 (' + d.submissions.length + ')</button>' +
          '<button type="button" class="tab-btn ' + (state.tab === "logbook" ? "active" : "") + '" data-stab="logbook">📓 Jurnal Harian (' + d.logbooks.length + ')</button>' +
          '<button type="button" class="tab-btn ' + (state.tab === "profil" ? "active" : "") + '" data-stab="profil">👤 Profil &amp; TTD</button>' +
        '</div>' +
        '<div id="stu-tab-pane"></div>' +
      '</div>';

    document.getElementById("btn-stu-out").onclick = function () { SIM.Auth.clearStudent(); SIM.invalidateQueryCache(); init(); };
    root.querySelectorAll("[data-stab]").forEach(function (b) {
      b.onclick = function () { state.tab = this.getAttribute("data-stab"); state.editingSub = null; renderPortal(); };
    });

    var goTab = function (t) {
      return function () { state.tab = t; state.editingSub = null; renderPortal(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    };
    SIM.renderMobileBottomNav([
      { id: "ringkasan", ico: "📊", label: "Ringkas", active: state.tab === "ringkasan", onClick: goTab("ringkasan") },
      { id: "tp", ico: "🎯", label: "TP/Nilai", active: state.tab === "tp" || state.tab === "modul", onClick: goTab("tp") },
      { id: "tugas", ico: "📝", label: "Tugas", active: state.tab === "tugas", badge: remainingTasks > 0 ? String(remainingTasks) : "", onClick: goTab("tugas") },
      { id: "logbook", ico: "📓", label: "Jurnal", active: state.tab === "logbook", onClick: goTab("logbook") },
      { id: "profil", ico: "👤", label: "Profil", active: state.tab === "profil", onClick: goTab("profil") }
    ]);

    var pane = document.getElementById("stu-tab-pane");
    if (state.tab === "ringkasan") renderRingkasan(pane, d);
    else if (state.tab === "tp") renderTp(pane, d);
    else if (state.tab === "modul") renderModul(pane, d);
    else if (state.tab === "tugas") renderTugas(pane, d);
    else if (state.tab === "logbook") renderLogbook(pane, d);
    else renderProfil(pane, d);
  }

  function renderRingkasan(pane, d) {
    pane.innerHTML =
      '<div class="grid grid-4 mb-4">' +
        '<div class="kpi-card"><div class="kpi-label">Progres Penilaian TP</div><div class="kpi-value">' + d.progress.overallPercent + '%</div><div class="kpi-sub">' + d.progress.overallAssessed + '/' + d.progress.overallTotal + ' TP dinilai</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Nilai Akhir</div><div class="kpi-value" style="color:#059669">' + (d.canShowScores ? (d.finalScoreDisplay || "—") : "🔒") + '</div><div class="kpi-sub">' + (d.canShowScores ? (d.finalPredicate || "Menunggu lengkap") : "Tampil setelah finalisasi") + '</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Tugas Panduan 2026</div><div class="kpi-value" style="color:#0f766e">' + d.submissions.length + '</div><div class="kpi-sub">' + d.submissions.filter(function (x) { return x.status === "REVIEWED"; }).length + ' disetujui guru</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Jurnal &amp; Absensi</div><div class="kpi-value">' + d.logbooks.length + '</div><div class="kpi-sub">S:' + d.attendance.sickDays + ' I:' + d.attendance.permitDays + ' A:' + d.attendance.absentDays + '</div></div>' +
      '</div>' +
      '<div class="grid grid-2">' +
        '<div class="card">' +
          '<h3 class="text-base mb-2">Tempat PKL &amp; Pembimbing</h3>' +
          '<div class="text-sm mb-3">Guru Pembimbing: <strong>' + SIM.escapeHtml(d.teacher.name) + '</strong></div>' +
          (d.placements.length === 0 ? '<div class="text-sm text-muted">Belum ditempatkan.</div>' : d.placements.map(function (p) {
            return '<div style="padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe" class="mb-2">' +
              '<span class="badge badge-blue">Rotasi ' + p.rotationOrder + ' · ' + SIM.escapeHtml(p.status) + '</span>' +
              '<div class="font-bold mt-1">' + SIM.escapeHtml(p.dudiName) + '</div>' +
              '<div class="text-xs text-muted">Instruktur: ' + SIM.escapeHtml(p.instructorName) + (p.jobTitle ? ' · ' + SIM.escapeHtml(p.jobTitle) : '') + '</div>' +
              '<div class="text-xs text-subtle">' + SIM.formatDateId(p.startDate) + ' – ' + SIM.formatDateId(p.endDate) + '</div>' +
            '</div>';
          }).join("")) +
        '</div>' +
        '<div class="card">' +
          '<h3 class="text-base mb-2">Alur Kerja Tugas Panduan 2026 (Berurutan 1 → 4)</h3>' +
          '<ol class="text-sm text-muted" style="margin:0 0 12px 18px;padding:0;line-height:1.7">' +
            '<li><strong>Asesmen Mandiri B/S (Memahami):</strong> Cek pemahaman POS &amp; K3LH awal PKL.</li>' +
            '<li><strong>Job Sheet (Mengaplikasi):</strong> Catat tahapan kerja &amp; unggah foto bukti karya ke Google Drive.</li>' +
            '<li><strong>Jurnal Refleksi (Merefleksi):</strong> Jawab refleksi kendala, keberhasilan, &amp; pengembangan diri.</li>' +
            '<li><strong>Alur Bisnis &amp; Wirausaha (Tahap Akhir):</strong> Observasi alur bisnis DUDI &amp; peluang wirausaha.</li>' +
          '</ol>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-go-tugas">📝 Kerjakan Tugas 2026 Sekarang →</button>' +
        '</div>' +
      '</div>';
    pane.querySelector("#btn-go-tugas").onclick = function () { state.tab = "tugas"; renderPortal(); };
  }

  function renderTp(pane, d) {
    pane.innerHTML =
      (!d.canShowScores ? '<div class="alert alert-info mb-4">Kebijakan sekolah menyembunyikan angka nilai sementara hingga rapor difinalisasi oleh Guru Pembimbing. Anda tetap dapat mempelajari seluruh target indikator TP berikut.</div>' : '') +
      '<div class="flex" style="flex-direction:column;gap:12px">' + d.rows.map(function (r, idx) {
        return '<div class="card card-compact">' +
          '<div class="flex flex-wrap items-start justify-between gap-2 mb-2">' +
            '<div><span class="badge ' + (r.assessorRole === "INSTRUCTOR" ? "badge-teal" : "badge-blue") + '">' + (r.assessorRole === "INSTRUCTOR" ? ("Instruktur · " + SIM.escapeHtml(r.dudiName || "DUDI")) : "Guru Pembimbing") + '</span><div class="font-bold text-base mt-1">' + (idx + 1) + '. ' + SIM.escapeHtml(r.title) + '</div></div>' +
            (d.canShowScores && r.averageScoreDisplay ? ('<div style="text-align:right"><div class="font-bold text-lg" style="color:#075985">' + SIM.escapeHtml(r.averageScoreDisplay) + '</div>' + SIM.severityBadge(r.severity, r.predicate || "-") + '</div>') : '<span class="badge badge-slate">' + r.tasksCount + ' penugasan tercatat</span>') +
          '</div>' +
          (d.canShowScores && r.finalDescription ? '<div class="text-xs p-2 mb-2" style="background:#f0f9ff;border-radius:8px">' + SIM.escapeHtml(r.finalDescription) + '</div>' : '') +
          '<details><summary class="text-xs font-bold" style="cursor:pointer;color:#0369a1">Lihat ' + r.indicators.length + ' Indikator Kompetensi Target</summary>' +
            '<ol style="margin:6px 0 0 18px;padding:0;font-size:12.5px">' + r.indicators.map(function (ind) { return '<li>' + (ind.category ? '<strong>[' + SIM.escapeHtml(ind.category) + ']</strong> ' : '') + SIM.escapeHtml(ind.description) + '</li>'; }).join("") + '</ol>' +
          '</details>' +
        '</div>';
      }).join("") + '</div>';
  }

  function renderModul(pane, d) {
    if (d.modules.length === 0) {
      pane.innerHTML = '<div class="card"><div class="alert alert-info">Guru Pembimbing belum menerbitkan Modul Ajar 6 Bulan untuk tempat PKL Anda.</div></div>';
      return;
    }
    pane.innerHTML = '<div class="flex" style="flex-direction:column;gap:16px">' + d.modules.map(function (m) {
      var c = m.content || {};
      return '<div class="card">' +
        '<div class="badge badge-blue mb-1">' + SIM.escapeHtml(m.dudiName) + ' · ' + SIM.escapeHtml(m.duration) + '</div>' +
        '<h2 class="text-lg mb-2">' + SIM.escapeHtml(m.title) + '</h2>' +
        '<p class="text-sm text-muted">' + SIM.escapeHtml(c.deskripsiPelaksanaan || c.kesiapanMurid || "") + '</p>' +
        '<h4 class="text-sm mt-3 mb-2">Rencana 6 Bulan (24 Minggu)</h4>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Bulan</th><th>Fokus Tahap</th><th>Kegiatan Utama</th><th>Target Bukti</th></tr></thead><tbody>' +
        (c.rencanaEnamBulan || []).map(function (bl) {
          return '<tr><td class="font-bold text-xs">' + SIM.escapeHtml(bl.bulanKe) + '</td><td class="text-xs">' + SIM.escapeHtml(bl.fokusTahap) + '</td><td class="text-xs">' + SIM.escapeHtml(bl.kegiatanUtama) + '</td><td class="text-xs">' + SIM.escapeHtml(bl.targetBukti) + '</td></tr>';
        }).join("") + '</tbody></table></div>' +
        (c.jobSheet && c.jobSheet.ketentuanK3lh ? '<div class="mt-3"><strong class="text-xs">Ketentuan K3LH &amp; Budaya Kerja:</strong><ul class="text-xs text-muted" style="margin:4px 0 0 18px">' + c.jobSheet.ketentuanK3lh.map(function (k) { return '<li>' + SIM.escapeHtml(k) + '</li>'; }).join("") + '</ul></div>' : '') +
      '</div>';
    }).join("") + '</div>';
  }

  function renderTugas(pane, d) {
    /* INVARIAN Catatan.md: Urutan 1 -> 4 sesuai Panduan 2026! */
    var taskOrder = [
      { key: "SELF_ASSESSMENT", label: "1. Asesmen Mandiri B/S (Memahami)", guide: "Unggah foto catatan orientasi/POS (opsional) atau tautan folder dokumentasi orientasi." },
      { key: "JOB_SHEET", label: "2. Job Sheet (Mengaplikasi)", guide: "Unggah foto hasil karya/praktik kerja nyata (JPG/PNG/PDF/Word maks. 4 MB ke Drive) ATAU tempel tautan Google Drive/Figma/Behance." },
      { key: "REFLECTION", label: "3. Jurnal Refleksi (Merefleksi)", guide: "Lampirkan dokumentasi kegiatan diskusi/mentoring atau biarkan kosong bila cukup jawaban tertulis." },
      { key: "PORTFOLIO_BUSINESS", label: "4. Alur Bisnis & Wirausaha (Tahap Akhir)", guide: "Unggah bagan alur bisnis / salindia presentasi (PDF/Word/Foto) ATAU tempel tautan presentasi Canva/Slides/Drive." }
    ];
    var activeMeta = taskOrder.find(function (t) { return t.key === state.taskTab; }) || taskOrder[0];
    var ed = state.editingSub;
    var isReviewedLock = ed && ed.status === "REVIEWED";

    var modAsesmen = (d.modules[0] && d.modules[0].content && Array.isArray(d.modules[0].content.asesmenMandiri) && d.modules[0].content.asesmenMandiri.length > 0)
      ? d.modules[0].content.asesmenMandiri
      : d.defaultSelfAssessmentItems;
    var modRefl = (d.modules[0] && d.modules[0].content && Array.isArray(d.modules[0].content.jurnalRefleksi) && d.modules[0].content.jurnalRefleksi.length > 0)
      ? d.modules[0].content.jurnalRefleksi
      : d.defaultReflectionQuestions;

    var formFieldsHtml = "";
    var p = (ed && ed.payload) || {};
    var k3lhDefaults = (d.modules[0] && d.modules[0].content && d.modules[0].content.jobSheet && Array.isArray(d.modules[0].content.jobSheet.ketentuanK3lh) && d.modules[0].content.jobSheet.ketentuanK3lh.length > 0)
      ? d.modules[0].content.jobSheet.ketentuanK3lh
      : ["Mengenakan seragam kerja / APD sesuai aturan tempat PKL", "Memeriksa keamanan alat, kelistrikan, dan kebersihan 5R area kerja", "Mematuhi POS & menjaga kerahasiaan data (NDA) mitra DUDI"];

    if (state.taskTab === "SELF_ASSESSMENT") {
      /* INVARIAN AUDIT: Jangan pre-check BENAR pada isian baru agar murid wajib membaca & memilih sadar! */
      var saItems = (ed && Array.isArray(p.items) && p.items.length > 0) ? p.items : modAsesmen.map(function (it) { return { category: it.category || "", statement: it.statement, answer: "" }; });
      formFieldsHtml =
        '<div class="alert alert-info mb-3" style="padding:8px 12px;font-size:12px">Pilih <strong>BENAR</strong> atau <strong>SALAH</strong> pada setiap pernyataan berikut secara mandiri (kunci jawaban disimpan oleh Guru Pembimbing).</div>' +
        '<div class="flex mb-3" style="flex-direction:column;gap:8px">' + saItems.map(function (it, idx) {
          return '<div style="padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe">' +
            '<div class="text-xs font-bold text-subtle">' + (idx + 1) + '. ' + SIM.escapeHtml(it.category || "Pernyataan") + '</div>' +
            '<div class="text-sm mb-2">' + SIM.escapeHtml(it.statement) + '</div>' +
            '<div class="flex gap-4 text-xs font-bold">' +
              '<label class="flex items-center gap-1" style="cursor:pointer"><input type="radio" name="sa_' + idx + '" value="BENAR" ' + (it.answer === "BENAR" ? "checked" : "") + ' style="width:auto"> BENAR</label>' +
              '<label class="flex items-center gap-1" style="cursor:pointer"><input type="radio" name="sa_' + idx + '" value="SALAH" ' + (it.answer === "SALAH" ? "checked" : "") + ' style="width:auto"> SALAH</label>' +
            '</div>' +
          '</div>';
        }).join("") + '</div>';
    } else if (state.taskTab === "JOB_SHEET") {
      var checkedK3 = Array.isArray(p.k3lhChecklist) ? p.k3lhChecklist : [];
      formFieldsHtml =
        '<div class="field-group"><label class="field-label">Ringkasan Brief / Instruksi Kerja (Work Order) *</label><textarea id="js-brief" rows="2" placeholder="Jelaskan tugas yang diberikan instruktur...">' + SIM.escapeHtml(p.briefSummary || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Daftar Cek K3LH &amp; Budaya Kerja (Centang yang Diterapkan)</label>' +
          '<div class="flex" style="flex-direction:column;gap:6px;padding:10px;background:#f8fbfe;border:1px solid #cbd5e1;border-radius:10px">' +
            k3lhDefaults.map(function (k, ki) {
              var isCh = checkedK3.indexOf(k) >= 0;
              return '<label class="flex items-start gap-2 text-xs" style="cursor:pointer"><input type="checkbox" class="js-k3-cb" value="' + SIM.escapeHtml(k) + '" ' + (isCh ? "checked" : "") + ' style="width:auto;margin-top:2px"><span>' + SIM.escapeHtml(k) + '</span></label>';
            }).join("") +
          '</div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Alat, Bahan &amp; Perangkat Lunak yang Digunakan</label><input type="text" id="js-tools" value="' + SIM.escapeHtml(p.toolsUsed || "") + '" placeholder="Misal: Adobe Illustrator, Kamera DSLR, Scanner EFI, dll."></div>' +
        '<div class="field-group"><label class="field-label">Tahapan Kerja &amp; Hasil Akhir (Quality Control) *</label><textarea id="js-steps" rows="4" placeholder="Uraikan langkah kerja dari persiapan, eksekusi, pengecekan mutu hingga serah terima...">' + SIM.escapeHtml(p.workStepsResult || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Kendala &amp; Solusi Bersama Instruktur</label><textarea id="js-chal" rows="2">' + SIM.escapeHtml(p.challengesAndSolution || "") + '</textarea></div>';
    } else if (state.taskTab === "REFLECTION") {
      var rfItems = (ed && Array.isArray(p.answers) && p.answers.length > 0) ? p.answers : modRefl.map(function (q) { return { question: q, answer: "" }; });
      formFieldsHtml = rfItems.map(function (qa, idx) {
        return '<div class="field-group"><label class="field-label">' + (idx + 1) + '. ' + SIM.escapeHtml(qa.question) + '</label><textarea class="rf-ans" data-ridx="' + idx + '" rows="2" placeholder="Tuliskan refleksi jujur Anda...">' + SIM.escapeHtml(qa.answer || "") + '</textarea></div>';
      }).join("");
    } else {
      formFieldsHtml =
        '<div class="field-group"><label class="field-label">Observasi Alur Bisnis / Proses Layanan Mitra DUDI *</label><textarea id="pb-flow" rows="3" placeholder="Jelaskan alur dari order masuk, produksi/layanan, kontrol mutu, hingga pembayaran/serah terima...">' + SIM.escapeHtml(p.businessFlowObservation || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Struktur Tim, POS &amp; Budaya Kerja (5R/K3LH)</label><textarea id="pb-sop" rows="2">' + SIM.escapeHtml(p.teamAndSopNotes || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Ringkasan Portofolio Karya / Pengalaman Terbaik *</label><textarea id="pb-port" rows="2">' + SIM.escapeHtml(p.portfolioSummary || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Gagasan Peluang Wirausaha Mandiri Setelah Lulus *</label><textarea id="pb-idea" rows="2">' + SIM.escapeHtml(p.entrepreneurshipIdea || "") + '</textarea></div>';
    }

    var filteredSubs = d.submissions.filter(function (x) { return x.taskType === state.taskTab; });

    /* Visual 4-Step Panduan 2026 Progress Stepper */
    var stepperHtml = '<div class="grid grid-4 mb-4" style="gap:10px">' + taskOrder.map(function (t) {
      var listT = d.submissions.filter(function (x) { return x.taskType === t.key; });
      var hasRev = listT.some(function (x) { return x.status === "REVIEWED"; });
      var hasNeeds = listT.some(function (x) { return x.status === "NEEDS_REVISION"; });
      var icon = hasRev ? "✔ Disetujui" : (hasNeeds ? "⚠ Revisi" : (listT.length > 0 ? "⏳ Terkirim (" + listT.length + ")" : "○ Belum"));
      var badgeCls = hasRev ? "badge-emerald" : (hasNeeds ? "badge-red" : (listT.length > 0 ? "badge-amber" : "badge-slate"));
      var isAct = state.taskTab === t.key;
      return '<button type="button" data-tt="' + t.key + '" style="text-align:left;padding:11px 12px;border-radius:12px;cursor:pointer;font-family:inherit;border:2px solid ' + (isAct ? "#0369a1" : "#cbd5e1") + ';background:' + (isAct ? "#f0f9ff" : "#ffffff") + '">' +
        '<div class="text-xs font-bold" style="color:#075985">' + SIM.escapeHtml(t.label) + '</div>' +
        '<div class="mt-2"><span class="badge ' + badgeCls + '">' + icon + '</span></div>' +
      '</button>';
    }).join("") + '</div>';

    pane.innerHTML =
      stepperHtml +

      '<div class="card mb-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-2 mb-3">' +
          '<h3 class="text-base">' + (ed ? ("Edit Kiriman: " + SIM.escapeHtml(ed.title)) : ("Kirim Baru — " + SIM.escapeHtml(activeMeta.label))) + '</h3>' +
          (ed ? '<button type="button" class="btn btn-outline btn-xs" id="btn-cancel-ed">Batal Edit</button>' : '') +
        '</div>' +
        (isReviewedLock ? '<div class="alert alert-success mb-3">✔ Tugas ini sudah disetujui (REVIEWED) oleh Guru Pembimbing sehingga terkunci dari pengubahan.</div>' : '') +
        '<div class="grid grid-3 mb-3">' +
          '<div class="field-group mb-0"><label class="field-label">Judul Tugas *</label><input type="text" id="sub-title" value="' + SIM.escapeHtml(ed ? ed.title : (activeMeta.label + " #" + (filteredSubs.length + 1))) + '"></div>' +
          '<div class="field-group mb-0"><label class="field-label">Tanggal Pelaksanaan</label><input type="date" id="sub-date" value="' + SIM.escapeHtml(ed && ed.workDate ? ed.workDate.slice(0, 10) : SIM.todayLocalIso()) + '"></div>' +
          '<div class="field-group mb-0"><label class="field-label">Terkait Tujuan Pembelajaran (Opsional)</label><select id="sub-lo"><option value="">-- Umum --</option>' + d.objectives.map(function (o) { return '<option value="' + SIM.escapeHtml(o.id) + '" ' + (ed && ed.learningObjectiveId === o.id ? "selected" : "") + '>' + SIM.escapeHtml(o.title.slice(0, 65)) + '</option>'; }).join("") + '</select></div>' +
        '</div>' +

        formFieldsHtml +

        /* Toggle Switch Bukti Kerja TANPA menghapus isian form! (DOM show/hide) */
        '<div style="padding:14px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px" class="mb-4">' +
          '<div class="flex flex-wrap items-center justify-between gap-2 mb-2">' +
            '<strong class="text-xs" style="color:#075985">Bukti Pendukung Karya (Opsional)</strong>' +
            '<div class="seg-switch">' +
              '<button type="button" class="' + (state.proofMode === "UPLOAD" ? "active" : "") + '" id="pm-up">📤 Upload File/Foto ke Drive</button>' +
              '<button type="button" class="' + (state.proofMode === "URL" ? "active" : "") + '" id="pm-url">🔗 Tautan URL</button>' +
            '</div>' +
          '</div>' +
          '<div class="text-xs text-muted mb-2">' + SIM.escapeHtml(activeMeta.guide) + '</div>' +
          '<div id="proof-upload-box" style="display:' + (state.proofMode === "UPLOAD" ? "block" : "none") + '">' +
            '<input type="file" id="sub-file" accept="image/png,image/jpeg,image/webp,application/pdf,.doc,.docx">' +
            '<div id="sub-file-info" class="text-xs text-subtle mt-1">' +
              (state.pendingFile ? ('Siap unggah: <strong>' + SIM.escapeHtml(state.pendingFile.name) + '</strong>') : (ed && ed.attachmentUrl && !state.clearExistingAttachment ? ('Lampiran tersimpan: <a href="' + SIM.escapeHtml(ed.attachmentUrl) + '" target="_blank">' + SIM.escapeHtml(ed.attachmentName) + ' ↗</a> <button type="button" class="btn btn-danger-outline btn-xs" id="btn-clr-att" style="margin-left:6px">Hapus Lampiran</button>') : 'Format: PNG/JPG/WebP, PDF, Word (.doc/.docx) maks. 4 MB. Otomatis disimpan ke Folder Google Drive sekolah.')) +
            '</div>' +
          '</div>' +
          '<div id="proof-url-box" style="display:' + (state.proofMode === "URL" ? "block" : "none") + '">' +
            '<input type="url" id="sub-url" value="' + SIM.escapeHtml(ed ? ed.evidenceUrl : "") + '" placeholder="https://drive.google.com/... atau link karya lainnya">' +
          '</div>' +
        '</div>' +

        '<button type="button" class="btn btn-emerald" id="btn-submit-task" ' + (isReviewedLock ? "disabled" : "") + '>🚀 ' + (ed ? "Perbarui Kiriman Tugas" : "Kirim Tugas ke Guru Pembimbing") + '</button>' +
      '</div>' +

      '<div class="card">' +
        '<h3 class="text-base mb-3">Riwayat Kiriman — ' + SIM.escapeHtml(activeMeta.label) + ' (' + filteredSubs.length + ')</h3>' +
        (filteredSubs.length === 0 ? '<div class="text-sm text-muted">Belum ada kiriman pada kategori tugas ini.</div>' : '<div class="flex" style="flex-direction:column;gap:10px">' + filteredSubs.map(function (sub) {
          var stB = sub.status === "REVIEWED" ? '<span class="badge badge-emerald">✔ Disetujui Guru (Terkunci)</span>'
            : (sub.status === "NEEDS_REVISION" ? '<span class="badge badge-red">⚠ Perlu Revisi</span>' : '<span class="badge badge-amber">⏳ Menunggu Review</span>');
          return '<div style="padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe">' +
            '<div class="flex flex-wrap items-center justify-between gap-2">' +
              '<div><strong>' + SIM.escapeHtml(sub.title) + '</strong> <span class="text-xs text-subtle">· ' + SIM.formatDateId(sub.workDate) + '</span></div>' +
              stB +
            '</div>' +
            (sub.reviewerNote ? '<div class="alert alert-warning mt-2" style="padding:8px 10px;font-size:12px"><strong>Catatan Guru:</strong> ' + SIM.escapeHtml(sub.reviewerNote) + '</div>' : '') +
            '<div class="flex flex-wrap gap-2 mt-2">' +
              (sub.attachmentUrl ? '<a href="' + SIM.escapeHtml(sub.attachmentUrl) + '" target="_blank" class="btn btn-outline btn-xs">📎 ' + SIM.escapeHtml(sub.attachmentName || "Lampiran Drive") + '</a>' : '') +
              (sub.evidenceUrl ? '<a href="' + SIM.escapeHtml(sub.evidenceUrl) + '" target="_blank" class="btn btn-outline btn-xs">🔗 Tautan Bukti</a>' : '') +
              (sub.status !== "REVIEWED" ? '<button type="button" class="btn btn-outline btn-xs" data-ed-sub="' + SIM.escapeHtml(sub.id) + '">✏️ Edit</button><button type="button" class="btn btn-danger-outline btn-xs" data-del-sub="' + SIM.escapeHtml(sub.id) + '">Hapus</button>' : '') +
            '</div>' +
          '</div>';
        }).join("") + '</div>') +
      '</div>';

    pane.querySelectorAll("[data-tt]").forEach(function (b) {
      b.onclick = function () { state.taskTab = this.getAttribute("data-tt"); state.editingSub = null; state.pendingFile = null; state.clearExistingAttachment = false; renderTugas(pane, d); };
    });
    var bCan = pane.querySelector("#btn-cancel-ed"); if (bCan) bCan.onclick = function () { state.editingSub = null; state.pendingFile = null; state.clearExistingAttachment = false; renderTugas(pane, d); };
    var bClrAtt = pane.querySelector("#btn-clr-att");
    if (bClrAtt) bClrAtt.onclick = function () { state.clearExistingAttachment = true; pane.querySelector("#sub-file-info").textContent = "Lampiran lama akan dihapus saat disimpan."; };

    function switchProofDom(mode) {
      state.proofMode = mode;
      pane.querySelector("#pm-up").classList.toggle("active", mode === "UPLOAD");
      pane.querySelector("#pm-url").classList.toggle("active", mode === "URL");
      pane.querySelector("#proof-upload-box").style.display = mode === "UPLOAD" ? "block" : "none";
      pane.querySelector("#proof-url-box").style.display = mode === "URL" ? "block" : "none";
    }
    pane.querySelector("#pm-up").onclick = function () { switchProofDom("UPLOAD"); };
    pane.querySelector("#pm-url").onclick = function () { switchProofDom("URL"); };

    var fIn = pane.querySelector("#sub-file");
    if (fIn) fIn.onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      try {
        var uri = await SIM.fileToDataUri(f, 4 * 1024 * 1024);
        state.pendingFile = { name: f.name, dataUri: uri };
        state.clearExistingAttachment = false;
        pane.querySelector("#sub-file-info").innerHTML = 'Siap unggah ke Google Drive: <strong>' + SIM.escapeHtml(f.name) + '</strong>';
      } catch (e) { SIM.toast(e.message, "error"); fIn.value = ""; }
    };

    pane.querySelector("#btn-submit-task").onclick = async function () {
      var btn = this;
      var payloadObj = {};
      if (state.taskTab === "SELF_ASSESSMENT") {
        var src = (ed && Array.isArray(p.items) && p.items.length > 0) ? p.items : modAsesmen;
        var unanswered = 0;
        var mappedItems = src.map(function (it, idx) {
          var checked = pane.querySelector('input[name="sa_' + idx + '"]:checked');
          if (!checked) unanswered++;
          return { category: it.category || "", statement: it.statement, answer: checked ? checked.value : "" };
        });
        if (unanswered > 0) {
          return SIM.toast("Harap pilih BENAR atau SALAH untuk seluruh pernyataan (" + unanswered + " belum dijawab).", "warning");
        }
        payloadObj = {
          moduleTitle: (d.modules[0] && d.modules[0].title) || "Asesmen Mandiri PKL",
          items: mappedItems
        };
      } else if (state.taskTab === "JOB_SHEET") {
        var k3Sel = [];
        pane.querySelectorAll(".js-k3-cb:checked").forEach(function (cb) { k3Sel.push(cb.value); });
        payloadObj = {
          briefSummary: pane.querySelector("#js-brief").value.trim(),
          k3lhChecklist: k3Sel,
          toolsUsed: pane.querySelector("#js-tools").value.trim(),
          workStepsResult: pane.querySelector("#js-steps").value.trim(),
          challengesAndSolution: pane.querySelector("#js-chal").value.trim()
        };
      } else if (state.taskTab === "REFLECTION") {
        var rfSrc = (ed && Array.isArray(p.answers) && p.answers.length > 0) ? p.answers.map(function (x) { return x.question; }) : modRefl;
        payloadObj = {
          moduleTitle: (d.modules[0] && d.modules[0].title) || "Jurnal Refleksi Murid",
          answers: rfSrc.map(function (q, idx) {
            var ta = pane.querySelector('.rf-ans[data-ridx="' + idx + '"]');
            return { question: q, answer: ta ? ta.value.trim() : "" };
          })
        };
      } else {
        payloadObj = {
          businessFlowObservation: pane.querySelector("#pb-flow").value.trim(),
          teamAndSopNotes: pane.querySelector("#pb-sop").value.trim(),
          portfolioSummary: pane.querySelector("#pb-port").value.trim(),
          entrepreneurshipIdea: pane.querySelector("#pb-idea").value.trim()
        };
      }

      btn.disabled = true; btn.textContent = "Mengunggah & menyimpan...";
      try {
        var urlVal = pane.querySelector("#sub-url") ? pane.querySelector("#sub-url").value.trim() : "";
        var req = {
          id: ed ? ed.id : "",
          taskType: state.taskTab,
          title: pane.querySelector("#sub-title").value.trim(),
          workDate: pane.querySelector("#sub-date").value,
          learningObjectiveId: pane.querySelector("#sub-lo").value,
          taskNumber: ed ? ed.taskNumber : (filteredSubs.length + 1),
          payload: payloadObj,
          evidenceUrl: state.proofMode === "URL" ? urlVal : (ed ? ed.evidenceUrl : ""),
          clearAttachment: state.clearExistingAttachment
        };
        if (state.proofMode === "UPLOAD" && state.pendingFile) {
          req.attachmentDataUri = state.pendingFile.dataUri;
          req.attachmentName = state.pendingFile.name;
        }
        await SIM.apiCall("studentSaveSubmission", req, { portalType: "STUDENT", timeoutMs: 55000 });
        state.editingSub = null;
        state.pendingFile = null;
        state.clearExistingAttachment = false;
        SIM.toast("Tugas berhasil dikirim ke Guru Pembimbing!", "success");
        await loadPortal();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; btn.textContent = "🚀 Kirim Tugas ke Guru Pembimbing"; }
    };

    pane.querySelectorAll("[data-ed-sub]").forEach(function (b) {
      b.onclick = function () {
        var sid = this.getAttribute("data-ed-sub");
        state.editingSub = d.submissions.find(function (x) { return x.id === sid; }) || null;
        state.proofMode = state.editingSub && state.editingSub.evidenceUrl && !state.editingSub.attachmentUrl ? "URL" : "UPLOAD";
        renderTugas(pane, d);
      };
    });
    pane.querySelectorAll("[data-del-sub]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Kiriman Tugas", "Hapus tugas ini beserta lampirannya?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("studentDeleteSubmission", { id: this.getAttribute("data-del-sub") }, { portalType: "STUDENT" }); SIM.toast("Tugas dihapus.", "success"); loadPortal(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  function renderLogbook(pane, d) {
    pane.innerHTML =
      '<div class="card mb-4">' +
        '<h3 class="text-base mb-3">+ Catat Jurnal Kegiatan Harian PKL</h3>' +
        '<div class="grid grid-2 mb-2">' +
          '<div class="field-group mb-0"><label class="field-label">Tanggal *</label><input type="date" id="lb-date" value="' + SIM.todayLocalIso() + '"></div>' +
          '<div class="field-group mb-0"><label class="field-label">Judul Kegiatan *</label><input type="text" id="lb-title" placeholder="Contoh: Membuat layout brosur promosi produk"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Uraian Pelaksanaan Kegiatan *</label><textarea id="lb-desc" rows="3" placeholder="Jelaskan aktivitas, alat yang digunakan, dan hasil kerja hari ini..."></textarea></div>' +
        '<div class="field-group"><label class="field-label">Refleksi / Pembelajaran Hari Ini (Opsional)</label><input type="text" id="lb-refl" placeholder="Hal baru yang dipelajari hari ini..."></div>' +
        '<button type="button" class="btn btn-primary" id="btn-add-lb">💾 Simpan Jurnal Harian</button>' +
      '</div>' +
      '<div class="card">' +
        '<h3 class="text-base mb-3">Riwayat Jurnal Harian (' + d.logbooks.length + ' Entri)</h3>' +
        (d.logbooks.length === 0 ? '<div class="text-sm text-muted">Belum ada entri jurnal harian.</div>' : '<div class="flex" style="flex-direction:column;gap:8px">' + d.logbooks.map(function (l) {
          return '<div style="padding:11px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe">' +
            '<div class="flex items-center justify-between gap-2"><strong>' + SIM.formatDateId(l.activityDate) + ' — ' + SIM.escapeHtml(l.title) + '</strong><button type="button" class="btn btn-ghost btn-xs" data-del-lb="' + SIM.escapeHtml(l.id) + '" style="color:#be123c">Hapus</button></div>' +
            '<div class="text-sm text-muted mt-1">' + SIM.escapeHtml(l.description) + '</div>' +
            (l.reflection ? '<div class="text-xs text-subtle mt-1"><em>Refleksi: ' + SIM.escapeHtml(l.reflection) + '</em></div>' : '') +
          '</div>';
        }).join("") + '</div>') +
      '</div>';

    pane.querySelector("#btn-add-lb").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        await SIM.apiCall("studentAddLogbook", {
          activityDate: pane.querySelector("#lb-date").value,
          title: pane.querySelector("#lb-title").value.trim(),
          description: pane.querySelector("#lb-desc").value.trim(),
          reflection: pane.querySelector("#lb-refl").value.trim()
        }, { portalType: "STUDENT" });
        SIM.toast("Jurnal harian tersimpan!", "success");
        loadPortal();
      } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
    };
    pane.querySelectorAll("[data-del-lb]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Jurnal", "Hapus catatan jurnal harian ini?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("studentDeleteLogbook", { id: this.getAttribute("data-del-lb") }, { portalType: "STUDENT" }); loadPortal(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  function renderProfil(pane, d) {
    var s = d.student;
    var pendingAv = null;
    pane.innerHTML =
      '<div class="grid grid-2">' +
        '<div class="card">' +
          '<h3 class="text-base mb-3">Profil &amp; Tanda Tangan Murid (Untuk Portofolio)</h3>' +
          '<div class="flex items-center gap-3 mb-3">' +
            '<div id="st-av-prev" style="width:56px;height:56px;border-radius:999px;overflow:hidden;border:2px solid #059669;background:#d1fae5;display:flex;align-items:center;justify-content:center;font-weight:800">' +
              (s.avatarUrl ? SIM.renderDriveImg(s.avatarUrl, { size: "w200", style: "width:100%;height:100%;object-fit:cover" }) : SIM.escapeHtml(s.name.charAt(0).toUpperCase())) +
            '</div>' +
            '<label class="btn btn-outline btn-xs" style="cursor:pointer">📷 Ubah Foto Profil<input type="file" id="st-av-in" accept="image/png,image/jpeg,image/webp" style="display:none"></label>' +
          '</div>' +
          '<div class="grid grid-2">' +
            '<div class="field-group"><label class="field-label">No. HP / WhatsApp</label><input type="tel" id="st-ph" value="' + SIM.escapeHtml(s.phone) + '"></div>' +
            '<div class="field-group"><label class="field-label">Email</label><input type="email" id="st-em" value="' + SIM.escapeHtml(s.email) + '"></div>' +
          '</div>' +
          '<div class="field-group"><label class="field-label">Tanda Tangan Digital Murid</label><div id="st-sig"></div></div>' +
          '<button type="button" class="btn btn-primary" id="btn-st-savep">💾 Simpan Profil &amp; TTD</button>' +
        '</div>' +
        '<div class="card">' +
          '<h3 class="text-base mb-3">Ganti PIN 6-Digit Portal Murid</h3>' +
          '<div class="field-group"><label class="field-label">PIN 6-Digit Saat Ini *</label><input type="password" inputmode="numeric" maxlength="6" id="st-curpin"></div>' +
          '<div class="field-group"><label class="field-label">PIN 6-Digit Baru *</label><input type="password" inputmode="numeric" maxlength="6" id="st-newpin"></div>' +
          '<button type="button" class="btn btn-emerald" id="btn-st-chpin">🔑 Perbarui PIN Saya</button>' +
        '</div>' +
      '</div>';

    var sigPad = SIM.createSignaturePad(pane.querySelector("#st-sig"), { initialUrl: s.signatureUrl || "" });
    pane.querySelector("#st-av-in").onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      try { pendingAv = await SIM.compressImageFileToDataUri(f, 400, 400, 0.85); pane.querySelector("#st-av-prev").innerHTML = '<img src="' + pendingAv + '" style="width:100%;height:100%;object-fit:cover">'; }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    pane.querySelector("#btn-st-savep").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        var req = { phone: pane.querySelector("#st-ph").value.trim(), email: pane.querySelector("#st-em").value.trim(), signatureUrl: sigPad.getValue() };
        if (pendingAv !== null) req.avatarUrl = pendingAv;
        await SIM.apiCall("studentUpdateProfile", req, { portalType: "STUDENT" });
        SIM.toast("Profil & tanda tangan murid berhasil disimpan!", "success");
        loadPortal();
      } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
    };
    pane.querySelector("#btn-st-chpin").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        var r = await SIM.apiCall("studentUpdateProfile", { currentPin: pane.querySelector("#st-curpin").value.trim(), newPin: pane.querySelector("#st-newpin").value.trim() }, { portalType: "STUDENT" });
        if (r.studentToken) SIM.Auth.setStudentToken(r.studentToken);
        SIM.toast("PIN Portal Anda berhasil diperbarui!", "success");
        pane.querySelector("#st-curpin").value = ""; pane.querySelector("#st-newpin").value = "";
      } catch (e) { SIM.toast(e.message, "error"); }
      finally { b.disabled = false; }
    };
  }

  init();
})();
