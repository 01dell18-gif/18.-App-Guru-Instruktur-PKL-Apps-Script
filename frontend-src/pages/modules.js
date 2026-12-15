/* Halaman Modul Ajar PKL 6 Bulan (Lokal & AI Gemini + Side-by-Side Live Preview) — modules.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "modules", title: "Modul Ajar PKL 6 Bulan" });
  if (!shell) return;

  var state = { data: null, activeModuleId: null, draft: null, showPreview: true, previewFullscreen: false, editorTab: "umum", loadingGen: false };

  async function load() {
    shell.contentEl.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Memuat arsip Modul Ajar PKL 6 Bulan...</div></div>';
    try {
      state.data = await SIM.apiCall("listModules", {});
      render();
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  async function openSavedModule(id) {
    try {
      var res = await SIM.apiCall("getModule", { moduleId: id });
      state.activeModuleId = res.module.id;
      state.draft = Object.assign({}, res.module, { dudiName: res.dudi ? res.dudi.name : "-" });
      render();
    } catch (e) { SIM.toast(e.message, "error"); }
  }

  function renderPreviewHtml(dr) {
    if (!dr || !dr.content) return "";
    var c = dr.content;
    return '<div style="font-family:Arial Narrow,Arial,sans-serif;font-size:11pt;color:#0f172a;line-height:1.4">' +
      '<div style="text-align:center;border-bottom:2px solid #075985;padding-bottom:8px;margin-bottom:12px">' +
        '<div style="font-weight:800;font-size:13pt;color:#075985;text-transform:uppercase">MODUL PERENCANAAN PEMBELAJARAN PKL (6 BULAN)</div>' +
        '<div style="font-weight:700;font-size:11.5pt">' + SIM.escapeHtml(dr.title) + '</div>' +
        '<div style="font-size:9.5pt;color:#475569">' + SIM.escapeHtml(dr.programKeahlian) + ' · ' + SIM.escapeHtml(dr.concentration) + ' · ' + SIM.escapeHtml(dr.phase) + ' · ' + SIM.escapeHtml(dr.duration) + '</div>' +
      '</div>' +
      '<p><strong>Dimensi Profil Lulusan:</strong> ' + SIM.escapeHtml((c.dimensiProfilLulusan || []).join(", ")) + '</p>' +
      '<p><strong>Kesiapan Murid:</strong> ' + SIM.escapeHtml(c.kesiapanMurid || "") + '</p>' +
      '<p><strong>Praktik Pedagogis:</strong> ' + SIM.escapeHtml(c.praktikPedagogis || "") + '</p>' +
      '<h4 style="margin:10px 0 4px;color:#075985">Rencana Pembelajaran 6 Bulan (24 Minggu)</h4>' +
      '<table class="data-table" style="font-size:10pt"><thead><tr><th>Bulan</th><th>Fokus Tahap</th><th>Kegiatan Utama</th><th>Target Bukti</th></tr></thead><tbody>' +
      (c.rencanaEnamBulan || []).map(function (m) {
        return '<tr><td><strong>' + SIM.escapeHtml(m.bulanKe) + '</strong></td><td>' + SIM.escapeHtml(m.fokusTahap) + '<div class="text-xs text-subtle">' + SIM.escapeHtml(m.keterkaitanTp || "") + '</div></td><td>' + SIM.escapeHtml(m.kegiatanUtama) + '</td><td>' + SIM.escapeHtml(m.targetBukti) + '</td></tr>';
      }).join("") +
      '</tbody></table>' +
      '<h4 style="margin:10px 0 4px;color:#075985">Asesmen Mandiri (B/S) — ' + (c.asesmenMandiri || []).length + ' Pernyataan</h4>' +
      '<ol style="margin:0 0 8px 18px;padding:0;font-size:10pt">' + (c.asesmenMandiri || []).map(function (a) {
        return '<li>[' + SIM.escapeHtml(a.category || "Umum") + '] ' + SIM.escapeHtml(a.statement) + ' <strong>(Kunci: ' + SIM.escapeHtml(a.expectedAnswer) + ')</strong></li>';
      }).join("") + '</ol>' +
      '<h4 style="margin:10px 0 4px;color:#075985">Job Sheet: ' + SIM.escapeHtml((c.jobSheet && c.jobSheet.namaPekerjaan) || "-") + '</h4>' +
      '<ol style="margin:0 0 8px 18px;padding:0;font-size:10pt">' + ((c.jobSheet && c.jobSheet.langkahKerja) || []).map(function (s) {
        return '<li><strong>' + SIM.escapeHtml(s.title) + ':</strong> ' + SIM.escapeHtml(s.instruction) + '</li>';
      }).join("") + '</ol>' +
      '<h4 style="margin:10px 0 4px;color:#075985">Jurnal Refleksi Murid</h4>' +
      '<ol style="margin:0 0 8px 18px;padding:0;font-size:10pt">' + (c.jurnalRefleksi || []).map(function (q) { return '<li>' + SIM.escapeHtml(q) + '</li>'; }).join("") + '</ol>' +
      '<h4 style="margin:10px 0 4px;color:#075985">Snapshot Tujuan Pembelajaran Aktif (' + (c.objectives || []).length + ' TP)</h4>' +
      '<ul style="margin:0 0 0 18px;padding:0;font-size:10pt">' + (c.objectives || []).map(function (o) { return '<li><strong>[' + (o.assessorRole === "INSTRUCTOR" ? "DUDI" : "Guru") + ']</strong> ' + SIM.escapeHtml(o.title) + ' (' + (o.indicators ? o.indicators.length : 0) + ' indikator)</li>'; }).join("") + '</ul>' +
    '</div>';
  }

  function render() {
    var d = state.data;
    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Modul Ajar PKL 6 Bulan (Panduan 2026)</h1><div class="text-sm text-muted">Susun Perencanaan Pembelajaran Mendalam PKL otomatis dari Rubrik DUDI (Template Lokal atau Google Gemini AI), lengkap dengan Job Sheet, Asesmen Mandiri, &amp; Jurnal Refleksi.</div></div>' +
        '<div class="flex flex-wrap gap-2">' +
          (state.draft ? '<button type="button" class="btn btn-outline btn-sm" id="btn-close-editor">← Kembali ke Arsip</button>' : '') +
          '<span class="badge ' + (d.aiConfigured ? "badge-emerald" : "badge-slate") + '">' + (d.aiConfigured ? ("✨ Gemini AI Siap (" + SIM.escapeHtml(d.aiModel) + ")") : "Template Lokal 2026 Aktif") + '</span>' +
        '</div>' +
      '</div>' +

      (!state.draft ? renderArchiveAndGenerator(d) : renderEditorView(d));

    bindHandlers();
  }

  function renderArchiveAndGenerator(d) {
    return '<div class="card mb-4" style="border:1.5px solid #bae6fd;background:linear-gradient(135deg,#f0f9ff 0%,#ffffff 65%,#ecfdf5 100%)">' +
      '<h2 class="text-lg mb-3" style="color:#075985">⚡ Generator Modul Ajar PKL 6 Bulan Baru</h2>' +
      (d.dudis.length === 0
        ? '<div class="alert alert-warning">Tambahkan minimal 1 Mitra DUDI &amp; muat Rubrik TP terlebih dahulu agar modul langsung selaras dengan kompetensi DUDI.</div>'
        : '<div class="grid grid-3 mb-3">' +
            '<div class="field-group mb-0"><label class="field-label">Pilih Mitra DUDI *</label><select id="gen-dudi">' + d.dudis.map(function (du) { return '<option value="' + SIM.escapeHtml(du.id) + '">' + SIM.escapeHtml(du.name) + ' (' + SIM.escapeHtml(du.concentration || "Umum") + ')</option>'; }).join("") + '</select></div>' +
            '<div class="field-group mb-0"><label class="field-label">Kelas / Semester</label><input type="text" id="gen-cls" value="XII / Gasal-Genap"></div>' +
            '<div class="field-group mb-0"><label class="field-label">Alokasi Waktu</label><input type="text" id="gen-dur" value="6 Bulan / 24 Minggu (736 JP)"></div>' +
          '</div>' +
          '<div class="grid grid-2 mb-3">' +
            '<div class="field-group mb-0"><label class="field-label">Judul Khusus (Opsional)</label><input type="text" id="gen-title" placeholder="Kosongkan untuk otomatis sesuai DUDI &amp; Jurusan"></div>' +
            '<div class="field-group mb-0"><label class="field-label">Fokus Topik / Catatan Guru (Opsional)</label><input type="text" id="gen-focus" placeholder="misal: Produksi desain cetak &amp; fotografi komersial"></div>' +
          '</div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" class="btn btn-primary" id="btn-gen-local">📘 Buat Draf Template Lokal 2026 (Instan)</button>' +
            '<button type="button" class="btn btn-emerald" id="btn-gen-gemini" ' + (!d.aiConfigured ? "disabled title='Admin perlu menyetel API Key Gemini di menu Kunci API AI'" : "") + '>✨ Buat Draf dengan Google Gemini AI</button>' +
          '</div>') +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><h2 class="text-lg">Arsip Modul Ajar Tersimpan (' + d.modules.length + ')</h2></div>' +
      (d.modules.length === 0
        ? '<div class="alert alert-info">Belum ada Modul Ajar tersimpan. Gunakan Generator di atas untuk membuat modul pertama Anda.</div>'
        : '<div class="table-wrap"><table class="data-table"><thead><tr><th>Judul Modul &amp; Konsentrasi</th><th>Mitra DUDI</th><th>Mode</th><th>Diperbarui</th><th>Aksi</th></tr></thead><tbody>' +
          d.modules.map(function (m) {
            return '<tr>' +
              '<td><strong>' + SIM.escapeHtml(m.title) + '</strong><div class="text-xs text-muted">' + SIM.escapeHtml(m.concentration) + ' · ' + SIM.escapeHtml(m.duration) + '</div></td>' +
              '<td class="text-xs"><strong>' + SIM.escapeHtml(m.dudiName) + '</strong><div class="text-subtle">' + SIM.escapeHtml(m.instructorName) + '</div></td>' +
              '<td>' + (m.sourceMode === "GEMINI_AI" ? '<span class="badge badge-purple">✨ Gemini AI</span>' : '<span class="badge badge-blue">Template 2026</span>') + '</td>' +
              '<td class="text-xs text-subtle">' + SIM.formatDateTimeId(m.updatedAt) + '</td>' +
              '<td style="white-space:nowrap">' +
                '<button type="button" class="btn btn-primary btn-xs" data-open-mod="' + SIM.escapeHtml(m.id) + '">✏️ Edit</button> ' +
                '<a href="report-module.html?id=' + encodeURIComponent(m.id) + '" target="_blank" class="btn btn-outline btn-xs">🖨️ Cetak / Word</a> ' +
                '<button type="button" class="btn btn-danger-outline btn-xs" data-del-mod="' + SIM.escapeHtml(m.id) + '">Hapus</button>' +
              '</td>' +
            '</tr>';
          }).join("") +
          '</tbody></table></div>') +
    '</div>';
  }

  function renderEditorView(d) {
    var dr = state.draft;
    var c = dr.content || {};
    var et = state.editorTab;

    var tabBody = "";
    if (et === "umum") {
      tabBody =
        '<div class="field-group"><label class="field-label">Judul Modul *</label><input type="text" id="ed-title" value="' + SIM.escapeHtml(dr.title) + '"></div>' +
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Konsentrasi Keahlian</label><input type="text" id="ed-conc" value="' + SIM.escapeHtml(dr.concentration) + '"></div>' +
          '<div class="field-group"><label class="field-label">Alokasi Waktu</label><input type="text" id="ed-dur" value="' + SIM.escapeHtml(dr.duration) + '"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Kesiapan Murid</label><textarea id="ed-kesiapan" rows="2">' + SIM.escapeHtml(c.kesiapanMurid || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Praktik Pedagogis</label><textarea id="ed-pedagogi" rows="2">' + SIM.escapeHtml(c.praktikPedagogis || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Deskripsi Pelaksanaan PKL</label><textarea id="ed-pelaks" rows="3">' + SIM.escapeHtml(c.deskripsiPelaksanaan || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Rencana 6 Bulan (24 Minggu)</label>' +
          '<div class="flex" style="flex-direction:column;gap:8px">' +
            (c.rencanaEnamBulan || []).map(function (m, idx) {
              return '<div style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fbfe">' +
                '<div class="font-bold text-xs mb-1">' + SIM.escapeHtml(m.bulanKe) + ' — ' + SIM.escapeHtml(m.fokusTahap) + '</div>' +
                '<textarea class="ed-m-keg" data-midx="' + idx + '" rows="2">' + SIM.escapeHtml(m.kegiatanUtama) + '</textarea>' +
              '</div>';
            }).join("") +
          '</div>' +
        '</div>';
    } else if (et === "asesmen") {
      var list = c.asesmenMandiri || [];
      tabBody =
        '<div class="flex justify-between items-center mb-2"><span class="text-xs text-muted">Edit pernyataan Asesmen Mandiri B/S (kunci jawaban otomatis disembunyikan di Portal Murid).</span><button type="button" class="btn btn-outline btn-xs" id="ed-add-sa">+ Tambah Soal</button></div>' +
        '<div class="flex" style="flex-direction:column;gap:8px">' +
          list.map(function (a, idx) {
            return '<div style="padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fbfe">' +
              '<div class="flex gap-2 mb-2">' +
                '<input type="text" class="ed-sa-cat" data-i="' + idx + '" value="' + SIM.escapeHtml(a.category || "") + '" placeholder="Kategori" style="max-width:160px">' +
                '<select class="ed-sa-key" data-i="' + idx + '" style="max-width:120px"><option value="Benar" ' + (a.expectedAnswer !== "Salah" ? "selected" : "") + '>Kunci: Benar</option><option value="Salah" ' + (a.expectedAnswer === "Salah" ? "selected" : "") + '>Kunci: Salah</option></select>' +
                '<button type="button" class="btn btn-danger-outline btn-xs" data-rm-sa="' + idx + '">✕</button>' +
              '</div>' +
              '<textarea class="ed-sa-st" data-i="' + idx + '" rows="2">' + SIM.escapeHtml(a.statement) + '</textarea>' +
            '</div>';
          }).join("") +
        '</div>';
    } else if (et === "jobsheet") {
      var js = c.jobSheet || { namaPekerjaan: "", estimasiDurasi: "", ketentuanK3lh: [], langkahKerja: [] };
      tabBody =
        '<div class="grid grid-2">' +
          '<div class="field-group"><label class="field-label">Nama Pekerjaan Job Sheet</label><input type="text" id="ed-jsname" value="' + SIM.escapeHtml(js.namaPekerjaan || "") + '"></div>' +
          '<div class="field-group"><label class="field-label">Estimasi Durasi</label><input type="text" id="ed-jsdur" value="' + SIM.escapeHtml(js.estimasiDurasi || "") + '"></div>' +
        '</div>' +
        '<div class="field-group"><label class="field-label">Ketentuan K3LH &amp; Budaya Kerja (1 baris = 1 butir)</label><textarea id="ed-k3lh" rows="3">' + SIM.escapeHtml((js.ketentuanK3lh || []).join("\n")) + '</textarea></div>' +
        '<div class="flex justify-between items-center mb-2"><label class="field-label mb-0">Langkah Kerja Job Sheet</label><button type="button" class="btn btn-outline btn-xs" id="ed-add-step">+ Tambah Langkah</button></div>' +
        '<div class="flex" style="flex-direction:column;gap:8px">' +
          (js.langkahKerja || []).map(function (st, idx) {
            return '<div style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fbfe">' +
              '<div class="flex gap-2 mb-1"><input type="text" class="ed-st-t" data-i="' + idx + '" value="' + SIM.escapeHtml(st.title) + '" placeholder="Tahap"><button type="button" class="btn btn-danger-outline btn-xs" data-rm-st="' + idx + '">✕</button></div>' +
              '<textarea class="ed-st-d" data-i="' + idx + '" rows="2">' + SIM.escapeHtml(st.instruction) + '</textarea>' +
            '</div>';
          }).join("") +
        '</div>';
    } else {
      var strat = c.strategiAsesmen || {};
      var fu = c.tindakLanjut || {};
      tabBody =
        '<div class="field-group"><label class="field-label">Pertanyaan Jurnal Refleksi (1 baris = 1 pertanyaan)</label><textarea id="ed-refl" rows="4">' + SIM.escapeHtml((c.jurnalRefleksi || []).join("\n")) + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Strategi Asesmen Awal</label><textarea id="ed-sa-awal" rows="2">' + SIM.escapeHtml(strat.awal || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Strategi Asesmen Proses</label><textarea id="ed-sa-pros" rows="2">' + SIM.escapeHtml(strat.proses || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Strategi Asesmen Akhir</label><textarea id="ed-sa-akh" rows="2">' + SIM.escapeHtml(strat.akhir || "") + '</textarea></div>' +
        '<div class="field-group"><label class="field-label">Tindak Lanjut Belum Kompeten (&lt; KKM)</label><textarea id="ed-fu-bk" rows="2">' + SIM.escapeHtml(fu.belumKompeten || "") + '</textarea></div>';
    }

    return '<div class="card card-compact mb-3 flex flex-wrap items-center justify-between gap-2">' +
      '<div class="flex items-center gap-2">' +
        '<span class="badge ' + (dr.sourceMode === "GEMINI_AI" ? "badge-purple" : "badge-blue") + '">' + (dr.sourceMode === "GEMINI_AI" ? "✨ Gemini AI" : "📘 Template 2026") + '</span>' +
        '<strong class="text-sm">' + (state.activeModuleId ? "Mode Sunting Arsip" : "Draf Baru (Belum Disimpan)") + '</strong>' +
      '</div>' +
      '<div class="flex flex-wrap gap-2">' +
        '<button type="button" class="btn btn-outline btn-sm" id="btn-toggle-prev">' + (state.showPreview ? "Sembunyikan Pratinjau" : "Pratinjau A4") + '</button>' +
        (state.showPreview ? '<button type="button" class="btn btn-outline btn-sm" id="btn-full-prev">' + (state.previewFullscreen ? "⤡ Keluar Layar Penuh" : "⤢ Pratinjau Penuh") + '</button>' : '') +
        (state.activeModuleId ? '<a href="report-module.html?id=' + encodeURIComponent(state.activeModuleId) + '" target="_blank" class="btn btn-outline btn-sm">🖨️ Cetak A4 / Word</a>' : '') +
        '<button type="button" class="btn btn-emerald btn-sm" id="btn-save-mod">💾 Simpan ke Database</button>' +
      '</div>' +
    '</div>' +

    '<div class="grid ' + (state.showPreview && !state.previewFullscreen ? "grid-2" : "") + '" style="align-items:start">' +
      (!state.previewFullscreen
        ? '<div class="card">' +
            '<div class="tabs-bar mb-3">' +
              '<button type="button" class="tab-btn ' + (et === "umum" ? "active" : "") + '" data-etab="umum">Identitas &amp; 6 Bulan</button>' +
              '<button type="button" class="tab-btn ' + (et === "asesmen" ? "active" : "") + '" data-etab="asesmen">Asesmen Mandiri B/S</button>' +
              '<button type="button" class="tab-btn ' + (et === "jobsheet" ? "active" : "") + '" data-etab="jobsheet">Job Sheet &amp; K3LH</button>' +
              '<button type="button" class="tab-btn ' + (et === "refleksi" ? "active" : "") + '" data-etab="refleksi">Refleksi &amp; Tindak Lanjut</button>' +
            '</div>' +
            tabBody +
          '</div>'
        : '') +
      (state.showPreview
        ? '<div class="card" id="mod-live-preview" style="position:sticky;top:16px;max-height:84vh;overflow:auto">' + renderPreviewHtml(dr) + '</div>'
        : '') +
    '</div>';
  }

  function syncDraftFromInputs() {
    if (!state.draft) return;
    var el = shell.contentEl;
    var c = state.draft.content;
    if (el.querySelector("#ed-title")) state.draft.title = el.querySelector("#ed-title").value.trim();
    if (el.querySelector("#ed-conc")) state.draft.concentration = el.querySelector("#ed-conc").value.trim();
    if (el.querySelector("#ed-dur")) state.draft.duration = el.querySelector("#ed-dur").value.trim();
    if (el.querySelector("#ed-kesiapan")) c.kesiapanMurid = el.querySelector("#ed-kesiapan").value.trim();
    if (el.querySelector("#ed-pedagogi")) c.praktikPedagogis = el.querySelector("#ed-pedagogi").value.trim();
    if (el.querySelector("#ed-pelaks")) c.deskripsiPelaksanaan = el.querySelector("#ed-pelaks").value.trim();
    el.querySelectorAll(".ed-m-keg").forEach(function (ta) {
      var i = Number(ta.getAttribute("data-midx"));
      if (c.rencanaEnamBulan && c.rencanaEnamBulan[i]) c.rencanaEnamBulan[i].kegiatanUtama = ta.value.trim();
    });
    el.querySelectorAll(".ed-sa-cat").forEach(function (inp) { var i = Number(inp.getAttribute("data-i")); if (c.asesmenMandiri[i]) c.asesmenMandiri[i].category = inp.value.trim(); });
    el.querySelectorAll(".ed-sa-key").forEach(function (inp) { var i = Number(inp.getAttribute("data-i")); if (c.asesmenMandiri[i]) c.asesmenMandiri[i].expectedAnswer = inp.value; });
    el.querySelectorAll(".ed-sa-st").forEach(function (inp) { var i = Number(inp.getAttribute("data-i")); if (c.asesmenMandiri[i]) c.asesmenMandiri[i].statement = inp.value.trim(); });
    if (el.querySelector("#ed-jsname")) { if (!c.jobSheet) c.jobSheet = {}; c.jobSheet.namaPekerjaan = el.querySelector("#ed-jsname").value.trim(); }
    if (el.querySelector("#ed-jsdur")) { if (!c.jobSheet) c.jobSheet = {}; c.jobSheet.estimasiDurasi = el.querySelector("#ed-jsdur").value.trim(); }
    if (el.querySelector("#ed-k3lh")) { if (!c.jobSheet) c.jobSheet = {}; c.jobSheet.ketentuanK3lh = el.querySelector("#ed-k3lh").value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
    el.querySelectorAll(".ed-st-t").forEach(function (inp) { var i = Number(inp.getAttribute("data-i")); if (c.jobSheet && c.jobSheet.langkahKerja[i]) c.jobSheet.langkahKerja[i].title = inp.value.trim(); });
    el.querySelectorAll(".ed-st-d").forEach(function (inp) { var i = Number(inp.getAttribute("data-i")); if (c.jobSheet && c.jobSheet.langkahKerja[i]) c.jobSheet.langkahKerja[i].instruction = inp.value.trim(); });
    if (el.querySelector("#ed-refl")) c.jurnalRefleksi = el.querySelector("#ed-refl").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (el.querySelector("#ed-sa-awal")) { if (!c.strategiAsesmen) c.strategiAsesmen = {}; c.strategiAsesmen.awal = el.querySelector("#ed-sa-awal").value.trim(); c.strategiAsesmen.proses = el.querySelector("#ed-sa-pros").value.trim(); c.strategiAsesmen.akhir = el.querySelector("#ed-sa-akh").value.trim(); }
    if (el.querySelector("#ed-fu-bk")) { if (!c.tindakLanjut) c.tindakLanjut = {}; c.tindakLanjut.belumKompeten = el.querySelector("#ed-fu-bk").value.trim(); }
    var prev = el.querySelector("#mod-live-preview");
    if (prev) prev.innerHTML = renderPreviewHtml(state.draft);
  }

  function bindHandlers() {
    var bClose = document.getElementById("btn-close-editor");
    if (bClose) bClose.onclick = function () { state.draft = null; state.activeModuleId = null; render(); };

    async function runGen(mode) {
      var dudiId = document.getElementById("gen-dudi").value;
      if (!dudiId) return SIM.toast("Pilih Mitra DUDI terlebih dahulu.", "warning");
      var btn = document.getElementById(mode === "GEMINI" ? "btn-gen-gemini" : "btn-gen-local");
      btn.disabled = true;
      btn.textContent = mode === "GEMINI" ? "Menyusun Modul 6 Bulan via Gemini AI (±15 dtk)..." : "Menyusun draf lokal...";
      try {
        var r = await SIM.apiCall("generateModule", {
          dudiId: dudiId,
          mode: mode,
          classSemester: document.getElementById("gen-cls").value.trim(),
          duration: document.getElementById("gen-dur").value.trim(),
          customTitle: document.getElementById("gen-title").value.trim(),
          focusTopic: document.getElementById("gen-focus").value.trim()
        }, { timeoutMs: 75000 });
        if (r.warning) SIM.toast(r.warning, "warning", 7000);
        else SIM.toast("Draf Modul Ajar 6 Bulan siap disunting & disimpan!", "success");
        state.activeModuleId = null;
        state.draft = r.draft;
        render();
      } catch (e) {
        SIM.toast(e.message, "error");
        render();
      }
    }

    var bLoc = document.getElementById("btn-gen-local"); if (bLoc) bLoc.onclick = function () { runGen("LOCAL"); };
    var bGem = document.getElementById("btn-gen-gemini"); if (bGem) bGem.onclick = function () { runGen("GEMINI"); };

    shell.contentEl.querySelectorAll("[data-open-mod]").forEach(function (b) { b.onclick = function () { openSavedModule(this.getAttribute("data-open-mod")); }; });
    shell.contentEl.querySelectorAll("[data-del-mod]").forEach(function (b) {
      b.onclick = async function () {
        var ok = await SIM.confirmDialog("Hapus Modul Ajar", "Hapus modul ajar ini secara permanen?", "Hapus", true);
        if (!ok) return;
        try { await SIM.apiCall("deleteModule", { moduleId: this.getAttribute("data-del-mod") }); SIM.toast("Modul dihapus.", "success"); load(); }
        catch (e) { SIM.toast(e.message, "error"); }
      };
    });

    if (state.draft) {
      var bPrev = document.getElementById("btn-toggle-prev");
      if (bPrev) bPrev.onclick = function () { syncDraftFromInputs(); state.showPreview = !state.showPreview; if (!state.showPreview) state.previewFullscreen = false; render(); };
      var bFull = document.getElementById("btn-full-prev");
      if (bFull) bFull.onclick = function () { syncDraftFromInputs(); state.previewFullscreen = !state.previewFullscreen; render(); };

      shell.contentEl.querySelectorAll("[data-etab]").forEach(function (b) {
        b.onclick = function () { syncDraftFromInputs(); state.editorTab = this.getAttribute("data-etab"); render(); };
      });
      var bAddSa = document.getElementById("ed-add-sa");
      if (bAddSa) bAddSa.onclick = function () { syncDraftFromInputs(); if (!state.draft.content.asesmenMandiri) state.draft.content.asesmenMandiri = []; state.draft.content.asesmenMandiri.push({ category: "Umum", statement: "", expectedAnswer: "Benar" }); render(); };
      shell.contentEl.querySelectorAll("[data-rm-sa]").forEach(function (b) { b.onclick = function () { syncDraftFromInputs(); state.draft.content.asesmenMandiri.splice(Number(this.getAttribute("data-rm-sa")), 1); render(); }; });
      var bAddSt = document.getElementById("ed-add-step");
      if (bAddSt) bAddSt.onclick = function () { syncDraftFromInputs(); if (!state.draft.content.jobSheet.langkahKerja) state.draft.content.jobSheet.langkahKerja = []; state.draft.content.jobSheet.langkahKerja.push({ title: "Tahap Baru", instruction: "" }); render(); };
      shell.contentEl.querySelectorAll("[data-rm-st]").forEach(function (b) { b.onclick = function () { syncDraftFromInputs(); state.draft.content.jobSheet.langkahKerja.splice(Number(this.getAttribute("data-rm-st")), 1); render(); }; });

      shell.contentEl.querySelectorAll("input,textarea,select").forEach(function (inp) {
        inp.addEventListener("input", syncDraftFromInputs);
        inp.addEventListener("change", syncDraftFromInputs);
      });

      document.getElementById("btn-save-mod").onclick = async function () {
        syncDraftFromInputs();
        var btn = this; btn.disabled = true;
        try {
          if (state.activeModuleId) {
            await SIM.apiCall("updateModule", Object.assign({ moduleId: state.activeModuleId }, state.draft));
            SIM.toast("Perubahan Modul Ajar berhasil disimpan!", "success");
          } else {
            var r = await SIM.apiCall("createModule", state.draft);
            state.activeModuleId = r.moduleId;
            SIM.toast("Modul Ajar baru berhasil disimpan ke arsip!", "success");
          }
          state.data = await SIM.apiCall("listModules", {});
          render();
        } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
      };
    }
  }

  load();
})();
