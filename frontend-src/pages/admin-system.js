/* Halaman Pengaturan Sistem, Branding Drive, Koneksi GAS & Reset Aman — admin-system.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "admin-system", title: "Pengaturan Sistem & Reset", requireAdmin: true, skeleton: "detail" });
  if (!shell) return;

  var state = { data: null, resetPrev: null, pendingLogoDataUri: null, pendingKopDataUri: null };

  async function load() {
    if (!state.data) shell.contentEl.innerHTML = SIM.skeletonHtml("detail");
    SIM.setSyncing(true);
    try {
      var batch = await SIM.batchCall([
        { id: "settings", action: "adminGetSystemSettings", payload: {} },
        { id: "reset", action: "adminGetResetPreview", payload: {} }
      ]);
      if (!batch.byId.settings || !batch.byId.settings.ok) throw new Error((batch.byId.settings && batch.byId.settings.error) || "Gagal memuat pengaturan.");
      if (!batch.byId.reset || !batch.byId.reset.ok) throw new Error((batch.byId.reset && batch.byId.reset.error) || "Gagal memuat pratinjau reset.");
      state.data = batch.byId.settings.data;
      state.resetPrev = batch.byId.reset.data;
      state.pendingLogoDataUri = null;
      state.pendingKopDataUri = null;
      render();
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    } finally {
      SIM.setSyncing(false);
    }
  }

  function render() {
    var s = state.data.settings;
    var def = state.data.defaults;
    var rp = state.resetPrev;

    shell.contentEl.innerHTML =
      '<div class="card-header"><div><h1 class="text-2xl">Pengaturan Sistem, Branding &amp; Reset Aman</h1><div class="text-sm text-muted">Atur identitas sekolah, Logo &amp; Kop Surat Google Drive, kebijakan Portal Murid, koneksi Google Apps Script, serta Reset Data Sekolah.</div></div></div>' +

      '<form id="sys-form">' +
        '<div class="grid grid-2 mb-4">' +
          '<div class="card">' +
            '<h2 class="text-lg mb-3">1. Identitas &amp; Kepala Sekolah</h2>' +
            '<div class="field-group"><label class="field-label">Nama Sekolah *</label><input type="text" id="sy-name" required value="' + SIM.escapeHtml(s.schoolName) + '"></div>' +
            '<div class="field-group"><label class="field-label">Alamat Lengkap Sekolah</label><textarea id="sy-addr" rows="2">' + SIM.escapeHtml(s.schoolAddress) + '</textarea></div>' +
            '<div class="grid grid-2">' +
              '<div class="field-group"><label class="field-label">Kota / Kabupaten (Titimangsa)</label><input type="text" id="sy-city" value="' + SIM.escapeHtml(s.cityName) + '"></div>' +
              '<div class="field-group"><label class="field-label">Tahun Ajaran Aktif</label><input type="text" id="sy-ay" value="' + SIM.escapeHtml(s.academicYear) + '"></div>' +
            '</div>' +
            '<div class="grid grid-2">' +
              '<div class="field-group"><label class="field-label">Nama Kepala Sekolah</label><input type="text" id="sy-hm" value="' + SIM.escapeHtml(s.headmasterName) + '"></div>' +
              '<div class="field-group"><label class="field-label">NIP Kepala Sekolah</label><input type="text" id="sy-hmnip" value="' + SIM.escapeHtml(s.headmasterNip) + '"></div>' +
            '</div>' +
          '</div>' +

          '<div class="card">' +
            '<h2 class="text-lg mb-3">2. Kebijakan Portal, Audit &amp; Hosting</h2>' +
            '<div class="field-group"><label class="field-label">Domain Hosting Frontend Portal (GitHub Pages / G-Sites)</label><input type="url" id="sy-pbase" placeholder="https://username.github.io/sim-nilai-pkl" value="' + SIM.escapeHtml(s.portalBaseUrl) + '"><div class="field-hint">Dipakai otomatis saat mencetak Kartu Login &amp; mengirim tautan WhatsApp.</div></div>' +
            '<div class="field-group"><label class="field-label">Maksimum Log Audit Disimpan (10–500)</label><input type="number" id="sy-audit" min="10" max="500" value="' + s.auditLogMaxCount + '"></div>' +
            '<div class="field-group">' +
              '<label class="flex items-center gap-2 text-sm font-bold mb-2" style="cursor:pointer"><input type="checkbox" id="sy-pen" ' + (s.studentPortalEnabled ? "checked" : "") + ' style="width:auto"> Aktifkan Portal Murid (Login NIS + PIN)</label>' +
              '<label class="flex items-center gap-2 text-sm font-bold" style="cursor:pointer"><input type="checkbox" id="sy-pinter" ' + (s.studentPortalShowInterimScore ? "checked" : "") + ' style="width:auto"> Izinkan Murid melihat nilai sementara sebelum rapor difinalisasi</label>' +
            '</div>' +
            '<div class="p-3" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px">' +
              '<div class="text-xs font-bold mb-1" style="color:#075985">Infrastruktur Google Workspace Terhubung</div>' +
              '<div class="text-xs text-muted">Spreadsheet ID: <code class="font-mono">' + SIM.escapeHtml(def.spreadsheetId) + '</code></div>' +
              '<div class="text-xs text-muted">Folder Upload Drive: <code class="font-mono">' + SIM.escapeHtml(def.uploadFolderId) + '</code></div>' +
              '<div class="mt-2 flex flex-wrap gap-2">' +
                '<button type="button" class="btn btn-outline btn-xs" id="btn-cfg-gas-sys">⚙️ Ubah / Uji URL /exec Apps Script</button>' +
                '<button type="button" class="btn btn-outline btn-xs" id="btn-seed-demo">🌱 Muat Data Contoh (Jika DB Kosong)</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="card mb-4">' +
          '<h2 class="text-lg mb-3">3. Logo &amp; Kop Surat Resmi (Google Drive / Upload Langsung)</h2>' +
          '<div class="grid grid-2">' +
            '<div>' +
              '<div class="field-group"><label class="field-label">URL Logo Sekolah (Link Google Drive / HTTPS / NONE)</label><input type="text" id="sy-logo" value="' + SIM.escapeHtml(s.logoUrl) + '"></div>' +
              '<div class="flex flex-wrap gap-2 mb-3">' +
                '<label class="btn btn-outline btn-xs" style="cursor:pointer">📤 Unggah Logo ke Drive<input type="file" id="up-logo" accept="image/png,image/jpeg,image/webp" style="display:none"></label>' +
                '<button type="button" class="btn btn-outline btn-xs" id="rst-logo">↺ Default Sekolah</button>' +
                '<button type="button" class="btn btn-ghost btn-xs" id="off-logo">Nonaktifkan</button>' +
              '</div>' +
              '<div id="prev-logo" style="padding:10px;border:1px solid #cbd5e1;border-radius:10px;display:inline-flex;background:#fff">' + SIM.renderBrandLogo(s.logoUrl, 56) + '</div>' +
            '</div>' +
            '<div>' +
              '<div class="field-group"><label class="field-label">URL Kop Surat Resmi (Link Google Drive / HTTPS / NONE)</label><input type="text" id="sy-kop" value="' + SIM.escapeHtml(s.letterheadUrl) + '"></div>' +
              '<div class="flex flex-wrap gap-2 mb-3">' +
                '<label class="btn btn-outline btn-xs" style="cursor:pointer">📤 Unggah Kop ke Drive<input type="file" id="up-kop" accept="image/png,image/jpeg,image/webp" style="display:none"></label>' +
                '<button type="button" class="btn btn-outline btn-xs" id="rst-kop">↺ Default Sekolah</button>' +
                '<button type="button" class="btn btn-ghost btn-xs" id="off-kop">Gunakan Teks Saja</button>' +
              '</div>' +
              '<div id="prev-kop" style="padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#fff">' + SIM.renderPrintLetterhead(s) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="mt-4"><button type="submit" class="btn btn-primary btn-lg" id="btn-save-sys">💾 Simpan Seluruh Pengaturan Sistem</button></div>' +
        '</div>' +
      '</form>' +

      '<div class="card" style="border:2px solid #fda4af;background:#fff1f2">' +
        '<h2 class="text-lg mb-2" style="color:#9f1239">⚠️ Zona Bahaya: Reset Data Sekolah (Ganti Tahun Ajaran)</h2>' +
        '<p class="text-sm" style="color:#881337;margin:0 0 12px">Menghapus seluruh data operasional PKL (Murid, DUDI, Penempatan, Rubrik, Nilai, Modul, Logbook, Tugas, Akun Guru Non-Admin). <strong>Akun Administrator (' + rp.willPreserve.adminAccounts.length + '), Konfigurasi KKM Admin, &amp; Pengaturan Sistem (Logo/Kop/AI) SELALU DIPERTAHANKAN UTUH.</strong></p>' +
        '<div class="flex flex-wrap gap-2 mb-3 text-xs">' +
          '<span class="badge badge-red">Guru Non-Admin: ' + rp.willDelete.teachersNonAdmin + '</span>' +
          '<span class="badge badge-red">Murid: ' + rp.willDelete.students + '</span>' +
          '<span class="badge badge-red">DUDI: ' + rp.willDelete.dudis + '</span>' +
          '<span class="badge badge-red">Penilaian: ' + rp.willDelete.assessments + '</span>' +
          '<span class="badge badge-red">Modul: ' + rp.willDelete.teachingModules + '</span>' +
          '<span class="badge badge-amber">Master DB: ' + rp.willDelete.masterStudents + ' murid / ' + rp.willDelete.masterDudis + ' DUDI</span>' +
        '</div>' +
        '<button type="button" class="btn btn-danger" id="btn-open-reset">🗑 Jalankan Reset Data Sekolah Aman...</button>' +
      '</div>';

    document.getElementById("btn-cfg-gas-sys").onclick = function () { SIM.openGasConfigModal(); };
    document.getElementById("btn-seed-demo").onclick = async function () {
      var ok = await SIM.confirmDialog("Muat Data Contoh 2026", "Mengisi data referensi awal (1 Guru, 3 DUDI, 3 Murid TRS, Rubrik Farmasi & TSM, 1 Modul Ajar) bila database masih kosong?", "Muat Sekarang");
      if (!ok) return;
      try {
        var r = await SIM.apiCall("adminSeedDemoData", {});
        if (r.skipped) SIM.toast(r.reason, "warning", 6000);
        else { SIM.toast("Data contoh berhasil dimuat ke Google Spreadsheet!", "success"); load(); }
      } catch (e) { SIM.toast(e.message, "error"); }
    };

    document.getElementById("rst-logo").onclick = function () { state.pendingLogoDataUri = null; document.getElementById("sy-logo").value = def.logoUrl; document.getElementById("prev-logo").innerHTML = SIM.renderBrandLogo(def.logoUrl, 56); };
    document.getElementById("off-logo").onclick = function () { state.pendingLogoDataUri = null; document.getElementById("sy-logo").value = "NONE"; document.getElementById("prev-logo").innerHTML = SIM.renderBrandLogo("NONE", 56); };
    document.getElementById("rst-kop").onclick = function () { state.pendingKopDataUri = null; document.getElementById("sy-kop").value = def.letterheadUrl; document.getElementById("prev-kop").innerHTML = SIM.renderPrintLetterhead({ letterheadUrl: def.letterheadUrl, schoolName: s.schoolName }); };
    document.getElementById("off-kop").onclick = function () { state.pendingKopDataUri = null; document.getElementById("sy-kop").value = "NONE"; document.getElementById("prev-kop").innerHTML = SIM.renderPrintLetterhead({ letterheadUrl: "NONE", schoolName: document.getElementById("sy-name").value, schoolAddress: document.getElementById("sy-addr").value }); };

    document.getElementById("up-logo").onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      try {
        state.pendingLogoDataUri = await SIM.compressImageFileToDataUri(f, 512, 512, 0.9);
        document.getElementById("prev-logo").innerHTML = '<img src="' + state.pendingLogoDataUri + '" style="width:56px;height:56px;object-fit:contain">';
        SIM.toast("Logo siap diunggah ke Google Drive saat Simpan.", "info");
      } catch (e) { SIM.toast(e.message, "error"); }
    };
    document.getElementById("up-kop").onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      try {
        state.pendingKopDataUri = await SIM.compressImageFileToDataUri(f, 1600, 500, 0.9);
        document.getElementById("prev-kop").innerHTML = '<div class="doc-kop"><img src="' + state.pendingKopDataUri + '"></div>';
        SIM.toast("Kop Surat siap diunggah ke Google Drive saat Simpan.", "info");
      } catch (e) { SIM.toast(e.message, "error"); }
    };

    document.getElementById("sys-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById("btn-save-sys"); btn.disabled = true; btn.textContent = "Menyimpan...";
      try {
        var r = await SIM.apiCall("adminUpdateSystemSettings", {
          schoolName: document.getElementById("sy-name").value.trim(),
          schoolAddress: document.getElementById("sy-addr").value.trim(),
          cityName: document.getElementById("sy-city").value.trim(),
          academicYear: document.getElementById("sy-ay").value.trim(),
          headmasterName: document.getElementById("sy-hm").value.trim(),
          headmasterNip: document.getElementById("sy-hmnip").value.trim(),
          portalBaseUrl: document.getElementById("sy-pbase").value.trim(),
          auditLogMaxCount: Number(document.getElementById("sy-audit").value) || 50,
          studentPortalEnabled: document.getElementById("sy-pen").checked,
          studentPortalShowInterimScore: document.getElementById("sy-pinter").checked,
          logoUrl: state.pendingLogoDataUri || document.getElementById("sy-logo").value.trim(),
          letterheadUrl: state.pendingKopDataUri || document.getElementById("sy-kop").value.trim()
        });
        SIM.Auth.setSession(null, null, r.settings);
        SIM.toast("Pengaturan sistem & branding berhasil diperbarui!", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; btn.textContent = "💾 Simpan Seluruh Pengaturan Sistem"; }
    };

    document.getElementById("btn-open-reset").onclick = function () {
      SIM.openModal({
        title: "Konfirmasi 2-Langkah Reset Data Sekolah",
        bodyHtml:
          '<div class="alert alert-danger mb-3">Tindakan ini tidak dapat dibatalkan! Akun Admin &amp; Pengaturan Sistem tetap aman.</div>' +
          '<label class="flex items-center gap-2 text-sm font-bold mb-3"><input type="checkbox" id="rst-inc-m" checked style="width:auto"> Ikut bersihkan Master Database (Master Murid/Guru/DUDI)</label>' +
          '<div class="field-group"><label class="field-label">Kata Sandi Login Admin *</label><input type="password" id="rst-pw" required></div>' +
          '<div class="field-group"><label class="field-label">Ketik persis frasa: <code>HAPUS DATA</code> *</label><input type="text" id="rst-phrase" placeholder="HAPUS DATA"></div>',
        footerHtml: '<button type="button" class="btn btn-outline" data-modal-close="1">Batal</button><button type="button" class="btn btn-danger" id="btn-exec-rst">Eksekusi Reset Permanen</button>',
        onMount: function (m) {
          m.querySelector("#btn-exec-rst").onclick = async function () {
            var b = this; b.disabled = true;
            try {
              await SIM.apiCall("adminExecuteSchoolReset", {
                adminPassword: m.querySelector("#rst-pw").value,
                confirmPhrase: m.querySelector("#rst-phrase").value.trim(),
                includeMasterDatabase: m.querySelector("#rst-inc-m").checked
              });
              SIM.toast("Reset Data Sekolah berhasil dijalankan. Akun Admin & pengaturan tetap utuh.", "success", 6000);
              m.remove(); load();
            } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
          };
        }
      });
    };
  }

  load();
})();
