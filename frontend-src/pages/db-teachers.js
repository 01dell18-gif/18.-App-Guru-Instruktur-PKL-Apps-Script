/* Halaman Master Database Guru & 1-Klik Buat Akun — db-teachers.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "db-teachers", title: "Master Data Guru", requireAdmin: true, skeleton: "table" });
  if (!shell) return;

  var state = { q: "", data: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("table");
    try {
      await SIM.apiQuery("adminListMasterTeachers", { q: state.q }, function (d) {
        state.data = d;
        render();
      });
    } catch (e) { shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>'; }
  }

  function openForm(item) {
    SIM.openModal({
      title: item ? ("Edit Master Guru: " + item.name) : "Tambah Master Guru",
      bodyHtml:
        '<div class="field-group"><label class="field-label">Nama Lengkap &amp; Gelar *</label><input type="text" id="mt-name" value="' + SIM.escapeHtml(item ? item.name : "") + '"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">NIP / NUPTK</label><input type="text" id="mt-nip" value="' + SIM.escapeHtml(item ? item.nip : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Email</label><input type="email" id="mt-em" value="' + SIM.escapeHtml(item ? item.email : "") + '"></div>' +
        '</div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">No. HP / WA</label><input type="tel" id="mt-ph" value="' + SIM.escapeHtml(item ? item.phone : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Jurusan / Bidang Keahlian</label><input type="text" id="mt-dept" value="' + SIM.escapeHtml(item ? item.department : "") + '"></div>' +
        '</div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-save-mt">Simpan</button>',
      onMount: function (m) {
        m.querySelector("#btn-save-mt").onclick = async function () {
          var b = this; b.disabled = true;
          try {
            await SIM.apiCall("adminSaveMasterTeacher", {
              id: item ? item.id : "",
              name: m.querySelector("#mt-name").value.trim(),
              nip: m.querySelector("#mt-nip").value.trim(),
              email: m.querySelector("#mt-em").value.trim(),
              phone: m.querySelector("#mt-ph").value.trim(),
              department: m.querySelector("#mt-dept").value.trim()
            });
            SIM.toast("Master Guru disimpan.", "success");
            m.remove(); load();
          } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
        };
      }
    });
  }

  function openImport() {
    SIM.openModal({
      title: "Impor Master Data Guru (Excel)",
      bodyHtml:
        '<div class="alert alert-info mb-3">Kolom: <code>Nama</code>, <code>NIP</code>, <code>Email</code>, <code>HP</code>, <code>Jurusan</code>.</div>' +
        '<button type="button" class="btn btn-outline btn-sm mb-3" id="mt-tpl">⬇ Unduh Template Excel</button>' +
        '<input type="file" id="mt-file" accept=".xlsx,.xls,.csv"><div id="mt-prev" class="text-xs text-muted mt-2"></div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="mt-go" disabled>Impor</button>',
      onMount: function (m) {
        var rows = [];
        m.querySelector("#mt-tpl").onclick = function () { SIM.Excel.exportSheet("Template_Master_Guru", "MasterGuru", ["Nama", "NIP", "Email", "HP", "Jurusan"], [["I Made Contoh, S.Pd.", "198501012010011001", "contoh@sekolah.sch.id", "0812345678", "DKV"]]); };
        m.querySelector("#mt-file").onchange = async function (ev) {
          var f = ev.target.files && ev.target.files[0]; if (!f) return;
          try {
            var raw = await SIM.Excel.parseFile(f);
            rows = raw.map(function (r) {
              function p(ks) { for (var i = 0; i < ks.length; i++) for (var k in r) if (k.trim().toLowerCase() === ks[i]) return String(r[k] || "").trim(); return ""; }
              return { name: p(["nama", "nama guru"]), nip: p(["nip", "nuptk"]), email: p(["email"]), phone: p(["hp", "telepon"]), department: p(["jurusan", "bidang", "department"]) };
            }).filter(function (x) { return x.name; });
            m.querySelector("#mt-prev").textContent = "Siap impor " + rows.length + " baris guru.";
            m.querySelector("#mt-go").disabled = rows.length === 0;
          } catch (e) { SIM.toast(e.message, "error"); }
        };
        m.querySelector("#mt-go").onclick = async function () {
          var b = this; b.disabled = true;
          try { var r = await SIM.apiCall("adminImportMasterTeachers", { rows: rows }); SIM.toast("Impor selesai: " + r.created + " baru, " + r.updated + " diperbarui.", "success"); m.remove(); load(); }
          catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
        };
      }
    });
  }

  function render() {
    var items = (state.data && state.data.items) || [];
    var byId = {}; items.forEach(function (x) { byId[x.id] = x; });

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Master Database Guru Pembimbing</h1><div class="text-sm text-muted">Khusus direktori Guru Pembimbing (akun Administrator tidak ditarik ke sini). Klik "Buat Akun Login" untuk provisi 1-klik.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-mt-add">+ Tambah Guru</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-mt-sync">⬇ Tarik dari Guru Live</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-mt-imp">⬆ Impor Excel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-mt-exp">⬇ Ekspor Excel</button>' +
        '</div>' +
      '</div>' +

      '<div class="card card-compact mb-4 flex gap-2"><input type="search" id="mt-q" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari nama, NIP, email..." style="max-width:280px"><button type="button" class="btn btn-outline btn-sm" id="mt-go-q">Cari</button></div>' +

      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Nama &amp; NIP</th><th>Kontak &amp; Bidang</th><th>Status Akun Login</th><th>Aksi</th></tr></thead><tbody>' +
      (items.length === 0 ? '<tr><td colspan="4" style="text-align:center;padding:24px" class="text-muted">Belum ada Master Data Guru.</td></tr>' : items.map(function (it) {
        return '<tr>' +
          '<td><strong>' + SIM.escapeHtml(it.name) + '</strong>' + (it.nip ? '<div class="text-xs text-muted">NIP. ' + SIM.escapeHtml(it.nip) + '</div>' : '') + '</td>' +
          '<td class="text-xs">' + SIM.escapeHtml(it.email || "-") + (it.phone ? ' · ' + SIM.escapeHtml(it.phone) : '') + (it.department ? '<div class="text-subtle">' + SIM.escapeHtml(it.department) + '</div>' : '') + '</td>' +
          '<td>' + (it.linkedTeacherId ? '<span class="badge badge-emerald">✔ Akun Aktif (' + SIM.escapeHtml(it.linkedTeacherEmail) + ')</span>' : '<span class="badge badge-amber">Belum Punya Akun</span>') + '</td>' +
          '<td style="white-space:nowrap">' +
            (!it.linkedTeacherId ? '<button type="button" class="btn btn-emerald btn-xs" data-mt-prov="' + SIM.escapeHtml(it.id) + '">🔑 Buat Akun Login</button> ' : '') +
            '<button type="button" class="btn btn-outline btn-xs" data-mt-ed="' + SIM.escapeHtml(it.id) + '">Edit</button> ' +
            '<button type="button" class="btn btn-danger-outline btn-xs" data-mt-del="' + SIM.escapeHtml(it.id) + '">Hapus</button>' +
          '</td>' +
        '</tr>';
      }).join("")) +
      '</tbody></table></div>';

    document.getElementById("btn-mt-add").onclick = function () { openForm(null); };
    document.getElementById("btn-mt-imp").onclick = openImport;
    document.getElementById("btn-mt-exp").onclick = function () {
      SIM.Excel.exportSheet("Master_Guru", "MasterGuru", ["Nama", "NIP", "Email", "HP", "Bidang", "Status Akun"],
        items.map(function (it) { return [it.name, it.nip, it.email, it.phone, it.department, it.linkedTeacherId ? "AKTIF" : "BELUM"]; }));
    };
    document.getElementById("btn-mt-sync").onclick = async function () {
      try { var r = await SIM.apiCall("adminSyncLiveMasterTeachers", {}); SIM.toast("Tarik Guru Live: +" + r.added + " baru, " + r.linked + " tertaut.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    document.getElementById("mt-go-q").onclick = function () { state.q = document.getElementById("mt-q").value.trim(); load(); };
    shell.contentEl.querySelectorAll("[data-mt-ed]").forEach(function (b) { b.onclick = function () { openForm(byId[this.getAttribute("data-mt-ed")]); }; });
    shell.contentEl.querySelectorAll("[data-mt-del]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Master Guru", "Hapus entri ini dari Master Database?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("adminDeleteMasterTeacher", { id: this.getAttribute("data-mt-del") }); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
    shell.contentEl.querySelectorAll("[data-mt-prov]").forEach(function (b) {
      b.onclick = async function () {
        var mt = byId[this.getAttribute("data-mt-prov")];
        var ok = await SIM.confirmDialog("Buat Akun Login Guru", "Buat akun login aktif untuk " + mt.name + " (" + (mt.email || "email wajib diisi") + ")?", "Buat Akun");
        if (!ok) return;
        try {
          var r = await SIM.apiCall("adminProvisionMasterTeacher", { id: mt.id });
          await load();
          SIM.openModal({
            title: "Akun Guru Berhasil Dibuat",
            bodyHtml: '<div class="alert alert-success mb-3">Simpan kredensial ini untuk diserahkan kepada guru bersangkutan:</div><div class="font-mono p-3" style="background:#f8fbfe;border:1.5px solid #0369a1;border-radius:10px">Email: <strong>' + SIM.escapeHtml(r.account.email) + '</strong><br>Password: <strong style="color:#075985">' + SIM.escapeHtml(r.initialPassword) + '</strong></div>',
            footerHtml: '<button type="button" class="btn btn-primary" data-modal-close="1">Tutup</button>'
          });
        } catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  load();
})();
