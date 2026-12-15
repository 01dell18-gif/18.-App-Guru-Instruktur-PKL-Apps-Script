/**
 * Keamanan, Kriptografi, Token Sesi HMAC-SHA256, Enkripsi PIN/API Key,
 * Rate-Limiter (CacheService), dan RBAC Guards.
 */

var PIN_ENC_PREFIX_ = "enc:gas:v1:";
var AI_ENC_PREFIX_ = "enc:ai:gas:v1:";
var PW_HASH_PREFIX_ = "sha256_v1:";

function getAppSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("SIM_PKL_APP_SECRET");
  if (!secret || secret.length < 32) {
    secret = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    props.setProperty("SIM_PKL_APP_SECRET", secret);
  }
  return secret;
}

function bytesToHex_(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    hex.push((b < 16 ? "0" : "") + b.toString(16));
  }
  return hex.join("");
}

function hexToBytes_(hex) {
  var out = [];
  for (var i = 0; i < hex.length; i += 2) {
    var v = parseInt(hex.substr(i, 2), 16);
    out.push(v > 127 ? v - 256 : v);
  }
  return out;
}

function constantTimeEqual_(a, b) {
  var sa = String(a || "");
  var sb = String(b || "");
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i % (sa.length || 1)) || 0) ^ (sb.charCodeAt(i % (sb.length || 1)) || 0);
  }
  return diff === 0 && sa.length === sb.length;
}

function sha256Hex_(input) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  return bytesToHex_(digest);
}

function hmacSha256B64Url_(message, keyStr) {
  var sig = Utilities.computeHmacSha256Signature(String(message), String(keyStr), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, "");
}

function hashPassword_(plain) {
  var salt = Utilities.getUuid().replace(/-/g, "").slice(0, 24);
  var h = salt + ":" + String(plain);
  for (var i = 0; i < 600; i++) {
    h = sha256Hex_(h + ":" + salt);
  }
  return PW_HASH_PREFIX_ + salt + ":" + h;
}

function verifyPassword_(plain, storedHash) {
  var s = strTrim_(storedHash);
  if (!s) return false;
  if (s.indexOf(PW_HASH_PREFIX_) === 0) {
    var parts = s.slice(PW_HASH_PREFIX_.length).split(":");
    if (parts.length !== 2) return false;
    var salt = parts[0];
    var expected = parts[1];
    var h = salt + ":" + String(plain);
    for (var i = 0; i < 600; i++) {
      h = sha256Hex_(h + ":" + salt);
    }
    return constantTimeEqual_(h, expected);
  }
  return false;
}

/**
 * Authenticated Stream Cipher (SHA-256 CTR + Encrypt-then-MAC HMAC-SHA256)
 * untuk mengenkripsi PIN 6-digit dan API Key Gemini di Google Spreadsheet.
 */
function encryptWithPurpose_(plain, purpose, prefix) {
  var trimmed = strTrim_(plain);
  if (!trimmed) return "";
  if (trimmed.indexOf(prefix) === 0) return trimmed;
  var secret = getAppSecret_() + ":" + purpose;
  var ivHex = sha256Hex_(Utilities.getUuid() + ":" + Date.now()).slice(0, 24);
  var plainBytes = Utilities.newBlob(trimmed, "text/plain").getBytes();
  var out = [];
  var blockIdx = 0;
  for (var i = 0; i < plainBytes.length; i += 32) {
    var ks = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, secret + ":" + ivHex + ":" + blockIdx, Utilities.Charset.UTF_8);
    blockIdx++;
    for (var j = 0; j < 32 && (i + j) < plainBytes.length; j++) {
      var pb = plainBytes[i + j] & 0xff;
      var kb = ks[j] & 0xff;
      var xb = pb ^ kb;
      out.push(xb > 127 ? xb - 256 : xb);
    }
  }
  var ctB64 = Utilities.base64EncodeWebSafe(out).replace(/=+$/, "");
  var mac = hmacSha256B64Url_(ivHex + "." + ctB64, secret + ":mac");
  return prefix + ivHex + ":" + ctB64 + ":" + mac;
}

