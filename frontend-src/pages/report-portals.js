/* Cetak & Word (.doc) Daftar Tabel Landscape & Kartu Potong Portal Login — report-portals.html */
(async function () {
  var root = document.getElementById("app-root");
  var state = {
    layout: SIM.getQueryParam("layout") || "cards",
    type: SIM.getQueryParam("type") || "students",
    domainOverride: "",
    data: null
  };

  root.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Menyiapkan daftar &amp; kartu login portal...</div></div>';
  try {
    state.data = await SIM.apiCall("getPortalsDirectory", {
      teacherId: SIM.getQueryParam("teacherId"),
      className: SIM.getQueryParam("className"),
      concentration: SIM.getQueryParam("concentration"),
      status: SIM.getQueryParam("status") || "ALL",
      q: SIM.getQueryParam("q")
    });
    state.domainOverride = state.data.school.portalBaseUrl || "";
    render();
  } catch (e) {
    root.innerHTML = '<div style="padding:32px"><div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div></div>';
  }

  function resolveUrl(relPath) {
    var base = (state.domainOverride || "").trim().replace(/\/+$/, "");
    if (base) return base + "/" + relPath.replace(/^\/+/, "");
    return SIM.buildPortalAbsoluteUrl(relPath, state.data.school);
  }

  function buildDocHtml(embedded) {
    embedded = embedded || {};
    var d = state.data;
    var sch = d.school;
    var kop = SIM.renderPrintLetterhead({ letterheadUrl: sch.letterheadUrl, schoolName: sch.name, schoolAddress: sch.address }, embedded[sch.letterheadUrl]);

    if (state.layout === "table") {
      if (state.type === "dudis") {
        return kop +
          '<div style="text-align:center;margin:6px 0 10px"><strong style="font-size:12.5pt">DAFTAR AKSES PORTAL INSTRUKTUR DUDI — ' + SIM.escapeHtml(sch.name) + '</strong></div>' +
          '<table class="doc-table"><thead><tr><th style="width:28px">No</th><th>Mitra DUDI</th><th>Instruktur</th><th>Guru Pembimbing</th><th>PIN 6-Digit</th><th>Magic Link Portal</th></tr></thead><tbody>' +
          d.dudis.map(function (du, i) {
            return '<tr><td style="text-align:center">' + (i + 1) + '</td><td><strong>' + SIM.escapeHtml(du.name) + '</strong></td><td>' + SIM.escapeHtml(du.instructorName) + '</td><td>' + SIM.escapeHtml(du.teacherName) + '</td><td style="text-align:center;font-weight:700;font-family:monospace">' + SIM.escapeHtml(du.accessPin) + '</td><td style="font-size:9pt;word-break:break-all">' + SIM.escapeHtml(resolveUrl(du.portalPath)) + '</td></tr>';
          }).join("") + '</tbody></table>';
      }
      return kop +
        '<div style="text-align:center;margin:6px 0 10px"><strong style="font-size:12.5pt">DAFTAR AKSES PORTAL MURID PKL — ' + SIM.escapeHtml(sch.name) + '</strong></div>' +
        '<table class="doc-table"><thead><tr><th style="width:28px">No</th><th>NIS</th><th>Nama Murid</th><th>Kelas</th><th>Penempatan DUDI</th><th>PIN 6-Digit</th><th>Tautan Portal Murid</th></tr></thead><tbody>' +
        d.students.map(function (s, i) {
          return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + SIM.escapeHtml(s.nis) + '</td><td><strong>' + SIM.escapeHtml(s.name) + '</strong></td><td>' + SIM.escapeHtml(s.className) + '</td><td>' + SIM.escapeHtml(s.rotationSummary) + '</td><td style="text-align:center;font-weight:700;font-family:monospace">' + SIM.escapeHtml(s.portalPin) + '</td><td style="font-size:9pt;word-break:break-all">' + SIM.escapeHtml(resolveUrl(s.portalPath)) + '</td></tr>';
        }).join("") + '</tbody></table>';
    }

    // Mode Kartu Siap Potong (2 kolom Portrait)
    var cards = state.type === "dudis"
      ? d.dudis.map(function (du) {
          return '<td style="width:50%;padding:8px;border:1.5px dashed #475569;vertical-align:top">' +
            '<div style="font-size:9pt;color:#075985;font-weight:700;text-transform:uppercase">KARTU AKSES PORTAL INSTRUKTUR DUDI</div>' +
            '<div style="font-size:11pt;font-weight:700;margin:2px 0">' + SIM.escapeHtml(du.name) + '</div>' +
            '<div style="font-size:9.5pt">Instruktur: <strong>' + SIM.escapeHtml(du.instructorName) + '</strong> · Guru: ' + SIM.escapeHtml(du.teacherName) + '</div>' +
            '<div style="margin:6px 0;padding:5px 8px;background:#f0f9ff;border:1px solid #0369a1;font-size:11pt">PIN 6-Digit: <strong style="font-family:monospace;font-size:13pt;letter-spacing:2px">' + SIM.escapeHtml(du.accessPin) + '</strong></div>' +
            '<div style="font-size:8.5pt;word-break:break-all">Link: ' + SIM.escapeHtml(resolveUrl(du.portalPath)) + '</div>' +
          '</td>';
        })
      : d.students.map(function (s) {
          return '<td style="width:50%;padding:8px;border:1.5px dashed #475569;vertical-align:top">' +
            '<div style="font-size:9pt;color:#047857;font-weight:700;text-transform:uppercase">KARTU AKSES PORTAL MURID PKL · ' + SIM.escapeHtml(sch.name) + '</div>' +
            '<div style="font-size:11pt;font-weight:700;margin:2px 0">' + SIM.escapeHtml(s.name) + '</div>' +
            '<div style="font-size:9.5pt">Kelas: ' + SIM.escapeHtml(s.className) + ' · DUDI: ' + SIM.escapeHtml(s.rotationSummary) + '</div>' +
            '<div style="margin:6px 0;padding:5px 8px;background:#ecfdf5;border:1px solid #059669;font-size:10.5pt">NIS: <strong style="font-family:monospace">' + SIM.escapeHtml(s.nis) + '</strong> &nbsp;|&nbsp; PIN: <strong style="font-family:monospace;font-size:13pt;letter-spacing:2px">' + SIM.escapeHtml(s.portalPin) + '</strong></div>' +
            '<div style="font-size:8.5pt;word-break:break-all">Link: ' + SIM.escapeHtml(resolveUrl(s.portalPath)) + '</div>' +
          '</td>';
        });

    var rowsHtml = "";
    for (var i = 0; i < cards.length; i += 2) {
      rowsHtml += '<tr style="page-break-inside:avoid">' + cards[i] + (cards[i + 1] || '<td style="width:50%;border:0"></td>') + '</tr>';
    }
    return '<div style="text-align:center;margin-bottom:8px"><strong style="font-size:12pt">KARTU LOGIN PORTAL ' + (state.type === "dudis" ? "INSTRUKTUR DUDI" : "MURID PKL") + ' — ' + SIM.escapeHtml(sch.name) + ' (SIAP POTONG)</strong></div>' +
      '<table style="width:100%;border-collapse:separate;border-spacing:6px">' + rowsHtml + '</table>';
  }

  function render() {
    var isLand = state.layout === "table";
    var orientStyle = document.getElementById("print-page-orient");
    if (!orientStyle) {
      orientStyle = document.createElement("style");
      orientStyle.id = "print-page-orient";
      document.head.appendChild(orientStyle);
    }
    orientStyle.textContent = "@media print { @page { size: A4 " + (isLand ? "landscape" : "portrait") + "; margin: 10mm; } }";
    root.innerHTML =
      '<div class="print-toolbar no-print">' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<a href="portals.html" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff">← Portal</a>' +
          '<select id="rp-type" style="width:auto;padding:5px 10px;font-size:12px"><option value="students" ' + (state.type === "students" ? "selected" : "") + '>Portal Murid</option><option value="dudis" ' + (state.type === "dudis" ? "selected" : "") + '>Portal Instruktur DUDI</option></select>' +
          '<select id="rp-lay" style="width:auto;padding:5px 10px;font-size:12px"><option value="cards" ' + (state.layout === "cards" ? "selected" : "") + '>Kartu Potong (Portrait)</option><option value="table" ' + (state.layout === "table" ? "selected" : "") + '>Tabel Rekap (Landscape)</option></select>' +
          '<input type="url" id="rp-dom" value="' + SIM.escapeHtml(state.domainOverride) + '" placeholder="Override Domain Hosting (opsional)" style="width:240px;padding:5px 10px;font-size:12px">' +
        '</div>' +
        '<div class="flex gap-2">' +
          '<button type="button" class="btn btn-emerald btn-sm" id="btn-word-rp">📄 Unduh Word (.doc)</button>' +
          '<button type="button" class="btn btn-sm" style="background:#fff;color:#075985" onclick="window.print()">🖨️ Cetak PDF</button>' +
        '</div>' +
      '</div>' +
      '<div class="a4-sheet ' + (isLand ? "landscape" : "") + '">' + buildDocHtml({}) + '</div>';

    document.getElementById("rp-type").onchange = function () { state.type = this.value; render(); };
    document.getElementById("rp-lay").onchange = function () { state.layout = this.value; render(); };
    document.getElementById("rp-dom").onchange = function () { state.domainOverride = this.value.trim(); render(); };
    document.getElementById("btn-word-rp").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        var emb = isLand ? await SIM.Word.fetchEmbeddedImages([state.data.school.letterheadUrl]) : {};
        SIM.Word.downloadDoc("Portal_" + state.type + "_" + state.layout, buildDocHtml(emb), { landscape: isLand, title: "Akses Portal PKL" });
      } finally { b.disabled = false; }
    };
  }
})();
