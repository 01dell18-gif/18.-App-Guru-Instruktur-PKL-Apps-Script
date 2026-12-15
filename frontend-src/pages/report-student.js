/* Laporan Cetak & Word (.doc) Rapor Murid (3 Mode: Final, Observasi 0/1, Multi-Tugas) — report-student.html */
(async function () {
  var root = document.getElementById("app-root");
  var studentId = SIM.getQueryParam("id");
  var state = { mode: SIM.getQueryParam("mode") || "final", data: null };

  if (!studentId) {
    root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">Parameter ID murid tidak ditemukan.</div></div>';
    return;
  }

  root.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Menyiapkan dokumen rapor PKL resmi...</div></div>';
  try {
    state.data = await SIM.apiCall("getReportStudent", { studentId: studentId });
    render();
  } catch (e) {
    root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div></div>';
  }

  function buildDocHtml(embedded) {
    embedded = embedded || {};
    var d = state.data;
    var c = d.consolidation;
    var s = c.student;
    var sch = d.school;
    var kopHtml = SIM.renderPrintLetterhead(sch, embedded[sch.letterheadUrl]);

    var primaryPl = c.placements[0] || {};
    var instSigUrl = primaryPl.instructorSignatureUrl || "";
    var teachSigUrl = c.teacher.signatureUrl || "";
    var todayStr = (c.config.cityName || sch.cityName || "Klungkung") + ", " + SIM.formatDateId(new Date().toISOString());

    function sigImg(url) {
      if (!url) return '<div style="height:56px"></div>';
      var src = embedded[url] || "";
      if (src) return '<img src="' + src + '" style="height:56px;object-fit:contain;margin:4px auto;display:block">';
      return SIM.renderDriveImg(url, { size: "w400", className: "doc-sign-img" });
    }

    var metaTable =
      '<table class="no-border" style="width:100%;border:0;margin-bottom:10px;font-size:10.5pt">' +
        '<tr><td style="width:22%;border:0;padding:2px 0">Nama Peserta Didik</td><td style="width:2%;border:0;padding:2px 0">:</td><td style="width:32%;border:0;padding:2px 0"><strong>' + SIM.escapeHtml(s.name) + '</strong></td>' +
            '<td style="width:18%;border:0;padding:2px 0">Program Keahlian</td><td style="width:2%;border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(s.programKeahlian) + '</td></tr>' +
        '<tr><td style="border:0;padding:2px 0">NIS / Kelas</td><td style="border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(s.nis) + ' / ' + SIM.escapeHtml(s.className) + '</td>' +
            '<td style="border:0;padding:2px 0">Konsentrasi Keahlian</td><td style="border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(s.concentration) + '</td></tr>' +
        '<tr><td style="border:0;padding:2px 0">Tempat PKL (DUDI)</td><td style="border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(c.placements.map(function (p) { return (c.isTrsRotation ? "R" + p.rotationOrder + ": " : "") + p.dudiName; }).join("; ") || "-") + '</td>' +
            '<td style="border:0;padding:2px 0">Tahun Pelajaran</td><td style="border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(c.config.academicYear) + '</td></tr>' +
        '<tr><td style="border:0;padding:2px 0">Instruktur Dunia Kerja</td><td style="border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(c.placements.map(function (p) { return p.instructorName; }).join("; ") || "-") + '</td>' +
            '<td style="border:0;padding:2px 0">Guru Pembimbing</td><td style="border:0;padding:2px 0">:</td><td style="border:0;padding:2px 0">' + SIM.escapeHtml(c.teacher.name) + '</td></tr>' +
      '</table>';

    var body = "";
    if (state.mode === "final") {
      body =
        kopHtml +
        '<div style="text-align:center;margin:8px 0 12px"><div style="font-size:13pt;font-weight:700;text-transform:uppercase">DAFTAR NILAI AKHIR PRAKTIK KERJA LAPANGAN (PKL)</div><div style="font-size:10pt">Panduan Mata Pelajaran PKL SMK · Kurikulum Merdeka (Revisi 2026)</div></div>' +
        metaTable +
        '<table class="doc-table"><thead><tr><th style="width:32px">No</th><th style="width:28%">Tujuan Pembelajaran</th><th style="width:56px">Skor</th><th style="width:92px">Predikat</th><th>Deskripsi Capaian Kompetensi</th></tr></thead><tbody>' +
        c.allRows.map(function (r, idx) {
          return '<tr><td style="text-align:center">' + (idx + 1) + '</td>' +
            '<td><strong>' + SIM.escapeHtml(r.title) + '</strong><div style="font-size:9pt;color:#475569">' + (r.assessorRole === "INSTRUCTOR" ? ("Instruktur — " + SIM.escapeHtml(r.dudiName)) : "Guru Pembimbing") + '</div></td>' +
            '<td style="text-align:center;font-weight:700">' + (r.averageScore !== null ? String(r.averageScore).replace(".", ",") : "—") + '</td>' +
            '<td style="text-align:center">' + SIM.escapeHtml(r.evaluation ? r.evaluation.predicate : "Belum Dinilai") + '</td>' +
            '<td>' + SIM.escapeHtml(r.finalDescription) + '</td></tr>';
        }).join("") +
        '<tr style="background:#f1f5f9;font-weight:700"><td colspan="2" style="text-align:right">NILAI AKHIR PKL (' + (c.config.aggregationMode === "WEIGHTED" ? "BERBOBOT" : "RATA-RATA") + ')</td>' +
          '<td style="text-align:center;font-size:12pt">' + (c.finalScore !== null ? String(c.finalScore).replace(".", ",") : "—") + '</td>' +
          '<td style="text-align:center">' + SIM.escapeHtml(c.finalEvaluation ? c.finalEvaluation.predicate : "—") + '</td>' +
          '<td>KKM Minimal: ' + c.config.minPassingScore + ' · Status: ' + (c.isFinalized ? "TERVALIDASI & FINAL" : "DRAF") + '</td></tr>' +
        '</tbody></table>' +

        '<table class="doc-table"><thead><tr><th colspan="3">Rekapitulasi Ketidakhadiran Selama PKL</th></tr><tr><th>Sakit (S)</th><th>Izin (I)</th><th>Tanpa Keterangan (A)</th></tr></thead>' +
        '<tbody><tr><td style="text-align:center">' + c.attendance.sickDays + ' hari</td><td style="text-align:center">' + c.attendance.permitDays + ' hari</td><td style="text-align:center">' + c.attendance.absentDays + ' hari</td></tr></tbody></table>' +

        '<table class="doc-table"><tbody>' +
          '<tr><td style="width:28%;font-weight:700">Catatan Instruktur Dunia Kerja</td><td>' + SIM.escapeHtml(c.attendance.instructorFinalNote || "-") + '</td></tr>' +
          '<tr><td style="font-weight:700">Catatan Guru Pembimbing</td><td>' + SIM.escapeHtml(c.attendance.teacherFinalNote || "-") + '</td></tr>' +
        '</tbody></table>' +

        '<table class="no-border" style="width:100%;margin-top:20px;page-break-inside:avoid"><tr>' +
          '<td style="width:33%;text-align:center;border:0"><div>Mengetahui,<br>Kepala Sekolah</div><div style="height:56px"></div><div><strong><u>' + SIM.escapeHtml(c.config.headmasterName || "________________________") + '</u></strong>' + (c.config.headmasterNip ? '<br>NIP. ' + SIM.escapeHtml(c.config.headmasterNip) : '') + '</div></td>' +
          '<td style="width:33%;text-align:center;border:0"><div>Instruktur Dunia Kerja,<br>' + SIM.escapeHtml(primaryPl.dudiName || "Mitra DUDI") + '</div>' + sigImg(instSigUrl) + '<div><strong><u>' + SIM.escapeHtml(primaryPl.instructorName || "________________________") + '</u></strong></div></td>' +
          '<td style="width:34%;text-align:center;border:0"><div>' + SIM.escapeHtml(todayStr) + '<br>Guru Pembimbing PKL,</div>' + sigImg(teachSigUrl) + '<div><strong><u>' + SIM.escapeHtml(c.teacher.name) + '</u></strong>' + (c.teacher.nip ? '<br>NIP. ' + SIM.escapeHtml(c.teacher.nip) : '') + '</div></td>' +
        '</tr></table>';
    } else if (state.mode === "observation") {
      body =
        kopHtml +
        '<div style="text-align:center;margin:8px 0 12px"><div style="font-size:13pt;font-weight:700;text-transform:uppercase">LEMBAR OBSERVASI KETERCAPAIAN KOMPETENSI PKL (BINER 0/1)</div></div>' +
        metaTable +
        d.detailedRows.map(function (row, rIdx) {
          var latest = row.tasksDetailed[row.tasksDetailed.length - 1] || null;
          return '<div class="avoid-break" style="margin-bottom:14px">' +
            '<div style="font-weight:700;margin-bottom:4px">' + (rIdx + 1) + '. ' + SIM.escapeHtml(row.title) + ' (' + (row.assessorRole === "INSTRUCTOR" ? SIM.escapeHtml(row.dudiName) : "Guru Pembimbing") + ')</div>' +
            '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th style="width:18%">Aspek</th><th>Indikator Unjuk Kerja</th><th style="width:54px">Ya (1)</th><th style="width:62px">Tdk (0)</th></tr></thead><tbody>' +
            row.indicators.map(function (ind, iIdx) {
              var det = latest && latest.detailMap ? latest.detailMap[ind.id] : null;
              return '<tr><td style="text-align:center">' + (iIdx + 1) + '</td><td>' + SIM.escapeHtml(ind.category || "-") + '</td><td>' + SIM.escapeHtml(ind.description) + '</td><td style="text-align:center;font-weight:700">' + (det && det.value === 1 ? "✔" : "") + '</td><td style="text-align:center;font-weight:700">' + (det && det.value === 0 ? "✔" : "") + '</td></tr>';
            }).join("") +
            '<tr style="background:#f8fafc;font-weight:700"><td colspan="3" style="text-align:right">Skor Penugasan Terakhir' + (latest ? (" (#" + latest.taskNumber + " · " + SIM.formatDateId(latest.assessedAt) + ")") : "") + '</td><td colspan="2" style="text-align:center">' + (latest ? (String(latest.score).replace(".", ",") + " (" + SIM.escapeHtml(latest.predicate) + ")") : "Belum Dinilai") + '</td></tr>' +
            '</tbody></table></div>';
        }).join("");
    } else {
      body =
        kopHtml +
        '<div style="text-align:center;margin:8px 0 12px"><div style="font-size:13pt;font-weight:700;text-transform:uppercase">MATRIKS REKAPITULASI MULTI-PENUGASAN PKL</div></div>' +
        metaTable +
        '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th>Tujuan Pembelajaran</th><th>Penilai</th><th>Penugasan 1</th><th>Penugasan 2</th><th>Penugasan 3</th><th>Penugasan 4</th><th>Rerata</th><th>Predikat</th></tr></thead><tbody>' +
        d.detailedRows.map(function (row, idx) {
          function tScore(n) {
            var f = row.tasksDetailed.find(function (t) { return t.taskNumber === n; });
            return f ? (String(f.score).replace(".", ",") + '<div style="font-size:8.5pt;color:#475569">' + f.passedCount + '/' + f.totalIndicators + '</div>') : "—";
          }
          return '<tr><td style="text-align:center">' + (idx + 1) + '</td><td><strong>' + SIM.escapeHtml(row.title) + '</strong></td><td>' + (row.assessorRole === "INSTRUCTOR" ? SIM.escapeHtml(row.dudiName) : "Guru") + '</td>' +
            '<td style="text-align:center">' + tScore(1) + '</td><td style="text-align:center">' + tScore(2) + '</td><td style="text-align:center">' + tScore(3) + '</td><td style="text-align:center">' + tScore(4) + '</td>' +
            '<td style="text-align:center;font-weight:700">' + (row.averageScore !== null ? String(row.averageScore).replace(".", ",") : "—") + '</td>' +
            '<td style="text-align:center">' + SIM.escapeHtml(row.evaluation ? row.evaluation.predicate : "—") + '</td></tr>';
        }).join("") +
        '</tbody></table>';
    }
    return body;
  }

  function render() {
    var s = state.data.consolidation.student;
    root.innerHTML =
      '<div class="print-toolbar no-print">' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<a href="student-detail.html?id=' + encodeURIComponent(s.id) + '" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff">← Kembali</a>' +
          '<strong>Rapor: ' + SIM.escapeHtml(s.name) + '</strong>' +
          '<div class="seg-switch" style="background:rgba(255,255,255,0.2)">' +
            '<button type="button" class="' + (state.mode === "final" ? "active" : "") + '" data-m="final">Daftar Nilai Akhir</button>' +
            '<button type="button" class="' + (state.mode === "observation" ? "active" : "") + '" data-m="observation">Lembar Observasi 0/1</button>' +
            '<button type="button" class="' + (state.mode === "multitask" ? "active" : "") + '" data-m="multitask">Matriks Multi-Tugas</button>' +
          '</div>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-word-stu">📄 Unduh Word (.doc)</button>' +
          '<button type="button" class="btn btn-sm" style="background:#fff;color:#075985" onclick="window.print()">🖨️ Cetak / Simpan PDF A4</button>' +
        '</div>' +
      '</div>' +
      '<div class="a4-sheet">' + buildDocHtml({}) + '</div>';

    root.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { state.mode = this.getAttribute("data-m"); render(); }; });
    document.getElementById("btn-word-stu").onclick = async function () {
      var b = this; b.disabled = true; b.textContent = "Menyiapkan gambar offline...";
      try {
        var c = state.data.consolidation;
        var urls = [state.data.school.letterheadUrl, c.teacher.signatureUrl, (c.placements[0] && c.placements[0].instructorSignatureUrl) || ""];
        var embedded = await SIM.Word.fetchEmbeddedImages(urls);
        SIM.Word.downloadDoc("Rapor_PKL_" + s.nis + "_" + state.mode, buildDocHtml(embedded), { title: "Rapor PKL - " + s.name });
      } finally { b.disabled = false; b.textContent = "📄 Unduh Word (.doc)"; }
    };
  }
})();
