/* SIM-Nilai PKL SMK (Panduan Revisi 27 Agustus 2026)
 * Core Frontend Runtime: Dual-Host GAS/External Fetch, Auth Tokens,
 * Drive Image Fallback, TeacherShell, SignaturePad, Modals, Excel & Word (.doc)
 */

(function (global) {
  "use strict";

  var CONFIG = {
    DEFAULT_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbxbw-ZMyIl1AJ5Ve_ZCgOKiX6YL8zObif1iMRdYo1FbgCsUFNXqWYu3lSaBzwaPgUs5/exec",
    DEFAULT_LOGO_URL: "https://drive.google.com/file/d/1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-/view?usp=drive_link",
    DEFAULT_LETTERHEAD_URL: "https://drive.google.com/file/d/1vJK6bToB_nc631DX6leYeLRJpwzg8jMy/view?usp=drive_link",
    DEFAULT_SCHOOL_NAME: "SMK Negeri 1 Klungkung",
    BRANDING_DISABLED: "NONE",
    GAS_EDITOR_URL: "https://script.google.com/u/0/home/projects/1THEWg_axk7e8zqUbN2P-E2JUoTopHRYN2yHho4z13tPNsQA_Y5wcwJ3j/edit",
    SPREADSHEET_URL: "https://docs.google.com/spreadsheets/d/1jEXIysMoRSsctJIoGyM3rnwtZ2us4ZO9A7yzqOlIAnQ/edit?usp=sharing"
  };

  var STORAGE_KEYS = {
    GAS_URL: "sim_pkl_gas_url",
    TEACHER_TOKEN: "sim_pkl_teacher_token",
    TEACHER_USER: "sim_pkl_teacher_user",
    SCHOOL_CACHE: "sim_pkl_school_cache",
    AI_GATE_TOKEN: "sim_pkl_ai_gate_token",
    DUDI_TOKEN: "sim_pkl_dudi_token",
    DUDI_ACCESS_SLUG: "sim_pkl_dudi_slug",
    STUDENT_TOKEN: "sim_pkl_student_token"
  };

  function escapeHtml(raw) {
    if (raw === null || raw === undefined) return "";
    return String(raw)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getQueryParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) || "";
    } catch (e) {
      return "";
    }
  }

  function isValidGasExecUrl(url) {
    var s = String(url || "").trim();
    return /^https:\/\/script\.google\.com\/(macros\/s|a\/macros\/[^/]+\/s)\/[A-Za-z0-9_-]+\/(exec|dev)$/i.test(s);
  }

  function getWebAppUrl() {
    var qApi = getQueryParam("api");
    if (qApi && isValidGasExecUrl(qApi)) {
      try { localStorage.setItem(STORAGE_KEYS.GAS_URL, qApi.trim()); } catch (e) {}
      return qApi.trim();
    }
    try {
      var saved = localStorage.getItem(STORAGE_KEYS.GAS_URL);
      if (saved && isValidGasExecUrl(saved)) return saved.trim();
    } catch (e) {}
    return CONFIG.DEFAULT_WEB_APP_URL;
  }

  function setWebAppUrl(url) {
    var clean = String(url || "").trim();
    if (!clean) {
      try { localStorage.removeItem(STORAGE_KEYS.GAS_URL); } catch (e) {}
      return CONFIG.DEFAULT_WEB_APP_URL;
    }
    if (!isValidGasExecUrl(clean)) {
      throw new Error("URL Web App Apps Script harus berakhiran /exec (contoh: https://script.google.com/macros/s/.../exec).");
    }
    try { localStorage.setItem(STORAGE_KEYS.GAS_URL, clean); } catch (e) {}
    return clean;
  }

  function isRunningInsideGas() {
    return typeof window !== "undefined" &&
      typeof window.google !== "undefined" &&
      window.google &&
      window.google.script &&
      window.google.script.run;
  }

  var MEM_STORE = {};
  var STORAGE_BLOCKED = false;
  try {
    localStorage.setItem("__sim_probe__", "1");
    localStorage.removeItem("__sim_probe__");
  } catch (e) {
    STORAGE_BLOCKED = true;
  }

  function safeGet(storage, key) {
    try { return storage.getItem(key) || MEM_STORE[key] || ""; } catch (e) { return MEM_STORE[key] || ""; }
  }
  function safeSet(storage, key, val) {
    if (val) MEM_STORE[key] = val; else delete MEM_STORE[key];
    try { if (val) storage.setItem(key, val); else storage.removeItem(key); } catch (e) { STORAGE_BLOCKED = true; }
  }

  function todayLocalIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  // Auth Token Storage Helpers (tahan iframe ketat Google Sites via in-memory fallback)
  var Auth = {
    isStorageBlocked: function () { return STORAGE_BLOCKED; },
    getToken: function () { return safeGet(localStorage, STORAGE_KEYS.TEACHER_TOKEN); },
    setSession: function (token, user, school) {
      if (token) safeSet(localStorage, STORAGE_KEYS.TEACHER_TOKEN, token);
      if (user) safeSet(localStorage, STORAGE_KEYS.TEACHER_USER, JSON.stringify(user));
      if (school) safeSet(localStorage, STORAGE_KEYS.SCHOOL_CACHE, JSON.stringify(school));
    },
    getCachedUser: function () {
      try { return JSON.parse(safeGet(localStorage, STORAGE_KEYS.TEACHER_USER) || "null"); } catch (e) { return null; }
    },
    getCachedSchool: function () {
      try { return JSON.parse(safeGet(localStorage, STORAGE_KEYS.SCHOOL_CACHE) || "null"); } catch (e) { return null; }
    },
    clearTeacher: function () {
      safeSet(localStorage, STORAGE_KEYS.TEACHER_TOKEN, "");
      safeSet(localStorage, STORAGE_KEYS.TEACHER_USER, "");
      safeSet(sessionStorage, STORAGE_KEYS.AI_GATE_TOKEN, "");
    },
    getAiGateToken: function () { return safeGet(sessionStorage, STORAGE_KEYS.AI_GATE_TOKEN); },
    setAiGateToken: function (t) { safeSet(sessionStorage, STORAGE_KEYS.AI_GATE_TOKEN, t || ""); },
    getDudiToken: function () { return safeGet(sessionStorage, STORAGE_KEYS.DUDI_TOKEN); },
    setDudiToken: function (t, slug) {
      safeSet(sessionStorage, STORAGE_KEYS.DUDI_TOKEN, t || "");
      if (slug) safeSet(sessionStorage, STORAGE_KEYS.DUDI_ACCESS_SLUG, slug);
    },
    clearDudi: function () { safeSet(sessionStorage, STORAGE_KEYS.DUDI_TOKEN, ""); },
    getStudentToken: function () { return safeGet(sessionStorage, STORAGE_KEYS.STUDENT_TOKEN); },
    setStudentToken: function (t) { safeSet(sessionStorage, STORAGE_KEYS.STUDENT_TOKEN, t || ""); },
    clearStudent: function () { safeSet(sessionStorage, STORAGE_KEYS.STUDENT_TOKEN, ""); }
  };

  var QUERY_PREFIX = "sim_q_v2_";
  var QUERY_TTL_MS = 90000;
  var SWR_MEM = {};
  var INFLIGHT_MAP = {};
  var syncActiveCount = 0;

  function setSyncing(active) {
    syncActiveCount = Math.max(0, syncActiveCount + (active ? 1 : -1));
    if (typeof document === "undefined" || !document.body) return;
    if (!document.getElementById("sim-sync-bar")) {
      var bar = document.createElement("div");
      bar.id = "sim-sync-bar";
      bar.className = "sync-bar no-print";
      document.body.appendChild(bar);
    }
    document.body.classList.toggle("is-syncing", syncActiveCount > 0);
  }

  function skeletonHtml(variant) {
    if (variant === "dashboard") {
      return '<div class="skel-kpi-grid mb-4">' +
        Array(4).join(",").split(",").map(function () {
          return '<div class="skel-card"><div class="skel-line" style="width:48%;margin-bottom:10px"></div><div class="skel-line" style="width:65%;height:24px;margin-bottom:8px"></div><div class="skel-line" style="width:80%"></div></div>';
        }).join("") +
        '</div><div class="skel-card"><div class="skel-line" style="width:35%;height:18px;margin-bottom:14px"></div><div class="skel-line" style="width:100%;height:40px;margin-bottom:10px"></div><div class="skel-line" style="width:100%;height:40px;margin-bottom:10px"></div><div class="skel-line" style="width:92%;height:40px"></div></div>';
    }
    if (variant === "table") {
      return '<div class="skel-card"><div class="skel-line" style="width:40%;height:18px;margin-bottom:16px"></div>' +
        [1, 2, 3, 4, 5].map(function () { return '<div class="skel-line" style="width:100%;height:34px;margin-bottom:10px"></div>'; }).join("") +
        '</div>';
    }
    if (variant === "detail") {
      return '<div class="skel-card mb-4"><div class="skel-line" style="width:52%;height:22px;margin-bottom:12px"></div><div class="skel-line" style="width:76%"></div></div>' +
        '<div class="grid grid-2">' +
          '<div class="skel-card"><div class="skel-line" style="width:45%;height:16px;margin-bottom:12px"></div><div class="skel-line" style="width:100%;height:80px"></div></div>' +
          '<div class="skel-card"><div class="skel-line" style="width:45%;height:16px;margin-bottom:12px"></div><div class="skel-line" style="width:100%;height:80px"></div></div>' +
        '</div>';
    }
    return '<div class="loading-box"><div class="morph-loader"></div><div class="text-sm">Memuat data...</div></div>';
  }

  function isReadOnlyAction(action) {
    return /^(ping|getPublicBranding|me|getProfile|getConfig|getDashboard|list|get|adminOverview|adminList|adminGet|dudiInfo|dudiStudents|dudiPlacementDetail|studentMe|studentGetPortfolio|masterList)/.test(String(action || ""));
  }

  function buildQueryKey(action, payload) {
    var tok = Auth.getToken().slice(-8) + "|" + Auth.getDudiToken().slice(-8) + "|" + Auth.getStudentToken().slice(-8);
    var pStr = "";
    try { pStr = JSON.stringify(payload || {}); } catch (e) { pStr = ""; }
    return QUERY_PREFIX + tok + "::" + action + "::" + pStr;
  }

  function readSwrCache(key) {
    if (SWR_MEM[key]) return SWR_MEM[key];
    try {
      var raw = sessionStorage.getItem(key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && parsed.ts) {
        SWR_MEM[key] = parsed;
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function writeSwrCache(key, data) {
    var entry = { ts: Date.now(), data: data };
    SWR_MEM[key] = entry;
    try {
      var serialized = JSON.stringify(entry);
      if (serialized.length > 260000) return;
      try {
        sessionStorage.setItem(key, serialized);
      } catch (quotaErr) {
        for (var i = sessionStorage.length - 1; i >= 0; i--) {
          var k = sessionStorage.key(i);
          if (k && k.indexOf(QUERY_PREFIX) === 0) sessionStorage.removeItem(k);
        }
        try { sessionStorage.setItem(key, serialized); } catch (e2) {}
      }
    } catch (e) {}
  }

  function invalidateQueryCache(prefixOrAction) {
    var filter = prefixOrAction ? String(prefixOrAction) : "";
    Object.keys(SWR_MEM).forEach(function (k) {
      if (!filter || k.indexOf(filter) >= 0) delete SWR_MEM[k];
    });
    try {
      for (var i = sessionStorage.length - 1; i >= 0; i--) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf(QUERY_PREFIX) === 0 && (!filter || k.indexOf(filter) >= 0)) {
          sessionStorage.removeItem(k);
        }
      }
    } catch (e) {}
  }

  // Toast System
  function ensureToastStack() {
    var el = document.getElementById("toast-stack");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast-stack";
      document.body.appendChild(el);
    }
    return el;
  }

  function toast(message, type, durationMs) {
    var stack = ensureToastStack();
    var item = document.createElement("div");
    item.className = "toast-item toast-" + (type || "info");
    item.innerHTML = '<span>' + escapeHtml(message) + '</span><button type="button" style="background:none;border:0;color:#fff;font-weight:800;cursor:pointer;font-size:15px;line-height:1">&times;</button>';
    item.querySelector("button").onclick = function () { item.remove(); };
    stack.appendChild(item);
    setTimeout(function () { if (item.parentNode) item.remove(); }, durationMs || 4500);
  }

  // Modal System
  function closeModal(id) {
    var el = id ? document.getElementById(id) : document.querySelector(".modal-backdrop:last-of-type");
    if (el) el.remove();
  }

  function openModal(opts) {
    var modalId = opts.id || ("modal_" + Date.now());
    var existing = document.getElementById(modalId);
    if (existing) existing.remove();
    var backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.id = modalId;
    var sizeCls = opts.size === "xl" ? "modal-xl" : (opts.size === "lg" ? "modal-lg" : "");
    backdrop.innerHTML =
      '<div class="modal-card ' + sizeCls + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head">' +
          '<h3 class="text-lg">' + escapeHtml(opts.title || "Dialog") + '</h3>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-modal-close="1" aria-label="Tutup">&times;</button>' +
        '</div>' +
        '<div class="modal-body">' + (opts.bodyHtml || "") + '</div>' +
        (opts.footerHtml ? '<div class="modal-foot">' + opts.footerHtml + '</div>' : '') +
      '</div>';

    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop && opts.closeOnBackdrop !== false) backdrop.remove();
      if (ev.target.closest && ev.target.closest("[data-modal-close]")) backdrop.remove();
    });
    document.body.appendChild(backdrop);
    if (typeof opts.onMount === "function") opts.onMount(backdrop);
    return backdrop;
  }

  function confirmDialog(title, message, confirmLabel, danger) {
    return new Promise(function (resolve) {
      var settled = false;
      var modal = openModal({
        title: title || "Konfirmasi",
        bodyHtml: '<p style="margin:0;color:#334155;white-space:pre-line">' + escapeHtml(message) + '</p>',
        footerHtml:
          '<button type="button" class="btn btn-outline" data-act="cancel">Batal</button>' +
          '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-act="ok">' + escapeHtml(confirmLabel || "Ya, Lanjutkan") + '</button>',
        onMount: function (el) {
          el.querySelector('[data-act="cancel"]').onclick = function () { settled = true; el.remove(); resolve(false); };
          el.querySelector('[data-act="ok"]').onclick = function () { settled = true; el.remove(); resolve(true); };
          el.addEventListener("click", function (ev) {
            if (!settled && (ev.target === el || (ev.target.closest && ev.target.closest("[data-modal-close]")))) {
              settled = true;
              resolve(false);
            }
          });
        }
      });
    });
  }

  function openGasConfigModal(errorHint) {
    var cur = getWebAppUrl();
    openModal({
      id: "gas-config-modal",
      title: "Konfigurasi Koneksi Google Apps Script (/exec)",
      size: "lg",
      bodyHtml:
        (errorHint ? '<div class="alert alert-warning mb-4"><div><strong>Koneksi Backend Belum Terotorisasi / Gagal:</strong><br>' + escapeHtml(errorHint) + '</div></div>' : '') +
        '<div class="alert alert-info mb-4"><div>' +
          '<strong>Panduan Aktivasi 1x di Google Apps Script Editor:</strong>' +
          '<ol style="margin:6px 0 0 18px;padding:0;font-size:12.5px">' +
            '<li>Buka <a href="' + CONFIG.GAS_EDITOR_URL + '" target="_blank" rel="noopener">Project Apps Script Anda ↗</a>.</li>' +
            '<li>Di menu atas, pilih fungsi <code>setupDanSeedAwal</code> (atau <code>setupSheets</code>) lalu klik <strong>Jalankan</strong> → beri izin akses Spreadsheet &amp; Drive.</li>' +
            '<li>Klik <strong>Terapkan (Deploy)</strong> → <strong>Kelola penerapan</strong> (atau <strong>Deployment Baru</strong> → Aplikasi Web) → Jalankan sebagai: <strong>Saya (Me)</strong>, Yang memiliki akses: <strong>Siapa saja (Anyone)</strong> → salin URL <code>.../exec</code> lalu tempel di bawah.</li>' +
          '</ol>' +
        '</div></div>' +
        '<div class="field-group">' +
          '<label class="field-label">URL Web App Google Apps Script (berakhiran /exec)</label>' +
          '<input type="url" id="gas-url-input" value="' + escapeHtml(cur) + '" placeholder="https://script.google.com/macros/s/.../exec">' +
          '<div class="field-hint">Disimpan di browser ini (override lokal). Kosongkan untuk kembali ke URL bawaan.</div>' +
        '</div>' +
        '<div id="gas-ping-status" class="text-sm"></div>',
      footerHtml:
        '<button type="button" class="btn btn-outline" id="btn-test-gas-ping">Uji Koneksi (Ping)</button>' +
        '<button type="button" class="btn btn-primary" id="btn-save-gas-url">Simpan &amp; Muat Ulang</button>',
      onMount: function (m) {
        var inp = m.querySelector("#gas-url-input");
        var st = m.querySelector("#gas-ping-status");
        m.querySelector("#btn-test-gas-ping").onclick = async function () {
          var u = inp.value.trim();
          if (!isValidGasExecUrl(u)) {
            st.innerHTML = '<span class="badge badge-red">Format URL tidak valid (harus https://script.google.com/macros/s/.../exec)</span>';
            return;
          }
          st.innerHTML = '<span class="badge badge-blue">Menguji ping ke Apps Script...</span>';
          try {
            var r = await fetch(u + "?action=ping&_t=" + Date.now(), { redirect: "follow" });
            var txt = await r.text();
            var j = JSON.parse(txt);
            if (j && j.ok) {
              st.innerHTML = '<span class="badge badge-emerald">TERHUBUNG! ' + escapeHtml(j.data.service + " v" + j.data.version) + '</span>';
            } else {
              st.innerHTML = '<span class="badge badge-red">Error: ' + escapeHtml(j.error || "Respons tidak valid") + '</span>';
            }
          } catch (e) {
            st.innerHTML = '<span class="badge badge-red">Gagal: Endpoint mengembalikan HTML / 403. Pastikan izin Apps Script sudah diotorisasi &amp; akses "Siapa saja (Anyone)".</span>';
          }
        };
        m.querySelector("#btn-save-gas-url").onclick = function () {
          try {
            setWebAppUrl(inp.value.trim());
            toast("URL Web App Apps Script berhasil disimpan.", "success");
            m.remove();
            window.location.reload();
          } catch (e) {
            toast(e.message, "error");
          }
        };
      }
    });
  }

  // Dual-Host API Caller
  var gasWarnShown = false;
  async function apiCall(action, payload, opts) {
    opts = opts || {};
    var authObj = {
      token: opts.noAuth ? "" : Auth.getToken(),
      aiGateToken: Auth.getAiGateToken(),
      dudiToken: Auth.getDudiToken(),
      studentToken: Auth.getStudentToken()
    };

    if (isRunningInsideGas()) {
      return new Promise(function (resolve, reject) {
        window.google.script.run
          .withSuccessHandler(function (res) {
            if (!res || !res.ok) {
              var err = new Error((res && res.error) || "Permintaan gagal.");
              err.status = (res && res.status) || 500;
              reject(err);
            } else {
              resolve(res.data);
            }
          })
          .withFailureHandler(function (e) {
            reject(new Error((e && e.message) || "Gagal terhubung ke Apps Script."));
          })
          .handleRpcRequest(action, payload || {}, authObj);
      });
    }

    var baseUrl = getWebAppUrl();
    if (!baseUrl || !isValidGasExecUrl(baseUrl)) {
      if (!opts.silent) openGasConfigModal("URL Web App Google Apps Script belum disetel.");
      throw new Error("URL Web App Google Apps Script belum valid.");
    }

    var timeoutMs = opts.timeoutMs || 40000;
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs);

    try {
      var res = await fetch(baseUrl + "?_t=" + Date.now(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        redirect: "follow",
        signal: controller.signal,
        body: JSON.stringify({
          action: action,
          payload: payload || {},
          auth: authObj
        })
      });
      clearTimeout(timer);

      var text = await res.text();
      var parsed;
      try {
        parsed = JSON.parse(text);
      } catch (parseErr) {
        var htmlHint = "Server Apps Script mengembalikan halaman HTML (HTTP " + res.status + "), biasanya karena Web App belum diotorisasi atau akses belum disetel ke 'Siapa saja (Anyone)'.";
        if (!opts.silent && !gasWarnShown) {
          gasWarnShown = true;
          openGasConfigModal(htmlHint);
        }
        var eHtml = new Error(htmlHint);
        eHtml.status = res.status || 502;
        eHtml.isGasAuthIssue = true;
        throw eHtml;
      }

      if (!parsed || !parsed.ok) {
        var status = (parsed && parsed.status) || res.status || 500;
        var err = new Error((parsed && parsed.error) || "Terjadi kesalahan pada server.");
        err.status = status;
        if (status === 401 && !opts.skipAuthRedirect) {
          if (opts.portalType === "DUDI") {
            Auth.clearDudi();
          } else if (opts.portalType === "STUDENT") {
            Auth.clearStudent();
          } else if (Auth.getToken() && !opts.noAuth) {
            Auth.clearTeacher();
            if (!/login\.html|index\.html|portal-/i.test(window.location.pathname)) {
              toast("Sesi login berakhir. Mengalihkan ke halaman masuk...", "warning");
              setTimeout(function () { window.location.href = "login.html"; }, 900);
            }
          }
        }
        throw err;
      }
      if (!isReadOnlyAction(action) && action !== "batch" && action !== "getImagesAsDataUri") {
        invalidateQueryCache();
      }
      return parsed.data;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === "AbortError") {
        throw new Error("Koneksi ke Google Apps Script melebihi batas waktu (" + Math.round(timeoutMs / 1000) + " detik). Silakan coba lagi.");
      }
      throw err;
    }
  }

  async function batchCall(calls, opts) {
    var res = await apiCall("batch", { calls: calls || [] }, opts);
    var byId = {};
    if (res && Array.isArray(res.results)) {
      res.results.forEach(function (r) { byId[r.id] = r; });
    }
    return { results: (res && res.results) || [], byId: byId };
  }

  async function apiQuery(action, payload, onData, opts) {
    opts = opts || {};
    var ttl = opts.ttlMs !== undefined ? opts.ttlMs : QUERY_TTL_MS;
    var key = buildQueryKey(action, payload);
    var cached = opts.noCache ? null : readSwrCache(key);
    var cachedJson = "";

    if (cached && cached.data !== undefined) {
      try { cachedJson = JSON.stringify(cached.data); } catch (e) {}
      var age = Date.now() - cached.ts;
      if (typeof onData === "function") {
        onData(cached.data, { fromCache: true, isStale: age > ttl });
      }
      if (opts.revalidate === false && age <= ttl) {
        return cached.data;
      }
    }

    var inflightKey = key;
    if (!INFLIGHT_MAP[inflightKey]) {
      setSyncing(true);
      INFLIGHT_MAP[inflightKey] = apiCall(action, payload, opts).finally(function () {
        delete INFLIGHT_MAP[inflightKey];
        setSyncing(false);
      });
    }

    var freshData = await INFLIGHT_MAP[inflightKey];
    if (!opts.noCache) writeSwrCache(key, freshData);
    var freshJson = "";
    try { freshJson = JSON.stringify(freshData); } catch (e) {}

    if (!cached || freshJson !== cachedJson || opts.alwaysNotify) {
      if (typeof onData === "function") {
        onData(freshData, { fromCache: false, isStale: false });
      }
    }
    return freshData;
  }

  // Google Drive Image Fallback Helpers
  function extractDriveId(raw) {
    var s = String(raw || "").trim();
    if (!s || s === CONFIG.BRANDING_DISABLED) return "";
    var m = s.match(/\/file\/d\/([A-Za-z0-9_-]{10,120})/) ||
            s.match(/\/d\/([A-Za-z0-9_-]{10,120})/) ||
            s.match(/[?&]id=([A-Za-z0-9_-]{10,120})/);
    if (m) return m[1];
    if (/^[A-Za-z0-9_-]{20,80}$/.test(s)) return s;
    return "";
  }

  function buildImageCandidates(rawUrl, fallbackDefaultUrl, size) {
    var s = String(rawUrl || "").trim();
    if (s === CONFIG.BRANDING_DISABLED) return [];
    var target = s || fallbackDefaultUrl || "";
    if (!target) return [];
    if (target.indexOf("data:image/") === 0) return [target];
    var id = extractDriveId(target);
    if (id) {
      var sz = size || "w1200";
      return [
        "https://drive.google.com/thumbnail?id=" + id + "&sz=" + sz,
        "https://lh3.googleusercontent.com/d/" + id + "=w1200",
        "https://drive.google.com/uc?export=view&id=" + id
      ];
    }
    return [target];
  }

  global.__imgFallback = function (imgEl) {
    try {
      var list = JSON.parse(imgEl.getAttribute("data-fallbacks") || "[]");
      var idx = Number(imgEl.getAttribute("data-fb-idx") || "0") + 1;
      if (idx < list.length) {
        imgEl.setAttribute("data-fb-idx", String(idx));
        imgEl.src = list[idx];
      } else {
        var onFailId = imgEl.getAttribute("data-onfail-show");
        imgEl.style.display = "none";
        if (onFailId) {
          var fb = document.getElementById(onFailId);
          if (fb) fb.style.display = "block";
        }
      }
    } catch (e) {
      imgEl.style.display = "none";
    }
  };

  function renderDriveImg(rawUrl, opts) {
    opts = opts || {};
    var cands = buildImageCandidates(rawUrl, opts.defaultUrl, opts.size);
    if (cands.length === 0) return opts.emptyHtml || "";
    var alt = escapeHtml(opts.alt || "");
    var cls = escapeHtml(opts.className || "");
    var style = escapeHtml(opts.style || "");
    var onFail = opts.onFailShowId ? ' data-onfail-show="' + escapeHtml(opts.onFailShowId) + '"' : "";
    return '<img src="' + escapeHtml(cands[0]) + '" alt="' + alt + '" class="' + cls + '" style="' + style + '" data-fb-idx="0" data-fallbacks="' + escapeHtml(JSON.stringify(cands)) + '"' + onFail + ' onerror="window.__imgFallback(this)">';
  }

  function renderBrandLogo(logoUrl, sizePx) {
    var sz = sizePx || 40;
    var fbId = "logo_fb_" + Math.random().toString(36).slice(2, 8);
    var img = renderDriveImg(logoUrl, {
      defaultUrl: CONFIG.DEFAULT_LOGO_URL,
      size: "w400",
      alt: "Logo Sekolah",
      style: "width:" + sz + "px;height:" + sz + "px;object-fit:contain",
      onFailShowId: fbId
    });
    if (!img) {
      return '<div style="width:' + sz + 'px;height:' + sz + 'px;border-radius:10px;background:linear-gradient(135deg,#075985,#059669);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:' + Math.round(sz * 0.36) + 'px">PKL</div>';
    }
    return img + '<div id="' + fbId + '" style="display:none;width:' + sz + 'px;height:' + sz + 'px;border-radius:10px;background:linear-gradient(135deg,#075985,#059669);color:#fff;font-weight:800;line-height:' + sz + 'px;text-align:center;font-size:' + Math.round(sz * 0.36) + 'px">PKL</div>';
  }

  // INVARIAN Catatan.md: Bila Kop Surat gambar aktif, JANGAN duplikasi teks nama sekolah!
  function renderPrintLetterhead(school, embeddedDataUri) {
    var rawKop = school && school.letterheadUrl !== undefined ? school.letterheadUrl : CONFIG.DEFAULT_LETTERHEAD_URL;
    if (rawKop === CONFIG.BRANDING_DISABLED) {
      return '<div class="doc-kop">' +
        '<div style="font-size:15pt;font-weight:700;text-transform:uppercase">' + escapeHtml((school && school.schoolName) || CONFIG.DEFAULT_SCHOOL_NAME) + '</div>' +
        (school && school.schoolAddress ? '<div style="font-size:10pt">' + escapeHtml(school.schoolAddress) + '</div>' : '') +
      '</div>';
    }
    if (embeddedDataUri) {
      return '<div class="doc-kop"><img src="' + embeddedDataUri + '" alt="Kop Surat Sekolah"></div>';
    }
    var fbId = "kop_fb_" + Math.random().toString(36).slice(2, 8);
    var img = renderDriveImg(rawKop, {
      defaultUrl: CONFIG.DEFAULT_LETTERHEAD_URL,
      size: "w1600",
      alt: "Kop Surat Sekolah",
      onFailShowId: fbId
    });
    return '<div class="doc-kop">' + img +
      '<div id="' + fbId + '" style="display:none">' +
        '<div style="font-size:15pt;font-weight:700;text-transform:uppercase">' + escapeHtml((school && school.schoolName) || CONFIG.DEFAULT_SCHOOL_NAME) + '</div>' +
        (school && school.schoolAddress ? '<div style="font-size:10pt">' + escapeHtml(school.schoolAddress) + '</div>' : '') +
      '</div></div>';
  }

  // Image Compressor & File Reader
  function compressImageFileToDataUri(file, maxW, maxH, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("File tidak ditemukan."));
      if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
        return reject(new Error("Format SVG tidak diperbolehkan demi keamanan. Gunakan PNG, JPG, atau WebP."));
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Gagal membaca file.")); };
      reader.onload = function (ev) {
        var img = new Image();
        img.onerror = function () { reject(new Error("File bukan gambar yang valid.")); };
        img.onload = function () {
          var w = img.width, h = img.height;
          var mw = maxW || 1200, mh = maxH || 1200;
          if (w > mw || h > mh) {
            var ratio = Math.min(mw / w, mh / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          var canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext("2d");
          var isPng = file.type === "image/png";
          if (!isPng) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          var outMime = isPng ? "image/png" : "image/jpeg";
          resolve(canvas.toDataURL(outMime, quality || 0.85));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function fileToDataUri(file, maxBytes) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("File kosong."));
      if (/svg|html|javascript/i.test(file.type) || /\.(svg|html?|js)$/i.test(file.name)) {
        return reject(new Error("Tipe file tidak diizinkan demi keamanan."));
      }
      var limit = maxBytes || (4 * 1024 * 1024);
      if (file.size > limit) {
        return reject(new Error("Ukuran file melebihi batas maksimal " + Math.round(limit / 1024 / 1024) + " MB."));
      }
      if (file.type && file.type.indexOf("image/") === 0 && file.type !== "image/gif") {
        return compressImageFileToDataUri(file, 1400, 1400, 0.84).then(resolve, reject);
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Gagal membaca file.")); };
      reader.onload = function (ev) { resolve(ev.target.result); };
      reader.readAsDataURL(file);
    });
  }

  // SignaturePad Component
  function createSignaturePad(container, opts) {
    opts = opts || {};
    var currentUrl = opts.initialUrl || "";
    var onChange = opts.onChange || function () {};
    var uid = "sig_" + Math.random().toString(36).slice(2, 8);

    container.innerHTML =
      '<div class="sig-wrap">' +
        '<div id="' + uid + '_prev" class="mb-2" style="' + (currentUrl ? '' : 'display:none') + '">' +
          '<div class="text-xs text-subtle mb-1">Pratinjau Tanda Tangan Tersimpan:</div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;display:inline-block">' +
            (currentUrl ? renderDriveImg(currentUrl, { size: "w600", style: "height:64px;object-fit:contain" }) : '') +
          '</div>' +
        '</div>' +
        '<canvas id="' + uid + '_cv" class="sig-canvas" width="560" height="160"></canvas>' +
        '<div class="flex flex-wrap items-center justify-between gap-2 mt-2">' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" class="btn btn-outline btn-xs" id="' + uid + '_clear">Bersihkan Kanvas</button>' +
            '<label class="btn btn-outline btn-xs" style="margin:0;cursor:pointer">Upload PNG/JPG<input type="file" id="' + uid + '_file" accept="image/png,image/jpeg,image/webp" style="display:none"></label>' +
          '</div>' +
          '<button type="button" class="btn btn-danger-outline btn-xs" id="' + uid + '_remove">Hapus TTD</button>' +
        '</div>' +
      '</div>';

    var cv = container.querySelector("#" + uid + "_cv");
    var ctx = cv.getContext("2d");
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    var drawing = false;
    var dirty = false;

    function getPt(e) {
      var rect = cv.getBoundingClientRect();
      var cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      var cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
      return { x: cx * (cv.width / rect.width), y: cy * (cv.height / rect.height) };
    }
    function start(e) {
      e.preventDefault();
      drawing = true;
      var p = getPt(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    }
    function move(e) {
      if (!drawing) return;
      e.preventDefault();
      var p = getPt(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      dirty = true;
    }
    function end() {
      if (!drawing) return;
      drawing = false;
      if (dirty) {
        currentUrl = cv.toDataURL("image/png");
        onChange(currentUrl);
      }
    }

    cv.addEventListener("mousedown", start);
    cv.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    cv.addEventListener("touchstart", start, { passive: false });
    cv.addEventListener("touchmove", move, { passive: false });
    cv.addEventListener("touchend", end);

    container.querySelector("#" + uid + "_clear").onclick = function () {
      ctx.clearRect(0, 0, cv.width, cv.height);
      dirty = false;
    };
    container.querySelector("#" + uid + "_remove").onclick = function () {
      ctx.clearRect(0, 0, cv.width, cv.height);
      dirty = false;
      currentUrl = "";
      container.querySelector("#" + uid + "_prev").style.display = "none";
      onChange("");
    };
    container.querySelector("#" + uid + "_file").onchange = async function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      try {
        var uri = await compressImageFileToDataUri(f, 600, 240, 0.9);
        currentUrl = uri;
        dirty = false;
        ctx.clearRect(0, 0, cv.width, cv.height);
        var prev = container.querySelector("#" + uid + "_prev");
        prev.style.display = "block";
        prev.innerHTML = '<div class="text-xs text-subtle mb-1">TTD Siap Disimpan:</div><img src="' + uri + '" style="height:64px;object-fit:contain;border:1px solid #e2e8f0;border-radius:8px;padding:4px;background:#fff">';
        onChange(uri);
        toast("Gambar tanda tangan dimuat.", "success");
      } catch (e) {
        toast(e.message, "error");
      }
    };

    return {
      getValue: function () { return currentUrl; },
      clear: function () { ctx.clearRect(0, 0, cv.width, cv.height); currentUrl = ""; }
    };
  }

  // Date, URL & Clipboard Formatters
  var MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  function formatDateId(raw) {
    if (!raw) return "—";
    var d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw);
    return d.getDate() + " " + MONTHS_ID[d.getMonth()] + " " + d.getFullYear();
  }
  function formatDateTimeId(raw) {
    if (!raw) return "—";
    var d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw);
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    return formatDateId(raw) + ", " + hh + ":" + mm;
  }

  function getCurrentSiteBaseUrl(school) {
    if (school && school.portalBaseUrl) return school.portalBaseUrl.replace(/\/+$/, "");
    var loc = window.location;
    if (loc.protocol === "file:") return "";
    var dir = loc.pathname.replace(/\/[^/]*$/, "");
    return loc.origin + dir;
  }

  function buildPortalAbsoluteUrl(relativePath, school) {
    var base = getCurrentSiteBaseUrl(school);
    var cleanRel = String(relativePath || "").replace(/^\/+/, "");
    return base ? (base + "/" + cleanRel) : cleanRel;
  }

  function buildWhatsAppUrl(phone, text) {
    var digits = String(phone || "").replace(/\D/g, "");
    if (digits.indexOf("0") === 0) digits = "62" + digits.slice(1);
    var base = digits ? ("https://wa.me/" + digits) : "https://wa.me/";
    return base + "?text=" + encodeURIComponent(text || "");
  }

  async function copyToClipboard(text, label) {
    try {
      await navigator.clipboard.writeText(String(text));
      toast((label || "Teks") + " berhasil disalin!", "success", 2500);
    } catch (e) {
      var ta = document.createElement("textarea");
      ta.value = String(text);
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast((label || "Teks") + " berhasil disalin!", "success", 2500);
    }
  }

  // Excel Engine (SheetJS CDN on-demand + CSV fallback)
  var xlsxPromise = null;
  function loadSheetJs() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
      s.onload = function () { resolve(window.XLSX); };
      s.onerror = function () { reject(new Error("Gagal memuat library SheetJS dari CDN.")); };
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }

  var Excel = {
    exportSheet: async function (filename, sheetName, headers, rows) {
      try {
        var XLSX = await loadSheetJs();
        var aoa = [headers].concat(rows.map(function (r) { return r.map(function (c) { return c === null || c === undefined ? "" : c; }); }));
        var ws = XLSX.utils.aoa_to_sheet(aoa);
        ws["!cols"] = headers.map(function (h, idx) {
          var maxLen = String(h).length;
          rows.slice(0, 60).forEach(function (r) { maxLen = Math.max(maxLen, String(r[idx] || "").length); });
          return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
        });
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, (sheetName || "Data").slice(0, 31));
        XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : (filename + ".xlsx"));
        toast("File Excel (.xlsx) berhasil diunduh.", "success");
      } catch (e) {
        // Fallback CSV UTF-8 BOM jika offline
        var csvLines = [headers].concat(rows).map(function (r) {
          return r.map(function (cell) {
            var s = String(cell === null || cell === undefined ? "" : cell).replace(/"/g, '""');
            return '"' + s + '"';
          }).join(",");
        });
        var blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename.replace(/\.xlsx$/i, "") + ".csv";
        a.click();
        toast("Offline fallback: file CSV berhasil diunduh.", "warning");
      }
    },
    parseFile: async function (file) {
      if (!file) throw new Error("Pilih file Excel (.xlsx/.xls) atau CSV terlebih dahulu.");
      var XLSX = await loadSheetJs();
      var buf = await file.arrayBuffer();
      var wb = XLSX.read(buf, { type: "array" });
      var firstSheet = wb.Sheets[wb.SheetNames[0]];
      return XLSX.utils.sheet_to_json(firstSheet, { defval: "", raw: false });
    }
  };

  // Word (.doc) Offline Export Engine — Arial Narrow 12pt MSO HTML
  var Word = {
    fetchEmbeddedImages: async function (urls) {
      var uniq = [];
      (urls || []).forEach(function (u) {
        var s = String(u || "").trim();
        if (s && s !== CONFIG.BRANDING_DISABLED && uniq.indexOf(s) < 0) uniq.push(s);
      });
      if (uniq.length === 0) return {};
      try {
        var res = await apiCall("getImagesAsDataUri", { urls: uniq }, { silent: true, timeoutMs: 45000 });
        return (res && res.images) || {};
      } catch (e) {
        return {};
      }
    },
    downloadDoc: function (filename, bodyHtml, opts) {
      opts = opts || {};
      var landscape = Boolean(opts.landscape);
      var pageSize = landscape ? "29.7cm 21.0cm" : "21.0cm 29.7cm";
      var orientation = landscape ? "landscape" : "portrait";
      var doc =
        '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
        '<head><meta charset="utf-8"><title>' + escapeHtml(opts.title || filename) + '</title>' +
        '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
        '<style>' +
          '@page WordSection1 { size: ' + pageSize + '; mso-page-orientation: ' + orientation + '; margin: 1.4cm 1.5cm 1.4cm 1.5cm; }' +
          'div.WordSection1 { page: WordSection1; }' +
          'body { font-family: "Arial Narrow", Arial, sans-serif; font-size: 12pt; color: #000000; line-height: 1.35; }' +
          'h1,h2,h3 { font-family: "Arial Narrow", Arial, sans-serif; margin: 6pt 0 4pt; }' +
          'table { border-collapse: collapse; width: 100%; font-family: "Arial Narrow", Arial, sans-serif; font-size: 11pt; }' +
          'th, td { border: 1px solid #000000; padding: 4pt 5pt; vertical-align: top; }' +
          'th { background: #e6eef5; font-weight: bold; text-align: center; }' +
          'table.no-border, table.no-border td, table.no-border th { border: none !important; }' +
          '.page-break { page-break-before: always; }' +
          '.kop { text-align: center; border-bottom: 3px double #000; padding-bottom: 6pt; margin-bottom: 10pt; }' +
        '</style></head>' +
        '<body><div class="WordSection1">' + bodyHtml + '</div></body></html>';

      var blob = new Blob(["\uFEFF" + doc], { type: "application/msword;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = filename.endsWith(".doc") ? filename : (filename + ".doc");
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
      toast("Dokumen Microsoft Word (.doc) berhasil diunduh.", "success");
    }
  };

  function renderMobileBottomNav(items) {
    var existing = document.getElementById("mobile-bottom-nav");
    if (existing) existing.remove();
    if (!items || !items.length) {
      document.body.classList.remove("has-bottom-nav");
      return null;
    }
    document.body.classList.add("has-bottom-nav");
    var nav = document.createElement("nav");
    nav.id = "mobile-bottom-nav";
    nav.className = "mobile-bottom-nav no-print";
    nav.setAttribute("aria-label", "Navigasi Bawah Mobile");

    items.forEach(function (it, idx) {
      var el = document.createElement(it.href && !it.onClick ? "a" : "button");
      if (el.tagName === "BUTTON") el.type = "button";
      else el.href = it.href;
      el.className = "bn-item" + (it.active ? " active" : "") + (it.cta ? " bn-cta" : "");
      el.setAttribute("data-bn-id", it.id || ("bn_" + idx));
      el.innerHTML =
        (it.badge ? '<span class="bn-badge">' + escapeHtml(it.badge) + '</span>' : '') +
        '<span class="bn-pill">' + (it.ico || "•") + '</span>' +
        '<span class="bn-label">' + escapeHtml(it.label || "") + '</span>';
      if (typeof it.onClick === "function") {
        el.onclick = function (ev) { it.onClick(ev, el, nav); };
      }
      nav.appendChild(el);
    });

    document.body.appendChild(nav);
    return nav;
  }

  function openAdminMasterQuickSheet(activePage) {
    var links = [
      { id: "db-students", href: "db-students.html", ico: "📚", label: "Master Data Murid" },
      { id: "db-teachers", href: "db-teachers.html", ico: "👩‍🏫", label: "Master Data Guru" },
      { id: "db-dudi", href: "db-dudi.html", ico: "🏭", label: "Master Data DUDI" },
      { id: "admin-portals", href: "admin-portals.html", ico: "🗂️", label: "Direktori Portal Sekolah" },
      { id: "admin-ai", href: "admin-ai.html", ico: "✨", label: "Kunci API AI (Gemini)" },
      { id: "admin-system", href: "admin-system.html", ico: "⚙️", label: "Pengaturan Sistem & Reset" }
    ];
    openModal({
      title: "Administrasi & Master Data",
      bodyHtml:
        '<div class="grid grid-2" style="gap:10px">' +
          links.map(function (l) {
            var isCur = activePage === l.id;
            return '<a href="' + l.href + '" class="btn ' + (isCur ? 'btn-primary' : 'btn-outline') + '" style="justify-content:flex-start;padding:12px 14px">' +
              '<span>' + l.ico + '</span><span>' + escapeHtml(l.label) + '</span></a>';
          }).join("") +
        '</div>'
    });
  }

  function mountShellBottomNav(user, activePage) {
    var sb = document.getElementById("app-sidebar");
    var bd = document.getElementById("sb-backdrop");
    var toggleMenu = function () {
      if (sb) sb.classList.toggle("open");
      if (bd) bd.classList.toggle("open");
    };
    if (user && user.role === "ADMIN") {
      var masterIds = ["db-students", "db-teachers", "db-dudi", "admin-portals", "admin-ai", "admin-system"];
      renderMobileBottomNav([
        { id: "dashboard", ico: "📊", label: "Dashboard", href: "dashboard.html", active: activePage === "dashboard" },
        { id: "admin", ico: "🛡️", label: "Admin", href: "admin.html", active: activePage === "admin" },
        { id: "master", ico: "📚", label: "Master", active: masterIds.indexOf(activePage) >= 0, onClick: function () { openAdminMasterQuickSheet(activePage); } },
        { id: "portals", ico: "🔑", label: "Portal", href: "portals.html", active: activePage === "portals" },
        { id: "menu", ico: "☰", label: "Menu", onClick: toggleMenu }
      ]);
    } else {
      renderMobileBottomNav([
        { id: "dashboard", ico: "📊", label: "Dashboard", href: "dashboard.html", active: activePage === "dashboard" },
        { id: "students", ico: "🎓", label: "Murid", href: "students.html", active: activePage === "students" || activePage === "student-detail" },
        { id: "dudi", ico: "🏢", label: "DUDI", href: "dudi.html", active: activePage === "dudi" },
        { id: "rubrics", ico: "📋", label: "Rubrik", href: "rubrics.html", active: activePage === "rubrics" },
        { id: "menu", ico: "☰", label: "Menu", onClick: toggleMenu }
      ]);
    }
  }

  // TeacherShell (Sidebar + Topbar + Auth Guard + Optimistic 0ms Render + Mobile Bottom Nav)
  var TeacherShell = {
    mount: async function (opts) {
      opts = opts || {};
      var token = Auth.getToken();
      if (!token) {
        window.location.href = "login.html";
        return null;
      }

      var cachedUser = Auth.getCachedUser();
      var cachedSchool = Auth.getCachedSchool();
      var meData = null;
      var optimistic = Boolean(cachedUser && cachedUser.id && cachedUser.role);

      if (!optimistic) {
        try {
          meData = await apiCall("me", {});
          Auth.setSession(token, meData.user, meData.systemSettings);
        } catch (err) {
          if (err.isGasAuthIssue) return null;
          Auth.clearTeacher();
          window.location.href = "login.html";
          return null;
        }
      }

      var user = optimistic ? cachedUser : meData.user;
      var school = (optimistic ? cachedSchool : meData.systemSettings) || {};
      if (opts.requireAdmin && user.role !== "ADMIN") {
        toast("Akses khusus Administrator Sekolah.", "error");
        window.location.href = "dashboard.html";
        return null;
      }

      var activePage = opts.activePage || "";
      var isAdmin = user.role === "ADMIN";
      var groups = [
        {
          id: "pkl",
          label: "Manajemen PKL",
          items: [
            { id: "students", href: "students.html", ico: "🎓", label: "Murid & Penempatan" },
            { id: "dudi", href: "dudi.html", ico: "🏢", label: "Mitra DUDI & Portal" },
            { id: "rubrics", href: "rubrics.html", ico: "📋", label: "Rubrik TP & 28 Preset" },
            { id: "modules", href: "modules.html", ico: "📘", label: "Modul Ajar 6 Bulan" },
            { id: "portals", href: "portals.html", ico: "🔑", label: "Akses Portal & Kartu" }
          ]
        },
        {
          id: "settings",
          label: "Pengaturan & Panduan",
          items: [
            { id: "settings", href: "settings.html", ico: "⚖️", label: "Konfigurasi KKM" },
            { id: "profile", href: "profile.html", ico: "✍️", label: "Profil & Tanda Tangan" },
            { id: "guide", href: "guide.html", ico: "📖", label: "Panduan Pengguna" }
          ]
        }
      ];

      if (isAdmin) {
        groups.push({
          id: "admin",
          label: "Administrasi Sekolah",
          items: [
            { id: "admin", href: "admin.html", ico: "🛡️", label: "Panel Admin & Audit" },
            { id: "admin-portals", href: "admin-portals.html", ico: "🗂️", label: "Direktori Portal Sekolah" },
            { id: "admin-ai", href: "admin-ai.html", ico: "✨", label: "Kunci API AI (Gemini)" },
            { id: "admin-system", href: "admin-system.html", ico: "⚙️", label: "Pengaturan Sistem & Reset" }
          ]
        });
        groups.push({
          id: "master",
          label: "Master Database",
          items: [
            { id: "db-students", href: "db-students.html", ico: "📚", label: "Master Data Murid" },
            { id: "db-teachers", href: "db-teachers.html", ico: "👩‍🏫", label: "Master Data Guru" },
            { id: "db-dudi", href: "db-dudi.html", ico: "🏭", label: "Master Data DUDI" }
          ]
        });
      }

      // Mutual-exclusion accordion: buka hanya grup yang berisi halaman aktif
      var openGroupId = "pkl";
      groups.forEach(function (g) {
        if (g.items.some(function (it) { return it.id === activePage; })) openGroupId = g.id;
      });

      var initials = (user.name || "U").split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("");
      var avatarHtml = user.avatarUrl
        ? renderDriveImg(user.avatarUrl, { size: "w200", alt: user.name })
        : escapeHtml(initials);

      var roleLabel = isAdmin ? "Administrator Sekolah" : "Guru Pembimbing";

      var navHtml = '<a class="nav-link ' + (activePage === "dashboard" ? "active" : "") + '" href="dashboard.html"><span class="nav-ico">📊</span><span>Dashboard</span></a>';
      groups.forEach(function (g) {
        var collapsed = g.id !== openGroupId ? "collapsed" : "";
        navHtml += '<div class="nav-group ' + collapsed + '" data-group-id="' + g.id + '">' +
          '<button type="button" class="nav-group-btn"><span>' + escapeHtml(g.label) + '</span><span class="nav-group-arrow">▼</span></button>' +
          '<div class="nav-group-items">' +
            g.items.map(function (it) {
              return '<a class="nav-link ' + (activePage === it.id ? "active" : "") + '" href="' + it.href + '"><span class="nav-ico">' + it.ico + '</span><span>' + escapeHtml(it.label) + '</span></a>';
            }).join("") +
          '</div></div>';
      });

      var root = document.getElementById("app-root");
      root.innerHTML =
        '<div class="app-shell">' +
          '<div class="sidebar-backdrop" id="sb-backdrop"></div>' +
          '<aside class="app-sidebar" id="app-sidebar">' +
            '<div class="sidebar-brand">' +
              '<div class="sidebar-brand-logo">' + renderBrandLogo(school.logoUrl, 34) + '</div>' +
              '<div style="min-width:0">' +
                '<div class="sidebar-brand-title truncate">SIM-Nilai PKL SMK</div>' +
                '<div class="sidebar-brand-sub truncate" id="sb-school-name">' + escapeHtml(school.schoolName || CONFIG.DEFAULT_SCHOOL_NAME) + '</div>' +
              '</div>' +
            '</div>' +
            /* INVARIAN Catatan.md: Kartu profil sidebar HANYA menampilkan role badge + nama */
            '<div class="sidebar-profile">' +
              '<div class="sidebar-avatar">' + avatarHtml + '</div>' +
              '<div style="min-width:0">' +
                '<div><span class="badge ' + (isAdmin ? 'badge-amber' : 'badge-teal') + '" style="font-size:10px;padding:2px 7px">' + roleLabel + '</span></div>' +
                '<div class="font-bold text-sm truncate" style="color:#fff;margin-top:2px" id="sb-user-name">' + escapeHtml(user.name) + '</div>' +
              '</div>' +
            '</div>' +
            '<nav class="sidebar-nav">' + navHtml + '</nav>' +
            '<div class="sidebar-footer">' +
              '<a href="index.html" class="btn btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;justify-content:flex-start">🏠 Halaman Beranda</a>' +
              '<button type="button" id="btn-logout-sidebar" class="btn btn-sm" style="background:rgba(225,29,72,0.85);color:#fff;justify-content:flex-start">🚪 Keluar Akun</button>' +
            '</div>' +
          '</aside>' +
          '<div class="app-main">' +
            '<header class="mobile-topbar">' +
              '<button type="button" id="btn-mobile-menu" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#fff">☰ Menu</button>' +
              '<strong style="font-size:14px">' + escapeHtml(opts.title || "SIM-Nilai PKL SMK") + '</strong>' +
              '<a href="profile.html" style="color:#fff;font-size:12px;font-weight:700">' + escapeHtml(user.name.split(" ")[0]) + '</a>' +
            '</header>' +
            '<main class="page-container" id="page-content">' + skeletonHtml(opts.skeleton || "cards") + '</main>' +
          '</div>' +
        '</div>';

      // Mutual-exclusion accordion behavior
      var navGroups = root.querySelectorAll(".nav-group");
      navGroups.forEach(function (grp) {
        grp.querySelector(".nav-group-btn").onclick = function () {
          var willOpen = grp.classList.contains("collapsed");
          navGroups.forEach(function (other) { other.classList.add("collapsed"); });
          if (willOpen) grp.classList.remove("collapsed");
        };
      });

      var sb = document.getElementById("app-sidebar");
      var bd = document.getElementById("sb-backdrop");
      document.getElementById("btn-mobile-menu").onclick = function () { sb.classList.toggle("open"); bd.classList.toggle("open"); };
      bd.onclick = function () { sb.classList.remove("open"); bd.classList.remove("open"); };
      document.getElementById("btn-logout-sidebar").onclick = async function () {
        var ok = await confirmDialog("Keluar Akun", "Akhiri sesi login Anda di perangkat ini?", "Ya, Keluar", true);
        if (!ok) return;
        invalidateQueryCache();
        Auth.clearTeacher();
        window.location.href = "login.html";
      };

      mountShellBottomNav(user, activePage);

      var resultObj = {
        user: user,
        school: school,
        config: (meData && meData.config) || {},
        contentEl: document.getElementById("page-content")
      };

      if (optimistic) {
        setSyncing(true);
        apiCall("me", {}, { silent: true }).then(function (freshMe) {
          Auth.setSession(token, freshMe.user, freshMe.systemSettings);
          if (opts.requireAdmin && freshMe.user.role !== "ADMIN") {
            window.location.href = "dashboard.html";
            return;
          }
          var sbSchool = document.getElementById("sb-school-name");
          var sbUser = document.getElementById("sb-user-name");
          if (sbSchool && freshMe.systemSettings) sbSchool.textContent = freshMe.systemSettings.schoolName || CONFIG.DEFAULT_SCHOOL_NAME;
          if (sbUser && freshMe.user) sbUser.textContent = freshMe.user.name || "";
          Object.assign(resultObj.user, freshMe.user);
          Object.assign(resultObj.school, freshMe.systemSettings || {});
          resultObj.config = freshMe.config || {};
        }).catch(function (err) {
          if (err && err.status === 401) {
            invalidateQueryCache();
            Auth.clearTeacher();
            window.location.href = "login.html";
          }
        }).finally(function () {
          setSyncing(false);
        });
      }

      return resultObj;
    }
  };

  function severityBadge(sev, text) {
    var map = { emerald: "badge-emerald", teal: "badge-teal", amber: "badge-amber", red: "badge-red", slate: "badge-slate" };
    return '<span class="badge ' + (map[sev] || "badge-slate") + '">' + escapeHtml(text) + '</span>';
  }

  global.SIM = {
    CONFIG: CONFIG,
    Auth: Auth,
    apiCall: apiCall,
    apiQuery: apiQuery,
    batchCall: batchCall,
    invalidateQueryCache: invalidateQueryCache,
    setSyncing: setSyncing,
    skeletonHtml: skeletonHtml,
    renderMobileBottomNav: renderMobileBottomNav,
    getWebAppUrl: getWebAppUrl,
    setWebAppUrl: setWebAppUrl,
    isValidGasExecUrl: isValidGasExecUrl,
    openGasConfigModal: openGasConfigModal,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    confirmDialog: confirmDialog,
    escapeHtml: escapeHtml,
    getQueryParam: getQueryParam,
    extractDriveId: extractDriveId,
    buildImageCandidates: buildImageCandidates,
    renderDriveImg: renderDriveImg,
    renderBrandLogo: renderBrandLogo,
    renderPrintLetterhead: renderPrintLetterhead,
    compressImageFileToDataUri: compressImageFileToDataUri,
    fileToDataUri: fileToDataUri,
    createSignaturePad: createSignaturePad,
    formatDateId: formatDateId,
    formatDateTimeId: formatDateTimeId,
    todayLocalIso: todayLocalIso,
    buildPortalAbsoluteUrl: buildPortalAbsoluteUrl,
    buildWhatsAppUrl: buildWhatsAppUrl,
    copyToClipboard: copyToClipboard,
    Excel: Excel,
    Word: Word,
    TeacherShell: TeacherShell,
    severityBadge: severityBadge
  };
})(window);
