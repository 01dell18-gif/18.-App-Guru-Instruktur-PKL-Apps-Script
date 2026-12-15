/**
 * Lapisan Database Google Spreadsheet + LockService + In-Memory Request Cache
 * Setiap sheet dipetakan 1:1 dengan skema model SIM-Nilai PKL SMK.
 */

var SS_INSTANCE_ = null;
var DB_CACHE_ = {};
var DB_VERSION_MEM_ = {};
var BYPASS_SCRIPT_CACHE_ = false;
var CACHE_TTL_SEC_ = 300;
var CACHE_MAX_CHUNK_ = 90000;
var CACHE_MAX_CHUNKS_ = 3;

function getSpreadsheet_() {
  if (!SS_INSTANCE_) {
    SS_INSTANCE_ = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID);
  }
  return SS_INSTANCE_;
}

function getScriptCacheSafe_() {
  try {
    if (typeof CacheService !== "undefined" && CacheService && typeof CacheService.getScriptCache === "function") {
      return CacheService.getScriptCache();
    }
  } catch (e) { /* ignore */ }
  return null;
}

function getCacheVersion_(cache, sheetName) {
  if (DB_VERSION_MEM_[sheetName]) return DB_VERSION_MEM_[sheetName];
  var ver = "1";
  try {
    if (cache) {
      var stored = cache.get("simv2_ver_" + sheetName);
      if (stored) ver = stored;
    }
  } catch (e) { /* ignore */ }
  DB_VERSION_MEM_[sheetName] = ver;
  return ver;
}

function bumpSheetCacheVersion_(sheetName) {
  var nextVer = String(Date.now()) + "_" + Math.floor(Math.random() * 10000);
  DB_VERSION_MEM_[sheetName] = nextVer;
  try {
    var cache = getScriptCacheSafe_();
    if (cache) cache.put("simv2_ver_" + sheetName, nextVer, 21600);
  } catch (e) { /* ignore */ }
}

function bumpAllSheetCacheVersions_() {
  var keys = Object.keys(SHEET_SCHEMAS || {});
  var ver = String(Date.now()) + "_" + Math.floor(Math.random() * 10000);
  var map = {};
  for (var i = 0; i < keys.length; i++) {
    DB_VERSION_MEM_[keys[i]] = ver;
    map["simv2_ver_" + keys[i]] = ver;
  }
  try {
    var cache = getScriptCacheSafe_();
    if (cache && keys.length > 0) cache.putAll(map, 21600);
  } catch (e) { /* ignore */ }
}

function clearDbCache_(sheetName) {
  if (sheetName) {
    delete DB_CACHE_[sheetName];
  } else {
    DB_CACHE_ = {};
    DB_VERSION_MEM_ = {};
  }
}

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  var ok = lock.tryLock(25000);
  if (!ok) {
    throw makeHttpError_(503, "Server sedang sibuk memproses penyimpanan data lain. Silakan coba lagi beberapa detik.");
  }
  var prevBypass = BYPASS_SCRIPT_CACHE_;
  BYPASS_SCRIPT_CACHE_ = true;
  try {
    clearDbCache_();
    var res = fn();
    SpreadsheetApp.flush();
    return res;
  } finally {
    BYPASS_SCRIPT_CACHE_ = prevBypass;
    lock.releaseLock();
  }
}

/**
 * Inisialisasi seluruh 19 sheet database beserta header & format teks agar leading-zero aman.
 * Dapat dijalankan langsung dari editor Apps Script maupun otomatis saat setup awal.
 */
