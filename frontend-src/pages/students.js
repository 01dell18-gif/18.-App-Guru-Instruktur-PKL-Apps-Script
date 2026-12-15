/* Halaman Murid & Penempatan — students.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "students", title: "Murid & Penempatan" });
  if (!shell) return;

  var state = {
    view: "table",
    q: "",
    className: "",
    concentration: "",
    teacherId: "",
    selectedIds: {},
    data: null
  };

  async function load() {
    shell.contentEl.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Memuat daftar murid bimbingan...</div></div>';
    try {
      state.data = await SIM.apiCall("listStudents", { teacherId: state.teacherId });
      state.selectedIds = {};
      render();
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function getFiltered() {
    var d = state.data;
    if (!d) return [];
    var q = state.q.toLowerCase();
    return d.students.filter(function (s) {
      if (state.className && s.className !== state.className) return false;
      if (state.concentration && s.concentration !== state.concentration) return false;
      if (q) {
        var hay = [s.nis, s.name, s.className, s.concentration, s.teacherName, s.placements.map(function (p) { return p.dudiName; }).join(" ")].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function openStudentFormModal(student) {
    var isEdit = Boolean(student);
    var d = state.data;
    var concOpts = d.concentrations.map(function (c) {
      return '<option value="' + SIM.escapeHtml(c.concentration) + '" ' + (student && student.concentration === c.concentration ? "selected" : "") + '>' + SIM.escapeHtml(c.concentration) + '</option>';
    }).join("");
    var dudiOpts = '<option value="">-- Belum ditempatkan --</option>' + d.dudis.map(function (du) {
      return '<option value="' + SIM.escapeHtml(du.id) + '">' + SIM.escapeHtml(du.name) + ' (' + SIM.escapeHtml(du.instructorName) + ')</option>';
    }).join("");
    var teacherPick = (!isEdit && shell.user.role === "ADMIN")
      ? '<div class="field-group"><label class="field-label">Guru Pembimbing Pemilik Data *</label><select id="f-teacher" required>' +
          '<option value="">-- Pilih Guru Pembimbing --</option>' +
          d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + ' (' + SIM.escapeHtml(t.email) + ')</option>'; }).join("") +
        '</select></div>'
      : '';

    SIM.openModal({
      title: isEdit ? ("Edit Murid: " + student.name) : "Tambah Murid Bimbingan PKL",
      size: "lg",
      bodyHtml:
        '<form id="student-form">' +
          teacherPick +
          '<div class="grid grid-2">' +
            '<div class="field-group"><label class="field-label">NIS *</label><input type="text" id="f-nis" required value="' + SIM.escapeHtml(student ? student.nis : "") + '"></div>' +
            '<div class="field-group"><label class="field-label">Kelas *</label><input type="text" id="f-class" required placeholder="XII DKV 1" value="' + SIM.escapeHtml(student ? student.className : "") + '"></div>' +
          '</div>' +
          '<div class="field-group"><label class="field-label">Nama Lengkap Murid *</label><input type="text" id="f-name" required value="' + SIM.escapeHtml(student ? student.name : "") + '"></div>' +
          '<div class="grid grid-2">' +
            '<div class="field-group"><label class="field-label">Konsentrasi Keahlian *</label><select id="f-conc" required><option value="">-- Pilih Konsentrasi --</option>' + concOpts + '</select></div>' +
            '<div class="field-group"><label class="field-label">Program Keahlian (Opsional)</label><input type="text" id="f-prog" placeholder="Otomatis dari konsentrasi" value="' + SIM.escapeHtml(student ? student.programKeahlian : "") + '"></div>' +
          '</div>' +
          '<div class="grid grid-2">' +
            '<div class="field-group"><label class="field-label">No. HP / WhatsApp</label><input type="tel" id="f-phone" value="' + SIM.escapeHtml(student ? student.phone : "") + '"></div>' +
            '<div class="field-group"><label class="field-label">Email Murid</label><input type="email" id="f-email" value="' + SIM.escapeHtml(student ? student.email : "") + '"></div>' +
          '</div>' +
          (!isEdit
            ? '<div style="padding:12px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;margin-top:8px">' +
                '<div class="font-bold text-sm mb-2" style="color:#075985">Penempatan DUDI Awal (Opsional — Rotasi 1)</div>' +
                '<div class="grid grid-2">' +
                  '<div class="field-group mb-2"><label class="field-label">Mitra DUDI</label><select id="f-dudi">' + dudiOpts + '</select></div>' +
                  '<div class="field-group mb-2"><label class="field-label">Posisi / Job Title</label><input type="text" id="f-job" placeholder="Asisten Desainer / Mekanik Junior"></div>' +
                '</div>' +
                '<div class="grid grid-2">' +
                  '<div class="field-group mb-0"><label class="field-label">Tanggal Mulai</label><input type="date" id="f-start" value="' + SIM.todayLocalIso() + '"></div>' +
                  '<div class="field-group mb-0"><label class="field-label">Tanggal Selesai</label><input type="date" id="f-end"></div>' +
                '</div>' +
              '</div>'
            : '') +
        '</form>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
        '<button type="button" class="btn btn-primary" id="btn-save-student">' + (isEdit ? "Simpan Perubahan" : "Tambahkan Murid") + '</button>',
      onMount: function (m) {
        m.querySelector("#btn-save-student").onclick = async function () {
          var btn = this;
          btn.disabled = true;
          try {
            var payload = {
              nis: m.querySelector("#f-nis").value.trim(),
              name: m.querySelector("#f-name").value.trim(),
              className: m.querySelector("#f-class").value.trim(),
              concentration: m.querySelector("#f-conc").value,
              programKeahlian: m.querySelector("#f-prog").value.trim(),
              phone: m.querySelector("#f-phone").value.trim(),
              email: m.querySelector("#f-email").value.trim()
            };
            if (isEdit) {
              payload.studentId = student.id;
              await SIM.apiCall("updateStudent", payload);
              SIM.toast("Biodata murid berhasil diperbarui.", "success");
            } else {
              if (shell.user.role === "ADMIN") payload.teacherId = m.querySelector("#f-teacher").value;
              payload.dudiId = m.querySelector("#f-dudi").value;
              payload.jobTitle = m.querySelector("#f-job").value.trim();
              payload.startDate = m.querySelector("#f-start").value;
              payload.endDate = m.querySelector("#f-end").value;
              await SIM.apiCall("createStudent", payload);
              SIM.toast("Murid baru berhasil ditambahkan.", "success");
            }
            m.remove();
            load();
          } catch (e) {
            SIM.toast(e.message, "error");
          } finally {
            btn.disabled = false;
          }
        };
      }
    });
  }

  async function openMasterPickerModal() {
    var m = SIM.openModal({
      title: "Ambil Murid dari Master Database Sekolah",
      size: "lg",
      bodyHtml: '<div class="loading-box"><div class="spinner"></div><div>Memuat Master Data Murid...</div></div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Tutup</button>' +
        '<button type="button" class="btn btn-primary" id="btn-claim-selected" disabled>Tambahkan ke Bimbingan Saya</button>'
    });
    try {
      var res = await SIM.apiCall("masterListForTeacher", { type: "STUDENT", teacherId: state.teacherId });
      var list = res.items || [];
      var body = m.querySelector(".modal-body");
      var btnClaim = m.querySelector("#btn-claim-selected");
      var teacherPick = shell.user.role === "ADMIN"
        ? '<div class="field-group"><label class="field-label">Assign ke Guru Pembimbing *</label><select id="claim-teacher">' +
            '<option value="">-- Pilih Guru --</option>' +
            state.data.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") +
          '</select></div>'
        : '';

      if (list.length === 0) {
        body.innerHTML = '<div class="alert alert-info">Belum ada data pada Master Database Murid. Administrator dapat mengisi Master Database terlebih dahulu.</div>';
        return;
      }

      body.innerHTML =
        teacherPick +
        '<input type="search" id="claim-q" placeholder="Cari NIS / nama / kelas..." class="mb-3">' +
        '<div class="table-wrap" style="max-height:360px;overflow:auto"><table class="data-table"><thead><tr><th style="width:34px"></th><th>NIS</th><th>Nama &amp; Kelas</th><th>Konsentrasi</th><th>Status</th></tr></thead><tbody id="claim-tbody"></tbody></table></div>';

      var picked = {};
      function drawRows(qStr) {
        var ql = (qStr || "").toLowerCase();
        var tbody = body.querySelector("#claim-tbody");
        tbody.innerHTML = list.filter(function (it) {
          if (!ql) return true;
          return [it.nis, it.name, it.className, it.concentration].join(" ").toLowerCase().indexOf(ql) >= 0;
        }).map(function (it) {
          var disabled = it.alreadyClaimed ? "disabled" : "";
          var checked = picked[it.id] ? "checked" : "";
          return '<tr>' +
            '<td><input type="checkbox" class="claim-cb" data-id="' + SIM.escapeHtml(it.id) + '" ' + checked + ' ' + disabled + '></td>' +
            '<td class="font-mono text-xs">' + SIM.escapeHtml(it.nis) + '</td>' +
            '<td><strong>' + SIM.escapeHtml(it.name) + '</strong><div class="text-xs text-muted">' + SIM.escapeHtml(it.className) + '</div></td>' +
            '<td class="text-xs">' + SIM.escapeHtml(it.concentration) + '</td>' +
            '<td>' + (it.alreadyClaimed ? '<span class="badge badge-emerald">Sudah Aktif</span>' : (it.isAssignedToMe ? '<span class="badge badge-blue">Diplot untuk Anda</span>' : '<span class="badge badge-slate">Tersedia</span>')) + '</td>' +
          '</tr>';
        }).join("");
        tbody.querySelectorAll(".claim-cb").forEach(function (cb) {
          cb.onchange = function () {
            if (this.checked) picked[this.getAttribute("data-id")] = true;
            else delete picked[this.getAttribute("data-id")];
            var cnt = Object.keys(picked).length;
            btnClaim.disabled = cnt === 0;
            btnClaim.textContent = cnt > 0 ? ("Tambahkan (" + cnt + " Murid)") : "Tambahkan ke Bimbingan Saya";
          };
        });
      }
      drawRows("");
      body.querySelector("#claim-q").oninput = function () { drawRows(this.value); };
      btnClaim.onclick = async function () {
        btnClaim.disabled = true;
        try {
          var tid = shell.user.role === "ADMIN" ? body.querySelector("#claim-teacher").value : "";
          var r = await SIM.apiCall("masterClaim", { type: "STUDENT", ids: Object.keys(picked), teacherId: tid });
          SIM.toast("Berhasil mengambil " + r.created + " murid baru dari Master Database.", "success");
          m.remove();
          load();
        } catch (e) {
          SIM.toast(e.message, "error");
          btnClaim.disabled = false;
        }
      };
    } catch (e) {
      m.querySelector(".modal-body").innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function openImportExcelModal() {
    var d = state.data;
    var teacherPick = shell.user.role === "ADMIN"
      ? '<div class="field-group"><label class="field-label">Guru Pembimbing Pemilik *</label><select id="imp-teacher">' +
          '<option value="">-- Pilih Guru --</option>' +
          d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '">' + SIM.escapeHtml(t.name) + '</option>'; }).join("") +
        '</select></div>'
      : '';

    SIM.openModal({
      title: "Impor Data Murid dari Excel (.xlsx / .csv)",
      size: "lg",
      bodyHtml:
        '<div class="alert alert-info mb-3"><div>Kolom Excel yang didukung: <code>NIS</code>, <code>Nama</code>, <code>Kelas</code>, <code>Konsentrasi</code>, <code>Program Keahlian</code>, <code>HP</code>, <code>Email</code>, <code>Nama DUDI</code> (opsional), <code>Posisi</code>.</div></div>' +
        teacherPick +
        '<div class="flex flex-wrap gap-2 mb-3">' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-dl-stu-tpl">⬇ Unduh Template Excel</button>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Pilih File Excel (.xlsx / .xls / .csv)</label><input type="file" id="imp-file" accept=".xlsx,.xls,.csv"></div>' +
        '<div id="imp-preview" class="text-xs text-muted"></div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
        '<button type="button" class="btn btn-primary" id="btn-run-imp" disabled>Impor Sekarang</button>',
      onMount: function (m) {
        var parsedRows = [];
        m.querySelector("#btn-dl-stu-tpl").onclick = function () {
          SIM.Excel.exportSheet("Template_Impor_Murid_PKL", "Murid",
            ["NIS", "Nama", "Kelas", "Konsentrasi", "Program Keahlian", "HP", "Email", "Nama DUDI", "Posisi"],
            [["20260001", "Contoh Murid PKL", "XII DKV 1", "Desain Komunikasi Visual", "Desain Komunikasi Visual", "08123456789", "murid@sekolah.sch.id", "", "Asisten Desainer"]]
          );
        };
        m.querySelector("#imp-file").onchange = async function (ev) {
          var f = ev.target.files && ev.target.files[0];
          if (!f) return;
          try {
            var raw = await SIM.Excel.parseFile(f);
            parsedRows = raw.map(function (r) {
              function pick(keys) {
                for (var i = 0; i < keys.length; i++) {
                  for (var k in r) {
                    if (k.trim().toLowerCase() === keys[i]) return String(r[k] || "").trim();
                  }
                }
                return "";
              }
              return {
                nis: pick(["nis", "nisn", "no induk"]),
                name: pick(["nama", "nama murid", "nama lengkap", "name"]),
                className: pick(["kelas", "class", "classname"]),
                concentration: pick(["konsentrasi", "konsentrasi keahlian", "jurusan", "concentration"]),
                programKeahlian: pick(["program keahlian", "program", "programkeahlian"]),
                phone: pick(["hp", "no hp", "telepon", "whatsapp", "phone"]),
                email: pick(["email"]),
                dudiName: pick(["nama dudi", "dudi", "tempat pkl"]),
                jobTitle: pick(["posisi", "job title", "jobtitle"])
              };
            }).filter(function (x) { return x.nis && x.name; });
            m.querySelector("#imp-preview").innerHTML = 'Siap mengimpor <strong>' + parsedRows.length + '</strong> baris murid valid.';
            m.querySelector("#btn-run-imp").disabled = parsedRows.length === 0;
          } catch (e) {
            SIM.toast(e.message, "error");
          }
        };
        m.querySelector("#btn-run-imp").onclick = async function () {
          var btn = this;
          btn.disabled = true;
          try {
            var tid = shell.user.role === "ADMIN" ? m.querySelector("#imp-teacher").value : "";
            var res = await SIM.apiCall("importStudents", { rows: parsedRows, teacherId: tid }, { timeoutMs: 60000 });
            SIM.toast("Impor selesai: " + res.created + " baru, " + res.updated + " diperbarui, " + res.skipped + " dilewati.", "success", 6000);
            m.remove();
            load();
          } catch (e) {
            SIM.toast(e.message, "error");
            btn.disabled = false;
          }
        };
      }
    });
  }

  function openBulkPinModal(targetIds) {
    SIM.openModal({
      title: "Atur PIN Portal Murid Massal",
      bodyHtml:
        '<p class="text-sm text-muted mb-3">' + (targetIds.length > 0 ? ("Target: <strong>" + targetIds.length + " murid terpilih</strong>.") : "Target: <strong>seluruh murid dalam lingkup Anda</strong>.") + '</p>' +
        '<div class="field-group"><label class="field-label">Mode PIN</label><select id="bp-mode"><option value="RANDOM">Acak 6-Digit Unik per Murid (Direkomendasikan)</option><option value="CUSTOM">PIN 6-Digit Sama (Seragam)</option></select></div>' +
        '<div class="field-group" id="bp-custom-wrap" style="display:none"><label class="field-label">PIN 6-Digit Kustom</label><input type="text" id="bp-custom" maxlength="6" placeholder="contoh: 202601"></div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
        '<button type="button" class="btn btn-primary" id="btn-run-bp">Terapkan PIN Massal</button>',
      onMount: function (m) {
        var modeEl = m.querySelector("#bp-mode");
        modeEl.onchange = function () { m.querySelector("#bp-custom-wrap").style.display = this.value === "CUSTOM" ? "block" : "none"; };
        m.querySelector("#btn-run-bp").onclick = async function () {
          var btn = this;
          btn.disabled = true;
          try {
            var r = await SIM.apiCall("bulkSetStudentPin", {
              mode: modeEl.value,
              customPin: m.querySelector("#bp-custom").value.trim(),
              studentIds: targetIds
            });
            SIM.toast("PIN Portal diperbarui untuk " + r.updatedCount + " murid.", "success");
            m.remove();
            load();
          } catch (e) {
            SIM.toast(e.message, "error");
            btn.disabled = false;
          }
        };
      }
    });
  }

  function render() {
    var d = state.data;
    var list = getFiltered();
    var classes = [];
    var concs = [];
    d.students.forEach(function (s) {
      if (s.className && classes.indexOf(s.className) < 0) classes.push(s.className);
      if (s.concentration && concs.indexOf(s.concentration) < 0) concs.push(s.concentration);
    });
    classes.sort(); concs.sort();

    var selectedList = Object.keys(state.selectedIds);

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Murid &amp; Penempatan PKL</h1><div class="text-sm text-muted">Kelola biodata murid, rotasi TRS multi-DUDI, PIN Portal Murid, dan cetak rapor.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-add-stu">+ Tambah Murid</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-pick-master">📚 Ambil dari Master DB</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-imp-stu">⬆ Impor Excel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-exp-stu">⬇ Ekspor Excel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-bulk-pin">🔑 PIN Massal</button>' +
        '</div>' +
      '</div>' +

      '<div class="card card-compact mb-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex flex-wrap items-center gap-2" style="flex:1">' +
            '<input type="search" id="stu-q" value="' + SIM.escapeHtml(state.q) + '" placeholder="Cari NIS, nama, DUDI..." style="max-width:240px">' +
            '<select id="stu-cls" style="max-width:170px"><option value="">Semua Kelas</option>' + classes.map(function (c) { return '<option value="' + SIM.escapeHtml(c) + '" ' + (state.className === c ? "selected" : "") + '>' + SIM.escapeHtml(c) + '</option>'; }).join("") + '</select>' +
            '<select id="stu-conc" style="max-width:220px"><option value="">Semua Konsentrasi</option>' + concs.map(function (c) { return '<option value="' + SIM.escapeHtml(c) + '" ' + (state.concentration === c ? "selected" : "") + '>' + SIM.escapeHtml(c) + '</option>'; }).join("") + '</select>' +
            (shell.user.role === "ADMIN" ? '<select id="stu-teacher" style="max-width:210px"><option value="">Semua Guru</option>' + d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (state.teacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select>' : '') +
          '</div>' +
          '<div class="flex items-center gap-2">' +
            (selectedList.length > 0 ? '<button type="button" class="btn btn-danger btn-sm" id="btn-bulk-del">🗑 Hapus (' + selectedList.length + ')</button>' : '') +
            '<div class="seg-switch">' +
              '<button type="button" class="' + (state.view === "table" ? "active" : "") + '" id="v-table">Tabel</button>' +
              '<button type="button" class="' + (state.view === "grid" ? "active" : "") + '" id="v-grid">Kartu</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      (list.length === 0
        ? '<div class="card"><div class="alert alert-info">Belum ada murid sesuai filter pencarian.</div></div>'
        : (state.view === "table" ? renderTable(list) : renderGrid(list)));

    document.getElementById("btn-add-stu").onclick = function () { openStudentFormModal(null); };
    document.getElementById("btn-pick-master").onclick = openMasterPickerModal;
    document.getElementById("btn-imp-stu").onclick = openImportExcelModal;
    document.getElementById("btn-bulk-pin").onclick = function () { openBulkPinModal(Object.keys(state.selectedIds)); };
    document.getElementById("btn-exp-stu").onclick = function () {
      var headers = ["NIS", "Nama Murid", "Kelas", "Konsentrasi", "Guru Pembimbing", "PIN Portal", "Penempatan DUDI", "Progres", "Nilai Akhir", "Predikat", "Status"];
      var rows = list.map(function (s) {
        return [s.nis, s.name, s.className, s.concentration, s.teacherName, s.portalPin, s.placements.map(function (p) { return "R" + p.rotationOrder + ": " + p.dudiName; }).join(" | "), s.progress.overallAssessed + "/" + s.progress.overallTotal, s.finalScoreDisplay, s.finalPredicate, s.isFinalized ? "FINAL" : "DRAF"];
      });
      SIM.Excel.exportSheet("Daftar_Murid_PKL_" + new Date().toISOString().slice(0, 10), "Murid PKL", headers, rows);
    };

    document.getElementById("stu-q").oninput = function () { state.q = this.value; render(); };
    document.getElementById("stu-cls").onchange = function () { state.className = this.value; render(); };
    document.getElementById("stu-conc").onchange = function () { state.concentration = this.value; render(); };
    var stf = document.getElementById("stu-teacher");
    if (stf) stf.onchange = function () { state.teacherId = this.value; load(); };
    document.getElementById("v-table").onclick = function () { state.view = "table"; render(); };
    document.getElementById("v-grid").onclick = function () { state.view = "grid"; render(); };

    var btnDel = document.getElementById("btn-bulk-del");
    if (btnDel) {
      btnDel.onclick = async function () {
        var ids = Object.keys(state.selectedIds);
        var ok = await SIM.confirmDialog("Hapus Massal Murid", "Hapus " + ids.length + " murid terpilih beserta seluruh penempatan, nilai, logbook, dan tugasnya?\nMurid yang sudah difinalisasi (423) tidak dapat dihapus.", "Hapus Permanen", true);
        if (!ok) return;
        try {
          var r = await SIM.apiCall("bulkDeleteStudents", { studentIds: ids });
          SIM.toast(r.deletedCount + " murid berhasil dihapus.", "success");
          load();
        } catch (e) { SIM.toast(e.message, "error"); }
      };
    }

    bindRowActions(list);
  }

  function renderTable(list) {
    var allChecked = list.length > 0 && list.every(function (s) { return state.selectedIds[s.id]; });
    return '<div class="table-wrap"><table class="data-table"><thead><tr>' +
      '<th style="width:32px"><input type="checkbox" id="cb-all" ' + (allChecked ? "checked" : "") + '></th>' +
      '<th>Murid</th><th>Penempatan (TRS)</th><th>Portal Murid</th><th>Nilai &amp; Progres</th><th>Aksi</th>' +
    '</tr></thead><tbody>' +
    list.map(function (s) {
      return '<tr>' +
        '<td><input type="checkbox" class="stu-cb" data-id="' + SIM.escapeHtml(s.id) + '" ' + (state.selectedIds[s.id] ? "checked" : "") + '></td>' +
        '<td>' +
          '<a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="font-bold">' + SIM.escapeHtml(s.name) + '</a>' +
          '<div class="text-xs text-muted">NIS ' + SIM.escapeHtml(s.nis) + ' · ' + SIM.escapeHtml(s.className) + '</div>' +
          '<div class="text-xs text-subtle">' + SIM.escapeHtml(s.concentration) + '</div>' +
        '</td>' +
        '<td>' +
          (s.placements.length === 0 ? '<span class="badge badge-slate">Belum ada DUDI</span>' : s.placements.map(function (p) {
            return '<div class="mb-1"><span class="badge badge-blue">R' + p.rotationOrder + ': ' + SIM.escapeHtml(p.dudiName) + '</span></div>';
          }).join("")) +
        '</td>' +
        '<td>' +
          '<div class="flex items-center gap-2">' +
            '<span class="badge badge-teal font-mono">PIN: ' + SIM.escapeHtml(s.portalPin || "—") + '</span>' +
            '<button type="button" class="btn btn-ghost btn-xs" data-pin-id="' + SIM.escapeHtml(s.id) + '" title="Reset/Atur PIN">↻</button>' +
          '</div>' +
          '<div class="text-xs text-subtle mt-1">Logbook: ' + s.logbookCount + ' · Tugas: ' + s.submissionCount + (s.pendingSubmissionCount > 0 ? ' (<strong style="color:#d97706">' + s.pendingSubmissionCount + ' baru</strong>)' : '') + '</div>' +
        '</td>' +
        '<td>' +
          '<div class="flex items-center gap-2"><strong>' + SIM.escapeHtml(s.finalScoreDisplay) + '</strong> ' + SIM.severityBadge(s.finalSeverity, s.finalPredicate) + '</div>' +
          '<div class="text-xs text-muted mt-1">Progres ' + s.progress.overallAssessed + '/' + s.progress.overallTotal + ' TP (' + s.progress.overallPercent + '%) ' + (s.isFinalized ? '· 🔒 Final' : '') + '</div>' +
        '</td>' +
        '<td style="white-space:nowrap">' +
          '<div class="flex flex-wrap gap-1">' +
            '<a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="btn btn-primary btn-xs">Detail &amp; Nilai</a>' +
            '<button type="button" class="btn btn-outline btn-xs" data-edit-id="' + SIM.escapeHtml(s.id) + '" ' + (s.isFinalized ? "disabled" : "") + '>Edit</button>' +
            '<button type="button" class="btn btn-danger-outline btn-xs" data-del-id="' + SIM.escapeHtml(s.id) + '" ' + (s.isFinalized ? "disabled" : "") + '>Hapus</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';
  }

  function renderGrid(list) {
    return '<div class="grid grid-3">' + list.map(function (s) {
      return '<div class="card card-compact">' +
        '<div class="flex items-center justify-between gap-2 mb-2">' +
          '<div><a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="font-bold text-base">' + SIM.escapeHtml(s.name) + '</a><div class="text-xs text-muted">NIS ' + SIM.escapeHtml(s.nis) + ' · ' + SIM.escapeHtml(s.className) + '</div></div>' +
          (s.isFinalized ? '<span class="badge badge-emerald">🔒 Final</span>' : SIM.severityBadge(s.finalSeverity, s.finalScoreDisplay)) +
        '</div>' +
        '<div class="text-xs text-subtle mb-2">' + SIM.escapeHtml(s.concentration) + '</div>' +
        '<div class="mb-2">' + (s.placements.length === 0 ? '<span class="badge badge-slate">Belum ditempatkan</span>' : s.placements.map(function (p) { return '<span class="badge badge-blue" style="margin:0 4px 4px 0">R' + p.rotationOrder + ': ' + SIM.escapeHtml(p.dudiName) + '</span>'; }).join("")) + '</div>' +
        '<div class="progress-track mb-2"><div class="progress-fill" style="width:' + s.progress.overallPercent + '%"></div></div>' +
        '<div class="flex items-center justify-between text-xs text-muted mb-3"><span>Progres ' + s.progress.overallAssessed + '/' + s.progress.overallTotal + ' TP</span><span class="font-mono">PIN: ' + SIM.escapeHtml(s.portalPin) + '</span></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="btn btn-primary btn-xs" style="flex:1">Detail &amp; Nilai</a>' +
          '<button type="button" class="btn btn-outline btn-xs" data-edit-id="' + SIM.escapeHtml(s.id) + '" ' + (s.isFinalized ? "disabled" : "") + '>Edit</button>' +
          '<button type="button" class="btn btn-danger-outline btn-xs" data-del-id="' + SIM.escapeHtml(s.id) + '" ' + (s.isFinalized ? "disabled" : "") + '>Hapus</button>' +
        '</div>' +
      '</div>';
    }).join("") + '</div>';
  }

  function bindRowActions(list) {
    var byId = {};
    list.forEach(function (s) { byId[s.id] = s; });

    var cbAll = document.getElementById("cb-all");
    if (cbAll) {
      cbAll.onchange = function () {
        if (this.checked) list.forEach(function (s) { state.selectedIds[s.id] = true; });
        else state.selectedIds = {};
        render();
      };
    }
    shell.contentEl.querySelectorAll(".stu-cb").forEach(function (cb) {
      cb.onchange = function () {
        var id = this.getAttribute("data-id");
        if (this.checked) state.selectedIds[id] = true;
        else delete state.selectedIds[id];
        render();
      };
    });
    shell.contentEl.querySelectorAll("[data-edit-id]").forEach(function (b) {
      b.onclick = function () { openStudentFormModal(byId[this.getAttribute("data-edit-id")]); };
    });
    shell.contentEl.querySelectorAll("[data-del-id]").forEach(function (b) {
      b.onclick = async function () {
        var s = byId[this.getAttribute("data-del-id")];
        var ok = await SIM.confirmDialog("Hapus Murid", "Hapus data murid " + s.name + " (" + s.nis + ") beserta seluruh penilaiannya?", "Hapus Permanen", true);
        if (!ok) return;
        try {
          await SIM.apiCall("deleteStudent", { studentId: s.id });
          SIM.toast("Murid dihapus.", "success");
          load();
        } catch (e) { SIM.toast(e.message, "error"); }
      };
    });
    shell.contentEl.querySelectorAll("[data-pin-id]").forEach(function (b) {
      b.onclick = async function () {
        var s = byId[this.getAttribute("data-pin-id")];
        var ok = await SIM.confirmDialog("Acak Ulang PIN Murid", "Buat PIN 6-digit acak baru untuk " + s.name + "? Sesi login murid lama akan otomatis dicabut.", "Buat PIN Baru");
        if (!ok) return;
        try {
          var r = await SIM.apiCall("setStudentPortalPin", { studentId: s.id, mode: "RANDOM" });
          SIM.toast("PIN baru untuk " + s.name + ": " + r.portalPin, "success", 6000);
          load();
        } catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  load();
})();
