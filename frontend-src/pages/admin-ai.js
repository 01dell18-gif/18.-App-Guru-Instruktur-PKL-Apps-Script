/* Halaman Gerbang Kunci API AI (Google Gemini) — admin-ai.html */
(async function () {
  var shell = await SIM.TeacherShell.mount({ activePage: "admin-ai", title: "Kunci API AI (Gemini)", requireAdmin: true, skeleton: "cards" });
  if (!shell) return;

  async function load() {
    shell.contentEl.innerHTML = SIM.skeletonHtml("cards");
    try {
      var res = await SIM.apiCall("adminGetAiSettings", {});
      if (res.locked) renderGate(res);
      else renderConsole(res);
    } catch (e) {
      shell.contentEl.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
    }
  }

  function renderGate(info) {
    var isSetup = !info.hasGatePassword;
    shell.contentEl.innerHTML =
      '<div style="max-width:520px;margin:24px auto">' +
        '<div class="card">' +
          '<div class="badge badge-purple mb-2">Keamanan Berlapis · Sesi 2 Jam</div>' +
          '<h1 class="text-xl mb-2">' + (isSetup ? "Aktivasi Sandi Gerbang Kunci API AI" : "Menu Kunci API AI Terkunci") + '</h1>' +
          '<p class="text-sm text-muted mb-4">' + (isSetup
            ? "Lindungi Google Gemini API Key sekolah dengan kata sandi khusus terpisah dari kata sandi login Admin."
            : "Masukkan kata sandi khusus menu Kunci API AI untuk melihat atau mengubah kunci Gemini AI sekolah.") + '</p>' +
          '<form id="ai-gate-form">' +
            (isSetup
              ? '<div class="field-group"><label class="field-label">Kata Sandi Login Admin Saat Ini *</label><input type="password" id="ag-adminpw" required></div>' +
                '<div class="field-group"><label class="field-label">Buat Kata Sandi Gerbang AI Baru (Min. 8 Karakter) *</label><input type="password" id="ag-newpw" required minlength="8"></div>'
              : '<div class="field-group"><label class="field-label">Kata Sandi Gerbang AI *</label><input type="password" id="ag-pw" required></div>') +
            '<button type="submit" class="btn btn-primary btn-block" id="btn-ag-go">' + (isSetup ? "🔐 Aktifkan &amp; Buka Menu AI" : "🔓 Buka Gerbang Kunci API AI") + '</button>' +
          '</form>' +
        '</div>' +
      '</div>';

    document.getElementById("ai-gate-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById("btn-ag-go"); btn.disabled = true;
      try {
        var payload = isSetup
          ? { adminPassword: document.getElementById("ag-adminpw").value, newGatePassword: document.getElementById("ag-newpw").value }
          : { password: document.getElementById("ag-pw").value };
        var r = await SIM.apiCall("adminUnlockAiSettings", payload);
        SIM.Auth.setAiGateToken(r.aiGateToken);
        SIM.toast("Gerbang Kunci API AI terbuka (berlaku 2 jam).", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
    };
  }

  function renderConsole(data) {
    var models = data.availableModels || [];
    var hasCur = models.some(function (m) { return m.id === data.model; });
    if (!hasCur && data.model) models = [{ id: data.model, displayName: data.model, description: "Model tersimpan" }].concat(models);

    shell.contentEl.innerHTML =
      '<div class="card-header">' +
        '<div><h1 class="text-2xl">Pengaturan Kunci API Google Gemini AI</h1><div class="text-sm text-muted">Kunci API dienkripsi di Google Spreadsheet (SHA-256 CTR + HMAC-SHA256) dan dipakai untuk Generator Modul 6 Bulan &amp; Deskripsi Rapor.</div></div>' +
        '<button type="button" class="btn btn-outline btn-sm" id="btn-lock-ai">🔒 Kunci Kembali Menu</button>' +
      '</div>' +

      '<div class="grid grid-2 mb-4">' +
        '<div class="card">' +
          '<h2 class="text-lg mb-3">Konfigurasi API Key &amp; Model Gemini</h2>' +
          '<div class="alert ' + (data.configured ? "alert-success" : "alert-warning") + ' mb-3"><div>' +
            (data.configured
              ? '<strong>API Key Terpasang:</strong> <code class="font-mono">' + SIM.escapeHtml(data.maskedApiKey) + '</code> (Sumber: ' + SIM.escapeHtml(data.source) + ')'
              : '<strong>Belum ada API Key Gemini.</strong> Dapatkan kunci gratis di <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio ↗</a>.') +
          '</div></div>' +
          '<div class="field-group"><label class="field-label">Google Gemini API Key Baru (Kosongkan jika hanya mengganti model)</label><input type="password" id="ai-key" placeholder="Tempel Google Gemini API Key dari Google AI Studio..."></div>' +
          '<div class="field-group"><label class="field-label" id="ai-model-label">Model Gemini Aktif (' + models.length + ' model terdeteksi)</label>' +
            '<select id="ai-model">' + models.map(function (m) {
              return '<option value="' + SIM.escapeHtml(m.id) + '" ' + (m.id === data.model ? "selected" : "") + '>' + SIM.escapeHtml(m.id) + (m.displayName && m.displayName !== m.id ? " — " + SIM.escapeHtml(m.displayName) : "") + '</option>';
            }).join("") + '</select></div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" class="btn btn-primary" id="btn-save-ai">💾 Simpan Konfigurasi</button>' +
            '<button type="button" class="btn btn-emerald" id="btn-test-ai">⚡ Uji Koneksi Live</button>' +
            (data.configured ? '<button type="button" class="btn btn-danger-outline" id="btn-clear-ai">🗑 Hapus Key</button>' : '') +
          '</div>' +
          '<div id="ai-test-out" class="mt-3"></div>' +
        '</div>' +

        '<div class="card">' +
          '<h2 class="text-lg mb-3">Status Pengujian Terakhir &amp; Ganti Sandi Gerbang</h2>' +
          '<div class="p-3 mb-4" style="background:#f8fbfe;border:1px solid #cbd5e1;border-radius:10px">' +
            '<div class="text-xs"><strong>Status:</strong> ' + (data.lastStatus === "OK" ? '<span class="badge badge-emerald">OK</span>' : (data.lastStatus === "ERROR" ? '<span class="badge badge-red">ERROR</span>' : '<span class="badge badge-slate">BELUM DIUJI</span>')) +
              (data.lastLatencyMs ? (' · Latensi: <strong>' + data.lastLatencyMs + ' ms</strong>') : '') + '</div>' +
            '<div class="text-xs text-muted mt-1">Terakhir diuji: ' + (data.lastTestedAt ? SIM.formatDateTimeId(data.lastTestedAt) : "—") + '</div>' +
            (data.lastMessage ? '<div class="text-xs mt-2" style="color:#334155">' + SIM.escapeHtml(data.lastMessage) + '</div>' : '') +
          '</div>' +
          '<h3 class="text-base mb-2">Ganti Kata Sandi Gerbang AI</h3>' +
          '<div class="field-group"><label class="field-label">Sandi Gerbang Saat Ini</label><input type="password" id="ai-cur-gpw"></div>' +
          '<div class="field-group"><label class="field-label">Sandi Gerbang Baru (Min. 8 Karakter)</label><input type="password" id="ai-new-gpw"></div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-chg-gpw">🔑 Perbarui Sandi Gerbang</button>' +
        '</div>' +
      '</div>';

    function updateModelsDropdown(newModels, preferModel) {
      if (!Array.isArray(newModels) || newModels.length === 0) return;
      var sel = document.getElementById("ai-model");
      var lbl = document.getElementById("ai-model-label");
      var chosen = preferModel || sel.value;
      if (!newModels.some(function (m) { return m.id === chosen; })) {
        chosen = newModels[0].id;
      }
      sel.innerHTML = newModels.map(function (m) {
        return '<option value="' + SIM.escapeHtml(m.id) + '" ' + (m.id === chosen ? "selected" : "") + '>' + SIM.escapeHtml(m.id) + (m.displayName && m.displayName !== m.id ? " — " + SIM.escapeHtml(m.displayName) : "") + '</option>';
      }).join("");
      if (lbl) lbl.textContent = "Model Gemini Aktif (" + newModels.length + " model terdeteksi)";
    }

    var discoverTimer = null;
    var aiKeyInput = document.getElementById("ai-key");
    aiKeyInput.addEventListener("input", function () {
      var val = aiKeyInput.value.trim();
      clearTimeout(discoverTimer);
      if (val.length < 20) return;
      discoverTimer = setTimeout(async function () {
        var lbl = document.getElementById("ai-model-label");
        if (lbl) lbl.textContent = "Model Gemini Aktif (mengambil daftar model dari API Key...)";
        try {
          var dr = await SIM.apiCall("adminDiscoverAiModels", { apiKey: val }, { silent: true });
          if (dr && dr.ok && Array.isArray(dr.models) && dr.models.length > 0) {
            updateModelsDropdown(dr.models);
          } else if (lbl) {
            lbl.textContent = "Model Gemini Aktif (" + document.getElementById("ai-model").options.length + " model)";
          }
        } catch (e) {
          if (lbl) lbl.textContent = "Model Gemini Aktif (" + document.getElementById("ai-model").options.length + " model)";
        }
      }, 450);
    });

    document.getElementById("btn-lock-ai").onclick = function () { SIM.Auth.setAiGateToken(""); load(); };

    document.getElementById("btn-save-ai").onclick = async function () {
      var btn = this; btn.disabled = true;
      try {
        var r = await SIM.apiCall("adminUpdateAiSettings", {
          apiKey: document.getElementById("ai-key").value.trim(),
          model: document.getElementById("ai-model").value
        });
        SIM.toast("Pengaturan Gemini AI berhasil disimpan!", "success");
        renderConsole(r);
      } catch (e) { SIM.toast(e.message, "error"); btn.disabled = false; }
    };

    document.getElementById("btn-test-ai").onclick = async function () {
      var btn = this; btn.disabled = true; btn.textContent = "Menguji koneksi Gemini...";
      var out = document.getElementById("ai-test-out");
      out.innerHTML = '<div class="alert alert-info">Menghubungi Google Gemini API...</div>';
      try {
        var r = await SIM.apiCall("adminTestAiSettings", {
          apiKey: document.getElementById("ai-key").value.trim(),
          model: document.getElementById("ai-model").value,
          autoSelectForKey: true
        }, { timeoutMs: 45000 });
        if (r.models && r.models.length > 0) {
          updateModelsDropdown(r.models, r.model);
        }
        if (r.ok) {
          out.innerHTML = '<div class="alert alert-success"><div><strong>TERHUBUNG (' + r.latencyMs + ' ms) · Model: ' + SIM.escapeHtml(r.model) + '</strong><br>' + SIM.escapeHtml(r.replyPreview) + (r.autoSelectReason ? '<br><em>' + SIM.escapeHtml(r.autoSelectReason) + '</em>' : '') + '</div></div>';
          SIM.toast("Koneksi Google Gemini aktif!", "success");
        } else {
          out.innerHTML = '<div class="alert alert-danger"><div><strong>Gagal:</strong> ' + SIM.escapeHtml(r.error) + '</div></div>';
        }
      } catch (e) {
        out.innerHTML = '<div class="alert alert-danger">' + SIM.escapeHtml(e.message) + '</div>';
      } finally { btn.disabled = false; btn.textContent = "⚡ Uji Koneksi Live"; }
    };

    var bClr = document.getElementById("btn-clear-ai");
    if (bClr) bClr.onclick = async function () {
      var ok = await SIM.confirmDialog("Hapus Gemini API Key", "Hapus API Key tersimpan dari database? Fitur AI akan kembali ke mode Template Lokal.", "Hapus Key", true);
      if (!ok) return;
      try { var r = await SIM.apiCall("adminUpdateAiSettings", { clearApiKey: true }); SIM.toast("API Key dihapus.", "success"); renderConsole(r); }
      catch (e) { SIM.toast(e.message, "error"); }
    };

    document.getElementById("btn-chg-gpw").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        await SIM.apiCall("adminUpdateAiSettings", {
          changeGatePassword: true,
          currentGatePassword: document.getElementById("ai-cur-gpw").value,
          newGatePassword: document.getElementById("ai-new-gpw").value
        });
        SIM.toast("Sandi gerbang AI diperbarui.", "success");
        document.getElementById("ai-cur-gpw").value = "";
        document.getElementById("ai-new-gpw").value = "";
      } catch (e) { SIM.toast(e.message, "error"); }
      finally { b.disabled = false; }
    };
  }

  load();
})();
