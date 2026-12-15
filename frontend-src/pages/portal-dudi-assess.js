/* Lembar Observasi 0/1 & Catatan Akhir Instruktur DUDI — portal-dudi-assess.html */
(async function () {
  var root = document.getElementById("app-root");
  var slug = SIM.getQueryParam("token");
  var placementId = SIM.getQueryParam("placementId");

  if (!slug || !placementId || !SIM.Auth.getDudiToken()) {
    window.location.href = "portal-dudi.html" + (slug ? ("?token=" + encodeURIComponent(slug)) : "");
    return;
  }

  var state = { data: null, activeLoIdx: 0, activeTaskNo: 1, drafts: {}, draftNotes: {} };
  var DRAFT_KEY = "sim_pkl_dudi_draft_" + placementId;
  try { state.drafts = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}"); } catch (e) { state.drafts = {}; }

  function saveDraftLocal() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state.drafts)); } catch (e) {}
  }
  function hasUnsavedDrafts() { return Object.keys(state.drafts).length > 0; }
  window.addEventListener("beforeunload", function (e) {
    if (hasUnsavedDrafts()) { e.preventDefault(); e.returnValue = ""; }
  });

  async function load() {
    if (!state.data) root.innerHTML = SIM.skeletonHtml("detail");
    try {
      await SIM.apiQuery("dudiPlacementDetail", { accessToken: slug, placementId: placementId }, function (d) {
        state.data = d;
        render();
      }, { portalType: "DUDI", skipAuthRedirect: true });
    } catch (e) {
      if (e.status === 401) { SIM.Auth.clearDudi(); window.location.href = "portal-dudi.html?token=" + encodeURIComponent(slug); return; }
      root.innerHTML = '<div style="max-width:600px;margin:32px auto;padding:16px"><div class="alert alert-danger mb-3">' + SIM.escapeHtml(e.message) + '</div><a href="portal-dudi.html?token=' + encodeURIComponent(slug) + '" class="btn btn-outline btn-sm">← Kembali</a></div>';
    }
  }

  function render() {
    var d = state.data;
    var locked = d.isFinalized;
    var objs = d.objectives || [];
    if (state.activeLoIdx >= objs.length) state.activeLoIdx = 0;
    var lo = objs[state.activeLoIdx] || null;

    var existingAss = lo ? (lo.assessments.find(function (a) { return a.taskNumber === state.activeTaskNo; }) || null) : null;
    var valMap = {};
    var noteMap = {};
    if (existingAss) existingAss.details.forEach(function (dt) { valMap[dt.indicatorId] = dt.value; noteMap[dt.indicatorId] = dt.note || ""; });
    var dk = lo ? (lo.id + ":" + state.activeTaskNo) : "";
    if (dk && state.drafts[dk]) Object.assign(valMap, state.drafts[dk]);
    if (dk && state.draftNotes[dk]) Object.assign(noteMap, state.draftNotes[dk]);

    var answered = 0, passed = 0;
    if (lo) {
      lo.indicators.forEach(function (ind) {
        if (valMap[ind.id] === 0 || valMap[ind.id] === 1) { answered++; if (valMap[ind.id] === 1) passed++; }
      });
    }
    var liveScore = lo && lo.indicators.length > 0 && answered === lo.indicators.length
      ? Math.round((passed / lo.indicators.length) * 1000) / 10
      : null;

    root.innerHTML =
      '<div class="mobile-safe-page morph-enter" style="max-width:920px;margin:0 auto;padding:16px 14px 56px">' +
        '<div class="mb-3"><a href="portal-dudi.html?token=' + encodeURIComponent(slug) + '" class="btn btn-outline btn-sm">← Daftar Murid (' + SIM.escapeHtml(d.dudi.name) + ')</a></div>' +

        (locked ? '<div class="alert alert-success mb-4">🔒 Rapor murid ini sudah difinalisasi oleh Guru Pembimbing. Mode baca saja.</div>' : '') +

        '<div class="hero-banner mb-4">' +
          '<div class="text-xs" style="color:#bae6fd;font-weight:700">OBSERVASI KOMPETENSI BINER (0 / 1) · ROTASI ' + d.placement.rotationOrder + '</div>' +
          '<h1 class="text-xl mt-1">' + SIM.escapeHtml(d.student.name) + ' <span style="font-weight:400;font-size:14px">(' + SIM.escapeHtml(d.student.className) + ')</span></h1>' +
          '<div class="text-xs mt-1" style="color:#e0f2fe">NIS ' + SIM.escapeHtml(d.student.nis) + ' · ' + SIM.escapeHtml(d.student.concentration) + (d.placement.jobTitle ? ' · Posisi: ' + SIM.escapeHtml(d.placement.jobTitle) : '') + ' · KKM: ' + d.config.minPassingScore + '</div>' +
        '</div>' +

        (objs.length === 0
          ? '<div class="card mb-4"><div class="alert alert-warning">Belum ada Tujuan Pembelajaran (TP) Instruktur pada DUDI ini.</div></div>'
          : '<div class="card mb-4">' +
              '<div class="flex flex-wrap gap-2 mb-3">' +
                objs.map(function (o, i) {
                  var hasD = Object.keys(state.drafts).some(function (k) { return k.indexOf(o.id + ":") === 0; });
                  return '<button type="button" class="btn btn-sm ' + (i === state.activeLoIdx ? "btn-primary" : "btn-outline") + '" data-lo="' + i + '">TP ' + (i + 1) + ' (' + o.assessments.length + ')' + (hasD ? ' ●' : '') + '</button>';
                }).join("") +
              '</div>' +
              (dk && state.drafts[dk] ? '<div class="alert alert-warning mb-3" style="padding:8px 12px;font-size:12px">⚠️ <strong>Draf belum disimpan ke server!</strong> Tekan tombol <em>Simpan Nilai Penugasan #' + state.activeTaskNo + '</em> di bawah setelah selesai menilai semua indikator.</div>' : '') +
              '<div class="alert alert-info mb-3"><div><strong>' + SIM.escapeHtml(lo.title) + '</strong><br><span class="text-xs">' + lo.indicators.length + ' indikator observasi · Draf pilihan Anda tersimpan otomatis di perangkat ini.</span></div></div>' +

              '<div class="flex flex-wrap items-center justify-between gap-2 mb-3">' +
                '<div class="flex flex-wrap items-center gap-2">' +
                  '<span class="text-xs font-bold">Penugasan ke:</span>' +
                  [1, 2, 3, 4].map(function (n) {
                    var f = lo.assessments.find(function (a) { return a.taskNumber === n; });
                    return '<button type="button" class="btn btn-xs ' + (state.activeTaskNo === n ? "btn-primary" : "btn-outline") + '" data-tn="' + n + '">#' + n + (f ? (' (' + f.score + ')') : '') + '</button>';
                  }).join("") +
                '</div>' +
                '<div class="flex flex-wrap items-center gap-2">' +
                  '<span class="badge ' + (liveScore !== null ? (liveScore >= d.config.minPassingScore ? "badge-emerald" : "badge-red") : "badge-blue") + '">Terisi: ' + answered + '/' + lo.indicators.length + (liveScore !== null ? (' · Skor: ' + String(liveScore).replace(".", ",")) : '') + '</span>' +
                  (!locked ? '<button type="button" class="btn btn-outline btn-xs" id="btn-d-all1">✔ Semua Ya (1)</button>' : '') +
                  (existingAss && !locked ? '<button type="button" class="btn btn-danger-outline btn-xs" id="btn-d-del">🗑 Hapus #' + state.activeTaskNo + '</button>' : '') +
                '</div>' +
              '</div>' +

              '<div class="flex mb-4" style="flex-direction:column;gap:8px">' +
                lo.indicators.map(function (ind, idx) {
                  var v = valMap[ind.id];
                  return '<div style="padding:12px;border:1.5px solid ' + (v === 1 ? "#a7f3d0" : (v === 0 ? "#fecdd3" : "#cbd5e1")) + ';border-radius:12px;background:' + (v === 1 ? "#ecfdf5" : (v === 0 ? "#fff1f2" : "#ffffff")) + '">' +
                    '<div class="flex flex-wrap items-center justify-between gap-2">' +
                      '<div style="flex:1;min-width:200px">' +
                        '<div class="text-xs font-bold text-subtle">' + (idx + 1) + '. ' + SIM.escapeHtml(ind.category || "Indikator") + '</div>' +
                        '<div class="text-sm font-semibold mt-1">' + SIM.escapeHtml(ind.description) + '</div>' +
                      '</div>' +
                      '<div class="tristate-group">' +
                        '<button type="button" class="tristate-btn ' + (v === 1 ? "active-1" : "") + '" data-ind="' + SIM.escapeHtml(ind.id) + '" data-val="1" ' + (locked ? "disabled" : "") + '>✔ Ya (1)</button>' +
                        '<button type="button" class="tristate-btn ' + (v === 0 ? "active-0" : "") + '" data-ind="' + SIM.escapeHtml(ind.id) + '" data-val="0" ' + (locked ? "disabled" : "") + '>✕ Belum (0)</button>' +
                      '</div>' +
                    '</div>' +
                    (v === 0
                      ? '<div class="mt-2"><input type="text" class="ind-note-in" data-ind="' + SIM.escapeHtml(ind.id) + '" value="' + SIM.escapeHtml(noteMap[ind.id] || "") + '" placeholder="Catatan singkat perbaikan untuk indikator ini (opsional)..." style="font-size:12px;padding:6px 10px" ' + (locked ? "disabled" : "") + '></div>'
                      : '') +
                  '</div>';
                }).join("") +
              '</div>' +

              '<div class="grid grid-2 mb-3">' +
                '<div class="field-group mb-0"><label class="field-label">Tanggal Observasi</label><input type="date" id="da-date" value="' + SIM.escapeHtml((existingAss && existingAss.assessedAt ? existingAss.assessedAt.slice(0, 10) : SIM.todayLocalIso())) + '" ' + (locked ? "disabled" : "") + '></div>' +
                '<div class="field-group mb-0"><label class="field-label">Catatan Observasi (Opsional)</label><input type="text" id="da-note" value="' + SIM.escapeHtml(existingAss ? existingAss.notes : "") + '" placeholder="Misal: hasil kerja rapi, ketelitian baik" ' + (locked ? "disabled" : "") + '></div>' +
              '</div>' +
              '<div class="field-group"><label class="field-label">Rekomendasi Tindak Lanjut (Otomatis jika dikosongkan)</label><textarea id="da-fu" rows="2" ' + (locked ? "disabled" : "") + '>' + SIM.escapeHtml(existingAss ? existingAss.followUpRecommendation : "") + '</textarea></div>' +
              '<button type="button" class="btn btn-primary btn-lg btn-block" id="btn-d-save" ' + (locked ? "disabled" : "") + '>💾 Simpan Nilai Penugasan #' + state.activeTaskNo + '</button>' +
            '</div>') +

        '<div class="card" id="card-dudi-final-note">' +
          '<h2 class="text-lg mb-2">Catatan Akhir Instruktur DUDI (Terisolasi Rotasi ' + d.placement.rotationOrder + ')</h2>' +
          '<p class="text-xs text-muted mb-3">Catatan ini khusus untuk penempatan di <strong>' + SIM.escapeHtml(d.dudi.name) + '</strong> dan akan digabungkan rapi pada Daftar Nilai Akhir PKL murid.</p>' +
          '<div class="field-group"><textarea id="da-final-note" rows="3" placeholder="Tuliskan evaluasi sikap kerja, kedisiplinan, dan saran pengembangan murid selama PKL di perusahaan Anda..." ' + (locked ? "disabled" : "") + '>' + SIM.escapeHtml(d.placement.instructorNote) + '</textarea></div>' +
          '<button type="button" class="btn btn-emerald" id="btn-d-savenote" ' + (locked ? "disabled" : "") + '>💾 Simpan Catatan Akhir Instruktur</button>' +
        '</div>' +
      '</div>';

    root.querySelectorAll("[data-lo]").forEach(function (b) { b.onclick = function () { state.activeLoIdx = Number(this.getAttribute("data-lo")); state.activeTaskNo = 1; render(); }; });
    root.querySelectorAll("[data-tn]").forEach(function (b) { b.onclick = function () { state.activeTaskNo = Number(this.getAttribute("data-tn")); render(); }; });
    root.querySelectorAll("[data-ind]").forEach(function (b) {
      b.onclick = function () {
        if (!state.drafts[dk]) state.drafts[dk] = Object.assign({}, valMap);
        state.drafts[dk][this.getAttribute("data-ind")] = Number(this.getAttribute("data-val"));
        saveDraftLocal();
        render();
      };
    });
    var bAll1 = document.getElementById("btn-d-all1");
    if (bAll1) bAll1.onclick = function () {
      state.drafts[dk] = {};
      lo.indicators.forEach(function (ind) { state.drafts[dk][ind.id] = 1; });
      saveDraftLocal();
      render();
    };
    var bDel = document.getElementById("btn-d-del");
    if (bDel) bDel.onclick = async function () {
      var ok = await SIM.confirmDialog("Hapus Penugasan", "Hapus rekaman Penugasan #" + state.activeTaskNo + "?", "Hapus", true);
      if (!ok) return;
      try { await SIM.apiCall("dudiDeleteAssessment", { accessToken: slug, assessmentId: existingAss.id }, { portalType: "DUDI" }); delete state.drafts[dk]; saveDraftLocal(); SIM.toast("Penilaian dihapus.", "success"); load(); }
      catch (e) { SIM.toast(e.message, "error"); }
    };
    root.querySelectorAll(".ind-note-in").forEach(function (inp) {
      inp.oninput = function () {
        if (!state.draftNotes[dk]) state.draftNotes[dk] = Object.assign({}, noteMap);
        state.draftNotes[dk][this.getAttribute("data-ind")] = this.value;
      };
    });
    var bSave = document.getElementById("btn-d-save");
    if (bSave) bSave.onclick = async function () {
      var details = lo.indicators.map(function (ind) {
        return { indicatorId: ind.id, value: valMap[ind.id], note: (state.draftNotes[dk] && state.draftNotes[dk][ind.id] !== undefined ? state.draftNotes[dk][ind.id] : (noteMap[ind.id] || "")) };
      });
      if (details.some(function (x) { return x.value !== 0 && x.value !== 1; })) {
        return SIM.toast("Harap pilih Ya (1) atau Belum (0) pada semua indikator.", "warning");
      }
      bSave.disabled = true; bSave.textContent = "Menyimpan ke Spreadsheet...";
      try {
        var r = await SIM.apiCall("dudiSaveAssessment", {
          accessToken: slug,
          placementId: placementId,
          learningObjectiveId: lo.id,
          taskNumber: state.activeTaskNo,
          assessedAt: document.getElementById("da-date").value,
          notes: document.getElementById("da-note").value.trim(),
          followUpRecommendation: document.getElementById("da-fu").value.trim(),
          details: details
        }, { portalType: "DUDI" });
        delete state.drafts[dk];
        saveDraftLocal();
        SIM.toast("Nilai tersimpan! Skor: " + r.score + " (" + r.predicate + ")", "success", 5000);
        load();
      } catch (e) { SIM.toast(e.message, "error"); bSave.disabled = false; bSave.textContent = "💾 Simpan Nilai Penugasan #" + state.activeTaskNo; }
    };
    document.getElementById("btn-d-savenote").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        await SIM.apiCall("dudiSaveFinalNote", { accessToken: slug, placementId: placementId, instructorNote: document.getElementById("da-final-note").value.trim() }, { portalType: "DUDI" });
        SIM.toast("Catatan akhir instruktur berhasil disimpan!", "success");
        load();
      } catch (e) { SIM.toast(e.message, "error"); b.disabled = false; }
    };

    var navItems = [
      { id: "back", ico: "👥", label: "Daftar", href: "portal-dudi.html?token=" + encodeURIComponent(slug) }
    ];
    if (!locked && bAll1) {
      navItems.push({ id: "all1", ico: "✔", label: "Semua Ya", onClick: function () { bAll1.click(); } });
    }
    if (!locked && bSave) {
      navItems.push({ id: "save", ico: "💾", label: "Simpan Nilai", cta: true, onClick: function () { bSave.click(); } });
    }
    navItems.push({
      id: "note",
      ico: "📝",
      label: "Catatan",
      onClick: function () {
        var card = document.getElementById("card-dudi-final-note");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    SIM.renderMobileBottomNav(navItems);
  }

  load();
})();
