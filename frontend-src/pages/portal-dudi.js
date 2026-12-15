/* Portal Instruktur DUDI (Gerbang PIN 6-Digit & Daftar Murid) — portal-dudi.html */
(async function () {
  var root = document.getElementById("app-root");
  var slug = SIM.getQueryParam("token") || (function () { try { return sessionStorage.getItem("sim_pkl_dudi_slug") || ""; } catch (e) { return ""; } })();

  if (!slug) {
    root.innerHTML = '<div style="max-width:460px;margin:48px auto;padding:16px"><div class="card">' +
      '<h1 class="text-xl mb-2" style="color:#075985">Portal Instruktur DUDI</h1>' +
      '<p class="text-sm text-muted mb-3">Masukkan kode akses (Magic Link) yang diberikan oleh Guru Pembimbing.</p>' +
      '<div class="field-group"><input type="text" id="slug-in" placeholder="contoh: apotek-saras-farma-2026"></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btn-slug-go">Lanjutkan</button>' +
      '<div class="mt-3 text-xs"><a href="index.html">← Kembali ke Beranda</a></div></div></div>';
    document.getElementById("btn-slug-go").onclick = function () {
      var v = document.getElementById("slug-in").value.trim();
      if (!v) return SIM.toast("Masukkan kode akses DUDI.", "warning");
      window.location.href = "portal-dudi.html?token=" + encodeURIComponent(v);
    };
    return;
  }

  root.innerHTML = SIM.skeletonHtml("cards");

  var pubInfo;
  try {
    pubInfo = await SIM.apiQuery("dudiInfo", { accessToken: slug }, null, { noAuth: true, skipAuthRedirect: true });
  } catch (e) {
    root.innerHTML = '<div style="max-width:500px;margin:48px auto;padding:16px"><div class="card"><div class="alert alert-danger mb-3">' + SIM.escapeHtml(e.message) + '</div><a href="index.html" class="btn btn-outline btn-sm">← Kembali ke Beranda</a></div></div>';
    return;
  }

  async function tryLoadStudents(forceRefresh) {
    var tok = SIM.Auth.getDudiToken();
    if (!tok) return renderPinGate();
    root.innerHTML = SIM.skeletonHtml("dashboard");
    try {
      await SIM.apiQuery("dudiStudents", { accessToken: slug }, function (data) {
        renderDashboard(data);
      }, { portalType: "DUDI", skipAuthRedirect: true, revalidate: forceRefresh !== false });
    } catch (e) {
      SIM.Auth.clearDudi();
      renderPinGate(e.message);
    }
  }

  function renderPinGate(errMsg) {
    SIM.renderMobileBottomNav([]);
    var du = pubInfo.dudi;
    var sch = pubInfo.school;
    root.innerHTML =
      '<div style="max-width:440px;margin:32px auto;padding:16px">' +
        '<div class="card" style="padding:26px">' +
          '<div style="text-align:center;margin-bottom:18px">' +
            '<div style="width:58px;height:58px;margin:0 auto 10px;border-radius:14px;background:#f8fbfe;border:1.5px solid #bae6fd;padding:5px;display:flex;align-items:center;justify-content:center">' + SIM.renderBrandLogo(sch.logoUrl, 46) + '</div>' +
            '<span class="badge badge-teal mb-2">Portal Instruktur Dunia Kerja</span>' +
            '<h1 class="text-xl" style="color:#075985">' + SIM.escapeHtml(du.name) + '</h1>' +
            '<div class="text-xs text-muted mt-1">Instruktur: <strong>' + SIM.escapeHtml(du.instructorName) + '</strong></div>' +
            '<div class="text-xs text-subtle">' + SIM.escapeHtml(sch.schoolName) + ' · TA ' + SIM.escapeHtml(sch.academicYear) + '</div>' +
          '</div>' +
          (errMsg ? '<div class="alert alert-danger mb-3">' + SIM.escapeHtml(errMsg) + '</div>' : '') +
          (du.isLocked ? '<div class="alert alert-warning mb-3">Portal terkunci sementara hingga ' + SIM.formatDateTimeId(du.pinLockedUntil) + ' karena 5x salah PIN.</div>' : '') +
          '<form id="pin-form">' +
            '<div class="field-group">' +
              '<label class="field-label">Masukkan PIN Akses 6-Digit</label>' +
              '<input type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" id="dudi-pin" required placeholder="••••••" style="text-align:center;font-size:22px;letter-spacing:0.35em;font-weight:800">' +
              '<div class="field-hint">Hubungi Guru Pembimbing (' + SIM.escapeHtml((pubInfo.teacher && pubInfo.teacher.name) || "Sekolah") + ') apabila lupa PIN.</div>' +
            '</div>' +
            '<button type="submit" class="btn btn-primary btn-lg btn-block" id="btn-pin-go">🔓 Masuk Portal Penilaian</button>' +
          '</form>' +
          '<div class="mt-4 text-xs" style="text-align:center"><a href="index.html">← Kembali ke Beranda</a></div>' +
        '</div>' +
      '</div>';

    document.getElementById("pin-form").onsubmit = async function (ev) {
      ev.preventDefault();
      var b = document.getElementById("btn-pin-go"); b.disabled = true; b.textContent = "Memverifikasi PIN...";
      try {
        var r = await SIM.apiCall("dudiVerifyPin", { accessToken: slug, pin: document.getElementById("dudi-pin").value.trim() }, { noAuth: true, skipAuthRedirect: true });
        SIM.Auth.setDudiToken(r.dudiToken, slug);
        SIM.toast("Berhasil masuk Portal DUDI!", "success");
        tryLoadStudents();
      } catch (e) {
        SIM.toast(e.message, "error");
        renderPinGate(e.message);
      }
    };
  }

  function renderDashboard(data) {
    var du = data.dudi;
    var sch = data.school;
    root.innerHTML =
      '<div class="mobile-safe-page morph-enter" style="max-width:920px;margin:0 auto;padding:18px 14px 48px">' +
        '<div class="hero-banner mb-4">' +
          '<div class="flex flex-wrap items-center justify-between gap-3">' +
            '<div class="flex items-center gap-3">' +
              '<div style="width:44px;height:44px;border-radius:10px;background:#fff;padding:4px;display:flex;align-items:center;justify-content:center">' + SIM.renderBrandLogo(sch.logoUrl, 36) + '</div>' +
              '<div>' +
                '<div class="text-xs" style="color:#bae6fd;font-weight:700">PORTAL INSTRUKTUR DUDI · ' + SIM.escapeHtml(sch.schoolName) + '</div>' +
                '<h1 class="text-xl">' + SIM.escapeHtml(du.name) + '</h1>' +
                '<div class="text-xs" style="color:#e0f2fe">Instruktur: ' + SIM.escapeHtml(du.instructorName) + ' · Pembimbing Sekolah: ' + SIM.escapeHtml(data.teacher.name) + '</div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff" id="btn-dudi-out">🚪 Keluar</button>' +
          '</div>' +
        '</div>' +

        (data.totalObjectives === 0
          ? '<div class="alert alert-warning mb-4">Guru Pembimbing belum memuat Tujuan Pembelajaran (TP) untuk DUDI ini. Hubungi Guru Pembimbing Anda.</div>'
          : '') +

        '<h2 class="text-lg mb-3">Daftar Murid PKL Bimbingan (' + data.placements.length + ' Murid)</h2>' +
        (data.placements.length === 0
          ? '<div class="card"><div class="alert alert-info">Belum ada murid yang ditempatkan di ' + SIM.escapeHtml(du.name) + '.</div></div>'
          : '<div class="grid grid-2">' + data.placements.map(function (p) {
              return '<div class="card">' +
                '<div class="flex items-start justify-between gap-2 mb-2">' +
                  '<div><strong class="text-base" style="color:#075985">' + SIM.escapeHtml(p.name) + '</strong><div class="text-xs text-muted">NIS ' + SIM.escapeHtml(p.nis) + ' · ' + SIM.escapeHtml(p.className) + '</div></div>' +
                  (p.isFinalized ? '<span class="badge badge-emerald">🔒 Final</span>' : SIM.severityBadge(p.severity, p.averageScoreDisplay)) +
                '</div>' +
                '<div class="text-xs text-subtle mb-2">Rotasi ' + p.rotationOrder + (p.jobTitle ? ' · ' + SIM.escapeHtml(p.jobTitle) : '') + ' · ' + SIM.formatDateId(p.startDate) + ' – ' + SIM.formatDateId(p.endDate) + '</div>' +
                '<div class="progress-track mb-1"><div class="progress-fill" style="width:' + p.progressPercent + '%"></div></div>' +
                '<div class="flex items-center justify-between text-xs text-muted mb-3">' +
                  '<span>TP Dinilai: ' + p.assessedTpCount + '/' + p.totalTpCount + ' (' + p.totalTasksRecorded + ' penugasan)</span>' +
                  '<span>' + (p.hasInstructorNote ? '✔ Ada Catatan' : 'Catatan kosong') + '</span>' +
                '</div>' +
                '<a href="portal-dudi-assess.html?token=' + encodeURIComponent(slug) + '&placementId=' + encodeURIComponent(p.placementId) + '" class="btn btn-primary btn-block">' + (p.isFinalized ? '👁️ Lihat Nilai (Terkunci)' : '📝 Nilai Observasi 0/1 &amp; Catatan →') + '</a>' +
              '</div>';
            }).join("") + '</div>') +
      '</div>';

    document.getElementById("btn-dudi-out").onclick = function () { SIM.Auth.clearDudi(); SIM.invalidateQueryCache(); renderPinGate(); };
    SIM.renderMobileBottomNav([
      { id: "students", ico: "👥", label: "Murid", active: true, onClick: function () { window.scrollTo({ top: 0, behavior: "smooth" }); } },
      { id: "refresh", ico: "🔄", label: "Segarkan", onClick: function () { SIM.invalidateQueryCache("dudiStudents"); tryLoadStudents(true); } },
      { id: "guide", ico: "📖", label: "Panduan", href: "guide.html" },
      { id: "logout", ico: "🚪", label: "Keluar", onClick: function () { SIM.Auth.clearDudi(); SIM.invalidateQueryCache(); renderPinGate(); } }
    ]);
  }

  tryLoadStudents();
})();