function decryptWithPurpose_(stored, purpose, prefix) {
  var trimmed = strTrim_(stored);
  if (!trimmed) return "";
  if (trimmed.indexOf(prefix) !== 0) return "";
  var body = trimmed.slice(prefix.length);
  var parts = body.split(":");
  if (parts.length !== 3) return "";
  var ivHex = parts[0];
  var ctB64 = parts[1];
  var mac = parts[2];
  var secret = getAppSecret_() + ":" + purpose;
  var expectedMac = hmacSha256B64Url_(ivHex + "." + ctB64, secret + ":mac");
  if (!constantTimeEqual_(mac, expectedMac)) return "";
  try {
    var ctBytes = Utilities.base64DecodeWebSafe(ctB64);
    var out = [];
    var blockIdx = 0;
    for (var i = 0; i < ctBytes.length; i += 32) {
      var ks = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, secret + ":" + ivHex + ":" + blockIdx, Utilities.Charset.UTF_8);
      blockIdx++;
      for (var j = 0; j < 32 && (i + j) < ctBytes.length; j++) {
        var cb = ctBytes[i + j] & 0xff;
        var kb = ks[j] & 0xff;
        var pb = cb ^ kb;
        out.push(pb > 127 ? pb - 256 : pb);
      }
    }
    return Utilities.newBlob(out).getDataAsString("UTF-8");
  } catch (e) {
    return "";
  }
}

function encryptPin_(plainPin) {
  return encryptWithPurpose_(plainPin, "sim-pkl-pin-v1", PIN_ENC_PREFIX_);
}

function decryptPin_(storedPin) {
  var trimmed = strTrim_(storedPin);
  if (!trimmed) return "";
  if (/^\d{6}$/.test(trimmed)) return trimmed;
  return decryptWithPurpose_(trimmed, "sim-pkl-pin-v1", PIN_ENC_PREFIX_);
}

function encryptAiSecret_(plainKey) {
  return encryptWithPurpose_(plainKey, "sim-pkl-ai-v1", AI_ENC_PREFIX_);
}

function decryptAiSecret_(storedKey) {
  return decryptWithPurpose_(storedKey, "sim-pkl-ai-v1", AI_ENC_PREFIX_);
}

function generatePinCode_() {
  var num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}

function generateAccessToken_(dudiName) {
  var slug = strTrim_(dudiName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20) || "dudi";
  var rand = Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now())
  ).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12);
  return slug + "-" + rand;
}

// ============================================================================
// HMAC-SHA256 Session Tokens (Cross-Origin Safe untuk GitHub Pages & G-Sites)
// ============================================================================

function signSessionToken_(payloadObj, purpose) {
  var json = JSON.stringify(payloadObj);
  var data = Utilities.base64EncodeWebSafe(Utilities.newBlob(json, "text/plain").getBytes()).replace(/=+$/, "");
  var sig = hmacSha256B64Url_(data, getAppSecret_() + ":" + purpose);
  return data + "." + sig;
}

