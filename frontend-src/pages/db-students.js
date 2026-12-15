/* Halaman Master Database Murid — db-students.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "db-students", title: "Master Data Murid", requireAdmin: true });
  if (!shell) return;

  var state = { q: "", teacherId: "", selected: {}, data: null };

  async function load() {
    shell.contentEl.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Memuat Master Database Murid...</div></div>';
    try {
      state.data = await SIM.apiCall("adminListMasterStudents", { q: state.q, teacherId: state.teacherId });
      state.selected = {};
      render();
    } catch (e) { shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>'; }
  }

  function openForm(item) {
    var d = state.data;
    SIM.openModal({
      title: item ? ("Edit Master Murid: " + item.name) : "Tambah Master Murid",
      size: "lg",
      bodyHtml:
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">NIS *</label><input type="text" id="ms-nis" value="' + SIM.escapeHtml(item ? item.nis : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Kelas *</label><input type="text" id="ms-cls" value="' + SIM.escapeHtml(item ? item.className : "") + '"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Nama Lengkap *</label><input type="text" id="ms-name" value="' + SIM.escapeHtml(item ? item.name : "") + '"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Konsentrasi Keahlian *</label><select id="ms-conc"><option value="">-- Pilih --</option>' +
            d.concentrations.map(function (c) { return '<option value="' + SIM.escapeHtml(c.concentration) + '" ' + (item && item.concentration === c.concentration ? "selected" : "") + '>' + SIM.escapeHtml(c.concentration) + '</option>'; }).join("") +
          '</select></div>' +
          '<div class="field-group"><label class="field-label">Plot Guru Pembimbing (Khusus Akun Guru)</label><select id="ms-t"><option value="">-- Belum Diplot --</option>' +
            d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (item && item.assignedTeacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>'; }).join("") +
          '</select></div>' +
        '</div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">No. HP</label><input type="tel" id="ms-ph" value="' + SIM.escapeHtml(item ? item.phone : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Email</label><input type="email" id="ms-em" value="' + SIM.escapeHtml(item ? item.email : "") + '"></div>' +
        '</div>' +
        '<label class="flex items-center gap-2 text-xs font-bold"><input type="checkbox" id="ms-sync" style="width:auto"> Langsung sinkronkan ke Data Murid Live guru pembimbing</label>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-save-ms">Simpan</button>',
      onMount: function (m) {
        m.querySelector("#btn-save-ms").onclick = async function () {
          var b = this; b.disabled = true;
          try {
            await SIM.apiCall("adminSaveMasterStudent", {
              id: item ? item.id : "",
              nis: m.querySelector("#ms-nis").value.trim(),
              name: m.querySelector("#ms-name").value.trim(),
              className: m.querySelector("#ms-cls").value.trim(),
              concentration: m.querySelector("#ms-conc").value,
              assignedTeacherId: m.querySelector("#ms-t").value,
              phone: m.querySelector("#ms-ph").value.trim(),
              email: m.querySelector("#ms-em").value.trim(),
              syncToLive: m.querySelector("#ms-sync").checked
            });
            SIM.toast("Master Murid disimpan.", "success");
            m.remove(); load();
          } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
        };
      }
    });
  }

  function openImport() {
    SIM.openModal({
      title: "Impor Master Data Murid (Excel)",
      bodyHtml:
        '<div class="alert alert-info mb-3">Kolom: <code>NIS</code>, <code>Nama</code>, <code>Kelas</code>, <code>Konsentrasi</code>, <code>HP</code>, <code>Email</code>, <code>Email Guru</code> (opsional).</div>' +
        '<button type="button" class="btn btn-outline btn-sm mb-3" id="ms-tpl">⬇ Unduh Template Excel</button>' +
        '<input type="file" id="ms-file" accept=".xlsx,.xls,.csv"><div id="ms-prev" class="text-xs text-muted mt-2"></div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="ms-go" disabled>Impor</button>',
      onMount: function (m) {
        var rows = [];
        m.querySelector("#ms-tpl").onclick = function () {
          SIM.Excel.exportSheet("Template_Master_Murid", "MasterMurid", ["NIS", "Nama", "Kelas", "Konsentrasi", "HP", "Email", "Email Guru"], [["20260001", "Contoh Murid", "XII DKV 1", "Desain Komunikasi Visual", "0812345678", "", "guru@smk.sch.id"]]);
        };
        m.querySelector("#ms-file").onchange = async function (ev) {
          var f = ev.target.files && ev.target.files[0]; if (!f) return;
          try {
            var raw = await SIM.Excel.parseFile(f);
            rows = raw.map(function (r) {
              function p(ks) { for (var i = 0; i < ks.length; i++) for (var k in r) if (k.trim().toLowerCase() === ks[i]) return String(r[k] || "").trim(); return ""; }
              return { nis: p(["nis", "nisn"]), name: p(["nama", "nama murid"]), className: p(["kelas"]), concentration: p(["konsentrasi", "jurusan"]), phone: p(["hp", "telepon"]), email: p(["email"]), teacherEmail: p(["email guru", "guru"]) };
            }).filter(function (x) { return x.nis && x.name; });
            m.querySelector("#ms-prev").textContent = "Siap impor " + rows.length + " baris murid.";
            m.querySelector("#ms-go").disabled = rows.length === 0;
          } catch (e) { SIM.toast(e.message, "error"); }
        };
        m.querySelector("#ms-go").onclick = async function () {
          var b = this; b.disabled = true;
          try {
            var r = await SIM.apiCall("adminImportMasterStudents", { rows: rows }, { timeoutMs: 60000 });
            SIM.toast("Impor selesai: " + r.created + " baru, " + r.updated + " diperbarui.", "success");
            m.remove(); load();
          } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
        };
      }
    });
  }

  function render() {
    var d = state.data;
    var items = d.items || [];
    var byId = {}; items.forEach(function (x) { byId[x.id] = x; });
    var selIds = Object.keys(state.selected);
    var allCh = items.length > 0 && items.every(function (x) { return state.selected[x.id]; });

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Master Database Murid Sekolah</h1><div class="text-sm text-muted">Bank data murid induk untuk diplot ke Guru Pembimbing dan disinkronkan ke operasional PKL.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-ms-add">+ Tambah</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-ms-pull">⬇ Tarik dari Data Live</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-ms-imp">⬆ Impor Excel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-ms-exp">⬇ Ekspor Excel</button>' +
        '</div>' +
      '</div>' +

      '<div class="card card-compact mb-4 flex flex-wrap items-center justify-between gap-2">' +
        '<div class="flex flex-wrap gap-2">' +
          '<input type="search" id="ms-q" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari NIS, nama, kelas..." style="max-width:220px">' +
          '<select id="ms-ft" style="max-width:220px"><option value="">Semua Status Plot</option><option value="__UNASSIGNED__" ' + (state.teacherId === "__UNASSIGNED__" ? "selected" : "") + '>Belum Diplot Guru</option>' +
            d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (state.teacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>'; }).join("") +
          '</select>' +
          '<button type="button" class="btn btn-outline btn-sm" id="ms-filter-go">Cari</button>' +
        '</div>' +
        (selIds.length > 0
          ? '<div class="flex flex-wrap items-center gap-2">' +
              '<select id="ms-bulk-t" style="max-width:200px"><option value="">-- Plot ke Guru --</option>' + d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select>' +
              '<button type="button" class="btn btn-primary btn-xs" id="ms-bulk-plot">Plot &amp; Sync (' + selIds.length + ')</button>' +
              '<button type="button" class="btn btn-emerald btn-xs" id="ms-bulk-sync">Sync Live</button>' +
              '<button type="button" class="btn btn-danger btn-xs" id="ms-bulk-del">Hapus</button>' +
            '</div>'
          : '') +
      '</div>' +

      '<div class="table-wrap"><table class="data-table"><thead><tr><th style="width:30px"><input type="checkbox" id="ms-all" ' + (allCh ? "checked" : "") + '></th><th>NIS &amp; Nama</th><th>Konsentrasi</th><th>Plot Guru Pembimbing</th><th>Status Live</th><th>Aksi</th></tr></thead><tbody>' +
      (items.length === 0
        ? '<tr><td colspan="6" class="text-muted" style="text-align:center;padding:24px">Belum ada Master Data Murid.</td></tr>'
        : items.map(function (it) {
            return '<tr>' +
              '<td><input type="checkbox" class="ms-cb" data-id="' + SIM.escapeHtml(it.id) + '" ' + (state.selected[it.id] ? "checked" : "") + '></td>' +
              '<td><strong>' + SIM.escapeHtml(it.name) + '</strong><div class="text-xs text-muted">NIS ' + SIM.escapeHtml(it.nis) + ' · ' + SIM.escapeHtml(it.className) + '</div></td>' +
              '<td class="text-xs">' + SIM.escapeHtml(it.concentration) + '</td>' +
              '<td>' + (it.assignedTeacherName ? '<span class="badge badge-blue">' + SIM.escapeHtml(it.assignedTeacherName) + '</span>' : '<span class="badge badge-slate">Belum Diplot</span>') + '</td>' +
              '<td>' + (it.isLive ? '<span class="badge badge-emerald">✔ Live (' + SIM.escapeHtml(it.liveTeacherName) + ')</span>' : '<span class="badge badge-amber">Belum Live</span>') + '</td>' +
              '<td><button type="button" class="btn btn-outline btn-xs" data-ms-ed="' + SIM.escapeHtml(it.id) + '">Edit</button> <button type="button" class="btn btn-danger-outline btn-xs" data-ms-del="' + SIM.escapeHtml(it.id) + '">Hapus</button></td>' +
            '</tr>';
          }).join("")) +
      '</tbody></table></div>';

    document.getElementById("btn-ms-add").onclick = function () { openForm(null); };
    document.getElementById("btn-ms-imp").onclick = openImport;
    document.getElementById("btn-ms-exp").onclick = function () {
      SIM.Excel.exportSheet("Master_Murid", "MasterMurid", ["NIS", "Nama", "Kelas", "Konsentrasi", "Guru Pembimbing", "Status Live"],
        items.map(function (it) { return [it.nis, it.name, it.className, it.concentration, it.assignedTeacherName, it.isLive ? "LIVE" : "MASTER"]; }));
    };
    document.getElementById("btn-ms-pull").onclick = async function () {
      try { var r = await SIM.apiCall("adminBulkMasterStudents", { bulkAction: "PULL_FROM_LIVE" }); SIM.toast("Berhasil menarik " + r.pulled + " murid baru dari Data Live.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    document.getElementById("ms-filter-go").onclick = function () { state.q = document.getElementById("ms-q").value.trim(); state.teacherId = document.getElementById("ms-ft").value; load(); };
    document.getElementById("ms-all").onchange = function () { if (this.checked) items.forEach(function (x) { state.selected[x.id] = true; }); else state.selected = {}; render(); };
    shell.contentEl.querySelectorAll(".ms-cb").forEach(function (cb) { cb.onchange = function () { if (this.checked) state.selected[this.getAttribute("data-id")] = true; else delete state.selected[this.getAttribute("data-id")]; render(); }; });
    shell.contentEl.querySelectorAll("[data-ms-ed]").forEach(function (b) { b.onclick = function () { openForm(byId[this.getAttribute("data-ms-ed")]); }; });
    shell.contentEl.querySelectorAll("[data-ms-del]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Master Murid", "Hapus entri ini dari Master Database?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("adminDeleteMasterStudent", { id: this.getAttribute("data-ms-del") }); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });

    var bp = document.getElementById("ms-bulk-plot");
    if (bp) bp.onclick = async function () {
      var tid = document.getElementById("ms-bulk-t").value;
      if (!tid) return SIM.toast("Pilih Guru Pembimbing tujuan.", "warning");
      try { var r = await SIM.apiCall("adminBulkMasterStudents", { bulkAction: "ASSIGN_TEACHER", ids: selIds, teacherId: tid, alsoSyncLive: true }); SIM.toast("Plot & Sync selesai (" + r.affected + " murid).", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    var bs = document.getElementById("ms-bulk-sync");
    if (bs) bs.onclick = async function () {
      try { var r = await SIM.apiCall("adminBulkMasterStudents", { bulkAction: "SYNC_TO_LIVE", ids: selIds }); SIM.toast("Sync Live: " + (r.sync ? (r.sync.created + " baru, " + r.sync.updated + " diperbarui") : "OK"), "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    var bd = document.getElementById("ms-bulk-del");
    if (bd) bd.onclick = async function () {
      var ok = await SIM.confirmDialog("Hapus Massal", "Hapus " + selIds.length + " Master Murid terpilih?", "Hapus", true);
      if (!ok) return;
      try { await SIM.apiCall("adminBulkMasterStudents", { bulkAction: "DELETE", ids: selIds }); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
  }

  load();
})();
