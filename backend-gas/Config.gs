/**
 * Konfigurasi Global, Konstanta ID Google Workspace, & Skema 19 Sheet Database
 * SIM-Nilai PKL SMK (Panduan Revisi 27 Agustus 2026) — Google Apps Script Backend
 */

var APP_CONFIG = {
  SPREADSHEET_ID: "1jEXIysMoRSsctJIoGyM3rnwtZ2us4ZO9A7yzqOlIAnQ",
  UPLOAD_FOLDER_ID: "1hSIuwB4JjVVROR7eq-WArp_1TumJVoCD",
  DEFAULT_LOGO_DRIVE_ID: "1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-",
  DEFAULT_LETTERHEAD_DRIVE_ID: "1vJK6bToB_nc631DX6leYeLRJpwzg8jMy",
  DEFAULT_LOGO_URL: "https://drive.google.com/file/d/1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-/view?usp=drive_link",
  DEFAULT_LETTERHEAD_URL: "https://drive.google.com/file/d/1vJK6bToB_nc631DX6leYeLRJpwzg8jMy/view?usp=drive_link",
  BRANDING_DISABLED_VALUE: "NONE",
  DEFAULT_SCHOOL_NAME: "SMK Negeri 1 Klungkung",
  DEFAULT_SCHOOL_ADDRESS: "Jl. Subali II, Br. Siku, Desa Kamasan, Kec. Klungkung, Kabupaten Klungkung, Bali 80716",
  DEFAULT_CITY_NAME: "Klungkung",
  DEFAULT_ACADEMIC_YEAR: "2026/2027",
  DEFAULT_GEMINI_MODEL: "gemini-3-flash-preview",
  MAX_CELL_CHARS: 49500
};

var SYSTEM_SETTING_KEYS = {
  SCHOOL_NAME: "school_name",
  SCHOOL_ADDRESS: "school_address",
  SCHOOL_CITY: "school_city",
  ACADEMIC_YEAR: "school_academic_year",
  LOGO_URL: "school_logo_url",
  LETTERHEAD_URL: "school_letterhead_url",
  HEADMASTER_NAME: "school_headmaster_name",
  HEADMASTER_NIP: "school_headmaster_nip",
  AUDIT_MAX_COUNT: "audit_log_max_count",
  STUDENT_PORTAL_ENABLED: "student_portal_enabled",
  STUDENT_PORTAL_SHOW_INTERIM: "student_portal_show_interim_score",
  PORTAL_BASE_URL: "portal_base_url",
  DEFAULT_KKM: "school_kkm_min_passing",
  DEFAULT_FOLLOWUP: "school_kkm_followup_threshold",
  DEFAULT_PREDICATE_MODE: "school_kkm_predicate_mode",
  DEFAULT_AGGREGATION_MODE: "school_kkm_aggregation_mode",
  DEFAULT_ROUNDING_MODE: "school_kkm_rounding_mode",
  AI_API_KEY_ENC: "gemini_api_key_enc",
  AI_MODEL: "gemini_model",
  AI_LAST_TESTED_AT: "gemini_last_tested_at",
  AI_LAST_STATUS: "gemini_last_status",
  AI_LAST_MESSAGE: "gemini_last_message",
  AI_LAST_LATENCY_MS: "gemini_last_latency_ms",
  AI_MENU_PW_HASH: "ai_menu_password_hash",
  WEB_APP_URL: "gas_web_app_url"
};

var SHEETS = {
  SYSTEM_SETTINGS: "SystemSettings",
  TEACHERS: "Teachers",
  ASSESSMENT_CONFIGS: "AssessmentConfigs",
  DUDI_PARTNERS: "DudiPartners",
  STUDENTS: "Students",
  PLACEMENTS: "Placements",
  LEARNING_OBJECTIVES: "LearningObjectives",
  INDICATORS: "Indicators",
  ASSESSMENTS: "Assessments",
  ASSESSMENT_DETAILS: "AssessmentDetails",
  ATTENDANCE_NOTES: "AttendanceAndFinalNotes",
  AUDIT_LOGS: "AuditLogs",
  TEACHING_MODULES: "TeachingModules",
  STUDENT_LOGBOOKS: "StudentLogbooks",
  STUDENT_SUBMISSIONS: "StudentTaskSubmissions",
  MASTER_STUDENTS: "MasterStudents",
  MASTER_TEACHERS: "MasterTeachers",
  MASTER_DUDIS: "MasterDudis",
  MASTER_DUDI_ASSIGNMENTS: "MasterDudiAssignments"
};

