/* Halaman Mitra DUDI & Portal Instruktur — dudi.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "dudi", title: "Mitra DUDI & Portal", skeleton: "table" });
  if (!shell) return;

  var state = { q: "", teacherId: "", selectedIds: {}, data: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("table");
    try {
      await SIM.apiQuery("listDudis", { teacherId: state.teacherId }, function (d) {
        state.data = d;
        state.selectedIds = {};
        render();
      });
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function openDudiModal(dudi) {
    var isEdit = Boolean(dudi);
    var d = state.data;
    var concOpts = '<option value="">-- Opsional / Deteksi otomatis --</option>' + d.concentrations.map(function (c) {
      return '<option value="' + SIM.escapeHtml(c.concentration) + '" ' + (dudi && dudi.concentration === c.concentration ? "selected" : "") + '>' + SIM.escapeHtml(c.concentration) + '</option>';
    }).join("");
    var teacherPick = (!isEdit && shell.user.role === "ADMIN")
      ? '<div class="field-group"><label class="field-label">Guru Pembimbing Pemilik *</label><select id="fd-teacher" required>' +
          '<option value="">-- Pilih Guru Pembimbing --</option>' +
          d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") +
        '</select></div>'
      : '';

    var sigPad = null;
    SIM.openModal({
      title: isEdit ? ("Edit Mitra DUDI: " + dudi.name) : "Tambah Mitra DUDI Baru",
      size: "lg",
      bodyHtml:
        teacherPick +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Nama Perusahaan / Instansi DUDI *</label><input type="text" id="fd-name" value="' + SIM.escapeHtml(dudi ? dudi.name : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Konsentrasi Keahlian / Bidang</label><select id="fd-conc">' + concOpts + '</select></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Alamat Lengkap DUDI</label><input type="text" id="fd-addr" value="' + SIM.escapeHtml(dudi ? dudi.address : "") + '"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Nama Instruktur DUDI *</label><input type="text" id="fd-inst" value="' + SIM.escapeHtml(dudi ? dudi.instructorName : "") + '"></div>' +
          '<div class="field-group"><label class="field-label">No. WhatsApp / Kontak Instruktur</label><input type="tel" id="fd-contact" placeholder="08..." value="' + SIM.escapeHtml(dudi ? dudi.instructorContact : "") + '"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">PIN Portal 6-Digit ' + (isEdit ? "(Kosongkan jika tidak diubah)" : "(Kosongkan untuk acak otomatis)") + '</label><input type="text" id="fd-pin" maxlength="6" placeholder="6 digit angka"></div>' +
        '<div class="field-group"><label class="field-label">Tanda Tangan Digital Instruktur (Disimpan ke Google Drive)</label><div id="fd-sig-box"></div></div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
        '<button type="button" class="btn btn-primary" id="btn-save-dudi">' + (isEdit ? "Simpan Perubahan" : "Tambahkan DUDI") + '</button>',
      onMount: function (m) {
        sigPad = SIM.createSignaturePad(m.querySelector("#fd-sig-box"), { initialUrl: dudi ? dudi.instructorSignatureUrl : "" });
        m.querySelector("#btn-save-dudi").onclick = async function () {
          var btn = this; btn.disabled = true;
          try {
            var payload = {
              name: m.querySelector("#fd-name").value.trim(),
              address: m.querySelector("#fd-addr").value.trim(),
              instructorName: m.querySelector("#fd-inst").value.trim(),
              instructorContact: m.querySelector("#fd-contact").value.trim(),
              concentration: m.querySelector("#fd-conc").value,
              pinCode: m.querySelector("#fd-pin").value.trim(),
              instructorSignatureUrl: sigPad.getValue()
            };
            if (isEdit) {
              payload.dudiId = dudi.id;
              await SIM.apiCall("updateDudi", payload);
              SIM.toast("Mitra DUDI berhasil diperbarui.", "success");
            } else {
              if (shell.user.role === "ADMIN") payload.teacherId = m.querySelector("#fd-teacher").value;
              await SIM.apiCall("createDudi", payload);
              SIM.toast("Mitra DUDI baru ditambahkan!", "success");
            }
            m.remove();
            load();
          } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
        };
      }
    });
  }

  async function openMasterDudiPicker() {
    var m = SIM.openModal({
      title: "Ambil Mitra DUDI dari Master Database Sekolah",
      size: "lg",
      bodyHtml: '<div class="loading-box"><div class="spinner"></div><div>Memuat Master Data DUDI...</div></div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Tutup</button><button type="button" class="btn btn-primary" id="btn-claim-d" disabled>Ambil Terpilih</button>'
    });
    try {
      var res = await SIM.apiCall("masterListForTeacher", { type: "DUDI", teacherId: state.teacherId });
      var list = res.items || [];
      var body = m.querySelector(".modal-body");
      var btn = m.querySelector("#btn-claim-d");
      if (list.length === 0) {
        body.innerHTML = '<div class="alert alert-info">Master Data DUDI masih kosong.</div>';
        return;
      }
      var teacherPick = shell.user.role === "ADMIN"
        ? '<div class="field-group"><label class="field-label">Assign ke Guru Pembimbing *</label><select id="cd-teacher"><option value="">-- Pilih Guru --</option>' + state.data.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select></div>'
        : '';
      var picked = {};
      body.innerHTML = teacherPick + '<div class="table-wrap" style="max-height:360px;overflow:auto"><table class="data-table"><thead><tr><th style="width:32px"></th><th>Nama DUDI</th><th>Instruktur</th><th>Status</th></tr></thead><tbody>' +
        list.map(function (it) {
          return '<tr><td><input type="checkbox" class="cd-cb" data-id="' + SIM.escapeHtml(it.id) + '" ' + (it.alreadyClaimed ? "disabled" : "") + '></td>' +
            '<td><strong>' + SIM.escapeHtml(it.name) + '</strong><div class="text-xs text-muted">' + SIM.escapeHtml(it.concentration || it.address) + '</div></td>' +
            '<td class="text-xs">' + SIM.escapeHtml(it.instructorName || "-") + '</td>' +
            '<td>' + (it.alreadyClaimed ? '<span class="badge badge-emerald">Sudah Aktif</span>' : (it.isAssignedToMe ? '<span class="badge badge-blue">Ditugaskan</span>' : '<span class="badge badge-slate">Tersedia</span>')) + '</td></tr>';
        }).join("") + '</tbody></table></div>';

      body.querySelectorAll(".cd-cb").forEach(function (cb) {
        cb.onchange = function () {
          if (this.checked) picked[this.getAttribute("data-id")] = true; else delete picked[this.getAttribute("data-id")];
          btn.disabled = Object.keys(picked).length === 0;
        };
      });
      btn.onclick = async function () {
        btn.disabled = true;
        try {
          var tid = shell.user.role === "ADMIN" ? body.querySelector("#cd-teacher").value : "";
          var r = await SIM.apiCall("masterClaim", { type: "DUDI", ids: Object.keys(picked), teacherId: tid });
          SIM.toast("Berhasil mengambil " + r.created + " Mitra DUDI.", "success");
          m.remove();
          load();
        } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
      };
    } catch (e) { m.querySelector(".modal-body").innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>'; }
  }

  function openImportDudiModal() {
    SIM.openModal({
      title: "Impor Mitra DUDI dari Excel",
      size: "lg",
      bodyHtml:
        '<div class="alert alert-info mb-3"><div>Kolom Excel: <code>Nama DUDI</code>, <code>Alamat</code>, <code>Nama Instruktur</code>, <code>Kontak</code>, <code>Konsentrasi</code>.</div></div>' +
        (shell.user.role === "ADMIN" ? '<div class="field-group"><label class="field-label">Guru Pembimbing Pemilik *</label><select id="impd-t"><option value="">-- Pilih Guru --</option>' + state.data.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select></div>' : '') +
        '<button type="button" class="btn btn-outline btn-sm mb-3" id="btn-tpl-dudi">⬇ Unduh Template Excel</button>' +
        '<div class="field-group"><input type="file" id="impd-file" accept=".xlsx,.xls,.csv"></div><div id="impd-prev" class="text-xs text-muted"></div>',
      footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-run-impd" disabled>Impor DUDI</button>',
      onMount: function (m) {
        var rows = [];
        m.querySelector("#btn-tpl-dudi").onclick = function () {
          SIM.Excel.exportSheet("Template_Impor_DUDI", "DUDI", ["Nama DUDI", "Alamat", "Nama Instruktur", "Kontak", "Konsentrasi"], [["Studio Kreatif Nusantara", "Jl. Merdeka No. 10", "I Made Karya", "081234567890", "Desain Komunikasi Visual"]]);
        };
        m.querySelector("#impd-file").onchange = async function (ev) {
          var f = ev.target.files && ev.target.files[0]; if (!f) return;
          try {
            var raw = await SIM.Excel.parseFile(f);
            rows = raw.map(function (r) {
              function p(ks) { for (var i = 0; i < ks.length; i++) for (var k in r) if (k.trim().toLowerCase() === ks[i]) return String(r[k] || "").trim(); return ""; }
              return { name: p(["nama dudi", "nama", "dudi", "perusahaan"]), address: p(["alamat", "address"]), instructorName: p(["nama instruktur", "instruktur", "pembimbing dudi"]), instructorContact: p(["kontak", "hp", "telepon", "wa"]), concentration: p(["konsentrasi", "jurusan", "bidang"]) };
            }).filter(function (x) { return x.name; });
            m.querySelector("#impd-prev").innerHTML = "Siap impor <strong>" + rows.length + "</strong> DUDI.";
            m.querySelector("#btn-run-impd").disabled = rows.length === 0;
          } catch (e) { SIM.toast(e.message, "error"); }
        };
        m.querySelector("#btn-run-impd").onclick = async function () {
          var b = this; b.disabled = true;
          try {
            var tid = shell.user.role === "ADMIN" ? m.querySelector("#impd-t").value : "";
            var r = await SIM.apiCall("importDudis", { rows: rows, teacherId: tid });
            SIM.toast("Impor DUDI selesai: " + r.created + " baru, " + r.updated + " diperbarui.", "success");
            m.remove(); load();
          } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
        };
      }
    });
  }

  function render() {
    var d = state.data;
    var q = state.q.toLowerCase();
    var list = d.dudis.filter(function (du) {
      if (!q) return true;
      return [du.name, du.instructorName, du.concentration, du.address, du.teacherName].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    var selCount = Object.keys(state.selectedIds).length;

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Mitra DUDI &amp; Portal Instruktur</h1><div class="text-sm text-muted">Kelola perusahaan mitra PKL, tanda tangan digital instruktur, Magic Link, dan PIN 6-digit.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-add-dudi">+ Tambah DUDI</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-pick-mdudi">🏭 Ambil dari Master DB</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-imp-dudi">⬆ Impor Excel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-exp-dudi">⬇ Ekspor Excel</button>' +
        '</div>' +
      '</div>' +

      '<div class="card card-compact mb-4 flex flex-wrap items-center justify-between gap-2">' +
        '<div class="flex flex-wrap gap-2" style="flex:1">' +
          '<input type="search" id="du-q" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari nama DUDI, instruktur, konsentrasi..." style="max-width:280px">' +
          (shell.user.role === "ADMIN" ? '<select id="du-t" style="max-width:230px"><option value="">Semua Guru</option>' + d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (state.teacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select>' : '') +
        '</div>' +
        (selCount > 0 ? '<button type="button" class="btn btn-danger btn-sm" id="btn-bdel-dudi">🗑 Hapus (' + selCount + ')</button>' : '') +
      '</div>' +

      (list.length === 0
        ? '<div class="card"><div class="alert alert-info">Belum ada Mitra DUDI. Tambahkan secara manual atau ambil dari Master Database.</div></div>'
        : '<div class="grid grid-2">' + list.map(function (du) {
            var fullUrl = SIM.buildPortalAbsoluteUrl(du.portalPath, d.school);
            var waMsg = "Yth. Bapak/Ibu " + du.instructorName + " (" + du.name + "),\nBerikut akses Portal Penilaian PKL " + d.school.schoolName + ":\nLink Portal: " + fullUrl + "\nPIN 6-Digit: " + du.pinCode + "\nTerima kasih atas bimbingannya.";
            return '<div class="card">' +
              '<div class="flex items-start justify-between gap-2 mb-2">' +
                '<label class="flex items-center gap-2" style="cursor:pointer">' +
                  '<input type="checkbox" class="du-cb" data-id="' + SIM.escapeHtml(du.id) + '" ' + (state.selectedIds[du.id] ? "checked" : "") + ' style="width:auto">' +
                  '<div><div class="font-bold text-base" style="color:#075985">' + SIM.escapeHtml(du.name) + '</div><div class="text-xs text-muted">' + SIM.escapeHtml(du.address || "Alamat belum diisi") + '</div></div>' +
                '</label>' +
                (du.isLocked ? '<span class="badge badge-red">🔒 Lockout</span>' : '<span class="badge badge-emerald">Aktif</span>') +
              '</div>' +
              '<div class="flex flex-wrap gap-2 mb-3">' +
                '<span class="badge badge-blue">👤 ' + SIM.escapeHtml(du.instructorName) + '</span>' +
                (du.concentration ? '<span class="badge badge-teal">' + SIM.escapeHtml(du.concentration) + '</span>' : '') +
                '<span class="badge badge-slate">' + du.studentCount + ' murid · ' + du.objectiveCount + ' TP · ' + du.assessmentCount + ' nilai</span>' +
                (du.instructorSignatureUrl ? '<span class="badge badge-emerald">✍️ TTD Tersimpan</span>' : '') +
              '</div>' +
              '<div style="padding:10px 12px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px" class="mb-3">' +
                '<div class="flex flex-wrap items-center justify-between gap-2">' +
                  '<div class="text-xs"><strong>PIN 6-Digit:</strong> <span class="font-mono font-bold text-sm" style="color:#075985">' + SIM.escapeHtml(du.pinCode) + '</span></div>' +
                  '<div class="flex flex-wrap gap-1">' +
                    '<button type="button" class="btn btn-outline btn-xs" data-copy="' + SIM.escapeHtml(fullUrl) + '">📋 Link</button>' +
                    '<button type="button" class="btn btn-outline btn-xs" data-copy-pin="' + SIM.escapeHtml(du.pinCode) + '">🔑 PIN</button>' +
                    '<a href="' + SIM.escapeHtml(SIM.buildWhatsAppUrl(du.instructorContact, waMsg)) + '" target="_blank" rel="noopener" class="btn btn-emerald btn-xs">💬 WA</a>' +
                    '<a href="' + SIM.escapeHtml(du.portalPath) + '" target="_blank" class="btn btn-primary btn-xs">Buka ↗</a>' +
                  '</div>' +
                '</div>' +
                '<div class="text-xs font-mono text-subtle truncate mt-1">' + SIM.escapeHtml(fullUrl) + '</div>' +
              '</div>' +
              '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<div class="flex flex-wrap gap-1">' +
                  '<button type="button" class="btn btn-outline btn-xs" data-edit="' + SIM.escapeHtml(du.id) + '">✏️ Edit &amp; TTD</button>' +
                  '<button type="button" class="btn btn-outline btn-xs" data-regen="' + SIM.escapeHtml(du.id) + '" data-mode="PIN">↻ Acak PIN</button>' +
                  '<button type="button" class="btn btn-outline btn-xs" data-regen="' + SIM.escapeHtml(du.id) + '" data-mode="TOKEN">🔗 Ganti Link</button>' +
                  (du.isLocked ? '<button type="button" class="btn btn-amber btn-xs" data-regen="' + SIM.escapeHtml(du.id) + '" data-mode="UNLOCK">🔓 Unlock</button>' : '') +
                '</div>' +
                '<div class="flex gap-1">' +
                  '<a href="report-dudi-rubric.html?dudiId=' + encodeURIComponent(du.id) + '" target="_blank" class="btn btn-outline btn-xs">🖨️ Rubrik</a>' +
                  '<button type="button" class="btn btn-danger-outline btn-xs" data-del="' + SIM.escapeHtml(du.id) + '" ' + (du.hasFinalizedStudent ? "disabled title='Memiliki murid terfinalisasi'" : "") + '>Hapus</button>' +
                '</div>' +
              '</div>' +
            '</div>';
          }).join("") + '</div>');

    var byId = {}; list.forEach(function (x) { byId[x.id] = x; });
    document.getElementById("btn-add-dudi").onclick = function () { openDudiModal(null); };
    document.getElementById("btn-pick-mdudi").onclick = openMasterDudiPicker;
    document.getElementById("btn-imp-dudi").onclick = openImportDudiModal;
    document.getElementById("btn-exp-dudi").onclick = function () {
      SIM.Excel.exportSheet("Daftar_Mitra_DUDI_" + new Date().toISOString().slice(0, 10), "Mitra DUDI",
        ["Nama DUDI", "Alamat", "Instruktur", "Kontak", "Konsentrasi", "Guru Pembimbing", "Link Portal", "PIN 6-Digit", "Jumlah Murid"],
        list.map(function (du) { return [du.name, du.address, du.instructorName, du.instructorContact, du.concentration, du.teacherName, SIM.buildPortalAbsoluteUrl(du.portalPath, d.school), du.pinCode, du.studentCount]; })
      );
    };
    document.getElementById("du-q").oninput = function () { state.q = this.value; render(); };
    var tf = document.getElementById("du-t");
    if (tf) tf.onchange = function () { state.teacherId = this.value; load(); };
    var bd = document.getElementById("btn-bdel-dudi");
    if (bd) bd.onclick = async function () {
      var ids = Object.keys(state.selectedIds);
      var ok = await SIM.confirmDialog("Hapus Massal DUDI", "Hapus " + ids.length + " Mitra DUDI beserta penempatan & rubrik khususnya?", "Hapus", true);
      if (!ok) return;
      try { await SIM.apiCall("bulkDeleteDudis", { dudiIds: ids }); SIM.toast("DUDI terpilih dihapus.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };

    shell.contentEl.querySelectorAll(".du-cb").forEach(function (cb) {
      cb.onchange = function () { if (this.checked) state.selectedIds[this.getAttribute("data-id")] = true; else delete state.selectedIds[this.getAttribute("data-id")]; render(); };
    });
    shell.contentEl.querySelectorAll("[data-copy]").forEach(function (b) { b.onclick = function () { SIM.copyToClipboard(this.getAttribute("data-copy"), "Magic Link DUDI"); }; });
    shell.contentEl.querySelectorAll("[data-copy-pin]").forEach(function (b) { b.onclick = function () { SIM.copyToClipboard(this.getAttribute("data-copy-pin"), "PIN 6-Digit DUDI"); }; });
    shell.contentEl.querySelectorAll("[data-edit]").forEach(function (b) { b.onclick = function () { openDudiModal(byId[this.getAttribute("data-edit")]); }; });
    shell.contentEl.querySelectorAll("[data-regen]").forEach(function (b) {
      b.onclick = async function () {
        var mode = this.getAttribute("data-mode");
        var du = byId[this.getAttribute("data-regen")];
        var ok = await SIM.confirmDialog("Konfirmasi Keamanan Portal", "Jalankan aksi " + mode + " untuk " + du.name + "? Sesi lama instruktur akan dicabut.", "Lanjutkan");
        if (!ok) return;
        try {
          var r = await SIM.apiCall("regenerateDudi", { dudiId: du.id, mode: mode });
          SIM.toast("Berhasil! PIN aktif: " + r.pinCode, "success", 5000);
          load();
        } catch (e) { SIM.toast(e.message, "error"); }
      };
    });
    shell.contentEl.querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = async function () {
        var du = byId[this.getAttribute("data-del")];
        var ok = await SIM.confirmDialog("Hapus Mitra DUDI", "Hapus " + du.name + " beserta rubrik & penempatannya?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("deleteDudi", { dudiId: du.id }); SIM.toast("Mitra DUDI dihapus.", "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  load();
})();
