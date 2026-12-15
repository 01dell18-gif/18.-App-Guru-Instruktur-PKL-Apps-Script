/* Laporan Cetak & Word (.doc) Portofolio Murid (Guru & Murid) — report-portfolio.html */
(async function () {
  var root = document.getElementById("app-root");
  var studentId = SIM.getQueryParam("id");

  root.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Menyiapkan Portofolio &amp; Lampiran Bukti Kerja PKL...</div></div>';
  var data;
  try {
    data = await SIM.apiCall("getReportPortfolio", { studentId: studentId }, { portalType: studentId ? "" : "STUDENT" });
    render();
  } catch (e) {
    root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div></div>';
    return;
  }

  function buildDocHtml(embedded) {
    embedded = embedded || {};
    var s = data.student;
    var t = data.teacher;
    var pl = data.placements[0] || {};
    var kop = SIM.renderPrintLetterhead({ letterheadUrl: data.letterheadUrl, schoolName: t.schoolName, schoolAddress: t.schoolAddress }, embedded[data.letterheadUrl]);
    var taskOrder = ["SELF_ASSESSMENT", "JOB_SHEET", "REFLECTION", "PORTFOLIO_BUSINESS"];
    var taskNames = { SELF_ASSESSMENT: "1. Asesmen Mandiri B/S (Memahami)", JOB_SHEET: "2. Lembar Kerja / Job Sheet (Mengaplikasi)", REFLECTION: "3. Jurnal Refleksi Murid (Merefleksi)", PORTFOLIO_BUSINESS: "4. Observasi Alur Bisnis & Peluang Wirausaha (Tahap Akhir)" };

    var photoAttachments = [];
    data.submissions.forEach(function (sub) {
      if (sub.attachmentUrl && /^image\//i.test(sub.attachmentMime || "")) {
        photoAttachments.push(sub);
      }
    });

    function sig(url) {
      if (!url) return '<div style="height:54px"></div>';
      if (embedded[url]) return '<img src="' + embedded[url] + '" style="height:54px;object-fit:contain;margin:4px auto;display:block">';
      return SIM.renderDriveImg(url, { size: "w400", className: "doc-sign-img" });
    }

    var sections = taskOrder.map(function (typeKey) {
      var list = data.submissions.filter(function (x) { return x.taskType === typeKey; });
      if (list.length === 0) return "";
      return '<h3 style="margin:12px 0 4px">' + SIM.escapeHtml(taskNames[typeKey]) + '</h3>' +
        list.map(function (sub) {
          var p = sub.payload || {};
          var inner = "";
          if (typeKey === "SELF_ASSESSMENT") {
            inner = '<table class="doc-table"><thead><tr><th style="width:28px">No</th><th>Pernyataan</th><th style="width:72px">Jawaban</th></tr></thead><tbody>' +
              (p.items || []).map(function (it, i) { return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + SIM.escapeHtml(it.statement) + '</td><td style="text-align:center;font-weight:700">' + SIM.escapeHtml(it.answer) + '</td></tr>'; }).join("") + '</tbody></table>';
          } else if (typeKey === "JOB_SHEET") {
            inner = '<table class="doc-table"><tbody>' +
              '<tr><td style="width:26%;font-weight:700">Brief / Instruksi Kerja</td><td>' + SIM.escapeHtml(p.briefSummary || "-") + '</td></tr>' +
              '<tr><td style="font-weight:700">Alat &amp; Perangkat</td><td>' + SIM.escapeHtml(p.toolsUsed || "-") + '</td></tr>' +
              '<tr><td style="font-weight:700">Tahapan Kerja &amp; Hasil</td><td>' + SIM.escapeHtml(p.workStepsResult || "-") + '</td></tr>' +
              (p.challengesAndSolution ? '<tr><td style="font-weight:700">Kendala &amp; Solusi</td><td>' + SIM.escapeHtml(p.challengesAndSolution) + '</td></tr>' : '') +
              '</tbody></table>';
          } else if (typeKey === "REFLECTION") {
            inner = '<table class="doc-table"><tbody>' +
              (p.answers || []).map(function (qa, i) { return '<tr><td style="width:36%;font-weight:700">' + (i + 1) + '. ' + SIM.escapeHtml(qa.question) + '</td><td>' + SIM.escapeHtml(qa.answer) + '</td></tr>'; }).join("") + '</tbody></table>';
          } else {
            inner = '<table class="doc-table"><tbody>' +
              '<tr><td style="width:28%;font-weight:700">Observasi Alur Bisnis DUDI</td><td>' + SIM.escapeHtml(p.businessFlowObservation || "-") + '</td></tr>' +
              (p.teamAndSopNotes ? '<tr><td style="font-weight:700">Tim, POS &amp; Budaya Kerja</td><td>' + SIM.escapeHtml(p.teamAndSopNotes) + '</td></tr>' : '') +
              '<tr><td style="font-weight:700">Ringkasan Portofolio Karya</td><td>' + SIM.escapeHtml(p.portfolioSummary || "-") + '</td></tr>' +
              '<tr><td style="font-weight:700">Peluang Wirausaha</td><td>' + SIM.escapeHtml(p.entrepreneurshipIdea || "-") + '</td></tr>' +
              '</tbody></table>';
          }
          return '<div class="avoid-break" style="margin-bottom:10px"><div style="font-size:10.5pt"><strong>' + SIM.escapeHtml(sub.title) + '</strong> (' + SIM.formatDateId(sub.workDate) + ' · Status: ' + SIM.escapeHtml(sub.status) + ')</div>' + inner +
            (sub.evidenceUrl ? '<div style="font-size:9.5pt">Tautan Bukti: ' + SIM.escapeHtml(sub.evidenceUrl) + '</div>' : '') +
            (sub.attachmentUrl && !/^image\//i.test(sub.attachmentMime || "") ? '<div style="font-size:9.5pt">Lampiran Dokumen Drive: ' + SIM.escapeHtml(sub.attachmentName) + ' (' + SIM.escapeHtml(sub.attachmentUrl) + ')</div>' : '') +
            '</div>';
        }).join("");
    }).join("");

    /* INVARIAN Catatan.md: Lampiran Foto Bukti Kerja di halaman baru; Lampiran Logbook disembunyikan bila kosong! */
    var photoAppendix = photoAttachments.length > 0
      ? '<div class="page-break page-break-before"></div><h3>Lampiran Dokumentasi Foto Bukti Kerja PKL</h3>' +
        photoAttachments.map(function (sub, idx) {
          var imgHtml = embedded[sub.attachmentUrl]
            ? '<img src="' + embedded[sub.attachmentUrl] + '" style="max-width:100%;max-height:110mm;object-fit:contain;border:1px solid #cbd5e1;margin:6px auto;display:block">'
            : SIM.renderDriveImg(sub.attachmentUrl, { size: "w1200", style: "max-width:100%;max-height:110mm;object-fit:contain;border:1px solid #cbd5e1;margin:6px auto;display:block" });
          return '<div class="avoid-break" style="margin-bottom:14px;text-align:center"><div style="font-weight:700;font-size:10pt">Foto ' + (idx + 1) + ': ' + SIM.escapeHtml(sub.title) + ' (' + SIM.formatDateId(sub.workDate) + ')</div>' + imgHtml + '</div>';
        }).join("")
      : "";

    var logbookAppendix = data.logbooks.length > 0
      ? '<div class="page-break page-break-before"></div><h3>Lampiran Jurnal Kegiatan Harian (Logbook PKL)</h3>' +
        '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th style="width:16%">Tanggal</th><th style="width:24%">Kegiatan</th><th>Uraian &amp; Refleksi</th></tr></thead><tbody>' +
        data.logbooks.map(function (l, i) {
          return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + SIM.formatDateId(l.activityDate) + '</td><td><strong>' + SIM.escapeHtml(l.title) + '</strong></td><td>' + SIM.escapeHtml(l.description) + (l.reflection ? '<br><em>Refleksi: ' + SIM.escapeHtml(l.reflection) + '</em>' : '') + '</td></tr>';
        }).join("") + '</tbody></table>'
      : "";

    return kop +
      '<div style="text-align:center;margin:8px 0 12px"><div style="font-size:13pt;font-weight:700;text-transform:uppercase">PORTOFOLIO &amp; BUKTI KARYA PRAKTIK KERJA LAPANGAN (PKL)</div><div style="font-size:10pt">Panduan Mata Pelajaran PKL SMK (Revisi 2026)</div></div>' +
      '<table class="doc-table"><tbody>' +
        '<tr><td style="width:24%;font-weight:700">Nama Murid / NIS</td><td><strong>' + SIM.escapeHtml(s.name) + '</strong> / ' + SIM.escapeHtml(s.nis) + '</td></tr>' +
        '<tr><td style="font-weight:700">Kelas / Konsentrasi</td><td>' + SIM.escapeHtml(s.className + " / " + s.concentration) + '</td></tr>' +
        '<tr><td style="font-weight:700">Mitra DUDI / Instruktur</td><td>' + SIM.escapeHtml(data.placements.map(function (p) { return p.dudiName + " (" + p.instructorName + ")"; }).join("; ") || "-") + '</td></tr>' +
        '<tr><td style="font-weight:700">Guru Pembimbing</td><td>' + SIM.escapeHtml(t.name) + '</td></tr>' +
      '</tbody></table>' +
      (sections || '<p><em>Belum ada tugas Panduan 2026 yang dikirimkan.</em></p>') +
      '<table class="no-border" style="width:100%;margin-top:20px;page-break-inside:avoid"><tr>' +
        '<td style="width:33%;text-align:center;border:0"><div>Murid Peserta PKL,</div>' + sig(s.signatureUrl) + '<div><strong><u>' + SIM.escapeHtml(s.name) + '</u></strong><br>NIS. ' + SIM.escapeHtml(s.nis) + '</div></td>' +
        '<td style="width:33%;text-align:center;border:0"><div>Instruktur DUDI,</div>' + sig(pl.instructorSignatureUrl) + '<div><strong><u>' + SIM.escapeHtml(pl.instructorName || "__________________") + '</u></strong></div></td>' +
        '<td style="width:34%;text-align:center;border:0"><div>' + SIM.escapeHtml(data.config.cityName || "Klungkung") + ', ' + SIM.formatDateId(new Date().toISOString()) + '<br>Guru Pembimbing,</div>' + sig(t.signatureUrl) + '<div><strong><u>' + SIM.escapeHtml(t.name) + '</u></strong></div></td>' +
      '</tr></table>' +
      photoAppendix +
      logbookAppendix;
  }

  function render() {
    root.innerHTML =
      '<div class="print-toolbar no-print">' +
        '<div class="flex items-center gap-2">' +
          '<a href="' + (studentId ? ("student-detail.html?id=" + encodeURIComponent(studentId)) : "portal-murid.html") + '" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff">← Kembali</a>' +
          '<strong>Portofolio: ' + SIM.escapeHtml(data.student.name) + '</strong>' +
        '</div>' +
        '<div class="flex gap-2">' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-word-port">📄 Unduh Word (.doc)</button>' +
          '<button type="button" class="btn btn-sm" style="background:#fff;color:#075985" onclick="window.print()">🖨️ Cetak PDF A4</button>' +
        '</div>' +
      '</div>' +
      '<div class="a4-sheet">' + buildDocHtml({}) + '</div>';

    document.getElementById("btn-word-port").onclick = async function () {
      var b = this; b.disabled = true; b.textContent = "Menyematkan gambar offline...";
      try {
        var urls = [data.letterheadUrl, data.student.signatureUrl, data.teacher.signatureUrl, (data.placements[0] && data.placements[0].instructorSignatureUrl) || ""];
        data.submissions.forEach(function (sub) { if (sub.attachmentUrl && /^image\//i.test(sub.attachmentMime || "")) urls.push(sub.attachmentUrl); });
        var emb = await SIM.Word.fetchEmbeddedImages(urls);
        SIM.Word.downloadDoc("Portofolio_PKL_" + data.student.nis, buildDocHtml(emb), { title: "Portofolio PKL - " + data.student.name });
      } finally { b.disabled = false; b.textContent = "📄 Unduh Word (.doc)"; }
    };
  }
})();
