/* Halaman Panel Admin Sekolah (Akun, Rekap Sekolah, Log Audit) — admin.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "admin", title: "Panel Admin Sekolah", requireAdmin: true, skeleton: "dashboard" });
  if (!shell) return;

  var state = { tab: "accounts", qRecap: "", data: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("dashboard");
    try {
      await SIM.apiQuery("adminOverview", {}, function (d) {
        state.data = d;
        render();
      });
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function showCredentialsBanner(title, email, password) {
    SIM.openModal({
      title: title,
      bodyHtml:
        '<div class="alert alert-success mb-3"><div><strong>Kredensial Login Baru (Tampil 1 Kali — Simpan Sekarang):</strong></div></div>' +
        '<div style="padding:14px;background:#f8fbfe;border:1.5px solid #0369a1;border-radius:12px" class="font-mono text-sm">' +
          '<div>Email: <strong>' + SIM.escapeHtml(email) + '</strong></div>' +
          '<div class="mt-2">Kata Sandi: <strong style="color:#075985;font-size:16px">' + SIM.escapeHtml(password) + '</strong></div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" id="btn-cp-cred">📋 Salin Kredensial</button>' +
        '<button type="button" class="btn btn-primary" data-modal-close="1">Selesai</button>',
      onMount: function (m) {
        m.querySelector("#btn-cp-cred").onclick = function () {
          SIM.copyToClipboard("Login SIM-Nilai PKL\nEmail: " + email + "\nPassword: " + password, "Kredensial Akun");
        };
      }
    });
  }

  function openAccountModal(acc) {
    var isEdit = Boolean(acc);
    var unlinked = (state.data && state.data.unlinkedMasterTeachers) || [];
    var quickPick = (!isEdit && unlinked.length > 0)
      ? '<div class="field-group"><label class="field-label">Isi Cepat dari Master Data Guru (Opsional)</label><select id="ac-mquick"><option value="">-- Ketik Manual --</option>' +
          unlinked.map(function (mt) { return '<option value="' + SIM.escapeHtml(mt.id) + '">' + SIM.escapeHtml(mt.name) + (mt.email ? " (" + SIM.escapeHtml(mt.email) + ")" : "") + '</option>'; }).join("") +
        '</select></div>'
      : '';

    SIM.openModal({
      title: isEdit ? ("Edit Akun: " + acc.name) : "Tambah Akun Guru / Administrator",
      size: "lg",
      bodyHtml:
        quickPick +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Nama Lengkap *</label><input type="text" id="ac-name" value="' + SIM.escapeHtml(acc ? acc.name : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">NIP / NUPTK</label><input type="text" id="ac-nip" value="' + SIM.escapeHtml(acc ? acc.nip : "") + '"></div>' +
        '</div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Email Login *</label><input type="email" id="ac-email" value="' + SIM.escapeHtml(acc ? acc.email : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Username (Opsional)</label><input type="text" id="ac-user" value="' + SIM.escapeHtml(acc ? acc.username : "") + '"></div>' +
        '</div>' +
        '<div class="grid grid-3">' +
          '<div class="field-group"><label class="field-label">No. HP / WA</label><input type="tel" id="ac-phone" value="' + SIM.escapeHtml(acc ? acc.phone : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Peran Akun *</label><select id="ac-role"><option value="TEACHER" ' + (!acc || acc.role === "TEACHER" ? "selected" : "") + '>Guru Pembimbing (TEACHER)</option><option value="ADMIN" ' + (acc && acc.role === "ADMIN" ? "selected" : "") + '>Administrator Sekolah (ADMIN)</option></select></div>' +
          '<div class="field-group"><label class="field-label">' + (isEdit ? "Status Akun" : "Kata Sandi (Kosong = Acak)") + '</label>' +
            (isEdit
              ? '<select id="ac-active"><option value="true" ' + (acc.isActive ? "selected" : "") + '>Aktif</option><option value="false" ' + (!acc.isActive ? "selected" : "") + '>Nonaktif</option></select>'
              : '<input type="text" id="ac-pw" placeholder="Min. 8 karakter atau kosong">') +
          '</div>' +
        '</div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-save-ac">' + (isEdit ? "Simpan Perubahan" : "Buat Akun") + '</button>',
      onMount: function (m) {
        var mq = m.querySelector("#ac-mquick");
        if (mq) mq.onchange = function () {
          var mt = unlinked.find(function (x) { return x.id === this.value; }.bind(this));
          if (!mt) return;
          m.querySelector("#ac-name").value = mt.name || "";
          m.querySelector("#ac-nip").value = mt.nip || "";
          m.querySelector("#ac-email").value = mt.email || "";
          m.querySelector("#ac-phone").value = mt.phone || "";
        };
        m.querySelector("#btn-save-ac").onclick = async function () {
          var btn = this; btn.disabled = true;
          try {
            var payload = {
              name: m.querySelector("#ac-name").value.trim(),
              nip: m.querySelector("#ac-nip").value.trim(),
              email: m.querySelector("#ac-email").value.trim(),
              username: m.querySelector("#ac-user").value.trim(),
              phone: m.querySelector("#ac-phone").value.trim(),
              role: m.querySelector("#ac-role").value
            };
            if (isEdit) {
              payload.teacherId = acc.id;
              payload.isActive = m.querySelector("#ac-active").value === "true";
              await SIM.apiCall("adminUpdateTeacher", payload);
              SIM.toast("Akun diperbarui.", "success");
              m.remove(); load();
            } else {
              payload.password = m.querySelector("#ac-pw").value.trim();
              if (mq && mq.value) payload.masterTeacherId = mq.value;
              var r = await SIM.apiCall("adminCreateTeacher", payload);
              m.remove();
              await load();
              showCredentialsBanner("Akun Baru Berhasil Dibuat", r.account.email, r.initialPassword);
            }
          } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
        };
      }
    });
  }

  function render() {
    var d = state.data;
    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Panel Administrator Sekolah</h1><div class="text-sm text-muted">Kelola akun Guru &amp; Admin, pantau rekap nilai seluruh sekolah, dan audit aktivitas sistem.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-new-acc">+ Buat Akun Baru</button>' +
          '<a href="admin-system.html" class="btn btn-outline btn-sm">⚙️ Sistem &amp; Reset</a>' +
          '<a href="admin-ai.html" class="btn btn-outline btn-sm">✨ Kunci API AI</a>' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-4 mb-4">' +
        '<div class="kpi-card"><div class="kpi-label">Total Akun</div><div class="kpi-value">' + d.accounts.length + '</div><div class="kpi-sub">' + d.accounts.filter(function (a) { return a.role === "TEACHER"; }).length + ' Guru · ' + d.accounts.filter(function (a) { return a.role === "ADMIN"; }).length + ' Admin</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Total Murid Live</div><div class="kpi-value" style="color:#059669">' + d.recap.length + '</div><div class="kpi-sub">' + d.recap.filter(function (r) { return r.isFinalized; }).length + ' rapor sudah difinalisasi</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Master Database</div><div class="kpi-value" style="color:#0f766e">' + d.masterCounts.students + ' / ' + d.masterCounts.dudis + '</div><div class="kpi-sub">Master Murid / Master DUDI (' + d.masterCounts.teachers + ' Guru)</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Log Audit Tersimpan</div><div class="kpi-value">' + d.auditLogs.length + '</div><div class="kpi-sub">Batas maks: ' + d.school.auditLogMaxCount + ' log</div></div>' +
      '</div>' +

      '<div class="tabs-bar">' +
        '<button type="button" class="tab-btn ' + (state.tab === "accounts" ? "active" : "") + '" data-atab="accounts">👥 Manajemen Akun (' + d.accounts.length + ')</button>' +
        '<button type="button" class="tab-btn ' + (state.tab === "recap" ? "active" : "") + '" data-atab="recap">📊 Rekap Nilai Sekolah (' + d.recap.length + ')</button>' +
        '<button type="button" class="tab-btn ' + (state.tab === "audit" ? "active" : "") + '" data-atab="audit">📜 Log Audit (' + d.auditLogs.length + ')</button>' +
      '</div>' +
      '<div id="admin-pane"></div>';

    document.getElementById("btn-new-acc").onclick = function () { openAccountModal(null); };
    shell.contentEl.querySelectorAll("[data-atab]").forEach(function (b) {
      b.onclick = function () { state.tab = this.getAttribute("data-atab"); render(); };
    });

    var pane = document.getElementById("admin-pane");
    if (state.tab === "accounts") renderAccounts(pane, d);
    else if (state.tab === "recap") renderRecap(pane, d);
    else renderAudit(pane, d);
  }

  function renderAccounts(pane, d) {
    var byId = {}; d.accounts.forEach(function (a) { byId[a.id] = a; });
    pane.innerHTML = '<div class="table-wrap"><table class="data-table"><thead><tr><th>Nama &amp; Identitas</th><th>Peran &amp; Status</th><th>Data Bimbingan</th><th>Aksi</th></tr></thead><tbody>' +
      d.accounts.map(function (a) {
        return '<tr>' +
          '<td><strong>' + SIM.escapeHtml(a.name) + '</strong><div class="text-xs text-muted">' + SIM.escapeHtml(a.email) + (a.username ? ' · @' + SIM.escapeHtml(a.username) : '') + '</div>' + (a.nip ? '<div class="text-xs text-subtle">NIP. ' + SIM.escapeHtml(a.nip) + '</div>' : '') + '</td>' +
          '<td>' + (a.role === "ADMIN" ? '<span class="badge badge-amber">ADMIN</span>' : '<span class="badge badge-blue">GURU</span>') + ' ' + (a.isActive ? '<span class="badge badge-emerald">Aktif</span>' : '<span class="badge badge-red">Nonaktif</span>') + '</td>' +
          '<td class="text-xs">' + a.studentCount + ' murid (' + a.finalizedCount + ' final) · ' + a.dudiCount + ' DUDI · ' + a.objectiveCount + ' TP</td>' +
          '<td style="white-space:nowrap">' +
            '<button type="button" class="btn btn-outline btn-xs" data-ed-ac="' + SIM.escapeHtml(a.id) + '">Edit</button> ' +
            '<button type="button" class="btn btn-outline btn-xs" data-rst-ac="' + SIM.escapeHtml(a.id) + '">🔑 Reset Sandi</button> ' +
            (a.id !== shell.user.id ? '<button type="button" class="btn btn-danger-outline btn-xs" data-del-ac="' + SIM.escapeHtml(a.id) + '">Hapus</button>' : '') +
          '</td>' +
        '</tr>';
      }).join("") + '</tbody></table></div>';

    pane.querySelectorAll("[data-ed-ac]").forEach(function (b) { b.onclick = function () { openAccountModal(byId[this.getAttribute("data-ed-ac")]); }; });
    pane.querySelectorAll("[data-rst-ac]").forEach(function (b) {
      b.onclick = async function () {
        var ac = byId[this.getAttribute("data-rst-ac")];
        var ok = await SIM.confirmDialog("Reset Kata Sandi", "Buat kata sandi sementara baru untuk " + ac.name + " (" + ac.email + ")? Sesi login lama akan langsung dicabut.", "Reset Sandi");
        if (!ok) return;
        try {
          var r = await SIM.apiCall("adminUpdateTeacher", { teacherId: ac.id, resetPassword: true });
          showCredentialsBanner("Kata Sandi Berhasil Direset", ac.email, r.resetPassword);
        } catch (e) { SIM.toast(e.message, "error"); }
      };
    });
    pane.querySelectorAll("[data-del-ac]").forEach(function (b) {
      b.onclick = async function () {
        var ac = byId[this.getAttribute("data-del-ac")];
        var ok = await SIM.confirmDialog("Hapus Akun", "Hapus akun " + ac.name + " beserta seluruh data murid/DUDI yang dimilikinya?", "Hapus Permanen", true);
        if (!ok) return;
        try { await SIM.apiCall("adminDeleteTeacher", { teacherId: ac.id }); SIM.toast("Akun dihapus.", "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  function renderRecap(pane, d) {
    var q = state.qRecap.toLowerCase();
    var rows = d.recap.filter(function (r) {
      if (!q) return true;
      return [r.nis, r.name, r.className, r.concentration, r.teacherName, r.dudiSummary].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    pane.innerHTML =
      '<div class="flex flex-wrap items-center justify-between gap-2 mb-3">' +
        '<input type="search" id="recap-q" value="' + SIM.escapeHtml(state.qRecap) + '" placeholder="Cari murid, kelas, guru, DUDI..." style="max-width:300px">' +
        '<button type="button" class="btn btn-emerald btn-sm" id="btn-exp-recap">⬇ Ekspor Rekap Sekolah (Excel)</button>' +
      '</div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Murid</th><th>Guru Pembimbing</th><th>DUDI</th><th>Progres</th><th>Nilai &amp; Predikat</th><th>Status</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' +
          '<td><a href="student-detail.html?id=' + encodeURIComponent(r.id) + '" class="font-bold">' + SIM.escapeHtml(r.name) + '</a><div class="text-xs text-muted">NIS ' + SIM.escapeHtml(r.nis) + ' · ' + SIM.escapeHtml(r.className) + '</div></td>' +
          '<td class="text-xs">' + SIM.escapeHtml(r.teacherName) + '</td>' +
          '<td class="text-xs">' + SIM.escapeHtml(r.dudiSummary) + '</td>' +
          '<td class="text-xs">' + SIM.escapeHtml(r.progressLabel) + ' (' + r.progressPercent + '%)</td>' +
          '<td><strong>' + SIM.escapeHtml(r.finalScoreDisplay) + '</strong> <span class="text-xs text-muted">(' + SIM.escapeHtml(r.finalPredicate) + ')</span></td>' +
          '<td>' + (r.isFinalized ? '<span class="badge badge-emerald">🔒 Final</span>' : '<span class="badge badge-slate">Draf</span>') + '</td>' +
        '</tr>';
      }).join("") + '</tbody></table></div>';

    pane.querySelector("#recap-q").oninput = function () { state.qRecap = this.value; renderRecap(pane, d); };
    pane.querySelector("#btn-exp-recap").onclick = function () {
      SIM.Excel.exportSheet("Rekap_Nilai_PKL_Sekolah_" + new Date().toISOString().slice(0, 10), "Rekap Sekolah",
        ["NIS", "Nama", "Kelas", "Konsentrasi", "Guru Pembimbing", "DUDI", "Progres", "Nilai Akhir", "Predikat", "S", "I", "A", "Status"],
        rows.map(function (r) { return [r.nis, r.name, r.className, r.concentration, r.teacherName, r.dudiSummary, r.progressLabel, r.finalScoreDisplay, r.finalPredicate, r.sickDays, r.permitDays, r.absentDays, r.isFinalized ? "FINAL" : "DRAF"]; })
      );
    };
  }

  function renderAudit(pane, d) {
    pane.innerHTML =
      '<div class="flex justify-between items-center mb-3"><span class="text-xs text-muted">Menampilkan ' + d.auditLogs.length + ' log terbaru (batas maks: ' + d.school.auditLogMaxCount + ').</span>' +
      (d.auditLogs.length > 0 ? '<button type="button" class="btn btn-danger-outline btn-xs" id="btn-clear-logs">🗑 Bersihkan Semua Log</button>' : '') + '</div>' +
      (d.auditLogs.length === 0 ? '<div class="alert alert-info">Log audit kosong.</div>' : '<div class="table-wrap"><table class="data-table"><thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Ringkasan</th><th></th></tr></thead><tbody>' +
        d.auditLogs.map(function (l) {
          return '<tr><td class="text-xs" style="white-space:nowrap">' + SIM.formatDateTimeId(l.createdAt) + '</td><td class="text-xs"><strong>' + SIM.escapeHtml(l.actorLabel) + '</strong><div class="text-subtle">' + SIM.escapeHtml(l.actorRole) + '</div></td><td><span class="badge badge-slate">' + SIM.escapeHtml(l.action) + '</span></td><td class="text-xs">' + SIM.escapeHtml(l.summary) + '</td><td><button type="button" class="btn btn-ghost btn-xs" data-dl-log="' + SIM.escapeHtml(l.id) + '" style="color:#be123c">✕</button></td></tr>';
        }).join("") + '</tbody></table></div>');

    var bClr = pane.querySelector("#btn-clear-logs");
    if (bClr) bClr.onclick = async function () {
      var ok = await SIM.confirmDialog("Bersihkan Log Audit", "Hapus seluruh riwayat log audit?", "Bersihkan", true);
      if (!ok) return;
      try { await SIM.apiCall("adminDeleteAuditLog", { clearAll: true }); SIM.toast("Log audit dibersihkan.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    pane.querySelectorAll("[data-dl-log]").forEach(function (b) {
      b.onclick = async function () {
        try { await SIM.apiCall("adminDeleteAuditLog", { id: this.getAttribute("data-dl-log") }); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  load();
})();
