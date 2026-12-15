/* Laporan Cetak & Word (.doc) Rubrik DUDI (Instrumen / Matriks / Paket Lengkap + Prefill Murid) — report-dudi-rubric.html */
(async function () {
  var root = document.getElementById("app-root");
  var dudiId = SIM.getQueryParam("dudiId") || SIM.getQueryParam("id");
  var state = { mode: SIM.getQueryParam("mode") || "instrument", studentId: SIM.getQueryParam("studentId") || "", data: null };

  if (!dudiId) {
    root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">Parameter dudiId tidak ditemukan.</div></div>';
    return;
  }

  async function load() {
    root.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Menyiapkan dokumen rubrik observasi DUDI...</div></div>';
    try {
      state.data = await SIM.apiCall("getReportDudiRubric", { dudiId: dudiId, studentId: state.studentId });
      render();
    } catch (e) { root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div></div>'; }
  }

  function buildDocHtml(embedded) {
    embedded = embedded || {};
    var d = state.data;
    var sch = d.school;
    var du = d.dudi;
    var stu = d.selectedStudent;
    var kop = SIM.renderPrintLetterhead(sch, embedded[sch.letterheadUrl]);
    var objs = state.mode === "bundle" ? d.instructorObjectives.concat(d.teacherObjectives) : d.instructorObjectives;

    var headerMeta =
      kop +
      '<div style="text-align:center;margin:8px 0 12px"><div style="font-size:13pt;font-weight:700;text-transform:uppercase">' +
        (state.mode === "matrix" ? "MATRIKS OBSERVASI MULTI-PENUGASAN PKL" : (state.mode === "bundle" ? "PAKET LENGKAP RUBRIK PENILAIAN PKL (DUDI & GURU)" : "INSTRUMEN LEMBAR OBSERVASI PENILAIAN PKL (BINER 0/1)")) +
      '</div></div>' +
      '<table class="no-border" style="width:100%;border:0;margin-bottom:10px;font-size:10.5pt">' +
        '<tr><td style="width:20%;border:0">Mitra DUDI</td><td style="width:2%;border:0">:</td><td style="width:34%;border:0"><strong>' + SIM.escapeHtml(du.name) + '</strong></td><td style="width:18%;border:0">Nama Murid</td><td style="width:2%;border:0">:</td><td style="border:0">' + (stu ? ('<strong>' + SIM.escapeHtml(stu.name) + '</strong> (' + SIM.escapeHtml(stu.nis) + ')') : "__________________________") + '</td></tr>' +
        '<tr><td style="border:0">Instruktur DUDI</td><td style="border:0">:</td><td style="border:0">' + SIM.escapeHtml(du.instructorName) + '</td><td style="border:0">Kelas / Konsentrasi</td><td style="border:0">:</td><td style="border:0">' + (stu ? SIM.escapeHtml(stu.className + " / " + stu.concentration) : SIM.escapeHtml(du.concentration || "__________________________")) + '</td></tr>' +
        '<tr><td style="border:0">Guru Pembimbing</td><td style="border:0">:</td><td style="border:0">' + SIM.escapeHtml((d.teacher && d.teacher.name) || "-") + '</td><td style="border:0">KKM / Tahun Ajaran</td><td style="border:0">:</td><td style="border:0">' + d.config.minPassingScore + ' / ' + SIM.escapeHtml(sch.academicYear) + '</td></tr>' +
      '</table>';

    var tables = objs.map(function (lo, idx) {
      var latest = lo.prefillTasks && lo.prefillTasks[lo.prefillTasks.length - 1];
      if (state.mode === "matrix") {
        return '<div class="avoid-break" style="margin-bottom:12px">' +
          '<div style="font-weight:700;margin-bottom:4px">' + (idx + 1) + '. ' + SIM.escapeHtml(lo.title) + ' (Bobot: ' + lo.weight + ')</div>' +
          '<table class="doc-table"><thead><tr><th style="width:28px">No</th><th>Indikator Ketercapaian</th><th style="width:40px">T1</th><th style="width:40px">T2</th><th style="width:40px">T3</th><th style="width:40px">T4</th></tr></thead><tbody>' +
          lo.indicators.map(function (ind, i) {
            function cell(n) {
              var t = (lo.prefillTasks || []).find(function (x) { return x.taskNumber === n; });
              return t && t.details && t.details.hasOwnProperty(ind.id) ? String(t.details[ind.id]) : "";
            }
            return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + (ind.category ? '<strong>[' + SIM.escapeHtml(ind.category) + ']</strong> ' : '') + SIM.escapeHtml(ind.description) + '</td><td style="text-align:center">' + cell(1) + '</td><td style="text-align:center">' + cell(2) + '</td><td style="text-align:center">' + cell(3) + '</td><td style="text-align:center">' + cell(4) + '</td></tr>';
          }).join("") +
          '</tbody></table></div>';
      }
      return '<div class="avoid-break" style="margin-bottom:14px">' +
        '<div style="font-weight:700;margin-bottom:4px">' + (idx + 1) + '. [' + (lo.assessorRole === "INSTRUCTOR" ? "DUDI" : "GURU") + '] ' + SIM.escapeHtml(lo.title) + ' (Bobot: ' + lo.weight + ')</div>' +
        '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th style="width:18%">Aspek</th><th>Indikator Ketercapaian Unjuk Kerja</th><th style="width:48px">Ya (1)</th><th style="width:54px">Tdk (0)</th><th style="width:15%">Catatan</th></tr></thead><tbody>' +
        lo.indicators.map(function (ind, i) {
          var v = latest && latest.details ? latest.details[ind.id] : null;
          return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + SIM.escapeHtml(ind.category || "-") + '</td><td>' + SIM.escapeHtml(ind.description) + '</td><td style="text-align:center;font-weight:700">' + (v === 1 ? "✔" : "") + '</td><td style="text-align:center;font-weight:700">' + (v === 0 ? "✔" : "") + '</td><td></td></tr>';
        }).join("") +
        '</tbody></table></div>';
    }).join("");

    return headerMeta + tables +
      '<table class="no-border" style="width:100%;margin-top:18px;page-break-inside:avoid"><tr>' +
        '<td style="width:50%;text-align:center;border:0"><div>Instruktur Dunia Kerja,</div><div style="height:56px"></div><div><strong><u>' + SIM.escapeHtml(du.instructorName) + '</u></strong></div></td>' +
        '<td style="width:50%;text-align:center;border:0"><div>' + SIM.escapeHtml(sch.cityName || "Klungkung") + ', ' + SIM.formatDateId(new Date().toISOString()) + '<br>Guru Pembimbing PKL,</div><div style="height:56px"></div><div><strong><u>' + SIM.escapeHtml((d.teacher && d.teacher.name) || "-") + '</u></strong></div></td>' +
      '</tr></table>';
  }

  function render() {
    var d = state.data;
    root.innerHTML =
      '<div class="print-toolbar no-print">' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<a href="rubrics.html" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff">← Rubrik</a>' +
          '<strong>' + SIM.escapeHtml(d.dudi.name) + '</strong>' +
          '<select id="rb-mode" style="width:auto;padding:5px 10px;font-size:12px"><option value="instrument" ' + (state.mode === "instrument" ? "selected" : "") + '>Instrumen Observasi 0/1</option><option value="matrix" ' + (state.mode === "matrix" ? "selected" : "") + '>Matriks Multi-Penugasan</option><option value="bundle" ' + (state.mode === "bundle" ? "selected" : "") + '>Paket Lengkap (DUDI + Guru)</option></select>' +
          '<select id="rb-stu" style="width:auto;padding:5px 10px;font-size:12px"><option value="">-- Kosong (Formulir Cetak) --</option>' +
            d.placedStudents.map(function (s) { return '<option value="' + SIM.escapeHtml(s.id) + '" ' + (state.studentId === s.id ? "selected" : "") + '>Prefill: ' + SIM.escapeHtml(s.name) + '</option>'; }).join("") +
          '</select>' +
        '</div>' +
        '<div class="flex gap-2">' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-word-rb">📄 Unduh Word (.doc)</button>' +
          '<button type="button" class="btn btn-sm" style="background:#fff;color:#075985" onclick="window.print()">🖨️ Cetak PDF A4</button>' +
        '</div>' +
      '</div>' +
      '<div class="a4-sheet">' + buildDocHtml({}) + '</div>';

    document.getElementById("rb-mode").onchange = function () { state.mode = this.value; render(); };
    document.getElementById("rb-stu").onchange = function () { state.studentId = this.value; load(); };
    document.getElementById("btn-word-rb").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        var emb = await SIM.Word.fetchEmbeddedImages([d.school.letterheadUrl]);
        SIM.Word.downloadDoc("Rubrik_PKL_" + d.dudi.name.replace(/\W+/g, "_"), buildDocHtml(emb), { title: "Rubrik DUDI - " + d.dudi.name });
      } finally { b.disabled = false; }
    };
  }

  load();
})();
