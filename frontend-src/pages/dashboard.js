/* Halaman Dashboard — dashboard.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "dashboard", title: "Dashboard PKL", skeleton: "dashboard" });
  if (!shell) return;

  var state = { teacherId: "", q: "", chip: "ALL", data: null, _painted: false };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("dashboard");
    try {
      await SIM.apiQuery("getDashboard", { teacherId: state.teacherId }, function (d) {
        state.data = d;
        render();
      });
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">Gagal memuat dashboard: ' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function render() {
    var d = state.data;
    var st = d.stats;
    var q = state.q.toLowerCase();
    var filtered = d.students.filter(function (s) {
      if (state.chip === "REMEDI" && !s.hasBelowPassingTp) return false;
      if (state.chip === "INCOMPLETE" && s.isComplete) return false;
      if (state.chip === "FINAL" && !s.isFinalized) return false;
      if (state.chip === "TRS" && !s.isTrsRotation) return false;
      if (!q) return true;
      var hay = [s.nis, s.name, s.className, s.concentration, s.teacherName, s.placements.map(function (p) { return p.dudiName; }).join(" ")].join(" ").toLowerCase();
      return hay.indexOf(q) >= 0;
    });

    var teacherFilterHtml = shell.user.role === "ADMIN"
      ? '<select id="dash-teacher-filter" style="max-width:260px">' +
          '<option value="">Semua Guru Pembimbing (Sekolah)</option>' +
          d.teachers.map(function (t) {
            return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (state.teacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>';
          }).join("") +
        '</select>'
      : '';

    var animCls = state._painted ? "" : "morph-enter";
    state._painted = true;
    shell.contentEl.innerHTML =
      '<div class="' + animCls + '">' +
      '<div class="hero-banner mb-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-3">' +
          '<div>' +
            '<div class="text-xs" style="color:#bae6fd;font-weight:700;text-transform:uppercase;letter-spacing:0.05em">' + SIM.escapeHtml(d.school.schoolName) + ' · TA ' + SIM.escapeHtml(d.school.academicYear) + '</div>' +
            '<h1 class="text-2xl mt-1">Dashboard Penilaian &amp; Monitoring PKL</h1>' +
            '<p class="text-sm mt-1 mb-0" style="color:#e0f2fe">KKM Aktif: <strong>' + d.config.minPassingScore + '</strong> · Mode Predikat: <strong>' + (d.config.predicateMode === "PREDIKAT_4_LEVEL" ? "4 Level" : "Kompeten / Belum Kompeten") + '</strong> · Agregasi: <strong>' + (d.config.aggregationMode === "WEIGHTED" ? "Berbobot" : "Rata-rata") + '</strong></p>' +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<a href="students.html" class="btn btn-sm" style="background:#fff;color:#075985">+ Kelola Murid</a>' +
            '<a href="rubrics.html" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff;border-color:rgba(255,255,255,0.4)">📋 Rubrik &amp; 28 Preset</a>' +
            '<button type="button" class="btn btn-sm btn-emerald" id="btn-export-dash-xlsx">⬇ Ekspor Rekap Excel</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-4 mb-4">' +
        '<div class="kpi-card"><div class="kpi-label">Total Murid Bimbingan</div><div class="kpi-value">' + st.totalStudents + '</div><div class="kpi-sub">' + st.trsCount + ' murid rotasi TRS multi-DUDI</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Rapor Lengkap / Final</div><div class="kpi-value" style="color:#059669">' + st.completeCount + ' / ' + st.finalizedCount + '</div><div class="kpi-sub">Lengkap semua TP / Sudah dikunci</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Perlu Tindak Lanjut</div><div class="kpi-value" style="color:' + (st.belowPassingCount > 0 ? "#e11d48" : "#0f766e") + '">' + st.belowPassingCount + '</div><div class="kpi-sub">Murid dengan TP di bawah ambang KKM</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Mitra DUDI &amp; Tugas</div><div class="kpi-value" style="color:#0f766e">' + st.totalDudis + '</div><div class="kpi-sub">' + st.totalObjectives + ' TP · ' + st.pendingReviewCount + ' tugas murid tunggu review</div></div>' +
      '</div>' +

      '<div class="card mb-4">' +
        '<div class="card-header">' +
          '<div><h2 class="text-lg">Rekap Progres &amp; Konsolidasi Nilai Murid</h2><div class="text-xs text-muted">Klik nama murid untuk mengisi nilai TP Guru, review tugas murid, generate deskripsi, atau mencetak rapor.</div></div>' +
          '<div class="flex flex-wrap items-center gap-2">' +
            teacherFilterHtml +
            '<input type="search" id="dash-search" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari NIS, nama, kelas, DUDI..." style="max-width:250px">' +
          '</div>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2 mb-3">' +
          [
            ["ALL", "Semua (" + d.students.length + ")"],
            ["REMEDI", "⚠ Perlu Remidi (" + st.belowPassingCount + ")"],
            ["INCOMPLETE", "⏳ Belum Lengkap (" + (st.totalStudents - st.completeCount) + ")"],
            ["FINAL", "🔒 Sudah Final (" + st.finalizedCount + ")"],
            ["TRS", "🔄 Rotasi TRS (" + st.trsCount + ")"]
          ].map(function (c) {
            return '<button type="button" class="btn btn-xs ' + (state.chip === c[0] ? "btn-primary" : "btn-outline") + '" data-dchip="' + c[0] + '">' + c[1] + '</button>';
          }).join("") +
        '</div>' +
        (filtered.length === 0
          ? '<div class="alert alert-info">Belum ada data murid pada filter ini. Tambahkan murid di menu <strong>Murid &amp; Penempatan</strong>.</div>'
          : '<div class="table-wrap"><table class="data-table"><thead><tr>' +
              '<th>Murid &amp; Kelas</th><th>Penempatan DUDI</th><th>Progres TP</th><th>Nilai Akhir</th><th>Status</th><th>Aksi</th>' +
            '</tr></thead><tbody>' +
            filtered.map(function (s) {
              var dudiBadges = s.placements.length === 0
                ? '<span class="badge badge-slate">Belum ditempatkan</span>'
                : s.placements.map(function (p) {
                    return '<span class="badge badge-blue" style="margin:0 4px 4px 0">R' + p.rotationOrder + ': ' + SIM.escapeHtml(p.dudiName) + '</span>';
                  }).join("");
              return '<tr>' +
                '<td><a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="font-bold">' + SIM.escapeHtml(s.name) + '</a>' +
                  '<div class="text-xs text-muted">NIS ' + SIM.escapeHtml(s.nis) + ' · ' + SIM.escapeHtml(s.className) + '</div>' +
                  '<div class="text-xs text-subtle">' + SIM.escapeHtml(s.concentration) + (shell.user.role === "ADMIN" ? ' · Guru: ' + SIM.escapeHtml(s.teacherName) : '') + '</div></td>' +
                '<td>' + dudiBadges + (s.isTrsRotation ? '<div><span class="badge badge-purple">TRS Multi-DUDI</span></div>' : '') + '</td>' +
                '<td style="min-width:130px">' +
                  '<div class="text-xs font-bold mb-1">' + s.progress.overallAssessed + '/' + s.progress.overallTotal + ' TP (' + s.progress.overallPercent + '%)</div>' +
                  '<div class="progress-track"><div class="progress-fill" style="width:' + s.progress.overallPercent + '%"></div></div>' +
                  '<div class="text-xs text-subtle mt-1">DUDI ' + s.progress.instructorAssessed + '/' + s.progress.instructorTotal + ' · Guru ' + s.progress.teacherAssessed + '/' + s.progress.teacherTotal + '</div>' +
                '</td>' +
                '<td><div class="font-bold text-lg" style="color:#075985">' + SIM.escapeHtml(s.finalScoreDisplay) + '</div>' + SIM.severityBadge(s.finalSeverity, s.finalPredicate) + '</td>' +
                '<td>' +
                  (s.isFinalized ? '<span class="badge badge-emerald">🔒 Final</span>' : '<span class="badge badge-slate">Draf</span>') +
                  (s.hasBelowPassingTp ? '<div class="mt-1"><span class="badge badge-red">⚠ Perlu Remidi</span></div>' : '') +
                  '<div class="text-xs text-subtle mt-1">S:' + s.attendance.sickDays + ' I:' + s.attendance.permitDays + ' A:' + s.attendance.absentDays + '</div>' +
                '</td>' +
                '<td style="white-space:nowrap">' +
                  '<div class="flex flex-wrap gap-2">' +
                    '<a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="btn btn-primary btn-xs">Detail</a>' +
                    '<a href="report-student.html?id=' + encodeURIComponent(s.id) + '" class="btn btn-outline btn-xs" target="_blank">Cetak</a>' +
                  '</div>' +
                '</td>' +
              '</tr>';
            }).join("") +
            '</tbody></table></div>') +
      '</div>' +

      '<div class="grid grid-2">' +
        '<div class="card">' +
          '<div class="card-header"><h2 class="text-base">Akses Cepat Portal Instruktur DUDI</h2><a href="dudi.html" class="btn btn-outline btn-xs">Kelola DUDI →</a></div>' +
          (d.dudis.length === 0
            ? '<div class="text-sm text-muted">Belum ada Mitra DUDI.</div>'
            : '<div class="flex" style="flex-direction:column;gap:10px">' +
              d.dudis.slice(0, 6).map(function (du) {
                var fullUrl = SIM.buildPortalAbsoluteUrl(du.portalPath, d.school);
                var waText = "Yth. Bapak/Ibu " + du.instructorName + " (" + du.name + "),\nBerikut tautan Portal Penilaian PKL " + d.school.schoolName + ":\nLink: " + fullUrl + "\nPIN 6-Digit: " + du.pinCode + "\nTerima kasih.";
                return '<div style="padding:12px;border:1px solid #e2ecf4;border-radius:12px;background:#f8fbfe">' +
                  '<div class="flex items-center justify-between gap-2">' +
                    '<div><div class="font-bold text-sm">' + SIM.escapeHtml(du.name) + '</div><div class="text-xs text-muted">' + SIM.escapeHtml(du.instructorName) + ' · ' + du.studentCount + ' murid</div></div>' +
                    '<span class="badge badge-blue font-mono">PIN: ' + SIM.escapeHtml(du.pinCode) + '</span>' +
                  '</div>' +
                  '<div class="flex flex-wrap gap-2 mt-2">' +
                    '<button type="button" class="btn btn-outline btn-xs" data-copy-link="' + SIM.escapeHtml(fullUrl) + '">📋 Salin Link</button>' +
                    '<button type="button" class="btn btn-outline btn-xs" data-copy-pin="' + SIM.escapeHtml(du.pinCode) + '">🔑 Salin PIN</button>' +
                    '<a href="' + SIM.escapeHtml(SIM.buildWhatsAppUrl(du.instructorContact, waText)) + '" target="_blank" rel="noopener" class="btn btn-emerald btn-xs">💬 Kirim WA</a>' +
                  '</div>' +
                '</div>';
              }).join("") +
            '</div>') +
        '</div>' +

        '<div class="card">' +
          '<div class="card-header"><h2 class="text-base">Aktivitas &amp; Jejak Audit Terbaru</h2>' + (shell.user.role === "ADMIN" ? '<a href="admin.html" class="btn btn-outline btn-xs">Semua Log →</a>' : '') + '</div>' +
          (d.recentLogs.length === 0
            ? '<div class="text-sm text-muted">Belum ada catatan aktivitas.</div>'
            : '<div class="flex" style="flex-direction:column;gap:8px">' +
              d.recentLogs.map(function (lg) {
                return '<div style="padding:9px 11px;border-left:3px solid #0369a1;background:#f8fbfe;border-radius:0 8px 8px 0">' +
                  '<div class="flex items-center justify-between gap-2"><strong class="text-xs">' + SIM.escapeHtml(lg.actorLabel) + '</strong><span class="text-xs text-subtle">' + SIM.formatDateTimeId(lg.createdAt) + '</span></div>' +
                  '<div class="text-xs text-muted mt-1">' + SIM.escapeHtml(lg.summary) + '</div>' +
                '</div>';
              }).join("") +
            '</div>') +
        '</div>' +
      '</div></div>';

    var tf = document.getElementById("dash-teacher-filter");
    if (tf) tf.onchange = function () { state.teacherId = this.value; load(); };
    var si = document.getElementById("dash-search");
    if (si) si.oninput = function () { state.q = this.value; render(); };
    shell.contentEl.querySelectorAll("[data-dchip]").forEach(function (b) {
      b.onclick = function () { state.chip = this.getAttribute("data-dchip"); render(); };
    });

    shell.contentEl.querySelectorAll("[data-copy-link]").forEach(function (b) {
      b.onclick = function () { SIM.copyToClipboard(this.getAttribute("data-copy-link"), "Tautan Portal DUDI"); };
    });
    shell.contentEl.querySelectorAll("[data-copy-pin]").forEach(function (b) {
      b.onclick = function () { SIM.copyToClipboard(this.getAttribute("data-copy-pin"), "PIN Portal DUDI"); };
    });

    document.getElementById("btn-export-dash-xlsx").onclick = function () {
      var headers = ["NIS", "Nama Murid", "Kelas", "Konsentrasi", "Guru Pembimbing", "DUDI Penempatan", "Progres TP", "Nilai Akhir", "Predikat", "Sakit", "Izin", "Alpha", "Status Final"];
      var rows = filtered.map(function (s) {
        return [
          s.nis, s.name, s.className, s.concentration, s.teacherName,
          s.placements.map(function (p) { return "R" + p.rotationOrder + ": " + p.dudiName; }).join(" | "),
          s.progress.overallAssessed + "/" + s.progress.overallTotal + " (" + s.progress.overallPercent + "%)",
          s.finalScoreDisplay, s.finalPredicate,
          s.attendance.sickDays, s.attendance.permitDays, s.attendance.absentDays,
          s.isFinalized ? "FINAL" : "DRAF"
        ];
      });
      SIM.Excel.exportSheet("Rekap_Nilai_PKL_" + new Date().toISOString().slice(0, 10), "Rekap Nilai PKL", headers, rows);
    };
  }

  load();
})();
