/* Halaman Login Admin & Guru Pembimbing — login.html */
(async function () {
  if (SIM.Auth.getToken()) {
    try {
      await SIM.apiCall("me", {}, { skipAuthRedirect: true, silent: true });
      window.location.href = "dashboard.html";
      return;
    } catch (e) {
      SIM.Auth.clearTeacher();
    }
  }

  var root = document.getElementById("app-root");
  var school = SIM.Auth.getCachedSchool() || {
    schoolName: SIM.CONFIG.DEFAULT_SCHOOL_NAME,
    logoUrl: SIM.CONFIG.DEFAULT_LOGO_URL
  };

  function render(s) {
    root.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px">' +
        '<div style="width:100%;max-width:440px">' +
          '<div class="card" style="padding:28px 26px;box-shadow:0 16px 40px rgba(7,89,133,0.12)">' +
            '<div style="text-align:center;margin-bottom:22px">' +
              '<div style="width:64px;height:64px;margin:0 auto 12px;border-radius:16px;background:#f8fbfe;border:1.5px solid #bae6fd;padding:6px;display:flex;align-items:center;justify-content:center">' +
                SIM.renderBrandLogo(s.logoUrl, 50) +
              '</div>' +
              '<h1 class="text-xl" style="color:#075985">Masuk SIM-Nilai PKL</h1>' +
              '<p class="text-sm text-muted mt-2 mb-0">' + SIM.escapeHtml(s.schoolName || SIM.CONFIG.DEFAULT_SCHOOL_NAME) + '</p>' +
              '<p class="text-xs text-subtle mt-1 mb-0">Khusus Administrator Sekolah &amp; Guru Pembimbing PKL</p>' +
            '</div>' +
            (SIM.Auth.isStorageBlocked() ? '<div class="alert alert-warning mb-4"><div>Penyimpanan browser dibatasi pada mode iframe/embed. <a href="' + SIM.escapeHtml(window.location.href) + '" target="_blank" rel="noopener"><strong>Buka di Tab Penuh ↗</strong></a> untuk login normal.</div></div>' : '') +
            '<div id="login-err" style="display:none" class="alert alert-danger mb-4"></div>' +
            '<form id="login-form" autocomplete="on">' +
              '<div class="field-group">' +
                '<label class="field-label" for="login-id">Email atau Username</label>' +
                '<input type="text" id="login-id" required placeholder="nama@sekolah.sch.id atau username" autocomplete="username">' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="field-label" for="login-pw">Kata Sandi</label>' +
                '<div style="position:relative">' +
                  '<input type="password" id="login-pw" required placeholder="Masukkan kata sandi" autocomplete="current-password" style="padding-right:44px">' +
                  '<button type="button" id="btn-toggle-pw" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:0;cursor:pointer;color:#475569;font-size:12px;font-weight:700">Lihat</button>' +
                '</div>' +
              '</div>' +
              '<button type="submit" id="btn-submit-login" class="btn btn-primary btn-lg btn-block mt-2">Masuk ke Dashboard</button>' +
            '</form>' +
            '<div class="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 text-xs" style="border-top:1px solid #e2ecf4;padding-top:14px">' +
              '<a href="index.html">← Kembali ke Beranda</a>' +
              '<a href="portal-murid.html">Portal Murid (NIS+PIN) →</a>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:center;margin-top:14px">' +
            '<button type="button" class="btn btn-ghost btn-xs" id="btn-login-gas-cfg">⚙️ Pengaturan Endpoint Google Apps Script</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var pwInput = document.getElementById("login-pw");
    document.getElementById("btn-toggle-pw").onclick = function () {
      var show = pwInput.type === "password";
      pwInput.type = show ? "text" : "password";
      this.textContent = show ? "Sembunyi" : "Lihat";
    };
    document.getElementById("btn-login-gas-cfg").onclick = function () { SIM.openGasConfigModal(); };

    document.getElementById("login-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var errBox = document.getElementById("login-err");
      var btn = document.getElementById("btn-submit-login");
      errBox.style.display = "none";
      btn.disabled = true;
      btn.textContent = "Memverifikasi kredensial...";
      try {
        var res = await SIM.apiCall("login", {
          identifier: document.getElementById("login-id").value.trim(),
          password: pwInput.value
        }, { noAuth: true, skipAuthRedirect: true });
        SIM.Auth.setSession(res.token, res.user, res.systemSettings);
        SIM.toast("Selamat datang, " + res.user.name + "!", "success");
        window.location.href = "dashboard.html";
      } catch (err) {
        errBox.textContent = err.message || "Gagal masuk.";
        errBox.style.display = "flex";
      } finally {
        btn.disabled = false;
        btn.textContent = "Masuk ke Dashboard";
      }
    };
  }

  render(school);
  try {
    var pub = await SIM.apiCall("getPublicBranding", {}, { noAuth: true, silent: true, timeoutMs: 15000 });
    SIM.Auth.setSession(null, null, pub);
    render(pub);
  } catch (e) {}
})();