function setupSheets() {
  var ss = getSpreadsheet_();
  var sheetNames = Object.keys(SHEET_SCHEMAS);
  var created = [];
  var existing = [];

  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = SHEET_SCHEMAS[name];
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      created.push(name);
    } else {
      existing.push(name);
    }

    var needHeader = sh.getLastRow() === 0;
    if (!needHeader) {
      var firstRow = sh.getRange(1, 1, 1, headers.length).getValues()[0];
      if (String(firstRow[0] || "").trim() !== headers[0]) {
        needHeader = true;
      }
    }

    if (needHeader) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      var hdrRange = sh.getRange(1, 1, 1, headers.length);
      hdrRange.setBackground("#075985");
      hdrRange.setFontColor("#ffffff");
      hdrRange.setFontWeight("bold");
      hdrRange.setHorizontalAlignment("left");
      sh.setFrozenRows(1);
    } else if (sh.getLastColumn() < headers.length) {
      // Aditif: tambahkan kolom baru di kanan jika skema berkembang
      var curHeaders = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      for (var c = curHeaders.length; c < headers.length; c++) {
        var cell = sh.getRange(1, c + 1);
        cell.setValue(headers[c]);
        cell.setBackground("#075985");
        cell.setFontColor("#ffffff");
        cell.setFontWeight("bold");
      }
    }

    // Format kolom Plain Text HANYA saat header baru dibuat agar setupSheets tetap cepat
    if (needHeader && sh.getMaxRows() >= 2) {
      sh.getRange(2, 1, Math.min(sh.getMaxRows() - 1, 500), headers.length).setNumberFormat("@");
    }
  }

  // Hapus sheet bawaan "Sheet1" jika masih kosong dan sheet lain sudah terbuat
  var sheet1 = ss.getSheetByName("Sheet1");
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() <= 1) {
    var v1 = sheet1.getRange(1, 1).getValue();
    if (!v1) {
      try { ss.deleteSheet(sheet1); } catch (e) { /* ignore */ }
    }
  }

  clearDbCache_();
  bumpAllSheetCacheVersions_();
  ensureDefaultSystemSettings_();
  ensureInitialAdminAccount_();
  SpreadsheetApp.flush();

  return {
    ok: true,
    spreadsheetId: APP_CONFIG.SPREADSHEET_ID,
    totalSheets: sheetNames.length,
    created: created,
    existing: existing
  };
}

function getSheetOrInit_(sheetName) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(sheetName);
  if (!sh) {
    setupSheets();
    sh = ss.getSheetByName(sheetName);
  }
  return sh;
}

function sanitizeSheetCellValue_(val) {
  if (val === null || val === undefined) return "";
  if (typeof val === "boolean") return val ? "true" : "false";
  var s = String(val);
  if (s.length > APP_CONFIG.MAX_CELL_CHARS) {
    throw makeHttpError_(400, "Isian data melebihi batas karakter Google Spreadsheet (" + APP_CONFIG.MAX_CELL_CHARS + " karakter). Gunakan fitur upload Google Drive untuk file/gambar.");
  }
  return s;
}

/**
 * Membaca seluruh baris sheet menjadi array objek (di-cache per eksekusi).
 */
