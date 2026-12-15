#!/usr/bin/env node
/**
 * Utilitas Opsional Migrasi Data dari referensi/prisma/dev.db (SQLite) ke Google Spreadsheet via GAS Web App.
 * Jalankan setelah Web App Apps Script diotorisasi & dideploy dengan akses "Siapa saja (Anyone)".
 *
 * Pemakaian:
 *   node scripts/migrate-sqlite-to-gas.mjs "<EXEC_URL>" "<ADMIN_EMAIL>" "<ADMIN_PASSWORD>"
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DB_PATH = path.join(ROOT, "referensi", "prisma", "dev.db");

const [execUrl, adminEmail, adminPassword] = process.argv.slice(2);
if (!execUrl || !adminEmail || !adminPassword) {
  console.error('Pemakaian: node scripts/migrate-sqlite-to-gas.mjs "<EXEC_URL>" "<ADMIN_EMAIL>" "<ADMIN_PASSWORD>"');
  process.exit(1);
}
if (!fs.existsSync(DB_PATH)) {
  console.error("File database referensi tidak ditemukan:", DB_PATH);
  process.exit(1);
}

async function rpc(action, payload, token) {
  const res = await fetch(execUrl + "?_t=" + Date.now(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    redirect: "follow",
    body: JSON.stringify({ action, payload, auth: { token: token || "" } })
  });
  const txt = await res.text();
  let json;
  try { json = JSON.parse(txt); } catch {
    throw new Error("Endpoint mengembalikan HTML (HTTP " + res.status + "). Pastikan Web App sudah diotorisasi dengan akses Anyone.");
  }
  if (!json.ok) throw new Error(json.error || "API error");
  return json.data;
}

function toIso(v) {
  if (!v) return "";
  if (typeof v === "number") return new Date(v).toISOString();
  return String(v);
}

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const q = (sql) => db.prepare(sql).all();

console.log("1. Login Admin ke GAS Web App...");
const loginRes = await rpc("login", { identifier: adminEmail, password: adminPassword });
const token = loginRes.token;

console.log("2. Membaca tabel non-rahasia dari referensi/prisma/dev.db...");
const teachers = q("SELECT * FROM Teacher").map((r) => ({
  id: r.id, name: r.name, nip: r.nip || "", email: r.email, username: r.username || "",
  phone: r.phone || "", avatarUrl: "", signatureUrl: "",
  plainPassword: r.role === "ADMIN" ? adminPassword : "GuruPKL#2026",
  role: r.role, isActive: r.isActive ? "true" : "false", sessionVersion: "1",
  schoolName: r.schoolName || "SMK Negeri 1 Klungkung", schoolAddress: r.schoolAddress || "",
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const configs = q("SELECT * FROM AssessmentConfig").map((r) => ({
  id: r.id, teacherId: r.teacherId, minPassingScore: String(r.minPassingScore),
  followUpThreshold: r.followUpThreshold != null ? String(r.followUpThreshold) : "",
  predicateMode: r.predicateMode, aggregationMode: r.aggregationMode, roundingMode: r.roundingMode,
  academicYear: r.academicYear, cityName: r.cityName,
  logoUrl: "https://drive.google.com/file/d/1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-/view?usp=drive_link",
  letterheadUrl: "https://drive.google.com/file/d/1vJK6bToB_nc631DX6leYeLRJpwzg8jMy/view?usp=drive_link",
  updatedAt: toIso(r.updatedAt)
}));

const dudis = q("SELECT * FROM DudiPartner").map((r) => ({
  id: r.id, teacherId: r.teacherId, name: r.name, address: r.address || "",
  instructorName: r.instructorName, instructorContact: r.instructorContact || "",
  instructorSignatureUrl: "", concentration: r.concentration || "",
  accessToken: r.accessToken, pinCode: "", pinVersion: "1", failedPinAttempts: "0", pinLockedUntil: "",
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const students = q("SELECT * FROM Student").map((r) => ({
  id: r.id, nis: r.nis, name: r.name, className: r.className,
  concentration: r.concentration, programKeahlian: r.programKeahlian,
  phone: r.phone || "", email: r.email || "", avatarUrl: "", signatureUrl: "",
  teacherId: r.teacherId, portalPin: "", portalPinVersion: "1", failedPortalPinAttempts: "0", portalPinLockedUntil: "",
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const placements = q("SELECT * FROM Placement").map((r) => ({
  id: r.id, studentId: r.studentId, dudiId: r.dudiId, jobTitle: r.jobTitle || "",
  startDate: toIso(r.startDate).slice(0, 10), endDate: toIso(r.endDate).slice(0, 10),
  status: r.status, rotationOrder: String(r.rotationOrder || 1), instructorNote: r.instructorNote || "",
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const los = q("SELECT * FROM LearningObjective").map((r) => ({
  id: r.id, teacherId: r.teacherId, dudiId: r.dudiId || "", templateGroup: r.templateGroup || "",
  concentration: r.concentration || "", title: r.title, description: r.description || "",
  assessorRole: r.assessorRole, defaultFollowUp: r.defaultFollowUp || "",
  weight: String(r.weight || 1), orderIndex: String(r.orderIndex || 1),
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const indicators = q("SELECT * FROM Indicator").map((r) => ({
  id: r.id, learningObjectiveId: r.learningObjectiveId, category: r.category || "",
  description: r.description, orderIndex: String(r.orderIndex || 1), createdAt: toIso(r.createdAt)
}));

const assessments = q("SELECT * FROM Assessment").map((r) => ({
  id: r.id, studentId: r.studentId, placementId: r.placementId || "",
  learningObjectiveId: r.learningObjectiveId, taskNumber: String(r.taskNumber || 1),
  assessedAt: toIso(r.assessedAt).slice(0, 10), score: String(r.score), predicate: r.predicate,
  notes: r.notes || "", followUpRecommendation: r.followUpRecommendation || "",
  assessedByRole: r.assessedByRole, createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const details = q("SELECT * FROM AssessmentDetail").map((r) => ({
  id: r.id, assessmentId: r.assessmentId, indicatorId: r.indicatorId,
  value: String(r.value), note: r.note || ""
}));

const attendance = q("SELECT * FROM AttendanceAndFinalNote").map((r) => ({
  id: r.id, studentId: r.studentId, sickDays: String(r.sickDays || 0),
  permitDays: String(r.permitDays || 0), absentDays: String(r.absentDays || 0),
  teacherFinalNote: r.teacherFinalNote || "", instructorFinalNote: r.instructorFinalNote || "",
  customDescriptionsJson: r.customDescriptionsJson || "", finalizedAt: toIso(r.finalizedAt),
  updatedAt: toIso(r.updatedAt)
}));

const modules = q("SELECT * FROM TeachingModule").map((r) => ({
  id: r.id, teacherId: r.teacherId, dudiId: r.dudiId, title: r.title,
  programKeahlian: r.programKeahlian, concentration: r.concentration,
  phase: r.phase, classSemester: r.classSemester, duration: r.duration,
  sourceMode: r.sourceMode, aiModelUsed: r.aiModelUsed || "",
  objectiveIdsJson: r.objectiveIdsJson || "[]", contentJson: r.contentJson || "{}",
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const masterStudents = q("SELECT * FROM MasterStudent").map((r) => ({
  id: r.id, nis: r.nis, name: r.name, className: r.className,
  programKeahlian: r.programKeahlian, concentration: r.concentration,
  phone: r.phone || "", email: r.email || "", assignedTeacherId: r.assignedTeacherId || "",
  notes: r.notes || "", createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const masterTeachers = q("SELECT * FROM MasterTeacher").map((r) => ({
  id: r.id, name: r.name, nip: r.nip || "", email: r.email || "",
  phone: r.phone || "", department: r.department || "", notes: r.notes || "",
  linkedTeacherId: r.linkedTeacherId || "", createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const masterDudis = q("SELECT * FROM MasterDudi").map((r) => ({
  id: r.id, name: r.name, nameKey: r.nameKey, address: r.address || "",
  instructorName: r.instructorName || "", instructorContact: r.instructorContact || "",
  concentration: r.concentration || "", notes: r.notes || "",
  createdAt: toIso(r.createdAt), updatedAt: toIso(r.updatedAt)
}));

const auditLogs = q("SELECT * FROM AuditLog").map((r) => ({
  id: r.id, teacherId: r.teacherId || "", studentId: r.studentId || "",
  actorRole: r.actorRole || "TEACHER", actorLabel: r.actorLabel || "",
  action: r.action || "", entityType: r.entityType || "", entityId: r.entityId || "",
  summary: r.summary || "", createdAt: toIso(r.createdAt)
}));

const masterDudiAssignments = q("SELECT * FROM MasterDudiAssignment").map((r) => ({
  id: r.id, masterDudiId: r.masterDudiId, teacherId: r.teacherId, createdAt: toIso(r.createdAt)
}));

// Filter SystemSettings: JANGAN migrasi API key / hash rahasia; paksa logo & kop target baru + URL Hosting GitHub Pages & GAS
const SKIP_KEYS = new Set(["gemini_api_key_enc", "ai_menu_password_hash"]);
const sysMap = new Map();
for (const r of q("SELECT key, value FROM SystemSetting")) {
  if (SKIP_KEYS.has(r.key)) continue;
  sysMap.set(r.key, r.value);
}
sysMap.set("school_logo_url", "https://drive.google.com/file/d/1_4m0lkw99HvxaPXvOhy0UOudoPmiIRc-/view?usp=drive_link");
sysMap.set("school_letterhead_url", "https://drive.google.com/file/d/1vJK6bToB_nc631DX6leYeLRJpwzg8jMy/view?usp=drive_link");
sysMap.set("portal_base_url", "https://01dell18-gif.github.io/18.-App-Guru-Instruktur-PKL-Apps-Script");
sysMap.set("gas_web_app_url", execUrl);
const sysSettings = Array.from(sysMap.entries()).map(([key, value]) => ({ key, value }));

console.log("3. Mengunggah snapshot ke Google Spreadsheet via GAS Web App...");
const res = await rpc("adminImportFullMigration", {
  tables: {
    Teachers: teachers,
    AssessmentConfigs: configs,
    DudiPartners: dudis,
    Students: students,
    Placements: placements,
    LearningObjectives: los,
    Indicators: indicators,
    Assessments: assessments,
    AssessmentDetails: details,
    AttendanceAndFinalNotes: attendance,
    AuditLogs: auditLogs,
    TeachingModules: modules,
    MasterStudents: masterStudents,
    MasterTeachers: masterTeachers,
    MasterDudis: masterDudis,
    MasterDudiAssignments: masterDudiAssignments,
    SystemSettings: sysSettings
  }
}, token);

console.log("MIGRASI SELESAI:", JSON.stringify(res.summary, null, 2));
console.log("Catatan: Semua akun Guru diinisialisasi dengan kata sandi 'GuruPKL#2026' dan PIN DUDI/Murid baru dienkripsi otomatis (lihat di Direktori Portal).");
