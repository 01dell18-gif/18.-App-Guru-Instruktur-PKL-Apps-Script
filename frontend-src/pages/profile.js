/* Halaman Profil Akun, Avatar Drive, TTD Digital & Ganti Sandi — profile.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "profile", title: "Profil & Tanda Tangan" });
  if (!shell) return;

  var avatarDataUri = null;
  var sigPad = null;

  async function load() {
    shell.contentEl.innerHTML = '<div class="loading-box"><div class="spinner"></div><div>Memuat profil akun...</div></div>';
    try {
      var res = await SIM.apiCall("getProfile", {});
      render(res.user);
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function render(u) {
    avatarDataUri = null;
    shell.contentEl.innerHTML =
      '<div class="card-header"><div><h1 class="text-2xl">Profil Akun &amp; Tanda Tangan Digital</h1><div class="text-sm text-muted">Foto profil dan tanda tangan otomatis diunggah ke folder Google Drive resmi sekolah dan dicetak pada rapor PKL.</div></div></div>' +

      '<div class="grid grid-2">' +
        '<div class="card">' +
          '<h2 class="text-lg mb-4">Biodata &amp; Tanda Tangan</h2>' +
          '<form id="prof-form">' +
            '<div class="flex items-center gap-4 mb-4">' +
              '<div id="prof-av-box" style="width:68px;height:68px;border-radius:999px;overflow:hidden;border:2px solid #0369a1;background:#e0f2fe;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:22px;color:#075985">' +
                (u.avatarUrl ? SIM.renderDriveImg(u.avatarUrl, { size: "w300", style: "width:100%;height:100%;object-fit:cover" }) : SIM.escapeHtml((u.name || "U").charAt(0).toUpperCase())) +
              '</div>' +
              '<div>' +
                '<label class="btn btn-outline btn-xs" style="cursor:pointer">📷 Unggah Foto Profil<input type="file" id="prof-av-file" accept="image/png,image/jpeg,image/webp" style="display:none"></label>' +
                '<div class="field-hint">PNG/JPG/WebP maks. 2 MB (tersimpan di Google Drive).</div>' +
              '</div>' +
            '</div>' +
            '<div class="field-group"><label class="field-label">Nama Lengkap &amp; Gelar *</label><input type="text" id="pr-name" required value="' + SIM.escapeHtml(u.name) + '"></div>' +
            '<div class="grid grid-2">' +
              '<div class="field-group"><label class="field-label">NIP / NUPTK</label><input type="text" id="pr-nip" value="' + SIM.escapeHtml(u.nip) + '"></div>' +
              '<div class="field-group"><label class="field-label">Username Login</label><input type="text" id="pr-user" value="' + SIM.escapeHtml(u.username) + '" placeholder="opsional"></div>' +
            '</div>' +
            '<div class="grid grid-2">' +
              '<div class="field-group"><label class="field-label">Email Akun</label><input type="email" value="' + SIM.escapeHtml(u.email) + '" disabled></div>' +
              '<div class="field-group"><label class="field-label">No. WhatsApp / HP</label><input type="tel" id="pr-phone" value="' + SIM.escapeHtml(u.phone) + '"></div>' +
            '</div>' +
            '<div class="field-group"><label class="field-label">Tanda Tangan Digital (Otomatis Muncul di Rapor &amp; Modul)</label><div id="pr-sig-pad"></div></div>' +
            '<button type="submit" class="btn btn-primary" id="btn-save-prof">💾 Simpan Profil &amp; Tanda Tangan</button>' +
          '</form>' +
        '</div>' +

        '<div class="card">' +
          '<h2 class="text-lg mb-4">Keamanan &amp; Ganti Kata Sandi</h2>' +
          '<div class="alert alert-info mb-4">Mengganti kata sandi akan mencabut sesi login lama di perangkat lain demi keamanan akun Anda.</div>' +
          '<form id="pw-form">' +
            '<div class="field-group"><label class="field-label">Kata Sandi Saat Ini *</label><input type="password" id="pw-cur" required></div>' +
            '<div class="field-group"><label class="field-label">Kata Sandi Baru (Minimal 8 Karakter) *</label><input type="password" id="pw-new" required minlength="8"></div>' +
            '<div class="field-group"><label class="field-label">Ulangi Kata Sandi Baru *</label><input type="password" id="pw-rep" required minlength="8"></div>' +
            '<button type="submit" class="btn btn-emerald" id="btn-save-pw">🔑 Perbarui Kata Sandi</button>' +
          '</form>' +
        '</div>' +
      '</div>';

    sigPad = SIM.createSignaturePad(document.getElementById("pr-sig-pad"), { initialUrl: u.signatureUrl || "" });

    document.getElementById("prof-av-file").onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      try {
        avatarDataUri = await SIM.compressImageFileToDataUri(f, 400, 400, 0.85);
        document.getElementById("prof-av-box").innerHTML = '<img src="' + avatarDataUri + '" style="width:100%;height:100%;object-fit:cover">';
        SIM.toast("Foto siap disimpan.", "info");
      } catch (e) { SIM.toast(e.message, "error"); }
    };

    document.getElementById("prof-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById("btn-save-prof");
      btn.disabled = true; btn.textContent = "Mengunggah & menyimpan...";
      try {
        var payload = {
          name: document.getElementById("pr-name").value.trim(),
          nip: document.getElementById("pr-nip").value.trim(),
          username: document.getElementById("pr-user").value.trim(),
          phone: document.getElementById("pr-phone").value.trim(),
          signatureUrl: sigPad.getValue()
        };
        if (avatarDataUri !== null) payload.avatarUrl = avatarDataUri;
        var r = await SIM.apiCall("updateProfile", payload);
        SIM.Auth.setSession(null, r.user, null);
        SIM.toast("Profil & tanda tangan berhasil disimpan!", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; btn.textContent = "💾 Simpan Profil & Tanda Tangan"; }
    };

    document.getElementById("pw-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var n1 = document.getElementById("pw-new").value;
      var n2 = document.getElementById("pw-rep").value;
      if (n1 !== n2) return SIM.toast("Konfirmasi kata sandi baru tidak cocok.", "error");
      var btn = document.getElementById("btn-save-pw");
      btn.disabled = true;
      try {
        var r = await SIM.apiCall("changePassword", { currentPassword: document.getElementById("pw-cur").value, newPassword: n1 });
        SIM.Auth.setSession(r.token, r.user, null);
        SIM.toast("Kata sandi berhasil diperbarui!", "success");
        document.getElementById("pw-form").reset();
      } catch (e) { SIM.toast(e.message, "error"); }
      finally { btn.disabled = false; }
    };
  }

  load();
})();
