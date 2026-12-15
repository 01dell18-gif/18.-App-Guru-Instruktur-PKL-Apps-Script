/* Laporan Cetak & Word (.doc) Modul Ajar PKL 6 Bulan — report-module.html */
(async function () {
  var root = document.getElementById("app-root");
  var modId = SIM.getQueryParam("id");
  var state = { data: null, showKey: true, showRubric: true };

  if (!modId) { root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">Parameter ID modul tidak ditemukan.</div></div>'; return; }

  root.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Menyiapkan Modul Ajar PKL 6 Bulan...</div></div>';
  try {
    state.data = await SIM.apiCall("getReportModule", { moduleId: modId });
    render();
  } catch (e) { root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div></div>'; }

  function buildDocHtml(embedded) {
    embedded = embedded || {};
    var d = state.data;
    var m = d.module;
    var c = m.content || {};
    var sch = d.school;
    var du = d.dudi || {};
    var kop = SIM.renderPrintLetterhead(sch, embedded[sch.letterheadUrl]);

    function listHtml(arr) {
      return '<ol style="margin:3px 0 8px 18px;padding:0">' + (arr || []).map(function (x) { return '<li>' + SIM.escapeHtml(x) + '</li>'; }).join("") + '</ol>';
    }

    return kop +
      '<div style="text-align:center;margin:8px 0 12px"><div style="font-size:13pt;font-weight:700;text-transform:uppercase">MODUL PERENCANAAN PEMBELAJARAN MENDALAM PKL</div><div style="font-size:11pt;font-weight:700">' + SIM.escapeHtml(m.title) + '</div></div>' +
      '<table class="doc-table"><tbody>' +
        '<tr><td style="width:26%;font-weight:700">Satuan Pendidikan</td><td>' + SIM.escapeHtml(sch.schoolName) + '</td></tr>' +
        '<tr><td style="font-weight:700">Program / Konsentrasi Keahlian</td><td>' + SIM.escapeHtml(m.programKeahlian + " / " + m.concentration) + '</td></tr>' +
        '<tr><td style="font-weight:700">Mitra Dunia Kerja (DUDI)</td><td>' + SIM.escapeHtml(du.name || "-") + (du.address ? " (" + SIM.escapeHtml(du.address) + ")" : "") + '</td></tr>' +
        '<tr><td style="font-weight:700">Instruktur / Guru Pembimbing</td><td>' + SIM.escapeHtml((du.instructorName || "-") + " / " + ((d.teacher && d.teacher.name) || "-")) + '</td></tr>' +
        '<tr><td style="font-weight:700">Fase / Kelas / Alokasi Waktu</td><td>' + SIM.escapeHtml(m.phase + " · " + m.classSemester + " · " + m.duration) + '</td></tr>' +
        '<tr><td style="font-weight:700">Dimensi Profil Lulusan</td><td>' + SIM.escapeHtml((c.dimensiProfilLulusan || []).join(", ")) + '</td></tr>' +
      '</tbody></table>' +

      '<h3 style="margin:10px 0 4px">A. Identifikasi &amp; Desain Pembelajaran</h3>' +
      '<p><strong>Kesiapan Murid:</strong> ' + SIM.escapeHtml(c.kesiapanMurid || "-") + '</p>' +
      '<p><strong>Karakteristik Materi:</strong> ' + SIM.escapeHtml(c.karakteristikMateri || "-") + '</p>' +
      '<p><strong>Praktik Pedagogis:</strong> ' + SIM.escapeHtml(c.praktikPedagogis || "-") + '</p>' +
      '<p><strong>Lingkungan Pembelajaran:</strong> ' + SIM.escapeHtml(c.lingkunganPembelajaran || "-") + '</p>' +
      '<p><strong>Kemitraan &amp; Pemanfaatan Digital:</strong></p>' + listHtml((c.kemitraanPembelajaran || []).concat(c.pemanfaatanDigital || [])) +

      '<h3 style="margin:10px 0 4px">B. Rencana Pelaksanaan Pembelajaran 6 Bulan (24 Minggu)</h3>' +
      '<table class="doc-table"><thead><tr><th style="width:16%">Bulan</th><th style="width:20%">Fokus &amp; Keterkaitan TP</th><th>Kegiatan Utama</th><th style="width:22%">Target Bukti</th></tr></thead><tbody>' +
      (c.rencanaEnamBulan || []).map(function (bl) {
        return '<tr><td><strong>' + SIM.escapeHtml(bl.bulanKe) + '</strong></td><td><strong>' + SIM.escapeHtml(bl.fokusTahap) + '</strong><br><span style="font-size:9pt">' + SIM.escapeHtml(bl.keterkaitanTp || "") + '</span></td><td>' + SIM.escapeHtml(bl.kegiatanUtama) + '</td><td>' + SIM.escapeHtml(bl.targetBukti) + '</td></tr>';
      }).join("") + '</tbody></table>' +

      '<h3 style="margin:10px 0 4px">C. Pengalaman Belajar (Memahami, Mengaplikasi, Merefleksi)</h3>' +
      (c.aktivitasMemahami ? '<p><strong>1. ' + SIM.escapeHtml(c.aktivitasMemahami.judul) + '</strong> (' + SIM.escapeHtml(c.aktivitasMemahami.prinsip) + ')</p>' + listHtml(c.aktivitasMemahami.langkah) : '') +
      (c.aktivitasMengaplikasi ? '<p><strong>2. ' + SIM.escapeHtml(c.aktivitasMengaplikasi.judul) + '</strong> (' + SIM.escapeHtml(c.aktivitasMengaplikasi.prinsip) + ')</p>' + listHtml(c.aktivitasMengaplikasi.langkah) : '') +
      (c.aktivitasMerefleksi ? '<p><strong>3. ' + SIM.escapeHtml(c.aktivitasMerefleksi.judul) + '</strong> (' + SIM.escapeHtml(c.aktivitasMerefleksi.prinsip) + ')</p>' + listHtml(c.aktivitasMerefleksi.langkah) : '') +

      '<div class="page-break page-break-before"></div>' +
      '<h3>Lampiran 1: Asesmen Mandiri (Benar / Salah)</h3>' +
      '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th style="width:20%">Kategori</th><th>Pernyataan</th><th style="width:70px">' + (state.showKey ? "Kunci" : "B / S") + '</th></tr></thead><tbody>' +
      (c.asesmenMandiri || []).map(function (a, i) {
        return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + SIM.escapeHtml(a.category || "-") + '</td><td>' + SIM.escapeHtml(a.statement) + '</td><td style="text-align:center;font-weight:700">' + (state.showKey ? SIM.escapeHtml(a.expectedAnswer) : "") + '</td></tr>';
      }).join("") + '</tbody></table>' +

      '<h3>Lampiran 2: Lembar Kerja (Job Sheet) — ' + SIM.escapeHtml((c.jobSheet && c.jobSheet.namaPekerjaan) || "-") + '</h3>' +
      '<p><strong>Ketentuan K3LH:</strong></p>' + listHtml(c.jobSheet && c.jobSheet.ketentuanK3lh) +
      '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th style="width:28%">Tahap Pekerjaan</th><th>Instruksi &amp; Bukti Kerja</th></tr></thead><tbody>' +
      ((c.jobSheet && c.jobSheet.langkahKerja) || []).map(function (st, i) {
        return '<tr><td style="text-align:center">' + (i + 1) + '</td><td><strong>' + SIM.escapeHtml(st.title) + '</strong></td><td>' + SIM.escapeHtml(st.instruction) + '</td></tr>';
      }).join("") + '</tbody></table>' +

      '<h3>Lampiran 3: Pertanyaan Jurnal Refleksi Murid</h3>' + listHtml(c.jurnalRefleksi) +

      (state.showRubric && c.objectives && c.objectives.length > 0
        ? '<div class="page-break page-break-before"></div><h3>Lampiran 4: Rubrik Observasi Biner (0/1) Terkait Modul</h3>' +
          c.objectives.map(function (o, i) {
            return '<div class="avoid-break" style="margin-bottom:10px"><strong>' + (i + 1) + '. [' + (o.assessorRole === "INSTRUCTOR" ? "DUDI" : "Guru") + '] ' + SIM.escapeHtml(o.title) + '</strong>' +
              '<table class="doc-table"><thead><tr><th style="width:30px">No</th><th>Indikator</th><th style="width:45px">Ya</th><th style="width:45px">Tdk</th></tr></thead><tbody>' +
              (o.indicators || []).map(function (ind, j) { return '<tr><td style="text-align:center">' + (j + 1) + '</td><td>' + SIM.escapeHtml(ind.description) + '</td><td></td><td></td></tr>'; }).join("") +
              '</tbody></table></div>';
          }).join("")
        : '') +

      '<table class="no-border" style="width:100%;margin-top:20px;page-break-inside:avoid"><tr>' +
        '<td style="width:33%;text-align:center;border:0"><div>Mengetahui,<br>Kepala Sekolah</div><div style="height:54px"></div><div><strong><u>' + SIM.escapeHtml(sch.headmasterName || "__________________") + '</u></strong>' + (sch.headmasterNip ? '<br>NIP. ' + SIM.escapeHtml(sch.headmasterNip) : '') + '</div></td>' +
        '<td style="width:33%;text-align:center;border:0"><div>Instruktur DUDI,</div><div style="height:54px"></div><div><strong><u>' + SIM.escapeHtml(du.instructorName || "__________________") + '</u></strong></div></td>' +
        '<td style="width:34%;text-align:center;border:0"><div>' + SIM.escapeHtml(sch.cityName || "Klungkung") + ', ' + SIM.formatDateId(new Date().toISOString()) + '<br>Guru Pembimbing PKL,</div><div style="height:54px"></div><div><strong><u>' + SIM.escapeHtml((d.teacher && d.teacher.name) || "__________________") + '</u></strong></div></td>' +
      '</tr></table>';
  }

  function render() {
    root.innerHTML =
      '<div class="print-toolbar no-print">' +
        '<div class="flex flex-wrap items-center gap-3">' +
          '<a href="modules.html" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff">← Modul Ajar</a>' +
          '<label class="flex items-center gap-1 text-xs" style="cursor:pointer"><input type="checkbox" id="tg-key" ' + (state.showKey ? "checked" : "") + ' style="width:auto"> Tampilkan Kunci B/S</label>' +
          '<label class="flex items-center gap-1 text-xs" style="cursor:pointer"><input type="checkbox" id="tg-rub" ' + (state.showRubric ? "checked" : "") + ' style="width:auto"> Sertakan Lampiran Rubrik 0/1</label>' +
        '</div>' +
        '<div class="flex gap-2">' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-word-mod">📄 Unduh Word (.doc)</button>' +
          '<button type="button" class="btn btn-sm" style="background:#fff;color:#075985" onclick="window.print()">🖨️ Cetak PDF A4</button>' +
        '</div>' +
      '</div>' +
      '<div class="a4-sheet">' + buildDocHtml({}) + '</div>';

    document.getElementById("tg-key").onchange = function () { state.showKey = this.checked; render(); };
    document.getElementById("tg-rub").onchange = function () { state.showRubric = this.checked; render(); };
    document.getElementById("btn-word-mod").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        var emb = await SIM.Word.fetchEmbeddedImages([state.data.school.letterheadUrl]);
        SIM.Word.downloadDoc("Modul_PKL_" + state.data.module.concentration.replace(/\W+/g, "_"), buildDocHtml(emb), { title: state.data.module.title });
      } finally { b.disabled = false; }
    };
  }
})();