function readCachedSheetRows_(sheetName) {
  if (BYPASS_SCRIPT_CACHE_) return null;
  var cache = getScriptCacheSafe_();
  if (!cache) return null;
  try {
    var ver = getCacheVersion_(cache, sheetName);
    var prefix = "simv2_sh_" + sheetName + "_v" + ver;
    var firstBatch = cache.getAll([prefix + "_m", prefix + "_0"]);
    if (!firstBatch || !firstBatch[prefix + "_m"] || !firstBatch[prefix + "_0"]) return null;
    var meta = JSON.parse(firstBatch[prefix + "_m"]);
    var n = Number(meta && meta.n) || 0;
    if (n <= 0 || n > CACHE_MAX_CHUNKS_) return null;
    var raw = String(firstBatch[prefix + "_0"]);
    if (n > 1) {
      var extraKeys = [];
      for (var i = 1; i < n; i++) extraKeys.push(prefix + "_" + i);
      var extraBatch = cache.getAll(extraKeys);
      for (var j = 1; j < n; j++) {
        var part = extraBatch && extraBatch[prefix + "_" + j];
        if (!part) return null;
        raw += String(part);
      }
    }
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function writeCachedSheetRows_(sheetName, rows) {
  if (BYPASS_SCRIPT_CACHE_) return;
  var cache = getScriptCacheSafe_();
  if (!cache) return;
  try {
    var raw = JSON.stringify(rows || []);
    if (raw.length > CACHE_MAX_CHUNK_ * CACHE_MAX_CHUNKS_) return;
    var ver = getCacheVersion_(cache, sheetName);
    var prefix = "simv2_sh_" + sheetName + "_v" + ver;
    var chunks = [];
    for (var i = 0; i < raw.length; i += CACHE_MAX_CHUNK_) {
      chunks.push(raw.slice(i, i + CACHE_MAX_CHUNK_));
    }
    if (chunks.length === 0) chunks.push("[]");
    var payloadMap = {};
    payloadMap["simv2_ver_" + sheetName] = ver;
    payloadMap[prefix + "_m"] = JSON.stringify({ n: chunks.length });
    for (var c = 0; c < chunks.length; c++) {
      payloadMap[prefix + "_" + c] = chunks[c];
    }
    cache.putAll(payloadMap, CACHE_TTL_SEC_);
  } catch (e) { /* ignore quota or serialization issues */ }
}

function dbGetAll_(sheetName) {
  if (DB_CACHE_[sheetName]) {
    return DB_CACHE_[sheetName];
  }
  var cachedRows = readCachedSheetRows_(sheetName);
  if (cachedRows) {
    DB_CACHE_[sheetName] = cachedRows;
    return cachedRows;
  }
  var sh = getSheetOrInit_(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var lastRow = sh.getLastRow();
  if (lastRow <= 1) {
    DB_CACHE_[sheetName] = [];
    return DB_CACHE_[sheetName];
  }
  var colCount = Math.max(headers.length, sh.getLastColumn());
  var raw = sh.getRange(1, 1, lastRow, colCount).getValues();
  var sheetHeaders = raw[0].map(function (h) { return String(h || "").trim(); });

  var colMap = {};
  for (var c = 0; c < sheetHeaders.length; c++) {
    if (sheetHeaders[c]) colMap[sheetHeaders[c]] = c;
  }

  var rows = [];
  for (var r = 1; r < raw.length; r++) {
    var line = raw[r];
    var obj = { _rowIndex: r + 1 };
    var hasAny = false;
    for (var h = 0; h < headers.length; h++) {
      var key = headers[h];
      var idx = colMap[key];
      var cellVal = idx !== undefined ? line[idx] : "";
      if (cellVal instanceof Date) {
        cellVal = cellVal.toISOString();
      } else if (cellVal === null || cellVal === undefined) {
        cellVal = "";
      } else {
        cellVal = String(cellVal);
      }
      if (cellVal !== "") hasAny = true;
      obj[key] = cellVal;
    }
    if (hasAny) {
      rows.push(obj);
    }
  }
  DB_CACHE_[sheetName] = rows;
  writeCachedSheetRows_(sheetName, rows);
  return rows;
}

function dbFindOne_(sheetName, predicate) {
  var rows = dbGetAll_(sheetName);
  for (var i = 0; i < rows.length; i++) {
    if (predicate(rows[i])) return rows[i];
  }
  return null;
}

function dbFindById_(sheetName, id) {
  if (!id) return null;
  var target = String(id);
  return dbFindOne_(sheetName, function (r) { return r.id === target; });
}

function dbFilter_(sheetName, predicate) {
  var rows = dbGetAll_(sheetName);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    if (predicate(rows[i])) out.push(rows[i]);
  }
  return out;
}

function dbInsert_(sheetName, record) {
  var sh = getSheetOrInit_(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var rowVals = headers.map(function (h) {
    return sanitizeSheetCellValue_(record[h]);
  });
  var nextRow = sh.getLastRow() + 1;
  var range = sh.getRange(nextRow, 1, 1, headers.length);
  range.setNumberFormat("@");
  range.setValues([rowVals]);
  clearDbCache_(sheetName);
  bumpSheetCacheVersion_(sheetName);
  var copy = { _rowIndex: nextRow };
  for (var i = 0; i < headers.length; i++) {
    copy[headers[i]] = rowVals[i];
  }
  return copy;
}

function dbInsertMany_(sheetName, records) {
  if (!records || records.length === 0) return [];
  var sh = getSheetOrInit_(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var matrix = records.map(function (rec) {
    return headers.map(function (h) {
      return sanitizeSheetCellValue_(rec[h]);
    });
  });
  var startRow = sh.getLastRow() + 1;
  var range = sh.getRange(startRow, 1, matrix.length, headers.length);
  range.setNumberFormat("@");
  range.setValues(matrix);
  clearDbCache_(sheetName);
  bumpSheetCacheVersion_(sheetName);
  return records;
}

function dbUpdateById_(sheetName, id, patch) {
  var existing = dbFindById_(sheetName, id);
  if (!existing) return null;
  return dbUpdateRow_(sheetName, existing, patch);
}

function dbUpdateRow_(sheetName, existingRow, patch) {
  var sh = getSheetOrInit_(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var merged = {};
  for (var i = 0; i < headers.length; i++) {
    var k = headers[i];
    merged[k] = patch.hasOwnProperty(k) ? sanitizeSheetCellValue_(patch[k]) : sanitizeSheetCellValue_(existingRow[k]);
  }
  var rowVals = headers.map(function (h) { return merged[h]; });
  var range = sh.getRange(existingRow._rowIndex, 1, 1, headers.length);
  range.setNumberFormat("@");
  range.setValues([rowVals]);
  clearDbCache_(sheetName);
  bumpSheetCacheVersion_(sheetName);
  merged._rowIndex = existingRow._rowIndex;
  return merged;
}

/**
 * Menghapus semua baris yang cocok dengan predicate dengan menulis ulang blok data secara atomik.
 * Lebih cepat & bebas geser indeks dibanding deleteRow berulang.
 */
function dbDeleteWhere_(sheetName, predicate) {
  var rows = dbGetAll_(sheetName);
  var kept = [];
  var deletedCount = 0;
  for (var i = 0; i < rows.length; i++) {
    if (predicate(rows[i])) {
      deletedCount++;
    } else {
      kept.push(rows[i]);
    }
  }
  if (deletedCount === 0) return 0;
  dbReplaceAllRows_(sheetName, kept);
  return deletedCount;
}

function dbReplaceAllRows_(sheetName, records) {
  var sh = getSheetOrInit_(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  var lastRow = sh.getLastRow();
  if (lastRow > 1) {
    sh.getRange(2, 1, lastRow - 1, Math.max(headers.length, sh.getLastColumn())).clearContent();
  }
  if (records && records.length > 0) {
    var matrix = records.map(function (rec) {
      return headers.map(function (h) {
        return sanitizeSheetCellValue_(rec[h]);
      });
    });
    var range = sh.getRange(2, 1, matrix.length, headers.length);
    range.setNumberFormat("@");
    range.setValues(matrix);
  }
  clearDbCache_(sheetName);
  bumpSheetCacheVersion_(sheetName);
}

/**
 * Helper SystemSettings key-value
 */
function getSystemSettingMap_() {
  var rows = dbGetAll_(SHEETS.SYSTEM_SETTINGS);
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].key) map[rows[i].key] = rows[i].value;
  }
  return map;
}

function upsertSystemSettings_(pairs) {
  if (!pairs || pairs.length === 0) return;
  var rows = dbGetAll_(SHEETS.SYSTEM_SETTINGS);
  var byKey = {};
  for (var i = 0; i < rows.length; i++) {
    byKey[rows[i].key] = rows[i];
  }
  var now = nowIso_();
  for (var j = 0; j < pairs.length; j++) {
    var k = String(pairs[j][0]);
    var v = sanitizeSheetCellValue_(pairs[j][1]);
    byKey[k] = { key: k, value: v, updatedAt: now };
  }
  var nextRows = Object.keys(byKey).map(function (k) { return byKey[k]; });
  dbReplaceAllRows_(SHEETS.SYSTEM_SETTINGS, nextRows);
}

function deleteSystemSettingKey_(key) {
  dbDeleteWhere_(SHEETS.SYSTEM_SETTINGS, function (r) { return r.key === key; });
}

function ensureDefaultSystemSettings_() {
  var map = getSystemSettingMap_();
  var defaults = [
    [SYSTEM_SETTING_KEYS.SCHOOL_NAME, APP_CONFIG.DEFAULT_SCHOOL_NAME],
    [SYSTEM_SETTING_KEYS.SCHOOL_ADDRESS, APP_CONFIG.DEFAULT_SCHOOL_ADDRESS],
    [SYSTEM_SETTING_KEYS.SCHOOL_CITY, APP_CONFIG.DEFAULT_CITY_NAME],
    [SYSTEM_SETTING_KEYS.ACADEMIC_YEAR, APP_CONFIG.DEFAULT_ACADEMIC_YEAR],
    [SYSTEM_SETTING_KEYS.LOGO_URL, APP_CONFIG.DEFAULT_LOGO_URL],
    [SYSTEM_SETTING_KEYS.LETTERHEAD_URL, APP_CONFIG.DEFAULT_LETTERHEAD_URL],
    [SYSTEM_SETTING_KEYS.HEADMASTER_NAME, ""],
    [SYSTEM_SETTING_KEYS.HEADMASTER_NIP, ""],
    [SYSTEM_SETTING_KEYS.AUDIT_MAX_COUNT, "50"],
    [SYSTEM_SETTING_KEYS.STUDENT_PORTAL_ENABLED, "true"],
    [SYSTEM_SETTING_KEYS.STUDENT_PORTAL_SHOW_INTERIM, "false"],
    [SYSTEM_SETTING_KEYS.PORTAL_BASE_URL, ""],
    [SYSTEM_SETTING_KEYS.DEFAULT_KKM, "70"],
    [SYSTEM_SETTING_KEYS.DEFAULT_FOLLOWUP, ""],
    [SYSTEM_SETTING_KEYS.DEFAULT_PREDICATE_MODE, "KOMPETEN_BK"],
    [SYSTEM_SETTING_KEYS.DEFAULT_AGGREGATION_MODE, "WEIGHTED"],
    [SYSTEM_SETTING_KEYS.DEFAULT_ROUNDING_MODE, "ONE_DECIMAL"],
    [SYSTEM_SETTING_KEYS.AI_MODEL, APP_CONFIG.DEFAULT_GEMINI_MODEL]
  ];
  var missing = [];
  for (var i = 0; i < defaults.length; i++) {
    if (!map.hasOwnProperty(defaults[i][0])) {
      missing.push(defaults[i]);
    }
  }
  if (missing.length > 0) {
    upsertSystemSettings_(missing);
  }
}

function getGlobalSystemSettings_() {
  var map = getSystemSettingMap_();
  var teachers = dbGetAll_(SHEETS.TEACHERS);
  var adminUser = null;
  for (var i = 0; i < teachers.length; i++) {
    if (teachers[i].role === "ADMIN" && toBool_(teachers[i].isActive, true)) {
      adminUser = teachers[i];
      break;
    }
  }
  var adminCfg = adminUser
    ? dbFindOne_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return c.teacherId === adminUser.id; })
    : null;

  var rawMaxAudit = Number(map[SYSTEM_SETTING_KEYS.AUDIT_MAX_COUNT]);
  var auditLogMaxCount = isFinite(rawMaxAudit) && rawMaxAudit >= 10 && rawMaxAudit <= 500
    ? Math.round(rawMaxAudit)
    : 50;

  var portalEnabledRaw = map[SYSTEM_SETTING_KEYS.STUDENT_PORTAL_ENABLED];
  var studentPortalEnabled = portalEnabledRaw === undefined || portalEnabledRaw === "" ? true : portalEnabledRaw === "true";
  var studentPortalShowInterimScore = map[SYSTEM_SETTING_KEYS.STUDENT_PORTAL_SHOW_INTERIM] === "true";

  var rawLogo = strTrim_(map[SYSTEM_SETTING_KEYS.LOGO_URL]) || strTrim_(adminCfg && adminCfg.logoUrl) || APP_CONFIG.DEFAULT_LOGO_URL;
  var rawKop = strTrim_(map[SYSTEM_SETTING_KEYS.LETTERHEAD_URL]) || strTrim_(adminCfg && adminCfg.letterheadUrl) || APP_CONFIG.DEFAULT_LETTERHEAD_URL;

  var kkmRaw = Number(map[SYSTEM_SETTING_KEYS.DEFAULT_KKM]);
  var minPassingScore = isFinite(kkmRaw) && kkmRaw >= 1 && kkmRaw <= 100
    ? kkmRaw
    : (toFloat_(adminCfg && adminCfg.minPassingScore, 70) || 70);

  var tlStr = map[SYSTEM_SETTING_KEYS.DEFAULT_FOLLOWUP];
  var tlRaw = tlStr !== undefined && tlStr !== "" ? Number(tlStr) : NaN;
  var followUpThreshold = isFinite(tlRaw) && tlRaw >= 1 && tlRaw <= 100
    ? tlRaw
    : toFloat_(adminCfg && adminCfg.followUpThreshold, null);

  var rawPred = map[SYSTEM_SETTING_KEYS.DEFAULT_PREDICATE_MODE];
  var predicateMode = rawPred === "PREDIKAT_4_LEVEL" || (!rawPred && adminCfg && adminCfg.predicateMode === "PREDIKAT_4_LEVEL")
    ? "PREDIKAT_4_LEVEL"
    : "KOMPETEN_BK";

  var rawAgg = map[SYSTEM_SETTING_KEYS.DEFAULT_AGGREGATION_MODE];
  var aggregationMode = rawAgg === "WEIGHTED" || (!rawAgg && adminCfg && adminCfg.aggregationMode === "WEIGHTED")
    ? "WEIGHTED"
    : "AVERAGE";

  var rawRound = map[SYSTEM_SETTING_KEYS.DEFAULT_ROUNDING_MODE];
  var roundingMode = rawRound === "INTEGER" || (!rawRound && adminCfg && adminCfg.roundingMode === "INTEGER")
    ? "INTEGER"
    : "ONE_DECIMAL";

  return {
    schoolName: strTrim_(map[SYSTEM_SETTING_KEYS.SCHOOL_NAME]) || strTrim_(adminUser && adminUser.schoolName) || APP_CONFIG.DEFAULT_SCHOOL_NAME,
    schoolAddress: map[SYSTEM_SETTING_KEYS.SCHOOL_ADDRESS] !== undefined
      ? strTrim_(map[SYSTEM_SETTING_KEYS.SCHOOL_ADDRESS])
      : strTrim_(adminUser && adminUser.schoolAddress),
    cityName: strTrim_(map[SYSTEM_SETTING_KEYS.SCHOOL_CITY]) || strTrim_(adminCfg && adminCfg.cityName) || APP_CONFIG.DEFAULT_CITY_NAME,
    academicYear: strTrim_(map[SYSTEM_SETTING_KEYS.ACADEMIC_YEAR]) || strTrim_(adminCfg && adminCfg.academicYear) || APP_CONFIG.DEFAULT_ACADEMIC_YEAR,
    logoUrl: rawLogo,
    letterheadUrl: rawKop,
    headmasterName: strTrim_(map[SYSTEM_SETTING_KEYS.HEADMASTER_NAME]),
    headmasterNip: strTrim_(map[SYSTEM_SETTING_KEYS.HEADMASTER_NIP]),
    auditLogMaxCount: auditLogMaxCount,
    studentPortalEnabled: studentPortalEnabled,
    studentPortalShowInterimScore: studentPortalShowInterimScore,
    portalBaseUrl: normalizePortalBaseUrl_(map[SYSTEM_SETTING_KEYS.PORTAL_BASE_URL]),
    webAppUrl: strTrim_(map[SYSTEM_SETTING_KEYS.WEB_APP_URL]),
    defaultKkm: {
      minPassingScore: minPassingScore,
      followUpThreshold: followUpThreshold,
      predicateMode: predicateMode,
      aggregationMode: aggregationMode,
      roundingMode: roundingMode
    }
  };
}

function recordAuditLog_(params) {
  try {
    dbInsert_(SHEETS.AUDIT_LOGS, {
      id: generateId_("log"),
      teacherId: params.teacherId || "",
      studentId: params.studentId || "",
      actorRole: params.actorRole || "TEACHER",
      actorLabel: strTrim_(params.actorLabel).slice(0, 120),
      action: strTrim_(params.action).slice(0, 80),
      entityType: strTrim_(params.entityType).slice(0, 60),
      entityId: params.entityId || "",
      summary: strTrim_(params.summary).slice(0, 500),
      createdAt: nowIso_()
    });
    pruneAuditLogs_();
  } catch (err) {
    Logger.log("recordAuditLog_ warning: " + err);
  }
}

function pruneAuditLogs_(explicitMax) {
  var maxLogs = explicitMax;
  if (!maxLogs) {
    var map = getSystemSettingMap_();
    var n = Number(map[SYSTEM_SETTING_KEYS.AUDIT_MAX_COUNT]);
    maxLogs = isFinite(n) && n >= 10 && n <= 500 ? Math.round(n) : 50;
  }
  var logs = dbGetAll_(SHEETS.AUDIT_LOGS);
  if (logs.length <= maxLogs) return 0;
  var sorted = logs.slice().sort(function (a, b) {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return a.id < b.id ? 1 : -1;
  });
  var kept = sorted.slice(0, maxLogs);
  var deleted = logs.length - kept.length;
  dbReplaceAllRows_(SHEETS.AUDIT_LOGS, kept);
  return deleted;
}
