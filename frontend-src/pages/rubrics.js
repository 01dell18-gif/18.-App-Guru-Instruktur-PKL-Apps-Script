/* Halaman Rubrik Tujuan Pembelajaran & 28 Preset Resmi — rubrics.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "rubrics", title: "Rubrik TP & 28 Preset", skeleton: "table" });
  if (!shell) return;

  var state = { teacherId: "", data: null, presetsCache: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("table");
    try {
      await SIM.apiQuery("listRubrics", { teacherId: state.teacherId }, function (d) {
        state.data = d;
        render();
      });
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  async function openPresetModal(preselectedDudiId) {
    var d = state.data;
    var m = SIM.openModal({
      title: "Muat 28 Preset Rubrik Resmi SMK (8 Konsentrasi Keahlian)",
      size: "xl",
      bodyHtml: '<div class="loading-box"><div class="spinner"></div><div>Memuat katalog 28 preset...</div></div>'
    });
    try {
      if (!state.presetsCache) state.presetsCache = await SIM.apiQuery("getPresets", {}, null, { revalidate: false });
      var presets = state.presetsCache.presets || [];
      var targetDudi = d.dudis.find(function (x) { return x.id === preselectedDudiId; }) || d.dudis[0] || null;
      var autoConc = targetDudi ? (targetDudi.resolvedConcentration || targetDudi.concentration || "") : "";

      var body = m.querySelector(".modal-body");
      var concs = [];
      presets.forEach(function (p) { if (concs.indexOf(p.concentration) < 0) concs.push(p.concentration); });

      body.innerHTML =
        '<div class="grid grid-2 mb-3">' +
          '<div class="field-group mb-0"><label class="field-label">Mitra DUDI Tujuan (untuk TP Instruktur)</label>' +
            '<select id="pr-dudi"><option value="">-- Hanya Muat TP Guru Pembimbing --</option>' +
              d.dudis.map(function (du) { return '<option value="' + SIM.escapeHtml(du.id) + '" ' + (targetDudi && targetDudi.id === du.id ? "selected" : "") + '>' + SIM.escapeHtml(du.name) + ' (' + SIM.escapeHtml(du.resolvedConcentration || du.concentration || "Umum") + ')</option>'; }).join("") +
            '</select></div>' +
          '<div class="field-group mb-0"><label class="field-label">Filter Konsentrasi Keahlian (8 Jurusan)</label>' +
            '<select id="pr-conc"><option value="">Semua 8 Konsentrasi (28 Preset)</option>' +
              concs.map(function (c) { return '<option value="' + SIM.escapeHtml(c) + '" ' + (autoConc === c ? "selected" : "") + '>' + SIM.escapeHtml(c) + '</option>'; }).join("") +
            '</select></div>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-4 mb-3 p-3" style="background:#f0f9ff;border-radius:10px;border:1px solid #bae6fd">' +
          '<label class="flex items-center gap-2 text-xs font-bold"><input type="checkbox" id="pr-inc-inst" checked style="width:auto"> Muat TP Instruktur DUDI</label>' +
          '<label class="flex items-center gap-2 text-xs font-bold"><input type="checkbox" id="pr-inc-teach" checked style="width:auto"> Muat TP Guru Pembimbing</label>' +
          '<label class="flex items-center gap-2 text-xs font-bold" style="color:#be123c"><input type="checkbox" id="pr-replace" style="width:auto"> Timpa TP Instruktur lama pada DUDI ini</label>' +
        '</div>' +
        '<div id="pr-grid" class="grid grid-2" style="max-height:420px;overflow:auto;padding-right:4px"></div>';

      function drawPresets() {
        var fc = body.querySelector("#pr-conc").value;
        var filtered = presets.filter(function (p) { return !fc || p.concentration === fc; });
        var g = body.querySelector("#pr-grid");
        g.innerHTML = filtered.map(function (p) {
          return '<div class="card card-compact" style="border:1.5px solid #cbd5e1">' +
            '<div class="flex items-start justify-between gap-2 mb-1">' +
              '<strong class="text-sm" style="color:#075985">' + SIM.escapeHtml(p.name) + '</strong>' +
              '<span class="badge badge-teal">' + p.totalIndicators + ' ind.</span>' +
            '</div>' +
            '<div class="text-xs text-muted mb-2">' + SIM.escapeHtml(p.concentration) + ' · ' + SIM.escapeHtml(p.dudiCategory) + '</div>' +
            '<div class="text-xs text-subtle mb-2">' + SIM.escapeHtml(p.summary) + '</div>' +
            '<div class="flex flex-wrap gap-1 mb-3">' +
              '<span class="badge badge-blue">' + p.instructorTpCount + ' TP DUDI</span>' +
              '<span class="badge badge-emerald">' + p.teacherTpCount + ' TP Guru</span>' +
            '</div>' +
            '<div class="flex gap-2">' +
              '<button type="button" class="btn btn-primary btn-xs" style="flex:1" data-load-preset="' + SIM.escapeHtml(p.id) + '">⬇ Muat Preset Ini</button>' +
              '<button type="button" class="btn btn-outline btn-xs" data-sync-preset="' + SIM.escapeHtml(p.id) + '" title="Tambahkan indikator baru tanpa menghapus nilai lama">↻ Upgrade Indikator</button>' +
            '</div>' +
          '</div>';
        }).join("");

        g.querySelectorAll("[data-load-preset]").forEach(function (b) {
          b.onclick = async function () {
            var pid = this.getAttribute("data-load-preset");
            var did = body.querySelector("#pr-dudi").value;
            b.disabled = true; b.textContent = "Memuat...";
            try {
              var r = await SIM.apiCall("loadPreset", {
                presetId: pid,
                dudiId: did,
                includeInstructor: body.querySelector("#pr-inc-inst").checked && Boolean(did),
                includeTeacher: body.querySelector("#pr-inc-teach").checked,
                replaceExisting: body.querySelector("#pr-replace").checked
              }, { timeoutMs: 50000 });
              SIM.toast("Preset '" + r.presetName + "' dimuat: +" + r.createdObjectives + " TP, +" + r.createdIndicators + " indikator.", "success", 5500);
              m.remove();
              load();
            } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; b.textContent = "⬇ Muat Preset Ini"; }
          };
        });
        g.querySelectorAll("[data-sync-preset]").forEach(function (b) {
          b.onclick = async function () {
            var pid = this.getAttribute("data-sync-preset");
            var did = body.querySelector("#pr-dudi").value;
            b.disabled = true;
            try {
              var r = await SIM.apiCall("syncPreset", { presetId: pid, dudiId: did });
              SIM.toast("Upgrade selesai: " + r.updatedObjectives + " TP diperbarui, +" + r.addedIndicators + " indikator baru.", "success");
              m.remove();
              load();
            } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
          };
        });
      }

      body.querySelector("#pr-conc").onchange = drawPresets;
      drawPresets();
    } catch (e) {
      m.querySelector(".modal-body").innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function openRubricFormModal(obj, defaultRole, defaultDudiId) {
    var isEdit = Boolean(obj);
    var d = state.data;
    var role = isEdit ? obj.assessorRole : (defaultRole || "INSTRUCTOR");
    var inds = isEdit ? obj.indicators.map(function (x) { return { id: x.id, category: x.category, description: x.description }; }) : [{ id: "", category: "Persiapan", description: "" }, { id: "", category: "Pelaksanaan", description: "" }];

    var m = SIM.openModal({
      title: isEdit ? "Edit Tujuan Pembelajaran" : ("Tambah TP " + (role === "INSTRUCTOR" ? "Instruktur DUDI" : "Guru Pembimbing")),
      size: "lg",
      bodyHtml:
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Peran Penilai</label><select id="rf-role" ' + (isEdit ? "disabled" : "") + '><option value="INSTRUCTOR" ' + (role === "INSTRUCTOR" ? "selected" : "") + '>Instruktur DUDI</option><option value="TEACHER" ' + (role === "TEACHER" ? "selected" : "") + '>Guru Pembimbing</option></select></div>' +
          '<div class="field-group"><label class="field-label">Mitra DUDI</label><select id="rf-dudi" ' + (isEdit ? "disabled" : "") + '><option value="">-- Umum (berlaku sesuai konsentrasi) --</option>' +
            d.dudis.map(function (du) { return '<option value="' + SIM.escapeHtml(du.id) + '" ' + ((isEdit ? obj.dudiId : defaultDudiId) === du.id ? "selected" : "") + '>' + SIM.escapeHtml(du.name) + '</option>'; }).join("") +
          '</select></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Judul Tujuan Pembelajaran *</label><input type="text" id="rf-title" value="' + SIM.escapeHtml(isEdit ? obj.title : "") + '"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Konsentrasi Keahlian</label><select id="rf-conc"><option value="">Semua Konsentrasi</option>' +
            d.concentrations.map(function (c) { return '<option value="' + SIM.escapeHtml(c.concentration) + '" ' + (isEdit && obj.concentration === c.concentration ? "selected" : "") + '>' + SIM.escapeHtml(c.concentration) + '</option>'; }).join("") +
          '</select></div>' +
          '<div class="field-group"><label class="field-label">Bobot Penilaian</label><input type="number" id="rf-weight" step="0.5" min="0.5" max="10" value="' + (isEdit ? obj.weight : 1) + '"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Saran Tindak Lanjut Bawaan (Bila &lt; KKM)</label><textarea id="rf-fu" rows="2">' + SIM.escapeHtml(isEdit ? obj.defaultFollowUp : "") + '</textarea></div>' +
        '<div class="flex items-center justify-between mb-2"><label class="field-label mb-0">Daftar Indikator Observasi (Skor Biner 0/1) *</label><button type="button" class="btn btn-outline btn-xs" id="btn-add-ind">+ Tambah Indikator</button></div>' +
        '<div id="rf-inds" class="flex" style="flex-direction:column;gap:8px"></div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button>' +
        '<button type="button" class="btn btn-primary" id="btn-save-rf">' + (isEdit ? "Simpan Perubahan" : "Simpan TP Baru") + '</button>'
    });

    function drawInds() {
      var box = m.querySelector("#rf-inds");
      box.innerHTML = inds.map(function (ind, idx) {
        return '<div class="flex gap-2 items-center">' +
          '<span class="text-xs font-bold" style="width:22px">' + (idx + 1) + '.</span>' +
          '<input type="text" class="ind-cat" data-idx="' + idx + '" value="' + SIM.escapeHtml(ind.category) + '" placeholder="Aspek/Kategori" style="max-width:150px">' +
          '<input type="text" class="ind-desc" data-idx="' + idx + '" value="' + SIM.escapeHtml(ind.description) + '" placeholder="Deskripsi kriteria ketercapaian unjuk kerja..." style="flex:1">' +
          '<button type="button" class="btn btn-outline btn-xs" data-mv-up="' + idx + '" ' + (idx === 0 ? "disabled" : "") + ' title="Naik">▲</button>' +
          '<button type="button" class="btn btn-outline btn-xs" data-mv-dn="' + idx + '" ' + (idx === inds.length - 1 ? "disabled" : "") + ' title="Turun">▼</button>' +
          '<button type="button" class="btn btn-danger-outline btn-xs" data-rm-ind="' + idx + '">✕</button>' +
        '</div>';
      }).join("");
      box.querySelectorAll(".ind-cat").forEach(function (el) { el.oninput = function () { inds[Number(this.getAttribute("data-idx"))].category = this.value; }; });
      box.querySelectorAll(".ind-desc").forEach(function (el) { el.oninput = function () { inds[Number(this.getAttribute("data-idx"))].description = this.value; }; });
      box.querySelectorAll("[data-mv-up]").forEach(function (b) {
        b.onclick = function () { var i = Number(this.getAttribute("data-mv-up")); if (i <= 0) return; var tmp = inds[i - 1]; inds[i - 1] = inds[i]; inds[i] = tmp; drawInds(); };
      });
      box.querySelectorAll("[data-mv-dn]").forEach(function (b) {
        b.onclick = function () { var i = Number(this.getAttribute("data-mv-dn")); if (i >= inds.length - 1) return; var tmp = inds[i + 1]; inds[i + 1] = inds[i]; inds[i] = tmp; drawInds(); };
      });
      box.querySelectorAll("[data-rm-ind]").forEach(function (b) {
        b.onclick = function () { if (inds.length <= 1) return; inds.splice(Number(this.getAttribute("data-rm-ind")), 1); drawInds(); };
      });
    }
    drawInds();
    m.querySelector("#btn-add-ind").onclick = function () { inds.push({ id: "", category: "", description: "" }); drawInds(); };
    m.querySelector("#btn-save-rf").onclick = async function () {
      var btn = this; btn.disabled = true;
      try {
        var payload = {
          assessorRole: m.querySelector("#rf-role").value,
          dudiId: m.querySelector("#rf-dudi").value,
          title: m.querySelector("#rf-title").value.trim(),
          concentration: m.querySelector("#rf-conc").value,
          weight: Number(m.querySelector("#rf-weight").value) || 1,
          defaultFollowUp: m.querySelector("#rf-fu").value.trim(),
          indicators: inds.filter(function (x) { return x.description.trim().length >= 2; })
        };
        if (isEdit) {
          payload.objectiveId = obj.id;
          await SIM.apiCall("updateRubric", payload);
          SIM.toast("Tujuan Pembelajaran diperbarui.", "success");
        } else {
          await SIM.apiCall("createRubric", payload);
          SIM.toast("Tujuan Pembelajaran baru ditambahkan.", "success");
        }
        m.remove(); load();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
    };
  }

  function render() {
    var d = state.data;
    var objById = {};
    d.objectives.forEach(function (o) { objById[o.id] = o; });

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Rubrik Tujuan Pembelajaran (TP) &amp; 28 Preset</h1><div class="text-sm text-muted">Atur instrumen observasi biner (0/1) untuk Instruktur DUDI dan Guru Pembimbing selaras Panduan PKL 2026.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-open-presets">✨ Muat dari 28 Preset Resmi</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-add-tp-inst">+ TP Instruktur</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-add-tp-teach">+ TP Guru</button>' +
        '</div>' +
      '</div>' +

      (shell.user.role === "ADMIN"
        ? '<div class="card card-compact mb-4"><select id="rub-t" style="max-width:280px"><option value="">Semua Guru Pembimbing</option>' + d.teachers.map(function (t) { return '<option value="' + SIM.escapeHtml(t.id) + '" ' + (state.teacherId === t.id ? "selected" : "") + '>' + SIM.escapeHtml(t.name) + '</option>'; }).join("") + '</select></div>'
        : '') +

      '<h2 class="text-lg mb-3">1. Rubrik per Mitra DUDI (TP Instruktur)</h2>' +
      (d.dudis.length === 0
        ? '<div class="card mb-6"><div class="alert alert-info">Belum ada Mitra DUDI. Tambahkan Mitra DUDI terlebih dahulu di menu <strong>Mitra DUDI</strong>.</div></div>'
        : '<div class="flex mb-6" style="flex-direction:column;gap:14px">' + d.dudis.map(function (du) {
            return '<div class="card">' +
              '<div class="flex flex-wrap items-center justify-between gap-2 mb-3">' +
                '<div>' +
                  '<div class="font-bold text-base" style="color:#075985">' + SIM.escapeHtml(du.name) + '</div>' +
                  '<div class="text-xs text-muted">Instruktur: ' + SIM.escapeHtml(du.instructorName) + ' · ' + SIM.escapeHtml(du.resolvedConcentration || du.concentration || "Konsentrasi belum disetel") + ' · ' + du.studentCount + ' murid</div>' +
                '</div>' +
                '<div class="flex flex-wrap gap-2">' +
                  '<button type="button" class="btn btn-emerald btn-xs" data-preset-dudi="' + SIM.escapeHtml(du.id) + '">✨ Muat Preset</button>' +
                  '<button type="button" class="btn btn-outline btn-xs" data-add-dudi-tp="' + SIM.escapeHtml(du.id) + '">+ TP Manual</button>' +
                  '<a href="report-dudi-rubric.html?dudiId=' + encodeURIComponent(du.id) + '" target="_blank" class="btn btn-outline btn-xs">🖨️ Cetak Rubrik</a>' +
                '</div>' +
              '</div>' +
              (du.instructorObjectives.length === 0
                ? '<div class="alert alert-warning">Belum ada TP Instruktur pada DUDI ini. Klik <strong>Muat Preset</strong> untuk mengisi otomatis dari 28 preset resmi.</div>'
                : '<div class="flex" style="flex-direction:column;gap:10px">' + du.instructorObjectives.map(function (lo, idx) {
                    return '<div style="padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe">' +
                      '<div class="flex flex-wrap items-start justify-between gap-2">' +
                        '<div><strong>' + (idx + 1) + '. ' + SIM.escapeHtml(lo.title) + '</strong>' +
                          '<div class="flex flex-wrap gap-2 mt-1"><span class="badge badge-teal">' + lo.indicators.length + ' indikator</span><span class="badge badge-slate">Bobot ' + lo.weight + '</span><span class="badge badge-blue">' + lo.assessmentCount + ' penilaian</span>' + (lo.hasFinalizedAssessment ? '<span class="badge badge-emerald">🔒 Terfinalisasi</span>' : '') + '</div>' +
                        '</div>' +
                        '<div class="flex gap-1">' +
                          (d.dudis.length > 1 ? '<button type="button" class="btn btn-outline btn-xs" data-dup-lo="' + SIM.escapeHtml(lo.id) + '" title="Salin TP ini ke Mitra DUDI lain">📋 Salin</button>' : '') +
                          '<button type="button" class="btn btn-outline btn-xs" data-edit-lo="' + SIM.escapeHtml(lo.id) + '">Edit</button>' +
                          '<button type="button" class="btn btn-danger-outline btn-xs" data-del-lo="' + SIM.escapeHtml(lo.id) + '" ' + (lo.hasFinalizedAssessment ? "disabled" : "") + '>Hapus</button>' +
                        '</div>' +
                      '</div>' +
                      '<details class="mt-2"><summary class="text-xs font-bold" style="cursor:pointer;color:#0369a1">Lihat ' + lo.indicators.length + ' Indikator Observasi</summary>' +
                        '<ol style="margin:6px 0 0 18px;padding:0;font-size:12.5px;color:#334155">' + lo.indicators.map(function (ind) {
                          return '<li>' + (ind.category ? '<strong>[' + SIM.escapeHtml(ind.category) + ']</strong> ' : '') + SIM.escapeHtml(ind.description) + '</li>';
                        }).join("") + '</ol>' +
                      '</details>' +
                    '</div>';
                  }).join("") + '</div>') +
            '</div>';
          }).join("") + '</div>') +

      '<h2 class="text-lg mb-3">2. Rubrik TP Guru Pembimbing (' + d.teacherObjectives.length + ' TP)</h2>' +
      (d.teacherObjectives.length === 0
        ? '<div class="card"><div class="alert alert-info">Belum ada TP Guru Pembimbing. Muat preset atau tambah TP Guru manual.</div></div>'
        : '<div class="grid grid-2">' + d.teacherObjectives.map(function (lo) {
            return '<div class="card card-compact">' +
              '<div class="flex items-start justify-between gap-2">' +
                '<div><span class="badge badge-blue mb-1">' + SIM.escapeHtml(lo.concentration || "Semua Konsentrasi") + '</span><div class="font-bold text-sm">' + SIM.escapeHtml(lo.title) + '</div>' +
                  '<div class="text-xs text-muted mt-1">' + lo.indicators.length + ' indikator · Bobot ' + lo.weight + ' · ' + lo.assessmentCount + ' penilaian</div>' +
                '</div>' +
                '<div class="flex gap-1"><button type="button" class="btn btn-outline btn-xs" data-edit-lo="' + SIM.escapeHtml(lo.id) + '">Edit</button><button type="button" class="btn btn-danger-outline btn-xs" data-del-lo="' + SIM.escapeHtml(lo.id) + '" ' + (lo.hasFinalizedAssessment ? "disabled" : "") + '>Hapus</button></div>' +
              '</div>' +
            '</div>';
          }).join("") + '</div>');

    document.getElementById("btn-open-presets").onclick = function () { openPresetModal(""); };
    document.getElementById("btn-add-tp-inst").onclick = function () { openRubricFormModal(null, "INSTRUCTOR", ""); };
    document.getElementById("btn-add-tp-teach").onclick = function () { openRubricFormModal(null, "TEACHER", ""); };
    var rt = document.getElementById("rub-t"); if (rt) rt.onchange = function () { state.teacherId = this.value; load(); };

    shell.contentEl.querySelectorAll("[data-preset-dudi]").forEach(function (b) { b.onclick = function () { openPresetModal(this.getAttribute("data-preset-dudi")); }; });
    shell.contentEl.querySelectorAll("[data-add-dudi-tp]").forEach(function (b) { b.onclick = function () { openRubricFormModal(null, "INSTRUCTOR", this.getAttribute("data-add-dudi-tp")); }; });
    shell.contentEl.querySelectorAll("[data-edit-lo]").forEach(function (b) { b.onclick = function () { openRubricFormModal(objById[this.getAttribute("data-edit-lo")]); }; });
    shell.contentEl.querySelectorAll("[data-dup-lo]").forEach(function (b) {
      b.onclick = function () {
        var lo = objById[this.getAttribute("data-dup-lo")];
        var otherDudis = d.dudis.filter(function (x) { return x.id !== lo.dudiId && x.teacherId === lo.teacherId; });
        if (otherDudis.length === 0) return SIM.toast("Belum ada Mitra DUDI lain milik guru yang sama.", "warning");
        SIM.openModal({
          title: "Salin TP ke Mitra DUDI Lain",
          bodyHtml: '<p class="text-sm mb-3">Salin <strong>' + SIM.escapeHtml(lo.title) + '</strong> (' + lo.indicators.length + ' indikator) ke:</p>' +
            '<div class="field-group"><label class="field-label">Mitra DUDI Tujuan *</label><select id="dup-target">' +
            otherDudis.map(function (x) { return '<option value="' + SIM.escapeHtml(x.id) + '">' + SIM.escapeHtml(x.name) + '</option>'; }).join("") + '</select></div>',
          footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-primary" id="btn-run-dup">Salin TP Sekarang</button>',
          onMount: function (m) {
            m.querySelector("#btn-run-dup").onclick = async function () {
              var btn = this; btn.disabled = true;
              try {
                await SIM.apiCall("duplicateRubricToDudi", { objectiveId: lo.id, targetDudiId: m.querySelector("#dup-target").value });
                SIM.toast("TP berhasil disalin ke DUDI tujuan!", "success");
                m.remove(); load();
              } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
            };
          }
        });
      };
    });
    shell.contentEl.querySelectorAll("[data-del-lo]").forEach(function (b) {
      b.onclick = async function () {
        var lo = objById[this.getAttribute("data-del-lo")];
        var ok = await SIM.confirmDialog("Hapus TP", "Hapus Tujuan Pembelajaran \"" + lo.title + "\" beserta seluruh indikator & nilai terkait?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("deleteRubric", { objectiveId: lo.id }); SIM.toast("TP dihapus.", "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });
  }

  load();
})();