function verifySessionToken_(token, purpose) {
  if (!token || typeof token !== "string") return null;
  var parts = token.split(".");
  if (parts.length !== 2) return null;
  var data = parts[0];
  var sig = parts[1];
  var expected = hmacSha256B64Url_(data, getAppSecret_() + ":" + purpose);
  if (!constantTimeEqual_(sig, expected)) return null;
  try {
    var decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(data)).getDataAsString("UTF-8");
    var parsed = JSON.parse(decoded);
    if (!parsed || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function createTeacherToken_(teacher) {
  return signSessionToken_({
    sub: teacher.id,
    role: teacher.role,
    email: teacher.email,
    ver: toInt_(teacher.sessionVersion, 1),
    exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60
  }, "teacher_sess_v1");
}

function createAiGateToken_(admin) {
  return signSessionToken_({
    sub: admin.id,
    ver: toInt_(admin.sessionVersion, 1),
    purpose: "AI_SETTINGS_GATE",
    exp: Math.floor(Date.now() / 1000) + 2 * 60 * 60
  }, "ai_gate_v1");
}

function createDudiToken_(dudi) {
  return signSessionToken_({
    dudiId: dudi.id,
    accessToken: dudi.accessToken,
    role: "INSTRUCTOR",
    pv: toInt_(dudi.pinVersion, 1),
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60
  }, "dudi_sess_v1");
}

function createStudentToken_(student) {
  return signSessionToken_({
    studentId: student.id,
    nis: student.nis,
    role: "STUDENT",
    pv: toInt_(student.portalPinVersion, 1),
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60
  }, "student_sess_v1");
}

// ============================================================================
// RBAC Guards
// ============================================================================

function requireTeacher_(token) {
  var payload = verifySessionToken_(token, "teacher_sess_v1");
  if (!payload || !payload.sub) {
    throw makeHttpError_(401, "Sesi login telah berakhir atau tidak valid. Silakan masuk kembali.");
  }
  var teacher = dbFindById_(SHEETS.TEACHERS, payload.sub);
  if (!teacher || !toBool_(teacher.isActive, false)) {
    throw makeHttpError_(401, "Akun tidak ditemukan atau telah dinonaktifkan.");
  }
  if (toInt_(teacher.sessionVersion, 1) !== toInt_(payload.ver, 0)) {
    throw makeHttpError_(401, "Sesi telah dicabut karena perubahan keamanan akun. Silakan masuk kembali.");
  }
  return teacher;
}

function requireAdmin_(token) {
  var teacher = requireTeacher_(token);
  if (teacher.role !== "ADMIN") {
    throw makeHttpError_(403, "Akses ditolak. Menu ini khusus Administrator Sekolah.");
  }
  return teacher;
}

function isAiGateUnlocked_(admin, aiGateToken) {
  var payload = verifySessionToken_(aiGateToken, "ai_gate_v1");
  if (!payload || payload.purpose !== "AI_SETTINGS_GATE") return false;
  return payload.sub === admin.id && toInt_(payload.ver, 0) === toInt_(admin.sessionVersion, 1);
}

function requireDudi_(dudiToken, expectedAccessToken) {
  var payload = verifySessionToken_(dudiToken, "dudi_sess_v1");
  if (!payload || !payload.dudiId) {
    throw makeHttpError_(401, "Sesi Portal DUDI berakhir. Silakan masukkan PIN 6-digit kembali.");
  }
  if (expectedAccessToken && payload.accessToken !== expectedAccessToken) {
    throw makeHttpError_(401, "Sesi tidak cocok dengan tautan DUDI ini.");
  }
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, payload.dudiId);
  if (!dudi || dudi.accessToken !== payload.accessToken) {
    throw makeHttpError_(401, "Akses DUDI tidak valid atau telah dicabut.");
  }
  if (toInt_(dudi.pinVersion, 1) !== toInt_(payload.pv, 0)) {
    throw makeHttpError_(401, "PIN DUDI telah diubah oleh Guru Pembimbing. Silakan masuk ulang.");
  }
  var owner = dbFindById_(SHEETS.TEACHERS, dudi.teacherId);
  if (!owner || !toBool_(owner.isActive, false)) {
    throw makeHttpError_(403, "Akun Guru Pembimbing untuk DUDI ini sedang nonaktif.");
  }
  return { dudi: dudi, owner: owner };
}

function requireStudent_(studentToken) {
  var sys = getGlobalSystemSettings_();
  if (!sys.studentPortalEnabled) {
    throw makeHttpError_(403, "Portal Murid sedang dinonaktifkan oleh Administrator Sekolah.");
  }
  var payload = verifySessionToken_(studentToken, "student_sess_v1");
  if (!payload || !payload.studentId) {
    throw makeHttpError_(401, "Sesi Portal Murid berakhir. Silakan masuk kembali dengan NIS & PIN.");
  }
  var student = dbFindById_(SHEETS.STUDENTS, payload.studentId);
  if (!student || student.nis !== payload.nis) {
    throw makeHttpError_(401, "Data murid tidak ditemukan.");
  }
  if (toInt_(student.portalPinVersion, 1) !== toInt_(payload.pv, 0)) {
    throw makeHttpError_(401, "PIN Portal Murid telah diperbarui. Silakan masuk kembali.");
  }
  var owner = dbFindById_(SHEETS.TEACHERS, student.teacherId);
  if (!owner || !toBool_(owner.isActive, false)) {
    throw makeHttpError_(403, "Akun Guru Pembimbing sedang nonaktif.");
  }
  return { student: student, owner: owner };
}

// ============================================================================
// Rate Limiter berbasis CacheService
// ============================================================================

function checkRateLimit_(bucketKey, maxAttempts, windowSec) {
  var cache = CacheService.getScriptCache();
  var key = "rl:" + sha256Hex_(bucketKey).slice(0, 32);
  var raw = cache.get(key);
  if (!raw) return { allowed: true, count: 0 };
  try {
    var rec = JSON.parse(raw);
    if (rec.lockedUntil && rec.lockedUntil > Date.now()) {
      var remain = Math.ceil((rec.lockedUntil - Date.now()) / 1000);
      return { allowed: false, retryAfterSec: remain, count: rec.count };
    }
    return { allowed: true, count: rec.count || 0 };
  } catch (e) {
    return { allowed: true, count: 0 };
  }
}

function recordRateLimitHit_(bucketKey, maxAttempts, windowSec, lockSec) {
  var cache = CacheService.getScriptCache();
  var key = "rl:" + sha256Hex_(bucketKey).slice(0, 32);
  var raw = cache.get(key);
  var rec = { count: 0, lockedUntil: 0 };
  if (raw) {
    try { rec = JSON.parse(raw); } catch (e) { rec = { count: 0, lockedUntil: 0 }; }
  }
  rec.count = (rec.count || 0) + 1;
  var ttl = windowSec;
  if (rec.count >= maxAttempts) {
    rec.lockedUntil = Date.now() + (lockSec || windowSec) * 1000;
    ttl = Math.max(windowSec, lockSec || windowSec);
  }
  cache.put(key, JSON.stringify(rec), Math.min(21600, ttl));
  return rec;
}

function clearRateLimit_(bucketKey) {
  var cache = CacheService.getScriptCache();
  cache.remove("rl:" + sha256Hex_(bucketKey).slice(0, 32));
}

// ============================================================================
// Proteksi Kunci Finalisasi (423 Locked) & Inisialisasi Akun Admin Awal
// ============================================================================

function getFinalizedStudentMap_() {
  var map = {};
  var rows = dbGetAll_(SHEETS.ATTENDANCE_NOTES);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].studentId && strTrim_(rows[i].finalizedAt)) {
      map[rows[i].studentId] = rows[i].finalizedAt;
    }
  }
  return map;
}

