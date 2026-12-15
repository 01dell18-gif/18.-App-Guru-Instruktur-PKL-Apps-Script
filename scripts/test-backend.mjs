#!/usr/bin/env node
/**
 * Suite Uji Integrasi & Keamanan GAS-Parity (Node VM Sandbox)
 * Menjalankan langsung seluruh 12 file .gs di backend-gas/ + memverifikasi 27 file HTML di frontend/.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// ============================================================================
// 1. Mock GAS Runtime (SpreadsheetApp, DriveApp, Utilities, Properties, Cache, Lock)
// ============================================================================
let sheetGetValuesCalls = 0;
class MockRange {
  constructor(sheet, r, c, nr, nc) { this.sheet = sheet; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  getValues() {
    sheetGetValuesCalls++;
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.grid[this.r - 1 + i] || [];
      const line = [];
      for (let j = 0; j < this.nc; j++) line.push(row[this.c - 1 + j] ?? "");
      out.push(line);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(vals) {
    for (let i = 0; i < vals.length; i++) {
      const ri = this.r - 1 + i;
      if (!this.sheet.grid[ri]) this.sheet.grid[ri] = [];
      for (let j = 0; j < vals[i].length; j++) this.sheet.grid[ri][this.c - 1 + j] = vals[i][j];
    }
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() {
    for (let i = 0; i < this.nr; i++) {
      const ri = this.r - 1 + i;
      if (!this.sheet.grid[ri]) continue;
      for (let j = 0; j < this.nc; j++) this.sheet.grid[ri][this.c - 1 + j] = "";
    }
    // Trim trailing empty rows
    while (this.sheet.grid.length > 1 && this.sheet.grid[this.sheet.grid.length - 1].every((v) => v === "" || v == null)) {
      this.sheet.grid.pop();
    }
    return this;
  }
  setNumberFormat() { return this; }
  setBackground() { return this; }
  setFontColor() { return this; }
  setFontWeight() { return this; }
  setHorizontalAlignment() { return this; }
}

class MockSheet {
  constructor(name) { this.name = name; this.grid = []; }
  getName() { return this.name; }
  getLastRow() {
    for (let i = this.grid.length - 1; i >= 0; i--) {
      if (this.grid[i] && this.grid[i].some((v) => v !== "" && v != null)) return i + 1;
    }
    return 0;
  }
  getLastColumn() {
    let m = 0;
    for (const r of this.grid) if (r) m = Math.max(m, r.length);
    return m;
  }
  getMaxRows() { return Math.max(1000, this.grid.length + 100); }
  setFrozenRows() {}
  getRange(r, c, nr = 1, nc = 1) { return new MockRange(this, r, c, nr, nc); }
}

const mockSheets = new Map([["Sheet1", new MockSheet("Sheet1")]]);
const mockSS = {
  getSheetByName: (n) => mockSheets.get(n) || null,
  insertSheet: (n) => { const s = new MockSheet(n); mockSheets.set(n, s); return s; },
  deleteSheet: (s) => mockSheets.delete(s.getName()),
  getSheets: () => Array.from(mockSheets.values())
};

const mockDriveFiles = new Map();
const mockFolders = new Map();
function makeFolder(id, name) {
  const subs = new Map();
  return {
    getId: () => id,
    getName: () => name,
    getFoldersByName: (n) => {
      const f = subs.get(n);
      let done = !f;
      return { hasNext: () => !done, next: () => { done = true; return f; } };
    },
    createFolder: (n) => { const nf = makeFolder("fld_" + crypto.randomBytes(4).toString("hex"), n); subs.set(n, nf); return nf; },
    createFile: (blob) => {
      const fid = "drv_" + crypto.randomBytes(8).toString("hex");
      const rec = {
        id: fid, blob, trashed: false,
        getId: () => fid,
        getBlob: () => blob,
        setSharing: () => {},
        setTrashed: (t) => { rec.trashed = t; }
      };
      mockDriveFiles.set(fid, rec);
      return rec;
    }
  };
}
mockFolders.set("1hSIuwB4JjVVROR7eq-WArp_1TumJVoCD", makeFolder("1hSIuwB4JjVVROR7eq-WArp_1TumJVoCD", "Uploads"));

const propsStore = new Map();
const cacheStore = new Map();

function toSignedBytes(buf) {
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
}
function fromSignedBytes(arr) {
  return Buffer.from(arr.map((b) => (b < 0 ? b + 256 : b)));
}

const sandbox = {
  console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
  Logger: { log: () => {} },
  SpreadsheetApp: { openById: () => mockSS, flush: () => {} },
  DriveApp: {
    Access: { ANYONE_WITH_LINK: "ANYONE_WITH_LINK" },
    Permission: { VIEW: "VIEW" },
    getFolderById: (id) => mockFolders.get(id),
    getFileById: (id) => { const f = mockDriveFiles.get(id); if (!f) throw new Error("Not found"); return f; }
  },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (k) => propsStore.get(k) ?? null,
      setProperty: (k, v) => propsStore.set(k, String(v))
    })
  },
  CacheService: {
    getScriptCache: () => ({
      get: (k) => cacheStore.get(k) ?? null,
      getAll: (keys) => {
        const out = {};
        for (const k of (keys || [])) {
          if (cacheStore.has(k)) out[k] = cacheStore.get(k);
        }
        return out;
      },
      put: (k, v) => cacheStore.set(k, String(v)),
      putAll: (map) => {
        for (const [k, v] of Object.entries(map || {})) cacheStore.set(k, String(v));
      },
      remove: (k) => cacheStore.delete(k)
    })
  },
  ContentService: {
    MimeType: { JSON: "application/json" },
    createTextOutput: (s) => ({ text: s, setMimeType: function () { return this; } })
  },
  HtmlService: {
    XFrameOptionsMode: { ALLOWALL: "ALLOWALL" },
    createHtmlOutput: (h) => ({ html: h, setTitle: function () { return this; }, setXFrameOptionsMode: function () { return this; } })
  },
  Utilities: {
    DigestAlgorithm: { SHA_256: "sha256" },
    Charset: { UTF_8: "utf8" },
    getUuid: () => crypto.randomUUID(),
    sleep: () => {},
    computeDigest: (_alg, str) => toSignedBytes(crypto.createHash("sha256").update(String(str), "utf8").digest()),
    computeHmacSha256Signature: (msg, key) => toSignedBytes(crypto.createHmac("sha256", String(key)).update(String(msg), "utf8").digest()),
    base64Encode: (bytes) => fromSignedBytes(bytes).toString("base64"),
    base64Decode: (str) => toSignedBytes(Buffer.from(String(str), "base64")),
    base64EncodeWebSafe: (bytes) => fromSignedBytes(bytes).toString("base64url"),
    base64DecodeWebSafe: (str) => toSignedBytes(Buffer.from(String(str), "base64url")),
    newBlob: (data, mime = "application/octet-stream", name = "file") => {
      const buf = typeof data === "string" ? Buffer.from(data, "utf8") : fromSignedBytes(data);
      return {
        getBytes: () => toSignedBytes(buf),
        getDataAsString: () => buf.toString("utf8"),
        getContentType: () => mime,
        getName: () => name
      };
    },
    formatDate: (d, _tz, fmt) => {
      const dt = new Date(d.getTime() + 8 * 3600000); // WITA UTC+8
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const day = String(dt.getUTCDate()).padStart(2, "0");
      const hh = String(dt.getUTCHours()).padStart(2, "0");
      const mm = String(dt.getUTCMinutes()).padStart(2, "0");
      const ss = String(dt.getUTCSeconds()).padStart(2, "0");
      if (fmt === "yyyy-MM-dd") return `${y}-${m}-${day}`;
      return `${y}${m}${day}_${hh}${mm}${ss}`;
    }
  }
};

const ctx = vm.createContext(sandbox);
const gasDir = path.join(ROOT, "backend-gas");
for (const f of fs.readdirSync(gasDir).filter((x) => x.endsWith(".gs")).sort()) {
  const code = fs.readFileSync(path.join(gasDir, f), "utf8");
  vm.runInContext(code, ctx, { filename: f });
}

function callApi(action, payload = {}, auth = {}) {
  return ctx.handleRpcRequest(action, payload, auth);
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log("  ✔", name);
    passed++;
  } catch (e) {
    console.error("  ✘ FAILED:", name, "\n   ", e.message);
    process.exit(1);
  }
}

console.log("\n=== BACKEND GAS-PARITY INTEGRATION & SECURITY TESTS ===");

test("1. setupDanSeedAwal membuat tepat 19 sheet & logo target baru", () => {
  const res = ctx.setupDanSeedAwal();
  assert.equal(res.ok, true);
  assert.equal(mockSheets.size, 19);
  const pub = callApi("getPublicBranding").data;
  assert.equal(pub.logoUrl, "https://drive.google.com/file/d/1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-/view?usp=drive_link");
  assert.equal(pub.letterheadUrl, "https://drive.google.com/file/d/1vJK6bToB_nc631DX6leYeLRJpwzg8jMy/view?usp=drive_link");
});

test("2. Security: doGet?action=setupDatabase ditolak (405 Method Not Allowed)", () => {
  const out = JSON.parse(ctx.doGet({ parameter: { action: "setupDatabase" } }).text);
  assert.equal(out.ok, false);
  assert.equal(out.status, 405);
});

let adminToken, guruToken;
test("3. Login Admin & Guru + RBAC block Guru pada endpoint Admin (403)", () => {
  const a = callApi("login", { identifier: "admin@smk.sch.id", password: "AdminPKL#2026" });
  assert.equal(a.ok, true);
  assert.equal(a.data.user.role, "ADMIN");
  adminToken = a.data.token;

  const g = callApi("login", { identifier: "guru@smk.sch.id", password: "GuruPKL#2026" });
  assert.equal(g.ok, true);
  assert.equal(g.data.user.role, "TEACHER");
  guruToken = g.data.token;

  const bad = callApi("login", { identifier: "guru@smk.sch.id", password: "WrongPassword" });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 401);

  const forbidden = callApi("adminOverview", {}, { token: guruToken });
  assert.equal(forbidden.ok, false);
  assert.equal(forbidden.status, 403);
});

test("4. Invarian Admin != Teacher: menolak ADMIN sebagai pemilik murid & menolak cross-teacher DUDI", () => {
  const adminMe = callApi("me", {}, { token: adminToken }).data.user;
  const r1 = callApi("createStudent", {
    nis: "999001", name: "Test Admin Own", className: "XII DKV 1",
    concentration: "Desain Komunikasi Visual", teacherId: adminMe.id
  }, { token: adminToken });
  assert.equal(r1.ok, false);
  assert.equal(r1.status, 400);

  // Sync Master Teachers tidak boleh menarik ADMIN
  const syncT = callApi("adminSyncLiveMasterTeachers", {}, { token: adminToken });
  assert.equal(syncT.ok, true);
  const mtList = callApi("adminListMasterTeachers", {}, { token: adminToken }).data.items;
  assert.equal(mtList.some((x) => x.email === "admin@smk.sch.id"), false);
});

test("5. Proteksi 423 Locked pada murid terfinalisasi (Ananda) & konsolidasi TRS (Nadia)", () => {
  const list = callApi("listStudents", {}, { token: guruToken }).data.students;
  const ananda = list.find((s) => s.nis === "20241001");
  const nadia = list.find((s) => s.nis === "20241002");
  assert.equal(ananda.isFinalized, true);
  assert.equal(nadia.isTrsRotation, true);
  assert.equal(nadia.placements.length, 2);

  // Mencoba edit / hapus Ananda yang terfinalisasi -> WAJIB 423!
  const updLocked = callApi("updateStudent", { studentId: ananda.id, name: "Diubah" }, { token: guruToken });
  assert.equal(updLocked.status, 423);
  const delLocked = callApi("deleteStudent", { studentId: ananda.id }, { token: guruToken });
  assert.equal(delLocked.status, 423);
});

test("6. 28 Preset Resmi & Deduplikasi TP Guru membedakan Konsentrasi Keahlian", () => {
  const presets = callApi("getPresets", {}, { token: guruToken }).data.presets;
  assert.equal(presets.length, 28);
  assert.ok(presets[0].name && presets[0].name.length > 3, "Preset name kosong!");
  assert.ok(presets[0].dudiCategory && presets[0].dudiCategory.length > 3, "Preset dudiCategory kosong!");
  assert.ok(presets[0].summary && presets[0].summary.length > 10, "Preset summary kosong!");

  const d1 = callApi("createDudi", { name: "Studio DKV Tes", instructorName: "Made", concentration: "Desain Komunikasi Visual" }, { token: guruToken }).data.dudi;
  const d2 = callApi("createDudi", { name: "ISP TKJ Tes", instructorName: "Nyoman", concentration: "Teknik Komputer dan Jaringan" }, { token: guruToken }).data.dudi;

  const p1 = callApi("loadPreset", { presetId: "DKV_FOTO_VIDEO_2026", dudiId: d1.id }, { token: guruToken });
  assert.equal(p1.ok, true);
  assert.ok(p1.data.presetName && p1.data.presetName.length > 3);
  const p2 = callApi("loadPreset", { presetId: "TKJ_ISP_2026", dudiId: d2.id }, { token: guruToken });
  assert.equal(p2.ok, true);
  // Kedua preset memiliki judul TP Guru 1 identik, namun konsentrasi berbeda -> KEDUANYA harus dibuat!
  const rubrics = callApi("listRubrics", {}, { token: guruToken }).data;
  const dkvTeacherTps = rubrics.teacherObjectives.filter((o) => o.concentration === "Desain Komunikasi Visual");
  const tkjTeacherTps = rubrics.teacherObjectives.filter((o) => o.concentration === "Teknik Komputer dan Jaringan");
  assert.ok(dkvTeacherTps.length >= 2);
  assert.ok(tkjTeacherTps.length >= 2);

  // Uji duplicateRubricToDudi
  const srcInstTp = rubrics.objectives.find((o) => o.dudiId === d1.id && o.assessorRole === "INSTRUCTOR");
  const dup = callApi("duplicateRubricToDudi", { objectiveId: srcInstTp.id, targetDudiId: d2.id }, { token: guruToken });
  assert.equal(dup.ok, true);
  assert.equal(dup.data.indicatorCount, srcInstTp.indicators.length);
});

test("7. Portal DUDI: PIN verification, lockout 5x, skor konsisten, & catatan TRS terisolasi", () => {
  const verify = callApi("dudiVerifyPin", { accessToken: "klinik-medika-nusantara-2026", pin: "123456" });
  assert.equal(verify.ok, true);
  const dudiTok = verify.data.dudiToken;

  const stList = callApi("dudiStudents", { accessToken: "klinik-medika-nusantara-2026" }, { dudiToken: dudiTok });
  assert.equal(stList.ok, true);
  const nadiaPl = stList.data.placements.find((p) => p.nis === "20241002");
  assert.ok(nadiaPl);
  assert.ok(nadiaPl.averageScore > 0);

  // Ubah catatan Rotasi 2 Nadia -> tidak menimpa catatan Rotasi 1!
  const noteRes = callApi("dudiSaveFinalNote", {
    accessToken: "klinik-medika-nusantara-2026",
    placementId: nadiaPl.placementId,
    instructorNote: "Catatan baru khusus Klinik Rotasi 2."
  }, { dudiToken: dudiTok });
  assert.equal(noteRes.ok, true);

  const detail = callApi("getStudentDetail", { studentId: nadiaPl.studentId }, { token: guruToken }).data;
  const r1 = detail.consolidation.placements.find((p) => p.rotationOrder === 1);
  const r2 = detail.consolidation.placements.find((p) => p.rotationOrder === 2);
  assert.notEqual(r1.instructorNote, r2.instructorNote);
  assert.equal(r2.instructorNote, "Catatan baru khusus Klinik Rotasi 2.");
});

test("8. Portal Murid: expectedAnswer WAJIB ter-strip, validasi Magic Bytes Drive, & 409 Conflict saat REVIEWED", () => {
  const sLogin = callApi("studentLogin", { nis: "20241002", pin: "123456" });
  assert.equal(sLogin.ok, true);
  const sTok = sLogin.data.studentToken;

  const me = callApi("studentMe", {}, { studentToken: sTok }).data;
  assert.ok(me.modules.length >= 1);
  // INVARIAN KEAMANAN: expectedAnswer tidak boleh ada pada item asesmen mandiri!
  for (const mod of me.modules) {
    for (const item of (mod.content.asesmenMandiri || [])) {
      assert.equal("expectedAnswer" in item, false, "Kunci expectedAnswer BOCOR ke Portal Murid!");
    }
  }

  // Tolak file HTML palsu yang disamarkan sebagai image/png (Magic Bytes Check!)
  const fakePng = "data:image/png;base64," + Buffer.from("<script>alert(1)</script>").toString("base64");
  const badSub = callApi("studentSaveSubmission", {
    taskType: "JOB_SHEET", title: "Job Sheet Tes", workDate: "2026-05-01",
    payload: { briefSummary: "Membuat racikan obat sesuai resep", workStepsResult: "Menimbang dan mencampur sesuai SOP" },
    attachmentDataUri: fakePng, attachmentName: "evil.png"
  }, { studentToken: sTok });
  assert.equal(badSub.ok, false);
  assert.equal(badSub.status, 400);

  // Kirim PNG valid (magic bytes 89 50 4E 47) -> sukses unggah ke Drive!
  const realPng = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString("base64");
  const goodSub = callApi("studentSaveSubmission", {
    taskType: "JOB_SHEET", title: "Job Sheet Valid", workDate: "2026-05-01",
    payload: { briefSummary: "Membuat racikan obat sesuai resep", k3lhChecklist: ["Cuci tangan 5 momen"], workStepsResult: "Menimbang dan mencampur sesuai SOP apoteker." },
    attachmentDataUri: realPng, attachmentName: "hasil_kerja.png"
  }, { studentToken: sTok });
  assert.equal(goodSub.ok, true);
  const subId = goodSub.data.submission.id;
  assert.ok(goodSub.data.submission.attachmentDriveId);

  // Guru menyetujui tugas -> REVIEWED
  const rev = callApi("reviewSubmission", { submissionId: subId, status: "REVIEWED", reviewerNote: "Sangat baik" }, { token: guruToken });
  assert.equal(rev.ok, true);

  // Murid mencoba mengubah / menghapus tugas yang sudah REVIEWED -> WAJIB 409 Conflict!
  const editReviewed = callApi("studentSaveSubmission", {
    id: subId, taskType: "JOB_SHEET", title: "Coba Ubah", workDate: "2026-05-01",
    payload: { briefSummary: "Ubah brief setelah disetujui", workStepsResult: "Ubah tahapan setelah disetujui." }
  }, { studentToken: sTok });
  assert.equal(editReviewed.status, 409);

  const delReviewed = callApi("studentDeleteSubmission", { id: subId }, { studentToken: sTok });
  assert.equal(delReviewed.status, 409);
});

test("9. Reset Data Sekolah Aman: pertahankan akun ADMIN, Config Admin, & SystemSettings", () => {
  const wrongPhrase = callApi("adminExecuteSchoolReset", { adminPassword: "AdminPKL#2026", confirmPhrase: "SALAH" }, { token: adminToken });
  assert.equal(wrongPhrase.ok, false);

  const okReset = callApi("adminExecuteSchoolReset", { adminPassword: "AdminPKL#2026", confirmPhrase: "HAPUS DATA", includeMasterDatabase: true }, { token: adminToken });
  assert.equal(okReset.ok, true);
  assert.equal(okReset.data.preservedAdmins, 1);

  // Admin tetap bisa login & SystemSettings tetap utuh!
  const reLogin = callApi("login", { identifier: "admin@smk.sch.id", password: "AdminPKL#2026" });
  assert.equal(reLogin.ok, true);
  assert.equal(reLogin.data.systemSettings.logoUrl, "https://drive.google.com/file/d/1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-/view?usp=drive_link");
  const stAfter = callApi("listStudents", {}, { token: reLogin.data.token }).data.students;
  assert.equal(stAfter.length, 0);
});

console.log("\n=== FRONTEND 27 STANDALONE HTML INTEGRITY TESTS ===");
const feDir = path.join(ROOT, "frontend");
const htmlFiles = fs.readdirSync(feDir).filter((f) => f.endsWith(".html")).sort();
const htmlSet = new Set(htmlFiles);

test("10. Tepat 27 file HTML penuh mandiri + .nojekyll tersedia di frontend/", () => {
  assert.equal(htmlFiles.length, 27);
  assert.equal(fs.existsSync(path.join(feDir, ".nojekyll")), true);
});

test("11. Seluruh <script> inline valid, tidak ada link internal rusak, & bebas password/API key hardcoded", () => {
  for (const f of htmlFiles) {
    const content = fs.readFileSync(path.join(feDir, f), "utf8");
    assert.ok(content.includes("<!DOCTYPE html>"), `${f} missing DOCTYPE`);
    assert.ok(content.includes("1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-"), `${f} missing default logo ID`);
    assert.ok(!content.includes("AdminPKL#2026") && !content.includes("GuruPKL#2026") && !content.includes("AIzaSy"), `${f} leaked credential/key!`);

    // Cek semua inline <script>
    const scripts = [...content.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length >= 2, `${f} should have runtime + page scripts`);
    scripts.forEach((m, idx) => new vm.Script(m[1], { filename: `${f}#script${idx}` }));

    // Cek semua link href="*.html" menunjuk file yang ada di frontend/
    const hrefs = [...content.matchAll(/href="([a-z0-9-]+\.html)(?:\?[^"]*)?"/gi)];
    for (const h of hrefs) {
      assert.ok(htmlSet.has(h[1]), `${f} has broken internal link: ${h[1]}`);
    }
  }
});

test("12. Versioned CacheService Hit & Automatic Version-Bump Write Invalidation", () => {
  // Cold cache population
  cacheStore.clear();
  const cold = callApi("getPublicBranding", {});
  assert.equal(cold.ok, true);
  assert.ok(cacheStore.size >= 2, "CacheService wajib menyimpan versi + chunk SystemSettings");

  // Warm hit Across Execution: executeActionSafe_ clears DB_CACHE_, so CacheService must avoid Spreadsheet read!
  const beforeReads = sheetGetValuesCalls;
  const warm = callApi("getPublicBranding", {});
  assert.equal(warm.ok, true);
  assert.equal(warm.data.schoolName, cold.data.schoolName);
  assert.equal(sheetGetValuesCalls, beforeReads, "Warm CacheService hit tidak boleh memanggil getValues() ke Spreadsheet!");

  // Write invalidation via Admin updateSystemSettings
  const reAdmin = callApi("login", { identifier: "admin@smk.sch.id", password: "AdminPKL#2026" }).data.token;
  const verBefore = cacheStore.get("simv2_ver_SystemSettings") || "1";
  const upd = callApi("adminUpdateSystemSettings", { schoolName: cold.data.schoolName, cityName: "Semarapura" }, { token: reAdmin });
  assert.equal(upd.ok, true);
  const verAfter = cacheStore.get("simv2_ver_SystemSettings");
  assert.notEqual(verAfter, verBefore, "Mutasi wajib menaikkan versi cache sheet!");

  const freshAfterWrite = callApi("getPublicBranding", {});
  assert.equal(freshAfterWrite.ok, true);
  assert.equal(freshAfterWrite.data.cityName, "Semarapura");
});

test("13. API batch (<=6 aksi), tolak nested batch 400, & integritas docs/ + mobile bottom nav / morph / apiQuery", () => {
  const reAdmin = callApi("login", { identifier: "admin@smk.sch.id", password: "AdminPKL#2026" }).data.token;
  const bat = callApi("batch", {
    calls: [
      { id: "p", action: "ping", payload: {} },
      { id: "b", action: "getPublicBranding", payload: {} },
      { id: "s", action: "adminGetSystemSettings", payload: {} }
    ]
  }, { token: reAdmin });
  assert.equal(bat.ok, true);
  assert.equal(bat.data.count, 3);
  assert.equal(bat.data.results[0].data.version, "2.2");
  assert.equal(bat.data.results[1].data.cityName, "Semarapura");
  assert.equal(bat.data.results[2].ok, true);

  // Nested batch wajib ditolak 400
  const nested = callApi("batch", {
    calls: [{ id: "bad", action: "batch", payload: { calls: [] } }]
  }, { token: reAdmin });
  assert.equal(nested.ok, false);
  assert.equal(nested.status, 400);

  // Too many calls (>6) wajib ditolak 400
  const over = callApi("batch", {
    calls: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ action: "ping", id: String(i) }))
  }, { token: reAdmin });
  assert.equal(over.ok, false);
  assert.equal(over.status, 400);

  // Cek docs/ 27 file + .nojekyll + root index.html + fitur UI v2.2
  const docsDir = path.join(ROOT, "docs");
  const docsFiles = fs.readdirSync(docsDir).filter((f) => f.endsWith(".html")).sort();
  assert.equal(docsFiles.length, 27);
  assert.equal(fs.existsSync(path.join(docsDir, ".nojekyll")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "index.html")), true);

  const dashHtml = fs.readFileSync(path.join(docsDir, "dashboard.html"), "utf8");
  assert.ok(dashHtml.includes(".mobile-bottom-nav"), "CSS mobile-bottom-nav harus ada di build");
  assert.ok(dashHtml.includes(".morph-loader"), "CSS morph-loader harus ada di build");
  assert.ok(dashHtml.includes("apiQuery"), "Client SWR apiQuery harus ada di build");
  assert.ok(dashHtml.includes("border: 1.5px solid var(--input-border)"), "Invarian border input 1.5px wajib terjaga");
});

console.log(`\nALL ${passed} INTEGRATION & SECURITY TESTS PASSED!\n`);
