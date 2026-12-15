/* Halaman Direktori Akses Portal & Kartu Login — portals.html & admin-portals.html */
(async function () {
  var isAdminPage = document.body.getAttribute("data-admin-scope") === "1";
  var shell = await SIM.TeacherShell.mount({
    activePage: isAdminPage ? "admin-portals" : "portals",
    title: isAdminPage ? "Direktori Portal Sekolah" : "Akses Portal & Kartu",
    requireAdmin: isAdminPage,
    skeleton: "dashboard"
  });
  if (!shell) return;

  var state = { tab: "students", q: "", teacherId: "", className: "", concentration: "", status: "ALL", data: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("dashboard");
    try {
      await SIM.apiQuery("getPortalsDirectory", {
        q: state.q, teacherId: state.teacherId, className: state.className, concentration: state.concentration, status: state.status
      }, function (d) {
        state.data = d;
        render();
      });
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function buildPrintQuery(layout, type) {
    var p = new URLSearchParams();
    p.set("layout", layout);
    p.set("type", type);
    if (state.teacherId) p.set("teacherId", state.teacherId);
    if (state.className) p.set("className", state.className);
    if (state.concentration) p.set("concentration", state.concentration);
    if (state.status && state.status !== "ALL") p.set("status", state.status);
    if (state.q) p.set("q", state.q);
    return "report-portals.html?" + p.toString();
  }

  function render() {
    var d = state.data;
    var st = d.stats;
    var fo = d.filterOptions;

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">' + (isAdminPage ? "Direktori Portal Seluruh Sekolah" : "Akses Portal Murid &amp; DUDI") + '</h1><div class="text-sm text-muted">Kelola PIN 6-digit, salin tautan cepat WhatsApp, dan cetak Kartu Login Siap Potong atau Daftar Tabel Landscape.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-p-bulkpin">🔑 PIN Murid Massal</button>' +
          '<a href="' + SIM.escapeHtml(buildPrintQuery("table", state.tab)) + '" target="_blank" class="btn btn-outline btn-sm">🖨️ Cetak Tabel (Landscape)</a>' +
          '<a href="' + SIM.escapeHtml(buildPrintQuery("cards", state.tab)) + '" target="_blank" class="btn btn-primary btn-sm">🪪 Cetak Kartu Potong (Portrait)</a>' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-exp-portals">⬇ Ekspor Excel</button>' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-4 mb-4">' +
        '<div class="kpi-card"><div class="kpi-label">Murid Tersaring</div><div class="kpi-value">' + st.filteredStudents + ' / ' + st.totalStudents + '</div><div class="kpi-sub">' + st.studentsWithPlacement + ' sudah ditempatkan</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Murid Aktif Tugas</div><div class="kpi-value" style="color:#059669">' + st.studentsWithDeliverables + '</div><div class="kpi-sub">Sudah isi logbook / tugas</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Mitra DUDI Tersaring</div><div class="kpi-value" style="color:#0f766e">' + st.filteredDudis + ' / ' + st.totalDudis + '</div><div class="kpi-sub">' + st.dudisWithStudents + ' DUDI memiliki murid</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Status Portal Murid</div><div class="kpi-value text-lg" style="color:' + (d.school.studentPortalEnabled ? "#059669" : "#e11d48") + '">' + (d.school.studentPortalEnabled ? "AKTIF" : "NONAKTIF") + '</div><div class="kpi-sub">' + st.dudisLocked + ' portal DUDI terkunci</div></div>' +
      '</div>' +

      '<div class="card card-compact mb-4 flex flex-wrap gap-2 items-center">' +
        '<input type="search" id="p-q" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari nama, NIS, PIN, DUDI..." style="max-width:220px">' +
        (isAdminPage ? '<select id="p-t" style="max-width:200px"><option value="">Semua Guru</option>' + fo.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (state.teacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select>' : '') +
        '<select id="p-cls" style="max-width:150px"><option value="">Semua Kelas</option>' + fo.classes.map(function (c) { return '<option value="' + SIM.escapeHtml(c) + '" ' + (state.className === c ? "selected" : "") + '>' + SIM.escapeHtml(c) + '</option>'; }).join("") + '</select>' +
        '<select id="p-conc" style="max-width:200px"><option value="">Semua Konsentrasi</option>' + fo.concentrations.map(function (c) { return '<option value="' + SIM.escapeHtml(c) + '" ' + (state.concentration === c ? "selected" : "") + '>' + SIM.escapeHtml(c) + '</option>'; }).join("") + '</select>' +
        '<select id="p-st" style="max-width:165px"><option value="ALL" ' + (state.status === "ALL" ? "selected" : "") + '>Semua Status</option><option value="ACTIVE" ' + (state.status === "ACTIVE" ? "selected" : "") + '>Sudah Ditempatkan</option><option value="BELUM_DITEMPATKAN" ' + (state.status === "BELUM_DITEMPATKAN" ? "selected" : "") + '>Belum Ditempatkan</option><option value="WITH_ACTIVITY" ' + (state.status === "WITH_ACTIVITY" ? "selected" : "") + '>Ada Aktivitas</option></select>' +
        '<button type="button" class="btn btn-primary btn-sm" id="btn-apply-filter">Terapkan</button>' +
      '</div>' +

      '<div class="tabs-bar">' +
        '<button type="button" class="tab-btn ' + (state.tab === "students" ? "active" : "") + '" data-ptab="students">🎓 Portal Murid (' + d.students.length + ')</button>' +
        '<button type="button" class="tab-btn ' + (state.tab === "dudis" ? "active" : "") + '" data-ptab="dudis">🏢 Portal Instruktur DUDI (' + d.dudis.length + ')</button>' +
      '</div>' +

      (state.tab === "students" ? renderStudentsTable(d) : renderDudisTable(d));

    document.getElementById("btn-apply-filter").onclick = function () {
      state.q = document.getElementById("p-q").value.trim();
      var tf = document.getElementById("p-t"); if (tf) state.teacherId = tf.value;
      state.className = document.getElementById("p-cls").value;
      state.concentration = document.getElementById("p-conc").value;
      state.status = document.getElementById("p-st").value;
      load();
    };
    shell.contentEl.querySelectorAll("[data-ptab]").forEach(function (b) {
      b.onclick = function () { state.tab = this.getAttribute("data-ptab"); render(); };
    });
    document.getElementById("btn-exp-portals").onclick = function () {
      if (state.tab === "students") {
        SIM.Excel.exportSheet("Akses_Portal_Murid", "Portal Murid", ["NIS", "Nama", "Kelas", "Konsentrasi", "Guru", "DUDI", "PIN 6-Digit", "Link Portal"],
          d.students.map(function (s) { return [s.nis, s.name, s.className, s.concentration, s.teacherName, s.rotationSummary, s.portalPin, SIM.buildPortalAbsoluteUrl(s.portalPath, d.school)]; }));
      } else {
        SIM.Excel.exportSheet("Akses_Portal_DUDI", "Portal DUDI", ["Nama DUDI", "Instruktur", "Kontak", "Guru", "Jumlah Murid", "PIN 6-Digit", "Magic Link"],
          d.dudis.map(function (du) { return [du.name, du.instructorName, du.instructorContact, du.teacherName, du.studentCount, du.accessPin, SIM.buildPortalAbsoluteUrl(du.portalPath, d.school)]; }));
      }
    };

    shell.contentEl.querySelectorAll("[data-copy-txt]").forEach(function (b) { b.onclick = function () { SIM.copyToClipboard(this.getAttribute("data-copy-txt"), "Info Login"); }; });
    shell.contentEl.querySelectorAll("[data-spin-rand]").forEach(function (b) {
      b.onclick = async function () {
        var sid = this.getAttribute("data-spin-rand");
        try { var r = await SIM.apiCall("setStudentPortalPin", { studentId: sid, mode: "RANDOM" }); SIM.toast("PIN baru murid: " + r.portalPin, "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
    shell.contentEl.querySelectorAll("[data-spin-edit]").forEach(function (b) {
      b.onclick = function () {
        var sid = this.getAttribute("data-spin-edit");
        var sname = this.getAttribute("data-sname");
        SIM.openModal({
          title: "Ubah PIN Kustom: " + sname,
          bodyHtml: '<div class="field-group"><label class="field-label">PIN Baru (Tepat 6 Digit Angka) *</label><input type="text" id="cust-spin" maxlength="6" inputmode="numeric" placeholder="contoh: 202601"></div>',
          footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-save-cspin">Simpan PIN</button>',
          onMount: function (m) {
            m.querySelector("#btn-save-cspin").onclick = async function () {
              try {
                var r = await SIM.apiCall("setStudentPortalPin", { studentId: sid, mode: "CUSTOM", pin: m.querySelector("#cust-spin").value.trim() });
                SIM.toast("PIN diperbarui: " + r.portalPin, "success");
                m.remove(); load();
              } catch (e) { SIM.toast(e.message, "error"); }
            };
          }
        });
      };
    });
    document.getElementById("btn-p-bulkpin").onclick = function () {
      var targetIds = d.students.map(function (s) { return s.id; });
      if (targetIds.length === 0) return SIM.toast("Tidak ada murid pada filter saat ini.", "warning");
      SIM.openModal({
        title: "Atur PIN Massal (" + targetIds.length + " Murid Tersaring)",
        bodyHtml: '<div class="field-group"><label class="field-label">Mode PIN</label><select id="pbp-mode"><option value="RANDOM">Acak 6-Digit Unik per Murid</option><option value="CUSTOM">PIN 6-Digit Seragam</option></select></div>' +
          '<div class="field-group" id="pbp-cw" style="display:none"><label class="field-label">PIN 6-Digit</label><input type="text" id="pbp-c" maxlength="6"></div>',
        footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="pbp-go">Terapkan</button>',
        onMount: function (m) {
          m.querySelector("#pbp-mode").onchange = function () { m.querySelector("#pbp-cw").style.display = this.value === "CUSTOM" ? "block" : "none"; };
          m.querySelector("#pbp-go").onclick = async function () {
            try {
              var r = await SIM.apiCall("bulkSetStudentPin", { mode: m.querySelector("#pbp-mode").value, customPin: m.querySelector("#pbp-c").value.trim(), studentIds: targetIds });
              SIM.toast("PIN diperbarui untuk " + r.updatedCount + " murid.", "success");
              m.remove(); load();
            } catch (e) { SIM.toast(e.message, "error"); }
          };
        }
      });
    };
    shell.contentEl.querySelectorAll("[data-dpin-rand]").forEach(function (b) {
      b.onclick = async function () {
        var did = this.getAttribute("data-dpin-rand");
        try { var r = await SIM.apiCall("regenerateDudi", { dudiId: did, mode: "PIN" }); SIM.toast("PIN baru DUDI: " + r.pinCode, "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  function renderStudentsTable(d) {
    if (d.students.length === 0) return '<div class="card"><div class="alert alert-info">Tidak ada murid sesuai filter.</div></div>';
    return '<div class="table-wrap"><table class="data-table"><thead><tr><th>NIS &amp; Nama</th><th>Penempatan</th><th>PIN Portal</th><th>Aktivitas</th><th>Aksi Cepat</th></tr></thead><tbody>' +
      d.students.map(function (s) {
        var url = SIM.buildPortalAbsoluteUrl(s.portalPath, d.school);
        var msg = "Halo " + s.name + ", berikut akses Portal Murid PKL " + d.school.name + ":\nLink: " + url + "\nNIS: " + s.nis + "\nPIN: " + s.portalPin;
        return '<tr>' +
          '<td><strong>' + SIM.escapeHtml(s.name) + '</strong><div class="text-xs text-muted">NIS ' + SIM.escapeHtml(s.nis) + ' · ' + SIM.escapeHtml(s.className) + ' · ' + SIM.escapeHtml(s.teacherName) + '</div></td>' +
          '<td class="text-xs">' + SIM.escapeHtml(s.rotationSummary) + '</td>' +
          '<td><span class="badge badge-teal font-mono">' + SIM.escapeHtml(s.portalPin) + '</span> <button type="button" class="btn btn-ghost btn-xs" data-spin-edit="' + SIM.escapeHtml(s.id) + '" data-sname="' + SIM.escapeHtml(s.name) + '" title="Ubah PIN Kustom">✏️</button> <button type="button" class="btn btn-ghost btn-xs" data-spin-rand="' + SIM.escapeHtml(s.id) + '" title="Acak PIN">↻</button></td>' +
          '<td class="text-xs">' + s.submissionCount + ' tugas · ' + s.logbookCount + ' logbook</td>' +
          '<td style="white-space:nowrap"><button type="button" class="btn btn-outline btn-xs" data-copy-txt="' + SIM.escapeHtml(msg) + '">📋 Salin</button> <a href="' + SIM.escapeHtml(SIM.buildWhatsAppUrl("", msg)) + '" target="_blank" class="btn btn-emerald btn-xs">💬 WA</a></td>' +
        '</tr>';
      }).join("") + '</tbody></table></div>';
  }

  function renderDudisTable(d) {
    if (d.dudis.length === 0) return '<div class="card"><div class="alert alert-info">Tidak ada DUDI sesuai filter.</div></div>';
    return '<div class="table-wrap"><table class="data-table"><thead><tr><th>Mitra DUDI &amp; Instruktur</th><th>Murid</th><th>PIN &amp; Magic Link</th><th>Aksi Cepat</th></tr></thead><tbody>' +
      d.dudis.map(function (du) {
        var url = SIM.buildPortalAbsoluteUrl(du.portalPath, d.school);
        var msg = "Yth. " + du.instructorName + " (" + du.name + "),\nLink Portal Penilaian PKL: " + url + "\nPIN 6-Digit: " + du.accessPin;
        return '<tr>' +
          '<td><strong>' + SIM.escapeHtml(du.name) + '</strong><div class="text-xs text-muted">' + SIM.escapeHtml(du.instructorName) + ' · Guru: ' + SIM.escapeHtml(du.teacherName) + '</div></td>' +
          '<td class="text-xs">' + du.studentCount + ' murid · ' + du.objectiveCount + ' TP</td>' +
          '<td><span class="badge badge-blue font-mono">' + SIM.escapeHtml(du.accessPin) + '</span> <button type="button" class="btn btn-ghost btn-xs" data-dpin-rand="' + SIM.escapeHtml(du.id) + '" title="Acak PIN">↻</button><div class="text-xs font-mono text-subtle truncate" style="max-width:260px">' + SIM.escapeHtml(url) + '</div></td>' +
          '<td style="white-space:nowrap"><button type="button" class="btn btn-outline btn-xs" data-copy-txt="' + SIM.escapeHtml(msg) + '">📋 Salin</button> <a href="' + SIM.escapeHtml(SIM.buildWhatsAppUrl(du.instructorContact, msg)) + '" target="_blank" class="btn btn-emerald btn-xs">💬 WA</a></td>' +
        '</tr>';
      }).join("") + '</tbody></table></div>';
  }

  load();
})();