function isStudentFinalized_(studentId) {
  var att = dbFindOne_(SHEETS.ATTENDANCE_NOTES, function (a) { return a.studentId === studentId; });
  return Boolean(att && strTrim_(att.finalizedAt));
}

function assertStudentNotFinalized_(studentId, msg) {
  if (isStudentFinalized_(studentId)) {
    throw makeHttpError_(423, msg || "Rapor murid ini sudah difinalisasi dan dikunci. Buka kunci finalisasi terlebih dahulu di halaman Detail Murid.");
  }
}

function hasFinalizedStudentInDudi_(dudiId) {
  var pls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.dudiId === dudiId; });
  for (var i = 0; i < pls.length; i++) {
    if (isStudentFinalized_(pls[i].studentId)) return true;
  }
  return false;
}

function hasFinalizedAssessmentForObjective_(objectiveId) {
  var assList = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return a.learningObjectiveId === objectiveId; });
  for (var i = 0; i < assList.length; i++) {
    if (isStudentFinalized_(assList[i].studentId)) return true;
  }
  return false;
}

function ensureInitialAdminAccount_() {
  var teachers = dbGetAll_(SHEETS.TEACHERS);
  if (teachers.length > 0) return;
  var now = nowIso_();
  var adminId = generateId_("adm");
  dbInsert_(SHEETS.TEACHERS, {
    id: adminId,
    name: "Administrator Sekolah",
    nip: "",
    email: "admin@smk.sch.id",
    username: "admin",
    phone: "",
    avatarUrl: "",
    signatureUrl: "",
    passwordHash: hashPassword_("AdminPKL#2026"),
    role: "ADMIN",
    isActive: "true",
    sessionVersion: "1",
    schoolName: APP_CONFIG.DEFAULT_SCHOOL_NAME,
    schoolAddress: APP_CONFIG.DEFAULT_SCHOOL_ADDRESS,
    createdAt: now,
    updatedAt: now
  });
  dbInsert_(SHEETS.ASSESSMENT_CONFIGS, {
    id: generateId_("cfg"),
    teacherId: adminId,
    minPassingScore: "70",
    followUpThreshold: "",
    predicateMode: "KOMPETEN_BK",
    aggregationMode: "WEIGHTED",
    roundingMode: "ONE_DECIMAL",
    academicYear: APP_CONFIG.DEFAULT_ACADEMIC_YEAR,
    cityName: APP_CONFIG.DEFAULT_CITY_NAME,
    logoUrl: APP_CONFIG.DEFAULT_LOGO_URL,
    letterheadUrl: APP_CONFIG.DEFAULT_LETTERHEAD_URL,
    updatedAt: now
  });
}

function sanitizeTeacherPublic_(t) {
  return {
    id: t.id,
    name: t.name,
    nip: t.nip || "",
    email: t.email,
    username: t.username || "",
    phone: t.phone || "",
    avatarUrl: t.avatarUrl || "",
    signatureUrl: t.signatureUrl || "",
    role: t.role,
    isActive: toBool_(t.isActive, true),
    schoolName: t.schoolName || APP_CONFIG.DEFAULT_SCHOOL_NAME,
    schoolAddress: t.schoolAddress || ""
  };
}