var SHEET_SCHEMAS = {
  SystemSettings: ["key", "value", "updatedAt"],
  Teachers: [
    "id", "name", "nip", "email", "username", "phone", "avatarUrl", "signatureUrl",
    "passwordHash", "role", "isActive", "sessionVersion", "schoolName", "schoolAddress",
    "createdAt", "updatedAt"
  ],
  AssessmentConfigs: [
    "id", "teacherId", "minPassingScore", "followUpThreshold", "predicateMode",
    "aggregationMode", "roundingMode", "academicYear", "cityName", "logoUrl",
    "letterheadUrl", "updatedAt"
  ],
  DudiPartners: [
    "id", "teacherId", "name", "address", "instructorName", "instructorContact",
    "instructorSignatureUrl", "concentration", "accessToken", "pinCode", "pinVersion",
    "failedPinAttempts", "pinLockedUntil", "createdAt", "updatedAt"
  ],
  Students: [
    "id", "nis", "name", "className", "concentration", "programKeahlian",
    "phone", "email", "avatarUrl", "signatureUrl", "teacherId", "portalPin",
    "portalPinVersion", "failedPortalPinAttempts", "portalPinLockedUntil",
    "createdAt", "updatedAt"
  ],
  Placements: [
    "id", "studentId", "dudiId", "jobTitle", "startDate", "endDate",
    "status", "rotationOrder", "instructorNote", "createdAt", "updatedAt"
  ],
  LearningObjectives: [
    "id", "teacherId", "dudiId", "templateGroup", "concentration", "title",
    "description", "assessorRole", "defaultFollowUp", "weight", "orderIndex",
    "createdAt", "updatedAt"
  ],
  Indicators: [
    "id", "learningObjectiveId", "category", "description", "orderIndex", "createdAt"
  ],
  Assessments: [
    "id", "studentId", "placementId", "learningObjectiveId", "taskNumber",
    "assessedAt", "score", "predicate", "notes", "followUpRecommendation",
    "assessedByRole", "createdAt", "updatedAt"
  ],
  AssessmentDetails: [
    "id", "assessmentId", "indicatorId", "value", "note"
  ],
  AttendanceAndFinalNotes: [
    "id", "studentId", "sickDays", "permitDays", "absentDays", "teacherFinalNote",
    "instructorFinalNote", "customDescriptionsJson", "finalizedAt", "updatedAt"
  ],
  AuditLogs: [
    "id", "teacherId", "studentId", "actorRole", "actorLabel", "action",
    "entityType", "entityId", "summary", "createdAt"
  ],
  TeachingModules: [
    "id", "teacherId", "dudiId", "title", "programKeahlian", "concentration",
    "phase", "classSemester", "duration", "sourceMode", "aiModelUsed",
    "objectiveIdsJson", "contentJson", "createdAt", "updatedAt"
  ],
  StudentLogbooks: [
    "id", "studentId", "entryDate", "activityTitle", "activityDetail",
    "reflection", "createdAt", "updatedAt"
  ],
  StudentTaskSubmissions: [
    "id", "studentId", "learningObjectiveId", "taskType", "taskNumber", "title",
    "workDate", "payloadJson", "evidenceUrl", "attachmentDriveId", "attachmentUrl",
    "attachmentName", "attachmentMime", "status", "reviewerNote",
    "createdAt", "updatedAt"
  ],
  MasterStudents: [
    "id", "nis", "name", "className", "programKeahlian", "concentration",
    "phone", "email", "assignedTeacherId", "notes", "createdAt", "updatedAt"
  ],
  MasterTeachers: [
    "id", "name", "nip", "email", "phone", "department", "notes",
    "linkedTeacherId", "createdAt", "updatedAt"
  ],
  MasterDudis: [
    "id", "name", "nameKey", "address", "instructorName", "instructorContact",
    "concentration", "notes", "createdAt", "updatedAt"
  ],
  MasterDudiAssignments: [
    "id", "masterDudiId", "teacherId", "createdAt"
  ]
};

function nowIso_() {
  return new Date().toISOString();
}

function todayWitaStr_() {
  return Utilities.formatDate(new Date(), "Asia/Singapore", "yyyy-MM-dd");
}

