/* Halaman Konfigurasi KKM & Penilaian — settings.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "settings", title: "Konfigurasi KKM & Penilaian" });
  if (!shell) return;

  async function load() {
    shell.contentEl.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Memuat konfigurasi penilaian...</div></div>';
    try {
      var res = await SIM.apiCall("getConfig", {});
      render(res);
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function render(data) {
    var cfg = data.config;
    var sch = data.school;
    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Konfigurasi KKM &amp; Rumus Penilaian</h1><div class="text-sm text-muted">Menyimpan perubahan akan otomatis menghitung ulang skor dan predikat pada seluruh penilaian bimbingan Anda.</div></div>' +
      '</div>' +

      '<div class="grid grid-2">' +
        '<div class="card">' +
          '<h2 class="text-lg mb-4">Parameter Ketuntasan &amp; Agregasi</h2>' +
          '<form id="cfg-form">' +
            '<div class="grid grid-2">' +
              '<div class="field-group"><label class="field-label">Nilai KKM Minimal (1–100) *</label><input type="number" id="c-kkm" min="1" max="100" step="0.5" value="' + cfg.minPassingScore + '" required></div>' +
              '<div class="field-group"><label class="field-label">Ambang Tindak Lanjut (Opsional)</label><input type="number" id="c-tl" min="1" max="100" step="0.5" placeholder="Kosong = sama dengan KKM" value="' + (cfg.followUpThreshold !== null && cfg.followUpThreshold !== undefined ? cfg.followUpThreshold : "") + '"></div>' +
            '</div>' +
            '<div class="field-group"><label class="field-label">Mode Predikat Rapor</label>' +
              '<select id="c-pred">' +
                '<option value="KOMPETEN_BK" ' + (cfg.predicateMode === "KOMPETEN_BK" ? "selected" : "") + '>Kompeten / Belum Kompeten (Standar Panduan 2026)</option>' +
                '<option value="PREDIKAT_4_LEVEL" ' + (cfg.predicateMode === "PREDIKAT_4_LEVEL" ? "selected" : "") + '>4 Level (Sangat Baik ≥91, Baik ≥81, Cukup ≥KKM, Perlu Bimbingan)</option>' +
              '</select></div>' +
            '<div class="field-group"><label class="field-label">Mode Agregasi Nilai Akhir Lintas TP</label>' +
              '<select id="c-agg">' +
                '<option value="WEIGHTED" ' + (cfg.aggregationMode === "WEIGHTED" ? "selected" : "") + '>Rata-rata Berbobot (WEIGHTED — sesuai bobot per TP)</option>' +
                '<option value="AVERAGE" ' + (cfg.aggregationMode === "AVERAGE" ? "selected" : "") + '>Rata-rata Sederhana (AVERAGE — semua TP setara)</option>' +
              '</select></div>' +
            '<div class="field-group"><label class="field-label">Mode Pembulatan Skor</label>' +
              '<select id="c-round">' +
                '<option value="ONE_DECIMAL" ' + (cfg.roundingMode === "ONE_DECIMAL" ? "selected" : "") + '>1 Desimal (contoh: 87,5 — presisi tanpa pembulatan ganda)</option>' +
                '<option value="INTEGER" ' + (cfg.roundingMode === "INTEGER" ? "selected" : "") + '>Bilangan Bulat (contoh: 88)</option>' +
              '</select></div>' +
            (data.isAdmin
              ? '<div class="alert alert-warning mb-4"><label class="flex items-center gap-2 text-xs font-bold" style="cursor:pointer"><input type="checkbox" id="c-apply-all" style="width:auto"> Terapkan standar KKM &amp; rumus ini sebagai bawaan sekolah ke SELURUH Guru Pembimbing</label></div>'
              : '') +
            '<button type="submit" class="btn btn-primary" id="btn-save-cfg">💾 Simpan &amp; Hitung Ulang Nilai</button>' +
          '</form>' +
          '<div class="mt-4 p-3" style="background:#f8fbfe;border:1px solid #cbd5e1;border-radius:12px">' +
            '<div class="text-xs font-bold mb-2" style="color:#075985">🧪 Simulator Predikat &amp; Pembulatan Live (Pratinjau Sebelum Simpan)</div>' +
            '<div id="cfg-sim-box" class="flex flex-wrap gap-2"></div>' +
          '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-header"><h2 class="text-lg">Identitas &amp; Kop Sekolah (Read-Only)</h2>' + (data.isAdmin ? '<a href="admin-system.html" class="btn btn-outline btn-xs">Ubah di Sistem →</a>' : '') + '</div>' +
          '<div class="text-sm mb-3">' +
            '<div><strong>Nama Sekolah:</strong> ' + SIM.escapeHtml(sch.schoolName) + '</div>' +
            '<div class="mt-1"><strong>Alamat:</strong> ' + SIM.escapeHtml(sch.schoolAddress || "-") + '</div>' +
            '<div class="mt-1"><strong>Kota &amp; Tahun Ajaran:</strong> ' + SIM.escapeHtml(sch.cityName) + ' · ' + SIM.escapeHtml(sch.academicYear) + '</div>' +
            '<div class="mt-1"><strong>Kepala Sekolah:</strong> ' + SIM.escapeHtml(sch.headmasterName || "-") + (sch.headmasterNip ? ' (NIP. ' + SIM.escapeHtml(sch.headmasterNip) + ')' : '') + '</div>' +
          '</div>' +
          '<div class="text-xs font-bold text-subtle mb-2">Pratinjau Kop Surat Resmi:</div>' +
          '<div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px;background:#fff">' + SIM.renderPrintLetterhead(sch) + '</div>' +
        '</div>' +
      '</div>';

    function updateSimulator() {
      var kkm = Number(document.getElementById("c-kkm").value) || 70;
      var tlRaw = document.getElementById("c-tl").value.trim();
      var tl = tlRaw ? Number(tlRaw) : kkm;
      var pred = document.getElementById("c-pred").value;
      var rnd = document.getElementById("c-round").value;
      var samples = [94.6, 84.4, 73.5, 66.7];
      var html = samples.map(function (raw) {
        var sc = rnd === "INTEGER" ? Math.round(raw) : (Math.round(raw * 10) / 10);
        var label = sc < kkm ? (pred === "PREDIKAT_4_LEVEL" ? "Perlu Bimbingan" : "Belum Kompeten")
          : (pred === "PREDIKAT_4_LEVEL" ? (sc >= 91 ? "Sangat Baik" : (sc >= 81 ? "Baik" : "Cukup")) : "Kompeten");
        var cls = sc < kkm ? "badge-red" : (sc < tl ? "badge-amber" : "badge-emerald");
        return '<span class="badge ' + cls + '">' + String(sc).replace(".", ",") + ' → ' + label + (sc < tl ? ' (TL)' : '') + '</span>';
      }).join("");
      document.getElementById("cfg-sim-box").innerHTML = html;
    }
    ["c-kkm", "c-tl", "c-pred", "c-round"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", updateSimulator);
      document.getElementById(id).addEventListener("change", updateSimulator);
    });
    updateSimulator();

    document.getElementById("cfg-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById("btn-save-cfg");
      btn.disabled = true; btn.textContent = "Menyimpan & merekalkulasi...";
      try {
        var r = await SIM.apiCall("updateConfig", {
          minPassingScore: Number(document.getElementById("c-kkm").value),
          followUpThreshold: document.getElementById("c-tl").value.trim(),
          predicateMode: document.getElementById("c-pred").value,
          aggregationMode: document.getElementById("c-agg").value,
          roundingMode: document.getElementById("c-round").value,
          applyToAllTeachers: data.isAdmin && document.getElementById("c-apply-all").checked
        });
        SIM.toast("Konfigurasi disimpan" + (r.appliedToAll ? " & diterapkan ke semua guru!" : "!"), "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; btn.textContent = "💾 Simpan & Hitung Ulang Nilai"; }
    };
  }

  load();
})();
