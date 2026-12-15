/* Halaman Master Database DUDI (Multi-Guru N:M) — db-dudi.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "db-dudi", title: "Master Data DUDI", requireAdmin: true, skeleton: "table" });
  if (!shell) return;

  var state = { q: "", selected: {}, data: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("table");
    try {
      await SIM.apiQuery("adminListMasterDudis", { q: state.q }, function (d) {
        state.data = d;
        state.selected = {};
        render();
      });
    } catch (e) { shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>'; }
  }

  function openForm(item) {
    var d = state.data;
    var assignedSet = {};
    (item ? item.assignedTeacherIds : []).forEach(function (id) { assignedSet[id] = true; });

    SIM.openModal({
      title: item ? ("Edit Master DUDI: " + item.name) : "Tambah Master DUDI",
      size: "lg",
      bodyHtml:
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Nama Mitra DUDI *</label><input type="text" id="md-name" value="' + SIM.escapeHtml(item ? item.name : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Konsentrasi Keahlian</label><select id="md-conc"><option value="">-- Umum --</option>' +
            d.concentrations.map(function (c) { return '<option value="' + SIM.escapeHtml(c.concentration) + '" ' + (item && item.concentration === c.concentration ? "selected" : "") + '>' + SIM.escapeHtml(c.concentration) + '</option>'; }).join("") +
          '</select></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Alamat</label><input type="text" id="md-addr" value="' + SIM.escapeHtml(item ? item.address : "") + '"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Nama Instruktur</label><input type="text" id="md-inst" value="' + SIM.escapeHtml(item ? item.instructorName : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Kontak WA/HP</label><input type="tel" id="md-ph" value="' + SIM.escapeHtml(item ? item.instructorContact : "") + '"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Tugaskan ke Guru Pembimbing (Bisa Pilih Lebih dari 1 Guru)</label>' +
          '<div style="max-height:140px;overflow:auto;border:1.5px solid #7ea6b5;border-radius:10px;padding:8px;display:flex;flex-wrap:wrap;gap:8px">' +
            d.teachers.map(function (t) {
              return '<label class="badge badge-blue" style="cursor:pointer;padding:5px 10px"><input type="checkbox" class="md-tcb" value="' + SIM.escapeHtml(t.id) + '" ' + (assignedSet[t.id] ? "checked" : "") + ' style="width:auto"> ' + SIM.escapeHtml(t.name) + '</label>';
            }).join("") +
          '</div>' +
        '</div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-save-md">Simpan</button>',
      onMount: function (m) {
        m.querySelector("#btn-save-md").onclick = async function () {
          var b = this; b.disabled = true;
          var tids = [];
          m.querySelectorAll(".md-tcb:checked").forEach(function (cb) { tids.push(cb.value); });
          try {
            await SIM.apiCall("adminSaveMasterDudi", {
              id: item ? item.id : "",
              name: m.querySelector("#md-name").value.trim(),
              address: m.querySelector("#md-addr").value.trim(),
              instructorName: m.querySelector("#md-inst").value.trim(),
              instructorContact: m.querySelector("#md-ph").value.trim(),
              concentration: m.querySelector("#md-conc").value,
              assignedTeacherIds: tids
            });
            SIM.toast("Master DUDI disimpan.", "success");
            m.remove(); load();
          } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
        };
      }
    });
  }

  function openImport() {
    SIM.openModal({
      title: "Impor Master Data DUDI (Excel)",
      bodyHtml:
        '<div class="alert alert-info mb-3">Kolom: <code>Nama DUDI</code>, <code>Alamat</code>, <code>Nama Instruktur</code>, <code>Kontak</code>, <code>Konsentrasi</code>.</div>' +
        '<button type="button" class="btn btn-outline btn-sm mb-3" id="md-tpl">⬇ Unduh Template Excel</button>' +
        '<input type="file" id="md-file" accept=".xlsx,.xls,.csv"><div id="md-prev" class="text-xs text-muted mt-2"></div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="md-go" disabled>Impor</button>',
      onMount: function (m) {
        var rows = [];
        m.querySelector("#md-tpl").onclick = function () { SIM.Excel.exportSheet("Template_Master_DUDI", "MasterDUDI", ["Nama DUDI", "Alamat", "Nama Instruktur", "Kontak", "Konsentrasi"], [["PT Contoh Industri", "Jl. Industri No. 1", "Bapak Instruktur", "0812345678", "Desain Komunikasi Visual"]]); };
        m.querySelector("#md-file").onchange = async function (ev) {
          var f = ev.target.files && ev.target.files[0]; if (!f) return;
          try {
            var raw = await SIM.Excel.parseFile(f);
            rows = raw.map(function (r) {
              function p(ks) { for (var i = 0; i < ks.length; i++) for (var k in r) if (k.trim().toLowerCase() === ks[i]) return String(r[k] || "").trim(); return ""; }
              return { name: p(["nama dudi", "nama", "dudi"]), address: p(["alamat"]), instructorName: p(["nama instruktur", "instruktur"]), instructorContact: p(["kontak", "hp"]), concentration: p(["konsentrasi", "jurusan"]) };
            }).filter(function (x) { return x.name; });
            m.querySelector("#md-prev").textContent = "Siap impor " + rows.length + " baris DUDI.";
            m.querySelector("#md-go").disabled = rows.length === 0;
          } catch (e) { SIM.toast(e.message, "error"); }
        };
        m.querySelector("#md-go").onclick = async function () {
          var b = this; b.disabled = true;
          try { var r = await SIM.apiCall("adminImportMasterDudis", { rows: rows }); SIM.toast("Impor selesai: " + r.created + " baru, " + r.updated + " diperbarui.", "success"); m.remove(); load(); }
          catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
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
        '<div><h1 class="text-2xl">Master Database Mitra DUDI</h1><div class="text-sm text-muted">Satu DUDI dapat ditugaskan ke banyak Guru Pembimbing (N:M) lalu disinkronkan ke operasional masing-masing guru.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-md-add">+ Tambah DUDI</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-md-pull">⬇ Tarik dari Live</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-md-imp">⬆ Impor Excel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-md-exp">⬇ Ekspor Excel</button>' +
        '</div>' +
      '</div>' +

      '<div class="card card-compact mb-4 flex flex-wrap items-center justify-between gap-2">' +
        '<div class="flex gap-2"><input type="search" id="md-q" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari nama DUDI, instruktur..." style="max-width:250px"><button type="button" class="btn btn-outline btn-sm" id="md-go-q">Cari</button></div>' +
        (selIds.length > 0
          ? '<div class="flex flex-wrap items-center gap-2">' +
              '<select id="md-bulk-t" style="max-width:200px"><option value="">-- Tambah Guru --</option>' + d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select>' +
              '<button type="button" class="btn btn-primary btn-xs" id="md-bulk-plot">Plot &amp; Sync (' + selIds.length + ')</button>' +
              '<button type="button" class="btn btn-emerald btn-xs" id="md-bulk-sync">Sync Live</button>' +
              '<button type="button" class="btn btn-danger btn-xs" id="md-bulk-del">Hapus</button>' +
            '</div>'
          : '') +
      '</div>' +

      '<div class="table-wrap"><table class="data-table"><thead><tr><th style="width:30px"><input type="checkbox" id="md-all" ' + (allCh ? "checked" : "") + '></th><th>Mitra DUDI</th><th>Instruktur</th><th>Guru Pembimbing Ditugaskan</th><th>Live</th><th>Aksi</th></tr></thead><tbody>' +
      (items.length === 0 ? '<tr><td colspan="6" style="text-align:center;padding:24px" class="text-muted">Belum ada Master Data DUDI.</td></tr>' : items.map(function (it) {
        return '<tr>' +
          '<td><input type="checkbox" class="md-cb" data-id="' + SIM.escapeHtml(it.id) + '" ' + (state.selected[it.id] ? "checked" : "") + '></td>' +
          '<td><strong>' + SIM.escapeHtml(it.name) + '</strong><div class="text-xs text-muted">' + SIM.escapeHtml(it.concentration || it.address) + '</div></td>' +
          '<td class="text-xs">' + SIM.escapeHtml(it.instructorName || "-") + '<div class="text-subtle">' + SIM.escapeHtml(it.instructorContact) + '</div></td>' +
          '<td>' + (it.assignedTeachers.length === 0 ? '<span class="badge badge-slate">Belum diplot</span>' : it.assignedTeachers.map(function (t) { return '<span class="badge badge-blue" style="margin:0 4px 4px 0">' + SIM.escapeHtml(t.teacherName) + '</span>'; }).join("")) + '</td>' +
          '<td><span class="badge ' + (it.livePartnerCount > 0 ? "badge-emerald" : "badge-amber") + '">' + it.livePartnerCount + ' aktif</span></td>' +
          '<td><button type="button" class="btn btn-outline btn-xs" data-md-ed="' + SIM.escapeHtml(it.id) + '">Edit</button> <button type="button" class="btn btn-danger-outline btn-xs" data-md-del="' + SIM.escapeHtml(it.id) + '">Hapus</button></td>' +
        '</tr>';
      }).join("")) +
      '</tbody></table></div>';

    document.getElementById("btn-md-add").onclick = function () { openForm(null); };
    document.getElementById("btn-md-imp").onclick = openImport;
    document.getElementById("btn-md-exp").onclick = function () {
      SIM.Excel.exportSheet("Master_DUDI", "MasterDUDI", ["Nama DUDI", "Alamat", "Instruktur", "Kontak", "Konsentrasi", "Guru Ditugaskan"],
        items.map(function (it) { return [it.name, it.address, it.instructorName, it.instructorContact, it.concentration, it.assignedTeachers.map(function (t) { return t.teacherName; }).join("; ")]; }));
    };
    document.getElementById("btn-md-pull").onclick = async function () {
      try { var r = await SIM.apiCall("adminBulkMasterDudis", { bulkAction: "PULL_FROM_LIVE" }); SIM.toast("Tarik DUDI Live: +" + r.pulled + " DUDI, +" + r.assigned + " penugasan guru.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    document.getElementById("md-go-q").onclick = function () { state.q = document.getElementById("md-q").value.trim(); load(); };
    document.getElementById("md-all").onchange = function () { if (this.checked) items.forEach(function (x) { state.selected[x.id] = true; }); else state.selected = {}; render(); };
    shell.contentEl.querySelectorAll(".md-cb").forEach(function (cb) { cb.onchange = function () { if (this.checked) state.selected[this.getAttribute("data-id")] = true; else delete state.selected[this.getAttribute("data-id")]; render(); }; });
    shell.contentEl.querySelectorAll("[data-md-ed]").forEach(function (b) { b.onclick = function () { openForm(byId[this.getAttribute("data-md-ed")]); }; });
    shell.contentEl.querySelectorAll("[data-md-del]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Master DUDI", "Hapus entri DUDI ini dari Master Database?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("adminDeleteMasterDudi", { id: this.getAttribute("data-md-del") }); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });

    var bp = document.getElementById("md-bulk-plot");
    if (bp) bp.onclick = async function () {
      var tid = document.getElementById("md-bulk-t").value;
      if (!tid) return SIM.toast("Pilih Guru Pembimbing.", "warning");
      try { var r = await SIM.apiCall("adminBulkMasterDudis", { bulkAction: "ASSIGN_TEACHERS", ids: selIds, teacherIds: [tid], alsoSyncLive: true }); SIM.toast("Plot & Sync DUDI selesai (" + r.affected + " DUDI).", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    var bs = document.getElementById("md-bulk-sync");
    if (bs) bs.onclick = async function () {
      try { var r = await SIM.apiCall("adminBulkMasterDudis", { bulkAction: "SYNC_TO_LIVE", ids: selIds }); SIM.toast("Sync Live: +" + (r.sync ? r.sync.created : 0) + " Mitra DUDI baru.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    var bd = document.getElementById("md-bulk-del");
    if (bd) bd.onclick = async function () {
      var ok = await SIM.confirmDialog("Hapus Massal", "Hapus " + selIds.length + " Master DUDI?", "Hapus", true);
      if (!ok) return;
      try { await SIM.apiCall("adminBulkMasterDudis", { bulkAction: "DELETE", ids: selIds }); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
  }

  load();
})();