function formatDateYmdSafe_(raw, fallbackYmd) {
  if (!raw) return fallbackYmd || todayWitaStr_();
  var s = strTrim_(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var m = s.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (m) return m[1];
  var d = parseIsoDateSafe_(s, null);
  if (d) return Utilities.formatDate(d, "Asia/Singapore", "yyyy-MM-dd");
  return fallbackYmd || todayWitaStr_();
}

function generateId_(prefix) {
  var rand = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  var ts = Date.now().toString(36);
  return (prefix || "id") + "_" + ts + rand;
}

function toBool_(v, defaultVal) {
  if (v === true || v === "true" || v === "TRUE" || v === 1 || v === "1") return true;
  if (v === false || v === "false" || v === "FALSE" || v === 0 || v === "0") return false;
  return defaultVal === undefined ? false : defaultVal;
}

function toInt_(v, defaultVal) {
  var n = Number(v);
  if (!isFinite(n)) return defaultVal === undefined ? 0 : defaultVal;
  return Math.round(n);
}

function toFloat_(v, defaultVal) {
  if (v === "" || v === null || v === undefined) {
    return defaultVal === undefined ? null : defaultVal;
  }
  var n = Number(v);
  if (!isFinite(n)) return defaultVal === undefined ? null : defaultVal;
  return n;
}

function strTrim_(v) {
  return v === null || v === undefined ? "" : String(v).trim();
}

function extractGoogleDriveFileId_(raw) {
  var trimmed = strTrim_(raw);
  if (!trimmed) return null;
  var m = trimmed.match(/\/file\/d\/([A-Za-z0-9_-]{10,120})/);
  if (m) return m[1];
  m = trimmed.match(/\/d\/([A-Za-z0-9_-]{10,120})/);
  if (m) return m[1];
  m = trimmed.match(/[?&]id=([A-Za-z0-9_-]{10,120})/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{20,80}$/.test(trimmed)) return trimmed;
  return null;
}

function isValidBrandingUrlInput_(raw) {
  if (raw === null || raw === undefined) return true;
  var trimmed = strTrim_(raw);
  if (trimmed === "" || trimmed === APP_CONFIG.BRANDING_DISABLED_VALUE) return true;
  if (trimmed.length > 2100000) return false;
  if (trimmed.toLowerCase().indexOf("data:") === 0) {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed);
  }
  if (/^https:\/\//i.test(trimmed)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)) return true;
  return false;
}

function isSafeEvidenceUrl_(raw) {
  var trimmed = strTrim_(raw);
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

function normalizePortalBaseUrl_(raw) {
  var trimmed = strTrim_(raw);
  if (!trimmed) return "";
  var withProto = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
  var m = withProto.match(/^(https?:\/\/[^\/\s?#]+)(\/[^\s?#]*)?/i);
  if (!m) return "";
  var base = m[1] + (m[2] ? m[2].replace(/\/+$/, "") : "");
  return base;
}

function isValidPortalBaseUrlInput_(raw) {
  var trimmed = strTrim_(raw);
  if (!trimmed) return true;
  if (trimmed.length > 240) return false;
  return /^https?:\/\/[a-z0-9.-]+(:\d+)?(\/[^\s?#]*)?$/i.test(trimmed);
}

function parseIsoDateSafe_(raw, fallbackDate) {
  if (!raw) return fallbackDate ? new Date(fallbackDate) : null;
  var s = strTrim_(raw);
  if (!s) return fallbackDate ? new Date(fallbackDate) : null;
  var d = new Date(s);
  if (!isNaN(d.getTime())) return d;
  var m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (m) {
    var dt = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
    if (!isNaN(dt.getTime())) return dt;
  }
  return fallbackDate ? new Date(fallbackDate) : null;
}

function normalizeDudiNameKey_(name) {
  return strTrim_(name).toLowerCase().replace(/\s+/g, " ");
}

function resolveProgramKeahlian_(rawProgram, concentration) {
  var cleaned = strTrim_(rawProgram);
  if (cleaned.length >= 2) return cleaned.slice(0, 120);
  var found = findProgramByConcentration_(concentration);
  return String(found || concentration || "").slice(0, 120);
}

function makeHttpError_(status, message) {
  var err = new Error(message || "Terjadi kesalahan.");
  err.httpStatus = status || 400;
  return err;
}
