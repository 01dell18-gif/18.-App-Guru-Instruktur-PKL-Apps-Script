/* Halaman Detail Murid, Konsolidasi Nilai, Penilaian TP Guru, Review Tugas & Finalisasi — student-detail.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "students", title: "Detail & Konsolidasi Murid" });
  if (!shell) return;

  var studentId = SIM.getQueryParam("id");
  if (!studentId) {
    shell.contentEl.innerHTML = '<div class="alert alert-warning">ID murid tidak ditemukan. <a href="students.html">Kembali ke daftar murid</a>.</div>';
    return;
  }

  var DRAFT_KEY = "sim_pkl_teacher_draft_" + studentId;
  var savedDrafts = {};
  try { savedDrafts = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"); } catch (e) {}
  var state = { tab: "konsolidasi", data: null, activeTeacherLoIdx: 0, activeTaskNumber: 1, draftDetails: savedDrafts };
  function persistTeacherDrafts() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state.draftDetails)); } catch (e) {} }

  async function load() {
    shell.contentEl.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Memuat konsolidasi &amp; rincian penilaian murid...</div></div>';
    try {
      state.data = await SIM.apiCall("getStudentDetail", { studentId: studentId });
      render();
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + ' <a href="students.html">Kembali</a></div>';
    }
  }

  function openPlacementModal(existingPl) {
    var d = state.data;
    var isEdit = Boolean(existingPl);
    var nextRot = isEdit ? existingPl.rotationOrder : ((d.consolidation.placements.length || 0) + 1);
    SIM.openModal({
      title: isEdit ? ("Edit Penempatan Rotasi #" + existingPl.rotationOrder) : ("Tambah Penempatan DUDI (Rotasi TRS #" + nextRot + ")"),
      bodyHtml:
        '<div class="field-group"><label class="field-label">Mitra DUDI *</label><select id="pl-dudi">' +
          '<option value="">-- Pilih Mitra DUDI --</option>' +
          d.ownerDudis.map(function (du) { return '<option value="' + SIM.escapeHtml(du.id) + '" ' + (isEdit && existingPl.dudiId === du.id ? "selected" : "") + '>' + SIM.escapeHtml(du.name) + ' (' + SIM.escapeHtml(du.instructorName) + ')</option>'; }).join("") +
        '</select></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Urutan Rotasi</label><input type="number" id="pl-rot" min="1" max="10" value="' + nextRot + '"></div>' +
          '<div class="field-group"><label class="field-label">Status</label><select id="pl-status"><option value="ACTIVE" ' + (!isEdit || existingPl.status === "ACTIVE" ? "selected" : "") + '>ACTIVE</option><option value="ROTATED" ' + (isEdit && existingPl.status === "ROTATED" ? "selected" : "") + '>ROTATED</option><option value="COMPLETED" ' + (isEdit && existingPl.status === "COMPLETED" ? "selected" : "") + '>COMPLETED</option></select></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Posisi / Job Title</label><input type="text" id="pl-job" value="' + SIM.escapeHtml(isEdit ? existingPl.jobTitle : "") + '" placeholder="contoh: Rotasi 2 — Unit Produksi"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Tanggal Mulai</label><input type="date" id="pl-start" value="' + SIM.escapeHtml(isEdit && existingPl.startDate ? existingPl.startDate.slice(0, 10) : SIM.todayLocalIso()) + '"></div>' +
          '<div class="field-group"><label class="field-label">Tanggal Selesai</label><input type="date" id="pl-end" value="' + SIM.escapeHtml(isEdit && existingPl.endDate ? existingPl.endDate.slice(0, 10) : "") + '"></div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
        '<button type="button" class="btn btn-primary" id="btn-save-pl">' + (isEdit ? "Simpan Perubahan" : "Simpan Penempatan") + '</button>',
      onMount: function (m) {
        m.querySelector("#btn-save-pl").onclick = async function () {
          var btn = this; btn.disabled = true;
          try {
            var payload = {
              dudiId: m.querySelector("#pl-dudi").value,
              rotationOrder: Number(m.querySelector("#pl-rot").value) || nextRot,
              status: m.querySelector("#pl-status").value,
              jobTitle: m.querySelector("#pl-job").value.trim(),
              startDate: m.querySelector("#pl-start").value,
              endDate: m.querySelector("#pl-end").value
            };
            if (isEdit) {
              payload.placementId = existingPl.id;
              await SIM.apiCall("updatePlacement", payload);
              SIM.toast("Penempatan DUDI berhasil diperbarui.", "success");
            } else {
              payload.studentId = studentId;
              await SIM.apiCall("createPlacement", payload);
              SIM.toast("Penempatan DUDI berhasil ditambahkan.", "success");
            }
            m.remove();
            load();
          } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
        };
      }
    });
  }

  function openPinModal() {
    var d = state.data;
    var s = d.consolidation.student;
    var portalUrl = SIM.buildPortalAbsoluteUrl("portal-murid.html?nis=" + encodeURIComponent(s.nis), d.school);
    SIM.openModal({
      title: "Akses Portal Murid: " + s.name,
      bodyHtml:
        '<div class="alert alert-info mb-3"><div>Link Portal Murid:<br><strong class="font-mono text-xs" style="word-break:break-all">' + SIM.escapeHtml(portalUrl) + '</strong><br>NIS: <strong>' + SIM.escapeHtml(s.nis) + '</strong> · PIN Aktif: <strong class="font-mono">' + SIM.escapeHtml(d.portalPin) + '</strong></div></div>' +
        '<div class="field-group"><label class="field-label">Setel PIN 6-Digit Kustom (atau klik Acak)</label><input type="text" id="stu-custom-pin" maxlength="6" placeholder="6 digit angka"></div>' +
        (d.portalLocked ? '<div class="alert alert-warning mb-2">Portal murid ini sedang terkunci karena 5x salah PIN.</div>' : ''),
      footerHtml:
        '<button type="button" class="btn btn-outline" id="btn-pin-copy">📋 Salin Info</button>' +
        (d.portalLocked ? '<button type="button" class="btn btn-amber" id="btn-pin-unlock">🔓 Buka Kunci</button>' : '') +
        '<button type="button" class="btn btn-outline" id="btn-pin-rand">↻ Acak PIN Baru</button>' +
        '<button type="button" class="btn btn-primary" id="btn-pin-save">Simpan PIN Kustom</button>',
      onMount: function (m) {
        m.querySelector("#btn-pin-copy").onclick = function () {
          SIM.copyToClipboard("Portal Murid PKL " + d.school.schoolName + "\nLink: " + portalUrl + "\nNIS: " + s.nis + "\nPIN: " + d.portalPin, "Kredensial Portal Murid");
        };
        var ul = m.querySelector("#btn-pin-unlock");
        if (ul) ul.onclick = async function () {
          try { await SIM.apiCall("setStudentPortalPin", { studentId: studentId, mode: "UNLOCK" }); SIM.toast("Kunci lockout murid dibuka.", "success"); m.remove(); load(); }
          catch (e) { SIM.toast(e.message, "error"); }
        };
        m.querySelector("#btn-pin-rand").onclick = async function () {
          try { var r = await SIM.apiCall("setStudentPortalPin", { studentId: studentId, mode: "RANDOM" }); SIM.toast("PIN baru: " + r.portalPin, "success"); m.remove(); load(); }
          catch (e) { SIM.toast(e.message, "error"); }
        };
        m.querySelector("#btn-pin-save").onclick = async function () {
          try { var r = await SIM.apiCall("setStudentPortalPin", { studentId: studentId, mode: "CUSTOM", pin: m.querySelector("#stu-custom-pin").value.trim() }); SIM.toast("PIN diperbarui: " + r.portalPin, "success"); m.remove(); load(); }
          catch (e) { SIM.toast(e.message, "error"); }
        };
      }
    });
  }

  function render() {
    var d = state.data;
    var c = d.consolidation;
    var s = c.student;
    var locked = c.isFinalized;

    shell.contentEl.innerHTML =
      '<div class="mb-3"><a href="students.html" class="text-sm font-bold">← Kembali ke Daftar Murid</a></div>' +

      (locked ? '<div class="alert alert-success mb-4"><div><strong>🔒 RAPOR TELAH DIFINALISASI &amp; DIKUNCI</strong> (' + SIM.formatDateTimeId(c.attendance.finalizedAt) + '). Semua ubahan nilai, biodata, dan penempatan diblokir (HTTP 423) sampai Anda membuka kunci di tab <strong>Absensi, Tugas &amp; Finalisasi</strong>.</div></div>' : '') +

      '<div class="hero-banner mb-4">' +
        '<div class="flex flex-wrap items-start justify-between gap-3">' +
          '<div>' +
            '<div class="flex flex-wrap items-center gap-2 mb-1">' +
              '<span class="badge" style="background:rgba(255,255,255,0.2);color:#fff">NIS ' + SIM.escapeHtml(s.nis) + '</span>' +
              '<span class="badge" style="background:rgba(255,255,255,0.2);color:#fff">' + SIM.escapeHtml(s.className) + '</span>' +
              (c.isTrsRotation ? '<span class="badge badge-purple">TRS Rotasi Multi-DUDI</span>' : '') +
              (locked ? '<span class="badge badge-emerald">🔒 FINAL</span>' : '<span class="badge badge-amber">DRAF</span>') +
            '</div>' +
            '<h1 class="text-2xl">' + SIM.escapeHtml(s.name) + '</h1>' +
            '<div class="text-sm mt-1" style="color:#e0f2fe">' + SIM.escapeHtml(s.concentration) + ' · Guru Pembimbing: ' + SIM.escapeHtml(c.teacher.name) + '</div>' +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff;border-color:rgba(255,255,255,0.4)" id="btn-stu-pin">🔑 PIN Murid (' + SIM.escapeHtml(d.portalPin) + ')</button>' +
            '<a href="report-student.html?id=' + encodeURIComponent(s.id) + '" target="_blank" class="btn btn-sm" style="background:#fff;color:#075985">🖨️ Cetak Rapor / Word</a>' +
            '<a href="report-portfolio.html?id=' + encodeURIComponent(s.id) + '" target="_blank" class="btn btn-sm btn-emerald">📂 Portofolio Murid</a>' +
          '</div>' +
        '</div>' +
        '<div class="grid grid-4 mt-4" style="gap:10px">' +
          '<div style="background:rgba(255,255,255,0.14);border-radius:12px;padding:10px 14px"><div class="text-xs" style="color:#bae6fd">Nilai Akhir</div><div class="text-2xl font-bold">' + (c.finalScore !== null ? SIM.escapeHtml(String(c.finalScore).replace(".", ",")) : "—") + '</div><div class="text-xs">' + SIM.escapeHtml(c.finalEvaluation ? c.finalEvaluation.predicate : "Belum Lengkap") + '</div></div>' +
          '<div style="background:rgba(255,255,255,0.14);border-radius:12px;padding:10px 14px"><div class="text-xs" style="color:#bae6fd">Progres TP</div><div class="text-2xl font-bold">' + c.progress.overallPercent + '%</div><div class="text-xs">' + c.progress.overallAssessed + '/' + c.progress.overallTotal + ' TP dinilai</div></div>' +
          '<div style="background:rgba(255,255,255,0.14);border-radius:12px;padding:10px 14px"><div class="text-xs" style="color:#bae6fd">Penempatan DUDI</div><div class="text-2xl font-bold">' + c.placements.length + '</div><div class="text-xs">' + (c.isTrsRotation ? "Rotasi TRS" : "DUDI Tunggal") + '</div></div>' +
          '<div style="background:rgba(255,255,255,0.14);border-radius:12px;padding:10px 14px"><div class="text-xs" style="color:#bae6fd">Absensi &amp; Tugas</div><div class="text-lg font-bold">S:' + c.attendance.sickDays + ' I:' + c.attendance.permitDays + ' A:' + c.attendance.absentDays + '</div><div class="text-xs">' + d.submissions.length + ' tugas · ' + d.logbooks.length + ' logbook</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="card card-compact mb-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-2 mb-2">' +
          '<strong class="text-sm">Riwayat Penempatan DUDI (TRS)</strong>' +
          '<button type="button" class="btn btn-outline btn-xs" id="btn-add-pl" ' + (locked ? "disabled" : "") + '>+ Tambah Rotasi DUDI</button>' +
        '</div>' +
        (c.placements.length === 0
          ? '<div class="text-sm text-muted">Belum ada penempatan DUDI. Tambahkan penempatan agar TP Instruktur DUDI muncul di konsolidasi.</div>'
          : '<div class="flex flex-wrap gap-2">' + c.placements.map(function (p) {
              return '<div style="padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe;min-width:240px;flex:1">' +
                '<div class="flex items-center justify-between gap-2">' +
                  '<span class="badge badge-blue">Rotasi ' + p.rotationOrder + ' · ' + SIM.escapeHtml(p.status) + '</span>' +
                  (!locked ? '<div class="flex gap-1"><button type="button" class="btn btn-ghost btn-xs text-xs" data-ed-pl="' + SIM.escapeHtml(p.id) + '">✏️ Edit</button><button type="button" class="btn btn-ghost btn-xs text-xs" data-del-pl="' + SIM.escapeHtml(p.id) + '" style="color:#be123c">Hapus</button></div>' : '') +
                '</div>' +
                '<div class="font-bold text-sm mt-1">' + SIM.escapeHtml(p.dudiName) + '</div>' +
                '<div class="text-xs text-muted">Instruktur: ' + SIM.escapeHtml(p.instructorName) + (p.jobTitle ? ' · ' + SIM.escapeHtml(p.jobTitle) : '') + '</div>' +
                '<div class="text-xs text-subtle">' + SIM.formatDateId(p.startDate) + ' – ' + SIM.formatDateId(p.endDate) + '</div>' +
              '</div>';
            }).join("") + '</div>') +
      '</div>' +

      '<div class="tabs-bar">' +
        '<button type="button" class="tab-btn ' + (state.tab === "konsolidasi" ? "active" : "") + '" data-tab="konsolidasi">1. Konsolidasi Nilai &amp; Deskripsi</button>' +
        '<button type="button" class="tab-btn ' + (state.tab === "guru" ? "active" : "") + '" data-tab="guru">2. Input Nilai TP Guru (' + d.teacherObjectives.length + ')</button>' +
        '<button type="button" class="tab-btn ' + (state.tab === "final" ? "active" : "") + '" data-tab="final">3. Absensi, Tugas Murid (' + d.submissions.length + ') &amp; Finalisasi</button>' +
      '</div>' +
      '<div id="tab-pane"></div>';

    document.getElementById("btn-stu-pin").onclick = openPinModal;
    document.getElementById("btn-add-pl").onclick = function () { openPlacementModal(null); };
    shell.contentEl.querySelectorAll("[data-ed-pl]").forEach(function (b) {
      b.onclick = function () {
        var pid = this.getAttribute("data-ed-pl");
        var plObj = c.placements.find(function (x) { return x.id === pid; });
        if (plObj) openPlacementModal(plObj);
      };
    });
    shell.contentEl.querySelectorAll("[data-del-pl]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Penempatan", "Hapus penempatan DUDI ini beserta nilai instruktur terkait?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("deletePlacement", { placementId: this.getAttribute("data-del-pl") }); SIM.toast("Penempatan dihapus.", "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
    shell.contentEl.querySelectorAll("[data-tab]").forEach(function (b) {
      b.onclick = function () { state.tab = this.getAttribute("data-tab"); render(); };
    });

    var pane = document.getElementById("tab-pane");
    if (state.tab === "konsolidasi") renderTabKonsolidasi(pane);
    else if (state.tab === "guru") renderTabGuru(pane);
    else renderTabFinal(pane);
  }

  function renderTabKonsolidasi(pane) {
    var d = state.data;
    var c = d.consolidation;
    var locked = c.isFinalized;

    pane.innerHTML =
      '<div class="card">' +
        '<div class="card-header">' +
          '<div><h2 class="text-lg">Tabel Konsolidasi Tujuan Pembelajaran &amp; Deskripsi Rapor</h2><div class="text-xs text-muted">Setiap deskripsi dapat dibuat otomatis secara lokal maupun disempurnakan dengan Google Gemini AI.</div></div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" class="btn btn-outline btn-sm" id="btn-gen-local" ' + (locked ? "disabled" : "") + '>⚡ Generate Deskripsi Lokal</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-gen-ai" ' + (locked || !d.aiConfigured ? "disabled" : "") + ' title="' + (d.aiConfigured ? "Gunakan Gemini AI" : "Admin belum menyetel API Key Gemini") + '">✨ Generate Deskripsi AI Gemini</button>' +
            '<button type="button" class="btn btn-emerald btn-sm" id="btn-save-descs" ' + (locked ? "disabled" : "") + '>💾 Simpan Deskripsi</button>' +
          '</div>' +
        '</div>' +
        (c.allRows.length === 0
          ? '<div class="alert alert-warning">Belum ada TP Instruktur DUDI maupun TP Guru untuk murid ini. Muat preset di menu <strong>Rubrik TP</strong>.</div>'
          : '<div class="table-wrap"><table class="data-table"><thead><tr>' +
              '<th>Tujuan Pembelajaran</th><th>Penilai</th><th>Skor &amp; Predikat</th><th style="min-width:340px">Deskripsi Capaian (Rapor)</th>' +
            '</tr></thead><tbody>' +
            c.allRows.map(function (r) {
              var taskPills = r.tasks.map(function (t) {
                return '<span class="badge badge-slate" style="margin:2px 4px 0 0">T' + t.taskNumber + ': ' + String(t.score).replace(".", ",") + '</span>';
              }).join("");
              return '<tr>' +
                '<td><strong>' + SIM.escapeHtml(r.title) + '</strong>' +
                  '<div class="text-xs text-subtle mt-1">Bobot: ' + r.weight + ' · ' + r.indicatorCount + ' indikator</div>' +
                  (taskPills ? '<div class="mt-1">' + taskPills + '</div>' : '') +
                  (r.evaluation && r.evaluation.needsFollowUp ? '<div class="text-xs mt-1" style="color:#be123c"><strong>Tindak Lanjut:</strong> ' + SIM.escapeHtml(r.defaultFollowUp || "-") + '</div>' : '') +
                '</td>' +
                '<td>' + (r.assessorRole === "INSTRUCTOR" ? '<span class="badge badge-teal">Instruktur</span><div class="text-xs text-muted mt-1">R' + r.rotationOrder + ': ' + SIM.escapeHtml(r.dudiName) + '</div>' : '<span class="badge badge-blue">Guru Pembimbing</span>') + '</td>' +
                '<td>' + (r.averageScore !== null ? ('<div class="font-bold text-lg">' + String(r.averageScore).replace(".", ",") + '</div>' + SIM.severityBadge(r.evaluation.severity, r.evaluation.predicate)) : '<span class="badge badge-slate">Belum Dinilai</span>') + '</td>' +
                '<td><textarea class="desc-input" data-rowkey="' + SIM.escapeHtml(r.rowKey) + '" rows="3" ' + (locked ? "disabled" : "") + '>' + SIM.escapeHtml(r.finalDescription) + '</textarea></td>' +
              '</tr>';
            }).join("") +
            '</tbody></table></div>') +
      '</div>';

    async function runGen(mode) {
      var btn = pane.querySelector(mode === "GEMINI" ? "#btn-gen-ai" : "#btn-gen-local");
      btn.disabled = true;
      btn.textContent = mode === "GEMINI" ? "Menyusun narasi Gemini AI..." : "Menyusun narasi lokal...";
      try {
        var r = await SIM.apiCall("generateDescriptions", {
          studentId: studentId, mode: mode, includeFinalNote: true, saveToStudent: true
        }, { timeoutMs: 65000 });
        if (r.warning) SIM.toast(r.warning, "warning", 6000);
        else SIM.toast("Deskripsi rapor (" + r.mode + ") & catatan akhir berhasil diperbarui!", "success");
        load();
      } catch (e) {
        SIM.toast(e.message, "error");
        render();
      }
    }

    var bLoc = pane.querySelector("#btn-gen-local");
    if (bLoc) bLoc.onclick = function () { runGen("LOCAL"); };
    var bAi = pane.querySelector("#btn-gen-ai");
    if (bAi) bAi.onclick = function () { runGen("GEMINI"); };
    var bSave = pane.querySelector("#btn-save-descs");
    if (bSave) bSave.onclick = async function () {
      var map = {};
      pane.querySelectorAll(".desc-input").forEach(function (ta) { map[ta.getAttribute("data-rowkey")] = ta.value.trim(); });
      bSave.disabled = true;
      try {
        await SIM.apiCall("updateStudentAttendance", { studentId: studentId, customDescriptions: map });
        SIM.toast("Seluruh deskripsi rapor berhasil disimpan.", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); bSave.disabled = false; }
    };
  }

  function renderTabGuru(pane) {
    var d = state.data;
    var locked = d.consolidation.isFinalized;
    var objs = d.teacherObjectives;
    if (objs.length === 0) {
      pane.innerHTML = '<div class="card"><div class="alert alert-warning">Belum ada TP khusus Guru Pembimbing yang cocok dengan konsentrasi <strong>' + SIM.escapeHtml(d.consolidation.student.concentration) + '</strong>. Muat preset di menu <a href="rubrics.html">Rubrik TP</a>.</div></div>';
      return;
    }

    if (state.activeTeacherLoIdx >= objs.length) state.activeTeacherLoIdx = 0;
    var lo = objs[state.activeTeacherLoIdx];
    var existingAss = lo.assessments.find(function (a) { return a.taskNumber === state.activeTaskNumber; }) || null;

    // Isi nilai indikator dari penilaian tersimpan atau draft
    var valMap = {};
    if (existingAss) {
      existingAss.details.forEach(function (dt) { valMap[dt.indicatorId] = dt.value; });
    }
    var draftKey = lo.id + ":" + state.activeTaskNumber;
    if (state.draftDetails[draftKey]) {
      Object.assign(valMap, state.draftDetails[draftKey]);
    }

    var answered = 0, passed = 0;
    lo.indicators.forEach(function (ind) {
      if (valMap[ind.id] === 0 || valMap[ind.id] === 1) {
        answered++;
        if (valMap[ind.id] === 1) passed++;
      }
    });
    var liveScore = lo.indicators.length > 0 && answered === lo.indicators.length
      ? Math.round((passed / lo.indicators.length) * 1000) / 10
      : null;

    pane.innerHTML =
      '<div class="card">' +
        '<div class="flex flex-wrap gap-2 mb-4">' +
          objs.map(function (o, i) {
            return '<button type="button" class="btn btn-sm ' + (i === state.activeTeacherLoIdx ? "btn-primary" : "btn-outline") + '" data-lo-idx="' + i + '">TP Guru ' + (i + 1) + ' (' + o.assessments.length + ' tugas)</button>';
          }).join("") +
        '</div>' +
        '<div class="alert alert-info mb-4"><div><strong>' + SIM.escapeHtml(lo.title) + '</strong><br><span class="text-xs">Total ' + lo.indicators.length + ' indikator biner (Ya=1, Tidak=0) · Bobot ' + lo.weight + '</span></div></div>' +

        '<div class="flex flex-wrap items-center justify-between gap-2 mb-3">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="text-xs font-bold">Penugasan ke:</span>' +
            [1, 2, 3, 4].map(function (n) {
              var found = lo.assessments.find(function (a) { return a.taskNumber === n; });
              return '<button type="button" class="btn btn-xs ' + (state.activeTaskNumber === n ? "btn-primary" : "btn-outline") + '" data-task-no="' + n + '">#' + n + (found ? (' (' + found.score + ')') : '') + '</button>';
            }).join("") +
          '</div>' +
          '<div class="flex items-center gap-2">' +
            '<span class="badge badge-blue">Terisi: ' + answered + '/' + lo.indicators.length + (liveScore !== null ? (' · Skor: ' + String(liveScore).replace(".", ",")) : '') + '</span>' +
            (!locked ? '<button type="button" class="btn btn-outline btn-xs" id="btn-all-yes">✔ Semua Ya (1)</button>' : '') +
            (existingAss && !locked ? '<button type="button" class="btn btn-danger-outline btn-xs" id="btn-del-tass">🗑 Hapus Penugasan #' + state.activeTaskNumber + '</button>' : '') +
          '</div>' +
        '</div>' +

        '<div class="table-wrap mb-4"><table class="data-table"><thead><tr><th style="width:40px">No</th><th>Indikator Ketercapaian</th><th style="width:170px">Observasi (0/1)</th></tr></thead><tbody>' +
          lo.indicators.map(function (ind, idx) {
            var v = valMap[ind.id];
            return '<tr>' +
              '<td>' + (idx + 1) + '</td>' +
              '<td>' + (ind.category ? '<span class="badge badge-slate mb-1">' + SIM.escapeHtml(ind.category) + '</span><br>' : '') + SIM.escapeHtml(ind.description) + '</td>' +
              '<td><div class="tristate-group">' +
                '<button type="button" class="tristate-btn ' + (v === 1 ? "active-1" : "") + '" data-ind="' + SIM.escapeHtml(ind.id) + '" data-val="1" ' + (locked ? "disabled" : "") + '>Ya (1)</button>' +
                '<button type="button" class="tristate-btn ' + (v === 0 ? "active-0" : "") + '" data-ind="' + SIM.escapeHtml(ind.id) + '" data-val="0" ' + (locked ? "disabled" : "") + '>Tidak (0)</button>' +
              '</div></td>' +
            '</tr>';
          }).join("") +
        '</tbody></table></div>' +

        '<div class="grid grid-2 mb-3">' +
          '<div class="field-group mb-0"><label class="field-label">Tanggal Penilaian</label><input type="date" id="ta-date" value="' + SIM.escapeHtml((existingAss && existingAss.assessedAt ? existingAss.assessedAt.slice(0, 10) : SIM.todayLocalIso())) + '" ' + (locked ? "disabled" : "") + '></div>' +
          '<div class="field-group mb-0"><label class="field-label">Catatan Observasi Guru</label><input type="text" id="ta-notes" value="' + SIM.escapeHtml(existingAss ? existingAss.notes : "") + '" placeholder="Catatan singkat pelaksanaan" ' + (locked ? "disabled" : "") + '></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Rekomendasi Tindak Lanjut (Opsional — otomatis jika kosong)</label><textarea id="ta-fu" rows="2" ' + (locked ? "disabled" : "") + '>' + SIM.escapeHtml(existingAss ? existingAss.followUpRecommendation : "") + '</textarea></div>' +
        '<button type="button" class="btn btn-primary" id="btn-save-tass" ' + (locked ? "disabled" : "") + '>💾 Simpan Nilai TP Guru (Penugasan #' + state.activeTaskNumber + ')</button>' +
      '</div>';

    pane.querySelectorAll("[data-lo-idx]").forEach(function (b) {
      b.onclick = function () { state.activeTeacherLoIdx = Number(this.getAttribute("data-lo-idx")); state.activeTaskNumber = 1; renderTabGuru(pane); };
    });
    pane.querySelectorAll("[data-task-no]").forEach(function (b) {
      b.onclick = function () { state.activeTaskNumber = Number(this.getAttribute("data-task-no")); renderTabGuru(pane); };
    });
    pane.querySelectorAll("[data-ind]").forEach(function (b) {
      b.onclick = function () {
        if (!state.draftDetails[draftKey]) state.draftDetails[draftKey] = Object.assign({}, valMap);
        state.draftDetails[draftKey][this.getAttribute("data-ind")] = Number(this.getAttribute("data-val"));
        persistTeacherDrafts();
        renderTabGuru(pane);
      };
    });
    var btnYes = pane.querySelector("#btn-all-yes");
    if (btnYes) btnYes.onclick = function () {
      state.draftDetails[draftKey] = {};
      lo.indicators.forEach(function (ind) { state.draftDetails[draftKey][ind.id] = 1; });
      persistTeacherDrafts();
      renderTabGuru(pane);
    };
    var btnDel = pane.querySelector("#btn-del-tass");
    if (btnDel) btnDel.onclick = async function () {
      var ok = await SIM.confirmDialog("Hapus Penilaian", "Hapus rekaman Penugasan #" + state.activeTaskNumber + "?", "Hapus", true);
      if (!ok) return;
      try { await SIM.apiCall("deleteTeacherAssessment", { assessmentId: existingAss.id }); delete state.draftDetails[draftKey]; persistTeacherDrafts(); SIM.toast("Penilaian dihapus.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    pane.querySelector("#btn-save-tass").onclick = async function () {
      var btn = this;
      var details = lo.indicators.map(function (ind) { return { indicatorId: ind.id, value: valMap[ind.id] }; });
      if (details.some(function (x) { return x.value !== 0 && x.value !== 1; })) {
        return SIM.toast("Harap pilih Ya (1) atau Tidak (0) pada seluruh indikator.", "warning");
      }
      btn.disabled = true;
      try {
        var r = await SIM.apiCall("saveTeacherAssessment", {
          studentId: studentId,
          learningObjectiveId: lo.id,
          taskNumber: state.activeTaskNumber,
          assessedAt: pane.querySelector("#ta-date").value,
          notes: pane.querySelector("#ta-notes").value.trim(),
          followUpRecommendation: pane.querySelector("#ta-fu").value.trim(),
          details: details
        });
        delete state.draftDetails[draftKey];
        persistTeacherDrafts();
        SIM.toast("Nilai tersimpan! Skor: " + r.score + " (" + r.predicate + ")", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
    };
  }

  function renderTabFinal(pane) {
    var d = state.data;
    var c = d.consolidation;
    var locked = c.isFinalized;
    var taskLabels = { SELF_ASSESSMENT: "1. Asesmen Mandiri B/S", JOB_SHEET: "2. Job Sheet", REFLECTION: "3. Jurnal Refleksi", PORTFOLIO_BUSINESS: "4. Alur Bisnis & Wirausaha" };

    pane.innerHTML =
      '<div class="grid grid-2 mb-4">' +
        '<div class="card">' +
          '<h2 class="text-lg mb-3">Rekap Absensi &amp; Catatan Akhir</h2>' +
          '<div class="grid grid-3 mb-3">' +
            '<div class="field-group mb-0"><label class="field-label">Sakit (Hari)</label><input type="number" min="0" id="att-s" value="' + c.attendance.sickDays + '" ' + (locked ? "disabled" : "") + '></div>' +
            '<div class="field-group mb-0"><label class="field-label">Izin (Hari)</label><input type="number" min="0" id="att-i" value="' + c.attendance.permitDays + '" ' + (locked ? "disabled" : "") + '></div>' +
            '<div class="field-group mb-0"><label class="field-label">Alpha (Hari)</label><input type="number" min="0" id="att-a" value="' + c.attendance.absentDays + '" ' + (locked ? "disabled" : "") + '></div>' +
          '</div>' +
          '<div class="field-group"><label class="field-label">Catatan Akhir Guru Pembimbing</label><textarea id="att-tnote" rows="3" ' + (locked ? "disabled" : "") + '>' + SIM.escapeHtml(c.attendance.teacherFinalNote) + '</textarea></div>' +
          '<div class="field-group"><label class="field-label">Override Catatan Instruktur DUDI (Kosongkan untuk komposisi otomatis TRS)</label>' +
            '<textarea id="att-inote" rows="2" placeholder="' + SIM.escapeHtml(c.attendance.composedInstructorNote || "Otomatis dari Portal DUDI") + '" ' + (locked ? "disabled" : "") + '>' + SIM.escapeHtml(c.attendance.instructorFinalNoteOverride) + '</textarea>' +
            (c.attendance.composedInstructorNote ? '<div class="field-hint">Komposisi otomatis DUDI: ' + SIM.escapeHtml(c.attendance.composedInstructorNote) + '</div>' : '') +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="btn-save-att" ' + (locked ? "disabled" : "") + '>💾 Simpan Absensi &amp; Catatan</button>' +
        '</div>' +

        '<div class="card">' +
          '<h2 class="text-lg mb-3">Finalisasi &amp; Penguncian Rapor (HTTP 423)</h2>' +
          '<p class="text-sm text-muted">Mengunci rapor akan mencegah perubahan nilai dari Guru maupun Instruktur DUDI agar Daftar Nilai Akhir PKL siap ditandatangani resmi.</p>' +
          '<div class="alert ' + (locked ? "alert-success" : (c.isComplete ? "alert-info" : "alert-warning")) + ' mb-3"><div>' +
            (locked
              ? '<strong>Status: TERKUNCI / FINAL</strong> sejak ' + SIM.formatDateTimeId(c.attendance.finalizedAt)
              : (c.isComplete ? '<strong>Siap Difinalisasi!</strong> Seluruh TP (' + c.progress.overallAssessed + '/' + c.progress.overallTotal + ') telah dinilai.' : '<strong>Progres belum 100%</strong> (' + c.progress.overallAssessed + '/' + c.progress.overallTotal + ' TP).')) +
          '</div></div>' +
          (!locked
            ? '<label class="flex items-center gap-2 text-xs mb-3"><input type="checkbox" id="cb-force-fin" style="width:auto"> Paksa finalisasi meski progres TP belum 100%</label>' +
              '<button type="button" class="btn btn-emerald btn-block" id="btn-finalize">🔒 Finalisasi &amp; Kunci Rapor Sekarang</button>'
            : '<button type="button" class="btn btn-amber btn-block" id="btn-unlock">🔓 Buka Kunci Finalisasi (Mode Revisi)</button>') +
          '<div class="mt-4 pt-3" style="border-top:1px solid #e2ecf4">' +
            '<div class="font-bold text-sm mb-2">Cetak &amp; Unduh Dokumen Resmi</div>' +
            '<div class="flex flex-wrap gap-2">' +
              '<a href="report-student.html?id=' + encodeURIComponent(c.student.id) + '&mode=final" target="_blank" class="btn btn-outline btn-xs">Daftar Nilai Akhir</a>' +
              '<a href="report-student.html?id=' + encodeURIComponent(c.student.id) + '&mode=observation" target="_blank" class="btn btn-outline btn-xs">Lembar Observasi 0/1</a>' +
              '<a href="report-student.html?id=' + encodeURIComponent(c.student.id) + '&mode=multitask" target="_blank" class="btn btn-outline btn-xs">Matriks Multi-Tugas</a>' +
              '<a href="report-portfolio.html?id=' + encodeURIComponent(c.student.id) + '" target="_blank" class="btn btn-outline btn-xs">Portofolio Murid</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="card mb-4">' +
        '<div class="card-header"><h2 class="text-lg">Review Tugas Murid (Panduan 2026)</h2><span class="badge badge-blue">' + d.submissions.length + ' kiriman</span></div>' +
        (d.submissions.length === 0
          ? '<div class="text-sm text-muted">Murid belum mengirimkan tugas dari Portal Murid.</div>'
          : '<div class="flex" style="flex-direction:column;gap:12px">' + d.submissions.map(function (sub) {
              var stBadge = sub.status === "REVIEWED" ? '<span class="badge badge-emerald">✔ REVIEWED (Terkunci)</span>'
                : (sub.status === "NEEDS_REVISION" ? '<span class="badge badge-red">⚠ PERLU REVISI</span>' : '<span class="badge badge-amber">⏳ MENUNGGU REVIEW</span>');
              return '<div style="padding:14px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fbfe">' +
                '<div class="flex flex-wrap items-center justify-between gap-2 mb-2">' +
                  '<div><span class="badge badge-blue">' + SIM.escapeHtml(taskLabels[sub.taskType] || sub.taskType) + '</span> <strong class="ml-1">' + SIM.escapeHtml(sub.title) + '</strong></div>' +
                  stBadge +
                '</div>' +
                '<div class="text-xs text-muted mb-2">Tanggal: ' + SIM.formatDateId(sub.workDate) + (sub.learningObjectiveTitle ? ' · TP: ' + SIM.escapeHtml(sub.learningObjectiveTitle) : '') + '</div>' +
                (sub.attachmentUrl ? '<div class="mb-2"><a href="' + SIM.escapeHtml(sub.attachmentUrl) + '" target="_blank" rel="noopener" class="btn btn-outline btn-xs">📎 Buka Lampiran Drive (' + SIM.escapeHtml(sub.attachmentName || "File") + ') ↗</a></div>' : '') +
                (sub.evidenceUrl ? '<div class="mb-2"><a href="' + SIM.escapeHtml(sub.evidenceUrl) + '" target="_blank" rel="noopener" class="btn btn-outline btn-xs">🔗 Buka Tautan Bukti ↗</a></div>' : '') +
                '<div class="flex flex-wrap items-end gap-2 mt-2">' +
                  '<div style="flex:1;min-width:200px"><input type="text" class="rev-note" data-subid="' + SIM.escapeHtml(sub.id) + '" value="' + SIM.escapeHtml(sub.reviewerNote) + '" placeholder="Catatan umpan balik guru..."></div>' +
                  '<button type="button" class="btn btn-emerald btn-xs" data-rev-act="REVIEWED" data-subid="' + SIM.escapeHtml(sub.id) + '">✔ Setujui (REVIEWED)</button>' +
                  '<button type="button" class="btn btn-danger-outline btn-xs" data-rev-act="NEEDS_REVISION" data-subid="' + SIM.escapeHtml(sub.id) + '">↩ Minta Revisi</button>' +
                '</div>' +
              '</div>';
            }).join("") + '</div>') +
      '</div>' +

      '<div class="grid grid-2">' +
        '<div class="card">' +
          '<h3 class="text-base mb-2">Jurnal Harian Murid (Logbook: ' + d.logbooks.length + ')</h3>' +
          (d.logbooks.length === 0 ? '<div class="text-sm text-muted">Belum ada entri logbook.</div>' : '<div style="max-height:280px;overflow:auto">' + d.logbooks.slice(0, 15).map(function (l) {
            return '<div style="padding:8px 0;border-bottom:1px solid #e2ecf4"><div class="text-xs font-bold">' + SIM.formatDateId(l.activityDate) + ' — ' + SIM.escapeHtml(l.title) + '</div><div class="text-xs text-muted">' + SIM.escapeHtml(l.description) + '</div></div>';
          }).join("") + '</div>') +
        '</div>' +
        '<div class="card">' +
          '<h3 class="text-base mb-2">Jejak Audit Murid (' + d.auditLogs.length + ')</h3>' +
          (d.auditLogs.length === 0 ? '<div class="text-sm text-muted">Belum ada log audit.</div>' : '<div style="max-height:280px;overflow:auto">' + d.auditLogs.map(function (lg) {
            return '<div style="padding:7px 0;border-bottom:1px solid #e2ecf4"><div class="text-xs"><strong>' + SIM.escapeHtml(lg.actorLabel) + '</strong> <span class="text-subtle">· ' + SIM.formatDateTimeId(lg.createdAt) + '</span></div><div class="text-xs text-muted">' + SIM.escapeHtml(lg.summary) + '</div></div>';
          }).join("") + '</div>') +
        '</div>' +
      '</div>';

    var bAtt = pane.querySelector("#btn-save-att");
    if (bAtt) bAtt.onclick = async function () {
      bAtt.disabled = true;
      try {
        await SIM.apiCall("updateStudentAttendance", {
          studentId: studentId,
          sickDays: Number(pane.querySelector("#att-s").value) || 0,
          permitDays: Number(pane.querySelector("#att-i").value) || 0,
          absentDays: Number(pane.querySelector("#att-a").value) || 0,
          teacherFinalNote: pane.querySelector("#att-tnote").value.trim(),
          instructorFinalNote: pane.querySelector("#att-inote").value.trim()
        });
        SIM.toast("Absensi & catatan akhir disimpan.", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); bAtt.disabled = false; }
    };

    var bFin = pane.querySelector("#btn-finalize");
    if (bFin) bFin.onclick = async function () {
      var ok = await SIM.confirmDialog("Finalisasi & Kunci Rapor", "Kunci rapor PKL milik " + c.student.name + "? Setelah dikunci, nilai tidak dapat diubah oleh Guru maupun Instruktur sampai kunci dibuka kembali.", "Ya, Kunci Rapor");
      if (!ok) return;
      try {
        await SIM.apiCall("updateStudentAttendance", { studentId: studentId, finalizeAction: "FINALIZE", forceFinalize: pane.querySelector("#cb-force-fin").checked });
        SIM.toast("Rapor berhasil difinalisasi dan dikunci!", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); }
    };

    var bUnl = pane.querySelector("#btn-unlock");
    if (bUnl) bUnl.onclick = async function () {
      var ok = await SIM.confirmDialog("Buka Kunci Rapor", "Buka kunci finalisasi agar rapor dapat direvisi kembali?", "Buka Kunci", true);
      if (!ok) return;
      try {
        await SIM.apiCall("updateStudentAttendance", { studentId: studentId, finalizeAction: "UNLOCK" });
        SIM.toast("Kunci finalisasi telah dibuka.", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); }
    };

    pane.querySelectorAll("[data-rev-act]").forEach(function (btn) {
      btn.onclick = async function () {
        var subId = this.getAttribute("data-subid");
        var status = this.getAttribute("data-rev-act");
        var noteEl = pane.querySelector('.rev-note[data-subid="' + subId + '"]');
        btn.disabled = true;
        try {
          await SIM.apiCall("reviewSubmission", { submissionId: subId, status: status, reviewerNote: noteEl ? noteEl.value.trim() : "" });
          SIM.toast("Status tugas diperbarui menjadi " + status + ".", "success");
          load();
        } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
      };
    });
  }

  load();
})();
