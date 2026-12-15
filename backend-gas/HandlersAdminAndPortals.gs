/**
 * Handler Admin Sekolah, Pengaturan Sistem & Reset Aman, Gerbang AI Gemini,
 * Master Database Sekolah (Murid/Guru/DUDI + Claim Guru),
 * Portal Instruktur DUDI, & Portal Murid (Panduan 2026).
 */

// ============================================================================
// ADMIN: MANAJEMEN AKUN, REKAP SEKOLAH, & LOG AUDIT
// ============================================================================

function generateTempPassword_() {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#";
  var out = "Pkl";
  for (var i = 0; i < 8; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out + "9";
}

function handleAdminOverview_(payload, auth) {
  requireAdmin_(auth.token);
  var teachers = dbGetAll_(SHEETS.TEACHERS);
  var students = dbGetAll_(SHEETS.STUDENTS);
  var dudis = dbGetAll_(SHEETS.DUDI_PARTNERS);
  var objectives = dbGetAll_(SHEETS.LEARNING_OBJECTIVES);

  var stuByT = {}, dudiByT = {}, loByT = {}, finByT = {};
  var finMap = getFinalizedStudentMap_();
  students.forEach(function (s) {
    stuByT[s.teacherId] = (stuByT[s.teacherId] || 0) + 1;
    if (finMap[s.id]) finByT[s.teacherId] = (finByT[s.teacherId] || 0) + 1;
  });
  dudis.forEach(function (d) { dudiByT[d.teacherId] = (dudiByT[d.teacherId] || 0) + 1; });
  objectives.forEach(function (o) { loByT[o.teacherId] = (loByT[o.teacherId] || 0) + 1; });

  var accounts = teachers.map(function (t) {
    return Object.assign(sanitizeTeacherPublic_(t), {
      studentCount: stuByT[t.id] || 0,
      dudiCount: dudiByT[t.id] || 0,
      objectiveCount: loByT[t.id] || 0,
      finalizedCount: finByT[t.id] || 0,
      createdAt: t.createdAt
    });
  }).sort(function (a, b) {
    if (a.role !== b.role) return a.role === "ADMIN" ? -1 : 1;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });

  var consolidations = getAllStudentConsolidations_(null);
  var recap = consolidations.map(function (c) {
    return {
      id: c.student.id,
      nis: c.student.nis,
      name: c.student.name,
      className: c.student.className,
      concentration: c.student.concentration,
      teacherId: c.teacher.id,
      teacherName: c.teacher.name,
      dudiSummary: c.placements.map(function (p) { return p.dudiName; }).join(" / ") || "-",
      isTrsRotation: c.isTrsRotation,
      progressPercent: c.progress.overallPercent,
      progressLabel: c.progress.overallAssessed + "/" + c.progress.overallTotal,
      finalScore: c.finalScore,
      finalScoreDisplay: formatScoreDisplay_(c.finalScore, c.config.roundingMode),
      finalPredicate: c.finalEvaluation ? c.finalEvaluation.predicate : "Belum Lengkap",
      isFinalized: c.isFinalized,
      hasBelowPassingTp: c.hasBelowPassingTp,
      sickDays: c.attendance.sickDays,
      permitDays: c.attendance.permitDays,
      absentDays: c.attendance.absentDays
    };
  });

  var logs = dbGetAll_(SHEETS.AUDIT_LOGS).sort(function (a, b) {
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });

  var unlinkedMasterTeachers = dbFilter_(SHEETS.MASTER_TEACHERS, function (mt) { return !strTrim_(mt.linkedTeacherId); })
    .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  return {
    accounts: accounts,
    recap: recap,
    auditLogs: logs,
    unlinkedMasterTeachers: unlinkedMasterTeachers,
    masterCounts: {
      students: dbGetAll_(SHEETS.MASTER_STUDENTS).length,
      teachers: dbGetAll_(SHEETS.MASTER_TEACHERS).length,
      dudis: dbGetAll_(SHEETS.MASTER_DUDIS).length
    },
    school: getGlobalSystemSettings_()
  };
}

function handleAdminCreateTeacher_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var name = strTrim_(payload.name);
  var email = strTrim_(payload.email).toLowerCase();
  var username = strTrim_(payload.username).toLowerCase();
  var role = strTrim_(payload.role).toUpperCase() === "ADMIN" ? "ADMIN" : "TEACHER";
  var password = String(payload.password || "").trim() || generateTempPassword_();

  if (name.length < 2) throw makeHttpError_(400, "Nama lengkap minimal 2 karakter.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw makeHttpError_(400, "Format email tidak valid.");
  if (password.length < 8) throw makeHttpError_(400, "Kata sandi minimal 8 karakter.");
  if (username && !/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw makeHttpError_(400, "Username tidak valid (3-40 karakter huruf kecil/angka/._-).");
  }

  return withScriptLock_(function () {
    var existing = dbGetAll_(SHEETS.TEACHERS);
    if (existing.some(function (t) { return strTrim_(t.email).toLowerCase() === email; })) {
      throw makeHttpError_(409, "Email " + email + " sudah terdaftar.");
    }
    if (username && existing.some(function (t) { return strTrim_(t.username).toLowerCase() === username; })) {
      throw makeHttpError_(409, "Username " + username + " sudah digunakan.");
    }

    var now = nowIso_();
    var sys = getGlobalSystemSettings_();
    var id = generateId_(role === "ADMIN" ? "adm" : "tch");
    var created = dbInsert_(SHEETS.TEACHERS, {
      id: id,
      name: name.slice(0, 120),
      nip: strTrim_(payload.nip).slice(0, 50),
      email: email,
      username: username,
      phone: strTrim_(payload.phone).slice(0, 30),
      avatarUrl: "",
      signatureUrl: "",
      passwordHash: hashPassword_(password),
      role: role,
      isActive: "true",
      sessionVersion: "1",
      schoolName: sys.schoolName,
      schoolAddress: sys.schoolAddress,
      createdAt: now,
      updatedAt: now
    });

    dbInsert_(SHEETS.ASSESSMENT_CONFIGS, {
      id: generateId_("cfg"),
      teacherId: id,
      minPassingScore: String(sys.defaultKkm.minPassingScore),
      followUpThreshold: sys.defaultKkm.followUpThreshold !== null ? String(sys.defaultKkm.followUpThreshold) : "",
      predicateMode: sys.defaultKkm.predicateMode,
      aggregationMode: sys.defaultKkm.aggregationMode,
      roundingMode: sys.defaultKkm.roundingMode,
      academicYear: sys.academicYear,
      cityName: sys.cityName,
      logoUrl: sys.logoUrl,
      letterheadUrl: sys.letterheadUrl,
      updatedAt: now
    });

    var masterTeacherId = strTrim_(payload.masterTeacherId);
    if (masterTeacherId && role === "TEACHER") {
      var mt = dbFindById_(SHEETS.MASTER_TEACHERS, masterTeacherId);
      if (mt) dbUpdateById_(SHEETS.MASTER_TEACHERS, mt.id, { linkedTeacherId: id, updatedAt: now });
    }

    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: "ADMIN_CREATE_ACCOUNT",
      entityType: "Teacher",
      entityId: id,
      summary: "Membuat akun " + role + " baru: " + name + " (" + email + ")."
    });

    return { ok: true, account: sanitizeTeacherPublic_(created), initialPassword: password };
  });
}

function handleAdminUpdateTeacher_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var targetId = strTrim_(payload.teacherId || payload.id);
  var target = dbFindById_(SHEETS.TEACHERS, targetId);
  if (!target) throw makeHttpError_(404, "Akun tidak ditemukan.");

  return withScriptLock_(function () {
    var fresh = dbFindById_(SHEETS.TEACHERS, target.id);
    var allTeachers = dbGetAll_(SHEETS.TEACHERS);
    var activeAdmins = allTeachers.filter(function (t) { return t.role === "ADMIN" && toBool_(t.isActive, true); });

    var nextRole = payload.role ? (strTrim_(payload.role).toUpperCase() === "ADMIN" ? "ADMIN" : "TEACHER") : fresh.role;
    var nextActive = payload.hasOwnProperty("isActive") ? toBool_(payload.isActive, true) : toBool_(fresh.isActive, true);

    if (fresh.role === "ADMIN" && (nextRole !== "ADMIN" || !nextActive) && activeAdmins.length <= 1) {
      throw makeHttpError_(400, "Minimal harus ada 1 akun Administrator Sekolah yang aktif.");
    }

    var nextEmail = payload.email ? strTrim_(payload.email).toLowerCase() : fresh.email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) throw makeHttpError_(400, "Format email tidak valid.");
    if (allTeachers.some(function (t) { return t.id !== fresh.id && strTrim_(t.email).toLowerCase() === nextEmail; })) {
      throw makeHttpError_(409, "Email " + nextEmail + " sudah dipakai akun lain.");
    }

    var nextUsername = payload.hasOwnProperty("username") ? strTrim_(payload.username).toLowerCase() : fresh.username;
    if (nextUsername && !/^[a-z0-9._-]{3,40}$/.test(nextUsername)) {
      throw makeHttpError_(400, "Format username tidak valid.");
    }
    if (nextUsername && allTeachers.some(function (t) { return t.id !== fresh.id && strTrim_(t.username).toLowerCase() === nextUsername; })) {
      throw makeHttpError_(409, "Username " + nextUsername + " sudah dipakai akun lain.");
    }

    var patch = {
      name: payload.name ? strTrim_(payload.name).slice(0, 120) : fresh.name,
      nip: payload.hasOwnProperty("nip") ? strTrim_(payload.nip).slice(0, 50) : fresh.nip,
      email: nextEmail,
      username: nextUsername,
      phone: payload.hasOwnProperty("phone") ? strTrim_(payload.phone).slice(0, 30) : fresh.phone,
      role: nextRole,
      isActive: nextActive ? "true" : "false",
      updatedAt: nowIso_()
    };

    var newPasswordPlain = null;
    if (payload.resetPassword) {
      newPasswordPlain = typeof payload.resetPassword === "string" && payload.resetPassword.trim().length >= 8
        ? payload.resetPassword.trim()
        : generateTempPassword_();
      patch.passwordHash = hashPassword_(newPasswordPlain);
      patch.sessionVersion = String(toInt_(fresh.sessionVersion, 1) + 1);
    } else if (!nextActive) {
      patch.sessionVersion = String(toInt_(fresh.sessionVersion, 1) + 1);
    }

    var updated = dbUpdateById_(SHEETS.TEACHERS, fresh.id, patch);
    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: newPasswordPlain ? "ADMIN_RESET_PASSWORD" : "ADMIN_UPDATE_ACCOUNT",
      entityType: "Teacher",
      entityId: fresh.id,
      summary: (newPasswordPlain ? "Mereset kata sandi akun " : "Memperbarui akun ") + updated.name + " (" + updated.role + ", aktif=" + nextActive + ")."
    });

    return { ok: true, account: sanitizeTeacherPublic_(updated), resetPassword: newPasswordPlain };
  });
}

function handleAdminDeleteTeacher_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var targetId = strTrim_(payload.teacherId || payload.id);
  if (targetId === admin.id) throw makeHttpError_(400, "Anda tidak dapat menghapus akun Anda sendiri.");

  return withScriptLock_(function () {
    var target = dbFindById_(SHEETS.TEACHERS, targetId);
    if (!target) throw makeHttpError_(404, "Akun tidak ditemukan.");
    if (target.role === "ADMIN") {
      var activeAdmins = dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "ADMIN" && toBool_(t.isActive, true); });
      if (activeAdmins.length <= 1) throw makeHttpError_(400, "Tidak dapat menghapus satu-satunya Administrator aktif.");
    }

    var ownedStudents = dbFilter_(SHEETS.STUDENTS, function (s) { return s.teacherId === target.id; });
    var lockedStudents = ownedStudents.filter(function (s) { return isStudentFinalized_(s.id); });
    if (lockedStudents.length > 0) {
      throw makeHttpError_(423, "Akun ini memiliki " + lockedStudents.length + " murid dengan rapor yang sudah difinalisasi. Buka kunci finalisasi terlebih dahulu.");
    }

    if (ownedStudents.length > 0) {
      cascadeDeleteStudents_(ownedStudents.map(function (s) { return s.id; }));
    }
    var ownedDudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) { return d.teacherId === target.id; });
    if (ownedDudis.length > 0) {
      cascadeDeleteDudis_(ownedDudis.map(function (d) { return d.id; }));
    }
    var ownedLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) { return o.teacherId === target.id; });
    var loIdSet = {};
    ownedLos.forEach(function (o) { loIdSet[o.id] = true; });
    dbDeleteWhere_(SHEETS.INDICATORS, function (ind) { return Boolean(loIdSet[ind.learningObjectiveId]); });
    dbDeleteWhere_(SHEETS.LEARNING_OBJECTIVES, function (o) { return o.teacherId === target.id; });
    dbDeleteWhere_(SHEETS.TEACHING_MODULES, function (m) { return m.teacherId === target.id; });
    dbDeleteWhere_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return c.teacherId === target.id; });

    // Unlink di Master DB
    var ms = dbGetAll_(SHEETS.MASTER_STUDENTS);
    var msChanged = false;
    ms.forEach(function (r) { if (r.assignedTeacherId === target.id) { r.assignedTeacherId = ""; msChanged = true; } });
    if (msChanged) dbReplaceAllRows_(SHEETS.MASTER_STUDENTS, ms);

    var mt = dbGetAll_(SHEETS.MASTER_TEACHERS);
    var mtChanged = false;
    mt.forEach(function (r) { if (r.linkedTeacherId === target.id) { r.linkedTeacherId = ""; mtChanged = true; } });
    if (mtChanged) dbReplaceAllRows_(SHEETS.MASTER_TEACHERS, mt);

    dbDeleteWhere_(SHEETS.MASTER_DUDI_ASSIGNMENTS, function (a) { return a.teacherId === target.id; });
    dbDeleteWhere_(SHEETS.TEACHERS, function (t) { return t.id === target.id; });

    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: "ADMIN_DELETE_ACCOUNT",
      entityType: "Teacher",
      entityId: target.id,
      summary: "Menghapus akun " + target.name + " (" + target.email + ") beserta data terkait."
    });
    return { ok: true, deletedId: target.id };
  });
}

function handleAdminDeleteAuditLog_(payload, auth) {
  requireAdmin_(auth.token);
  return withScriptLock_(function () {
    if (payload && payload.clearAll) {
      dbReplaceAllRows_(SHEETS.AUDIT_LOGS, []);
      return { ok: true, cleared: true };
    }
    var id = strTrim_(payload && payload.id);
    if (!id) throw makeHttpError_(400, "ID log audit wajib diisi.");
    var del = dbDeleteWhere_(SHEETS.AUDIT_LOGS, function (l) { return l.id === id; });
    return { ok: true, deletedCount: del };
  });
}

// ============================================================================
// ADMIN: PENGATURAN SISTEM & RESET AMAN DATA SEKOLAH
// ============================================================================

function handleAdminGetSystemSettings_(auth) {
  requireAdmin_(auth.token);
  return {
    settings: getGlobalSystemSettings_(),
    defaults: {
      logoUrl: APP_CONFIG.DEFAULT_LOGO_URL,
      letterheadUrl: APP_CONFIG.DEFAULT_LETTERHEAD_URL,
      spreadsheetId: APP_CONFIG.SPREADSHEET_ID,
      uploadFolderId: APP_CONFIG.UPLOAD_FOLDER_ID
    }
  };
}

function handleAdminUpdateSystemSettings_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var schoolName = strTrim_(payload.schoolName);
  if (schoolName.length < 2) throw makeHttpError_(400, "Nama sekolah minimal 2 karakter.");

  var auditMax = Math.max(10, Math.min(500, toInt_(payload.auditLogMaxCount, 50)));
  if (payload.hasOwnProperty("portalBaseUrl") && !isValidPortalBaseUrlInput_(payload.portalBaseUrl)) {
    throw makeHttpError_(400, "URL Domain Portal tidak valid (gunakan format https://domain-anda.github.io/repo).");
  }

  return withScriptLock_(function () {
    var logoUrl = payload.hasOwnProperty("logoUrl")
      ? persistImageValueToDrive_(payload.logoUrl, "school_logo.png", "branding")
      : getGlobalSystemSettings_().logoUrl;
    var letterheadUrl = payload.hasOwnProperty("letterheadUrl")
      ? persistImageValueToDrive_(payload.letterheadUrl, "school_letterhead.png", "branding")
      : getGlobalSystemSettings_().letterheadUrl;

    var pairs = [
      [SYSTEM_SETTING_KEYS.SCHOOL_NAME, schoolName.slice(0, 160)],
      [SYSTEM_SETTING_KEYS.SCHOOL_ADDRESS, strTrim_(payload.schoolAddress).slice(0, 300)],
      [SYSTEM_SETTING_KEYS.SCHOOL_CITY, strTrim_(payload.cityName || APP_CONFIG.DEFAULT_CITY_NAME).slice(0, 80)],
      [SYSTEM_SETTING_KEYS.ACADEMIC_YEAR, strTrim_(payload.academicYear || APP_CONFIG.DEFAULT_ACADEMIC_YEAR).slice(0, 40)],
      [SYSTEM_SETTING_KEYS.HEADMASTER_NAME, strTrim_(payload.headmasterName).slice(0, 120)],
      [SYSTEM_SETTING_KEYS.HEADMASTER_NIP, strTrim_(payload.headmasterNip).slice(0, 60)],
      [SYSTEM_SETTING_KEYS.LOGO_URL, logoUrl || APP_CONFIG.DEFAULT_LOGO_URL],
      [SYSTEM_SETTING_KEYS.LETTERHEAD_URL, letterheadUrl || APP_CONFIG.DEFAULT_LETTERHEAD_URL],
      [SYSTEM_SETTING_KEYS.AUDIT_MAX_COUNT, String(auditMax)],
      [SYSTEM_SETTING_KEYS.STUDENT_PORTAL_ENABLED, payload.studentPortalEnabled === false ? "false" : "true"],
      [SYSTEM_SETTING_KEYS.STUDENT_PORTAL_SHOW_INTERIM, payload.studentPortalShowInterimScore === true ? "true" : "false"],
      [SYSTEM_SETTING_KEYS.PORTAL_BASE_URL, normalizePortalBaseUrl_(payload.portalBaseUrl)]
    ];
    if (payload.hasOwnProperty("webAppUrl")) {
      pairs.push([SYSTEM_SETTING_KEYS.WEB_APP_URL, strTrim_(payload.webAppUrl).slice(0, 300)]);
    }
    upsertSystemSettings_(pairs);

    // Sinkronkan juga schoolName & schoolAddress ke seluruh Teachers agar konsisten
    var teachers = dbGetAll_(SHEETS.TEACHERS);
    var now = nowIso_();
    teachers.forEach(function (t) {
      t.schoolName = schoolName.slice(0, 160);
      t.schoolAddress = strTrim_(payload.schoolAddress).slice(0, 300);
      t.updatedAt = now;
    });
    if (teachers.length > 0) dbReplaceAllRows_(SHEETS.TEACHERS, teachers);

    pruneAuditLogs_(auditMax);

    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: "UPDATE_SYSTEM_SETTINGS",
      entityType: "SystemSetting",
      entityId: "global",
      summary: "Memperbarui identitas sekolah, branding Kop/Logo, dan kebijakan portal (" + schoolName + ")."
    });

    return { ok: true, settings: getGlobalSystemSettings_() };
  });
}

function handleAdminGetResetPreview_(auth) {
  requireAdmin_(auth.token);
  var teachers = dbGetAll_(SHEETS.TEACHERS);
  return {
    willDelete: {
      teachersNonAdmin: teachers.filter(function (t) { return t.role !== "ADMIN"; }).length,
      students: dbGetAll_(SHEETS.STUDENTS).length,
      dudis: dbGetAll_(SHEETS.DUDI_PARTNERS).length,
      placements: dbGetAll_(SHEETS.PLACEMENTS).length,
      learningObjectives: dbGetAll_(SHEETS.LEARNING_OBJECTIVES).length,
      indicators: dbGetAll_(SHEETS.INDICATORS).length,
      assessments: dbGetAll_(SHEETS.ASSESSMENTS).length,
      assessmentDetails: dbGetAll_(SHEETS.ASSESSMENT_DETAILS).length,
      attendanceNotes: dbGetAll_(SHEETS.ATTENDANCE_NOTES).length,
      teachingModules: dbGetAll_(SHEETS.TEACHING_MODULES).length,
      studentLogbooks: dbGetAll_(SHEETS.STUDENT_LOGBOOKS).length,
      studentSubmissions: dbGetAll_(SHEETS.STUDENT_SUBMISSIONS).length,
      auditLogs: dbGetAll_(SHEETS.AUDIT_LOGS).length,
      masterStudents: dbGetAll_(SHEETS.MASTER_STUDENTS).length,
      masterTeachers: dbGetAll_(SHEETS.MASTER_TEACHERS).length,
      masterDudis: dbGetAll_(SHEETS.MASTER_DUDIS).length
    },
    willPreserve: {
      adminAccounts: teachers.filter(function (t) { return t.role === "ADMIN"; }).map(function (a) { return { name: a.name, email: a.email }; }),
      systemSettingsCount: dbGetAll_(SHEETS.SYSTEM_SETTINGS).length
    }
  };
}

function handleAdminExecuteSchoolReset_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var password = String(payload.adminPassword || "");
  var phrase = strTrim_(payload.confirmPhrase);
  var includeMaster = payload.includeMasterDatabase !== false;

  if (!verifyPassword_(password, admin.passwordHash)) {
    throw makeHttpError_(401, "Kata sandi Administrator tidak sesuai. Reset dibatalkan.");
  }
  if (phrase !== "HAPUS DATA") {
    throw makeHttpError_(400, 'Frasa konfirmasi wajib diketik persis "HAPUS DATA".');
  }

  return withScriptLock_(function () {
    var admins = dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "ADMIN"; });
    var adminIdSet = {};
    admins.forEach(function (a) { adminIdSet[a.id] = true; });
    var adminConfigs = dbFilter_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return Boolean(adminIdSet[c.teacherId]); });

    // Bersihkan seluruh tabel operasional
    dbReplaceAllRows_(SHEETS.ASSESSMENT_DETAILS, []);
    dbReplaceAllRows_(SHEETS.ASSESSMENTS, []);
    dbReplaceAllRows_(SHEETS.INDICATORS, []);
    dbReplaceAllRows_(SHEETS.LEARNING_OBJECTIVES, []);
    dbReplaceAllRows_(SHEETS.PLACEMENTS, []);
    dbReplaceAllRows_(SHEETS.ATTENDANCE_NOTES, []);
    dbReplaceAllRows_(SHEETS.STUDENT_LOGBOOKS, []);
    dbReplaceAllRows_(SHEETS.STUDENT_SUBMISSIONS, []);
    dbReplaceAllRows_(SHEETS.TEACHING_MODULES, []);
    dbReplaceAllRows_(SHEETS.STUDENTS, []);
    dbReplaceAllRows_(SHEETS.DUDI_PARTNERS, []);
    dbReplaceAllRows_(SHEETS.AUDIT_LOGS, []);

    if (includeMaster) {
      dbReplaceAllRows_(SHEETS.MASTER_DUDI_ASSIGNMENTS, []);
      dbReplaceAllRows_(SHEETS.MASTER_STUDENTS, []);
      dbReplaceAllRows_(SHEETS.MASTER_TEACHERS, []);
      dbReplaceAllRows_(SHEETS.MASTER_DUDIS, []);
    } else {
      // Tetap unlink teacherId dari Master DB karena guru non-admin dihapus
      var ms = dbGetAll_(SHEETS.MASTER_STUDENTS);
      ms.forEach(function (r) { r.assignedTeacherId = ""; });
      dbReplaceAllRows_(SHEETS.MASTER_STUDENTS, ms);
      var mt = dbGetAll_(SHEETS.MASTER_TEACHERS);
      mt.forEach(function (r) { r.linkedTeacherId = ""; });
      dbReplaceAllRows_(SHEETS.MASTER_TEACHERS, mt);
      dbReplaceAllRows_(SHEETS.MASTER_DUDI_ASSIGNMENTS, []);
    }

    // Pertahankan HANYA akun ADMIN & AssessmentConfig milik ADMIN (SystemSettings 100% utuh!)
    dbReplaceAllRows_(SHEETS.TEACHERS, admins);
    dbReplaceAllRows_(SHEETS.ASSESSMENT_CONFIGS, adminConfigs);

    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: "RESET_SCHOOL_DATA",
      entityType: "System",
      entityId: "reset",
      summary: "Melakukan Reset Data Sekolah aman (Master DB " + (includeMaster ? "ikut dibersihkan" : "dipertahankan") + "; akun Admin & Pengaturan Sistem utuh)."
    });

    return { ok: true, preservedAdmins: admins.length, clearedMaster: includeMaster };
  });
}

// ============================================================================
// ADMIN: GERBANG PENGATURAN KUNCI API AI (GEMINI)
// ============================================================================

function handleAdminGetAiSettings_(auth) {
  var admin = requireAdmin_(auth.token);
  var map = getSystemSettingMap_();
  var hasGatePassword = Boolean(strTrim_(map[SYSTEM_SETTING_KEYS.AI_MENU_PW_HASH]));
  var unlocked = hasGatePassword && isAiGateUnlocked_(admin, auth.aiGateToken);

  if (!unlocked) {
    return {
      locked: true,
      hasGatePassword: hasGatePassword,
      configured: Boolean(getEffectiveAiConfig_().apiKey)
    };
  }

  var cfg = getEffectiveAiConfig_();
  var models = FALLBACK_GEMINI_MODELS_;
  if (cfg.apiKey) {
    var discovered = fetchCompatibleGeminiModels_(cfg.apiKey);
    if (discovered.ok && discovered.models.length > 0) models = discovered.models;
  }

  return {
    locked: false,
    hasGatePassword: hasGatePassword,
    configured: Boolean(cfg.apiKey),
    source: cfg.source,
    maskedApiKey: maskApiKey_(cfg.apiKey),
    model: cfg.model,
    lastTestedAt: cfg.lastTestedAt,
    lastStatus: cfg.lastStatus,
    lastMessage: cfg.lastMessage,
    lastLatencyMs: cfg.lastLatencyMs,
    availableModels: models
  };
}

function handleAdminUnlockAiSettings_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var map = getSystemSettingMap_();
  var existingHash = strTrim_(map[SYSTEM_SETTING_KEYS.AI_MENU_PW_HASH]);
  var bucket = "aigate:" + admin.id;
  var rl = checkRateLimit_(bucket, 8, 900);
  if (!rl.allowed) {
    throw makeHttpError_(429, "Terlalu banyak percobaan sandi gerbang AI. Coba lagi nanti.");
  }

  if (!existingHash) {
    // Mode setup awal: verifikasi sandi login Admin + set sandi gerbang AI baru
    var adminPw = String(payload.adminPassword || "");
    var newGatePw = String(payload.newGatePassword || payload.password || "");
    if (!verifyPassword_(adminPw, admin.passwordHash)) {
      recordRateLimitHit_(bucket, 8, 900, 900);
      throw makeHttpError_(401, "Kata sandi login Admin salah.");
    }
    if (newGatePw.length < 8) {
      throw makeHttpError_(400, "Kata sandi khusus menu Kunci API AI minimal 8 karakter.");
    }
    return withScriptLock_(function () {
      upsertSystemSettings_([[SYSTEM_SETTING_KEYS.AI_MENU_PW_HASH, hashPassword_(newGatePw)]]);
      clearRateLimit_(bucket);
      recordAuditLog_({
        teacherId: admin.id,
        actorRole: "ADMIN",
        actorLabel: admin.name,
        action: "AI_GATE_SETUP",
        entityType: "SystemSetting",
        entityId: "ai_gate",
        summary: "Mengaktifkan sandi gerbang khusus untuk menu Kunci API AI."
      });
      return { ok: true, aiGateToken: createAiGateToken_(admin), setupCompleted: true };
    });
  }

  var pw = String(payload.password || "");
  if (!verifyPassword_(pw, existingHash)) {
    recordRateLimitHit_(bucket, 8, 900, 900);
    throw makeHttpError_(401, "Kata sandi khusus menu Kunci API AI salah.");
  }
  clearRateLimit_(bucket);
  return { ok: true, aiGateToken: createAiGateToken_(admin) };
}

function handleAdminUpdateAiSettings_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  if (!isAiGateUnlocked_(admin, auth.aiGateToken)) {
    throw makeHttpError_(423, "Menu Kunci API AI terkunci. Masukkan kata sandi gerbang AI terlebih dahulu.");
  }

  return withScriptLock_(function () {
    var pairs = [];
    if (payload.clearApiKey) {
      deleteSystemSettingKey_(SYSTEM_SETTING_KEYS.AI_API_KEY_ENC);
      pairs.push([SYSTEM_SETTING_KEYS.AI_LAST_STATUS, "UNTESTED"]);
      pairs.push([SYSTEM_SETTING_KEYS.AI_LAST_MESSAGE, "API Key dihapus oleh Admin."]);
    } else if (payload.apiKey && strTrim_(payload.apiKey).length > 0) {
      var k = strTrim_(payload.apiKey);
      if (k.length < 20 || k.length > 200) throw makeHttpError_(400, "Format Google Gemini API Key tidak valid.");
      pairs.push([SYSTEM_SETTING_KEYS.AI_API_KEY_ENC, encryptAiSecret_(k)]);
    }

    if (payload.model && strTrim_(payload.model).length > 0) {
      pairs.push([SYSTEM_SETTING_KEYS.AI_MODEL, strTrim_(payload.model).slice(0, 100)]);
    }

    if (payload.changeGatePassword) {
      var curPw = String(payload.currentGatePassword || "");
      var newPw = String(payload.newGatePassword || "");
      var map = getSystemSettingMap_();
      if (!verifyPassword_(curPw, map[SYSTEM_SETTING_KEYS.AI_MENU_PW_HASH])) {
        throw makeHttpError_(401, "Kata sandi gerbang AI saat ini salah.");
      }
      if (newPw.length < 8) throw makeHttpError_(400, "Kata sandi gerbang AI baru minimal 8 karakter.");
      pairs.push([SYSTEM_SETTING_KEYS.AI_MENU_PW_HASH, hashPassword_(newPw)]);
    }

    if (pairs.length > 0) upsertSystemSettings_(pairs);

    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: "UPDATE_AI_SETTINGS",
      entityType: "SystemSetting",
      entityId: "gemini",
      summary: "Memperbarui pengaturan Google Gemini AI" + (payload.model ? " (model: " + payload.model + ")" : "") + "."
    });

    return handleAdminGetAiSettings_(auth);
  });
}

function handleAdminTestAiSettings_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  if (!isAiGateUnlocked_(admin, auth.aiGateToken)) {
    throw makeHttpError_(423, "Menu Kunci API AI terkunci.");
  }
  var cfg = getEffectiveAiConfig_();
  var keyToTest = strTrim_(payload.apiKey) || cfg.apiKey;
  var modelToTest = strTrim_(payload.model) || cfg.model || APP_CONFIG.DEFAULT_GEMINI_MODEL;
  if (!keyToTest) throw makeHttpError_(400, "Masukkan atau simpan API Key Gemini terlebih dahulu.");

  var res = testGeminiConnection_(keyToTest, modelToTest, Boolean(payload.autoSelectForKey));

  withScriptLock_(function () {
    var pairs = [
      [SYSTEM_SETTING_KEYS.AI_LAST_TESTED_AT, nowIso_()],
      [SYSTEM_SETTING_KEYS.AI_LAST_STATUS, res.ok ? "OK" : "ERROR"],
      [SYSTEM_SETTING_KEYS.AI_LAST_MESSAGE, (res.ok ? res.replyPreview : res.error || "Gagal").slice(0, 400)],
      [SYSTEM_SETTING_KEYS.AI_LAST_LATENCY_MS, String(res.latencyMs || 0)]
    ];
    if (res.ok && res.autoSelectedModel && res.model && !strTrim_(payload.apiKey)) {
      pairs.push([SYSTEM_SETTING_KEYS.AI_MODEL, res.model]);
    }
    upsertSystemSettings_(pairs);
  });

  return res;
}

function handleAdminDiscoverAiModels_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  if (!isAiGateUnlocked_(admin, auth.aiGateToken)) {
    throw makeHttpError_(423, "Menu Kunci API AI terkunci.");
  }
  var cfg = getEffectiveAiConfig_();
  var keyToCheck = strTrim_(payload && payload.apiKey) || cfg.apiKey;
  if (!keyToCheck) throw makeHttpError_(400, "API Key Gemini belum diisi.");
  return fetchCompatibleGeminiModels_(keyToCheck);
}

// ============================================================================
// MASTER DATABASE SEKOLAH (ADMIN & KLAIM GURU)
// ============================================================================

function getActiveGuruList_() {
  return dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "TEACHER" && toBool_(t.isActive, true); })
    .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); })
    .map(function (t) { return { id: t.id, name: t.name, email: t.email, nip: t.nip || "" }; });
}

function handleAdminListMasterStudents_(payload, auth) {
  requireAdmin_(auth.token);
  var q = strTrim_(payload && payload.q).toLowerCase();
  var teacherFilter = strTrim_(payload && payload.teacherId);
  var classFilter = strTrim_(payload && payload.className);

  var rows = dbGetAll_(SHEETS.MASTER_STUDENTS);
  var liveNis = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { liveNis[strTrim_(s.nis).toLowerCase()] = s; });
  var teacherById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { teacherById[t.id] = t; });

  var items = rows.map(function (r) {
    var live = liveNis[strTrim_(r.nis).toLowerCase()];
    var assigned = r.assignedTeacherId ? teacherById[r.assignedTeacherId] : null;
    return {
      id: r.id,
      nis: r.nis,
      name: r.name,
      className: r.className,
      programKeahlian: r.programKeahlian,
      concentration: r.concentration,
      phone: r.phone || "",
      email: r.email || "",
      assignedTeacherId: r.assignedTeacherId || "",
      assignedTeacherName: assigned ? assigned.name : "",
      notes: r.notes || "",
      isLive: Boolean(live),
      liveTeacherName: live && teacherById[live.teacherId] ? teacherById[live.teacherId].name : "",
      updatedAt: r.updatedAt || r.createdAt
    };
  }).filter(function (it) {
    if (teacherFilter === "__UNASSIGNED__" && it.assignedTeacherId) return false;
    if (teacherFilter && teacherFilter !== "__UNASSIGNED__" && it.assignedTeacherId !== teacherFilter) return false;
    if (classFilter && it.className !== classFilter) return false;
    if (q) {
      var hay = [it.nis, it.name, it.className, it.concentration, it.assignedTeacherName].join(" ").toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }).sort(function (a, b) {
    var c = String(a.className || "").localeCompare(String(b.className || ""));
    return c !== 0 ? c : String(a.name || "").localeCompare(String(b.name || ""));
  });

  return {
    items: items,
    teachers: getActiveGuruList_(),
    concentrations: CONCENTRATION_OPTIONS
  };
}

function handleAdminSaveMasterStudent_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var id = strTrim_(payload.id);
  var nis = strTrim_(payload.nis);
  var name = strTrim_(payload.name);
  var className = strTrim_(payload.className);
  var concentration = strTrim_(payload.concentration);
  if (nis.length < 2 || name.length < 2 || !className || !concentration) {
    throw makeHttpError_(400, "NIS, Nama, Kelas, dan Konsentrasi wajib diisi.");
  }

  var assignedTeacherId = strTrim_(payload.assignedTeacherId);
  if (assignedTeacherId) {
    var t = dbFindById_(SHEETS.TEACHERS, assignedTeacherId);
    if (!t || t.role !== "TEACHER") {
      throw makeHttpError_(400, "Guru Pembimbing tidak valid (akun Admin tidak diperbolehkan).");
    }
  }

  return withScriptLock_(function () {
    var now = nowIso_();
    var dup = dbFindOne_(SHEETS.MASTER_STUDENTS, function (r) {
      return r.id !== id && strTrim_(r.nis).toLowerCase() === nis.toLowerCase();
    });
    if (dup) throw makeHttpError_(409, "NIS " + nis + " sudah ada di Master Data Murid.");

    var recData = {
      nis: nis.slice(0, 40),
      name: name.slice(0, 120),
      className: className.slice(0, 40),
      concentration: concentration.slice(0, 120),
      programKeahlian: resolveProgramKeahlian_(payload.programKeahlian, concentration),
      phone: strTrim_(payload.phone).slice(0, 30),
      email: strTrim_(payload.email).slice(0, 120),
      assignedTeacherId: assignedTeacherId,
      notes: strTrim_(payload.notes).slice(0, 400),
      updatedAt: now
    };

    var saved;
    if (id) {
      saved = dbUpdateById_(SHEETS.MASTER_STUDENTS, id, recData);
      if (!saved) throw makeHttpError_(404, "Data Master Murid tidak ditemukan.");
    } else {
      saved = dbInsert_(SHEETS.MASTER_STUDENTS, Object.assign({ id: generateId_("mstu"), createdAt: now }, recData));
    }

    if (payload.syncToLive && assignedTeacherId) {
      syncMasterStudentsToLive_([saved], assignedTeacherId);
    }

    recordAuditLog_({
      teacherId: admin.id,
      actorRole: "ADMIN",
      actorLabel: admin.name,
      action: id ? "UPDATE_MASTER_STUDENT" : "CREATE_MASTER_STUDENT",
      entityType: "MasterStudent",
      entityId: saved.id,
      summary: (id ? "Memperbarui" : "Menambahkan") + " Master Murid: " + name + " (" + nis + ")."
    });
    return { ok: true, item: saved };
  });
}

function syncMasterStudentsToLive_(masterRows, overrideTeacherId) {
  var liveAll = dbGetAll_(SHEETS.STUDENTS);
  var liveByNis = {};
  liveAll.forEach(function (s) { liveByNis[strTrim_(s.nis).toLowerCase()] = s; });
  var now = nowIso_();
  var created = 0, updated = 0, skipped = 0;
  var toInsert = [];

  masterRows.forEach(function (mr) {
    var tid = overrideTeacherId || strTrim_(mr.assignedTeacherId);
    if (!tid) { skipped++; return; }
    var key = strTrim_(mr.nis).toLowerCase();
    var existing = liveByNis[key];
    if (existing) {
      if (isStudentFinalized_(existing.id)) { skipped++; return; }
      dbUpdateById_(SHEETS.STUDENTS, existing.id, {
        name: mr.name,
        className: mr.className,
        concentration: mr.concentration,
        programKeahlian: mr.programKeahlian,
        phone: mr.phone || existing.phone,
        email: mr.email || existing.email,
        teacherId: tid,
        updatedAt: now
      });
      updated++;
    } else {
      var rec = {
        id: generateId_("stu"),
        nis: mr.nis,
        name: mr.name,
        className: mr.className,
        concentration: mr.concentration,
        programKeahlian: mr.programKeahlian,
        phone: mr.phone || "",
        email: mr.email || "",
        avatarUrl: "",
        signatureUrl: "",
        teacherId: tid,
        portalPin: encryptPin_(generatePinCode_()),
        portalPinVersion: "1",
        failedPortalPinAttempts: "0",
        portalPinLockedUntil: "",
        createdAt: now,
        updatedAt: now
      };
      toInsert.push(rec);
      liveByNis[key] = rec;
      created++;
    }
  });
  if (toInsert.length > 0) dbInsertMany_(SHEETS.STUDENTS, toInsert);
  return { created: created, updated: updated, skipped: skipped };
}

function handleAdminBulkMasterStudents_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var action = strTrim_(payload.bulkAction || payload.mode).toUpperCase();
  var ids = Array.isArray(payload.ids) ? payload.ids.map(strTrim_).filter(Boolean) : [];

  return withScriptLock_(function () {
    var now = nowIso_();
    if (action === "PULL_FROM_LIVE") {
      var liveStudents = dbGetAll_(SHEETS.STUDENTS);
      var masterRows = dbGetAll_(SHEETS.MASTER_STUDENTS);
      var mByNis = {};
      masterRows.forEach(function (r) { mByNis[strTrim_(r.nis).toLowerCase()] = r; });
      var tById = {};
      dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { tById[t.id] = t; });
      var added = 0;
      var toAdd = [];
      liveStudents.forEach(function (s) {
        var k = strTrim_(s.nis).toLowerCase();
        if (mByNis[k]) return;
        var owner = tById[s.teacherId];
        var assignId = owner && owner.role === "TEACHER" ? owner.id : "";
        toAdd.push({
          id: generateId_("mstu"),
          nis: s.nis,
          name: s.name,
          className: s.className,
          programKeahlian: s.programKeahlian,
          concentration: s.concentration,
          phone: s.phone || "",
          email: s.email || "",
          assignedTeacherId: assignId,
          notes: "",
          createdAt: now,
          updatedAt: now
        });
        added++;
      });
      if (toAdd.length > 0) dbInsertMany_(SHEETS.MASTER_STUDENTS, toAdd);
      return { ok: true, pulled: added };
    }

    if (ids.length === 0) throw makeHttpError_(400, "Pilih minimal 1 murid.");
    var idSet = {};
    ids.forEach(function (x) { idSet[x] = true; });

    if (action === "DELETE") {
      var del = dbDeleteWhere_(SHEETS.MASTER_STUDENTS, function (r) { return Boolean(idSet[r.id]); });
      return { ok: true, deletedCount: del };
    }

    if (action === "ASSIGN_TEACHER" || action === "SYNC_TO_LIVE") {
      var teacherId = strTrim_(payload.teacherId);
      if (teacherId) {
        var t = dbFindById_(SHEETS.TEACHERS, teacherId);
        if (!t || t.role !== "TEACHER") {
          throw makeHttpError_(400, "Guru Pembimbing tidak valid (akun Admin ditolak).");
        }
      }
      var all = dbGetAll_(SHEETS.MASTER_STUDENTS);
      var selected = [];
      all.forEach(function (r) {
        if (idSet[r.id]) {
          if (action === "ASSIGN_TEACHER") {
            r.assignedTeacherId = teacherId;
            r.updatedAt = now;
          }
          selected.push(r);
        }
      });
      if (action === "ASSIGN_TEACHER") {
        dbReplaceAllRows_(SHEETS.MASTER_STUDENTS, all);
      }
      var syncRes = (action === "SYNC_TO_LIVE" || payload.alsoSyncLive)
        ? syncMasterStudentsToLive_(selected, teacherId || "")
        : null;
      return { ok: true, affected: selected.length, sync: syncRes };
    }

    throw makeHttpError_(400, "Aksi massal tidak dikenal.");
  });
}

function handleAdminImportMasterStudents_(payload, auth) {
  requireAdmin_(auth.token);
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) throw makeHttpError_(400, "Data impor kosong.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var existing = dbGetAll_(SHEETS.MASTER_STUDENTS);
    var byNis = {};
    existing.forEach(function (r) { byNis[strTrim_(r.nis).toLowerCase()] = r; });

    var teachers = getActiveGuruList_();
    var teacherByEmail = {}, teacherByName = {};
    teachers.forEach(function (t) {
      teacherByEmail[t.email.toLowerCase()] = t.id;
      teacherByName[t.name.toLowerCase()] = t.id;
    });

    var created = 0, updated = 0, skipped = 0;
    var toAdd = [];
    rows.forEach(function (r) {
      var nis = strTrim_(r && r.nis);
      var name = strTrim_(r && r.name);
      var className = strTrim_(r && r.className);
      var concentration = strTrim_(r && r.concentration);
      if (!nis || !name || !className || !concentration) { skipped++; return; }

      var tHint = strTrim_(r.teacherEmail || r.teacherName).toLowerCase();
      var assignedId = teacherByEmail[tHint] || teacherByName[tHint] || "";
      var k = nis.toLowerCase();
      if (byNis[k]) {
        dbUpdateById_(SHEETS.MASTER_STUDENTS, byNis[k].id, {
          name: name.slice(0, 120),
          className: className.slice(0, 40),
          concentration: concentration.slice(0, 120),
          programKeahlian: resolveProgramKeahlian_(r.programKeahlian, concentration),
          phone: strTrim_(r.phone).slice(0, 30) || byNis[k].phone,
          email: strTrim_(r.email).slice(0, 120) || byNis[k].email,
          assignedTeacherId: assignedId || byNis[k].assignedTeacherId,
          updatedAt: now
        });
        updated++;
      } else {
        var rec = {
          id: generateId_("mstu"),
          nis: nis.slice(0, 40),
          name: name.slice(0, 120),
          className: className.slice(0, 40),
          concentration: concentration.slice(0, 120),
          programKeahlian: resolveProgramKeahlian_(r.programKeahlian, concentration),
          phone: strTrim_(r.phone).slice(0, 30),
          email: strTrim_(r.email).slice(0, 120),
          assignedTeacherId: assignedId,
          notes: strTrim_(r.notes).slice(0, 400),
          createdAt: now,
          updatedAt: now
        };
        toAdd.push(rec);
        byNis[k] = rec;
        created++;
      }
    });
    if (toAdd.length > 0) dbInsertMany_(SHEETS.MASTER_STUDENTS, toAdd);
    return { ok: true, created: created, updated: updated, skipped: skipped };
  });
}

// --- Master Teachers ---

function handleAdminListMasterTeachers_(payload, auth) {
  requireAdmin_(auth.token);
  var q = strTrim_(payload && payload.q).toLowerCase();
  var rows = dbGetAll_(SHEETS.MASTER_TEACHERS);
  var tById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { tById[t.id] = t; });

  var items = rows.map(function (r) {
    var linked = r.linkedTeacherId ? tById[r.linkedTeacherId] : null;
    return {
      id: r.id,
      name: r.name,
      nip: r.nip || "",
      email: r.email || "",
      phone: r.phone || "",
      department: r.department || "",
      notes: r.notes || "",
      linkedTeacherId: linked ? linked.id : "",
      linkedTeacherEmail: linked ? linked.email : "",
      linkedIsActive: linked ? toBool_(linked.isActive, true) : false,
      updatedAt: r.updatedAt || r.createdAt
    };
  }).filter(function (it) {
    if (!q) return true;
    return [it.name, it.nip, it.email, it.department, it.phone].join(" ").toLowerCase().indexOf(q) >= 0;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  return { items: items };
}

function handleAdminSaveMasterTeacher_(payload, auth) {
  requireAdmin_(auth.token);
  var id = strTrim_(payload.id);
  var name = strTrim_(payload.name);
  if (name.length < 2) throw makeHttpError_(400, "Nama guru minimal 2 karakter.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var rec = {
      name: name.slice(0, 120),
      nip: strTrim_(payload.nip).slice(0, 50),
      email: strTrim_(payload.email).toLowerCase().slice(0, 120),
      phone: strTrim_(payload.phone).slice(0, 30),
      department: strTrim_(payload.department).slice(0, 120),
      notes: strTrim_(payload.notes).slice(0, 400),
      updatedAt: now
    };
    if (id) {
      var upd = dbUpdateById_(SHEETS.MASTER_TEACHERS, id, rec);
      if (!upd) throw makeHttpError_(404, "Master Guru tidak ditemukan.");
      return { ok: true, item: upd };
    }
    var created = dbInsert_(SHEETS.MASTER_TEACHERS, Object.assign({ id: generateId_("mtch"), linkedTeacherId: "", createdAt: now }, rec));
    return { ok: true, item: created };
  });
}

function handleAdminDeleteMasterTeacher_(payload, auth) {
  requireAdmin_(auth.token);
  var id = strTrim_(payload.id);
  return withScriptLock_(function () {
    var del = dbDeleteWhere_(SHEETS.MASTER_TEACHERS, function (r) { return r.id === id; });
    return { ok: true, deletedCount: del };
  });
}

function handleAdminSyncLiveMasterTeachers_(auth) {
  requireAdmin_(auth.token);
  return withScriptLock_(function () {
    // INVARIAN KRITIS: Hanya tarik akun TEACHER, JANGAN pernah menarik ADMIN!
    var liveTeachers = dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "TEACHER"; });
    var existing = dbGetAll_(SHEETS.MASTER_TEACHERS);
    var byLinked = {}, byEmail = {};
    existing.forEach(function (r) {
      if (r.linkedTeacherId) byLinked[r.linkedTeacherId] = r;
      if (r.email) byEmail[r.email.toLowerCase()] = r;
    });

    var now = nowIso_();
    var added = 0, linked = 0;
    var toAdd = [];
    liveTeachers.forEach(function (t) {
      if (byLinked[t.id]) return;
      var byEm = byEmail[strTrim_(t.email).toLowerCase()];
      if (byEm) {
        dbUpdateById_(SHEETS.MASTER_TEACHERS, byEm.id, { linkedTeacherId: t.id, updatedAt: now });
        linked++;
      } else {
        toAdd.push({
          id: generateId_("mtch"),
          name: t.name,
          nip: t.nip || "",
          email: t.email,
          phone: t.phone || "",
          department: "",
          notes: "",
          linkedTeacherId: t.id,
          createdAt: now,
          updatedAt: now
        });
        added++;
      }
    });
    if (toAdd.length > 0) dbInsertMany_(SHEETS.MASTER_TEACHERS, toAdd);
    return { ok: true, added: added, linked: linked };
  });
}

function handleAdminProvisionMasterTeacher_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  var id = strTrim_(payload.id);
  var mt = dbFindById_(SHEETS.MASTER_TEACHERS, id);
  if (!mt) throw makeHttpError_(404, "Master Guru tidak ditemukan.");
  if (strTrim_(mt.linkedTeacherId) && dbFindById_(SHEETS.TEACHERS, mt.linkedTeacherId)) {
    throw makeHttpError_(409, "Guru ini sudah memiliki akun login aktif.");
  }
  var email = strTrim_(payload.email || mt.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw makeHttpError_(400, "Email valid diperlukan untuk membuat akun login guru.");
  }
  return handleAdminCreateTeacher_({
    name: mt.name,
    nip: mt.nip,
    email: email,
    phone: mt.phone,
    role: "TEACHER",
    password: payload.password || "",
    masterTeacherId: mt.id
  }, auth);
}

function handleAdminImportMasterTeachers_(payload, auth) {
  requireAdmin_(auth.token);
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) throw makeHttpError_(400, "Data impor guru kosong.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var existing = dbGetAll_(SHEETS.MASTER_TEACHERS);
    var byEmail = {};
    existing.forEach(function (r) { if (r.email) byEmail[r.email.toLowerCase()] = r; });

    var created = 0, updated = 0, skipped = 0;
    var toAdd = [];
    rows.forEach(function (r) {
      var name = strTrim_(r && r.name);
      if (name.length < 2) { skipped++; return; }
      var email = strTrim_(r.email).toLowerCase();
      if (email && byEmail[email]) {
        dbUpdateById_(SHEETS.MASTER_TEACHERS, byEmail[email].id, {
          name: name.slice(0, 120),
          nip: strTrim_(r.nip).slice(0, 50) || byEmail[email].nip,
          phone: strTrim_(r.phone).slice(0, 30) || byEmail[email].phone,
          department: strTrim_(r.department).slice(0, 120) || byEmail[email].department,
          updatedAt: now
        });
        updated++;
      } else {
        var rec = {
          id: generateId_("mtch"),
          name: name.slice(0, 120),
          nip: strTrim_(r.nip).slice(0, 50),
          email: email.slice(0, 120),
          phone: strTrim_(r.phone).slice(0, 30),
          department: strTrim_(r.department).slice(0, 120),
          notes: strTrim_(r.notes).slice(0, 400),
          linkedTeacherId: "",
          createdAt: now,
          updatedAt: now
        };
        toAdd.push(rec);
        if (email) byEmail[email] = rec;
        created++;
      }
    });
    if (toAdd.length > 0) dbInsertMany_(SHEETS.MASTER_TEACHERS, toAdd);
    return { ok: true, created: created, updated: updated, skipped: skipped };
  });
}

// --- Master DUDI (N:M Assignments) ---

function handleAdminListMasterDudis_(payload, auth) {
  requireAdmin_(auth.token);
  var q = strTrim_(payload && payload.q).toLowerCase();
  var rows = dbGetAll_(SHEETS.MASTER_DUDIS);
  var assigns = dbGetAll_(SHEETS.MASTER_DUDI_ASSIGNMENTS);
  var tById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { tById[t.id] = t; });

  var assignsByDudi = {};
  assigns.forEach(function (a) {
    if (!assignsByDudi[a.masterDudiId]) assignsByDudi[a.masterDudiId] = [];
    var t = tById[a.teacherId];
    if (t && t.role === "TEACHER") {
      assignsByDudi[a.masterDudiId].push({ teacherId: t.id, teacherName: t.name });
    }
  });

  var liveKeys = {};
  dbGetAll_(SHEETS.DUDI_PARTNERS).forEach(function (d) {
    var k = normalizeDudiNameKey_(d.name);
    if (!liveKeys[k]) liveKeys[k] = 0;
    liveKeys[k]++;
  });

  var items = rows.map(function (r) {
    var list = assignsByDudi[r.id] || [];
    return {
      id: r.id,
      name: r.name,
      address: r.address || "",
      instructorName: r.instructorName || "",
      instructorContact: r.instructorContact || "",
      concentration: r.concentration || "",
      notes: r.notes || "",
      assignedTeachers: list,
      assignedTeacherIds: list.map(function (x) { return x.teacherId; }),
      livePartnerCount: liveKeys[r.nameKey || normalizeDudiNameKey_(r.name)] || 0,
      updatedAt: r.updatedAt || r.createdAt
    };
  }).filter(function (it) {
    if (!q) return true;
    return [it.name, it.address, it.instructorName, it.concentration, it.assignedTeachers.map(function (x) { return x.teacherName; }).join(" ")].join(" ").toLowerCase().indexOf(q) >= 0;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  return {
    items: items,
    teachers: getActiveGuruList_(),
    concentrations: CONCENTRATION_OPTIONS
  };
}

function handleAdminSaveMasterDudi_(payload, auth) {
  requireAdmin_(auth.token);
  var id = strTrim_(payload.id);
  var name = strTrim_(payload.name);
  if (name.length < 2) throw makeHttpError_(400, "Nama DUDI minimal 2 karakter.");

  var assignedIds = Array.isArray(payload.assignedTeacherIds) ? payload.assignedTeacherIds.map(strTrim_).filter(Boolean) : [];
  for (var i = 0; i < assignedIds.length; i++) {
    var t = dbFindById_(SHEETS.TEACHERS, assignedIds[i]);
    if (!t || t.role !== "TEACHER") {
      throw makeHttpError_(400, "Daftar guru pembimbing mengandung akun yang tidak valid / Admin.");
    }
  }

  return withScriptLock_(function () {
    var now = nowIso_();
    var nameKey = normalizeDudiNameKey_(name);
    var dup = dbFindOne_(SHEETS.MASTER_DUDIS, function (r) { return r.id !== id && r.nameKey === nameKey; });
    if (dup) throw makeHttpError_(409, 'DUDI "' + name + '" sudah ada di Master Data DUDI.');

    var rec = {
      name: name.slice(0, 140),
      nameKey: nameKey,
      address: strTrim_(payload.address).slice(0, 300),
      instructorName: strTrim_(payload.instructorName).slice(0, 120),
      instructorContact: strTrim_(payload.instructorContact).slice(0, 60),
      concentration: strTrim_(payload.concentration).slice(0, 120),
      notes: strTrim_(payload.notes).slice(0, 400),
      updatedAt: now
    };

    var saved;
    if (id) {
      saved = dbUpdateById_(SHEETS.MASTER_DUDIS, id, rec);
      if (!saved) throw makeHttpError_(404, "Master DUDI tidak ditemukan.");
    } else {
      saved = dbInsert_(SHEETS.MASTER_DUDIS, Object.assign({ id: generateId_("mdudi"), createdAt: now }, rec));
    }

    if (Array.isArray(payload.assignedTeacherIds)) {
      dbDeleteWhere_(SHEETS.MASTER_DUDI_ASSIGNMENTS, function (a) { return a.masterDudiId === saved.id; });
      var uniqueT = {};
      var newAssigns = [];
      assignedIds.forEach(function (tid) {
        if (!uniqueT[tid]) {
          uniqueT[tid] = true;
          newAssigns.push({ id: generateId_("mda"), masterDudiId: saved.id, teacherId: tid, createdAt: now });
        }
      });
      if (newAssigns.length > 0) dbInsertMany_(SHEETS.MASTER_DUDI_ASSIGNMENTS, newAssigns);
    }

    return { ok: true, item: saved };
  });
}

function syncMasterDudisToLive_(masterDudis, explicitTeacherIds) {
  var assigns = dbGetAll_(SHEETS.MASTER_DUDI_ASSIGNMENTS);
  var assignsByMd = {};
  assigns.forEach(function (a) {
    if (!assignsByMd[a.masterDudiId]) assignsByMd[a.masterDudiId] = [];
    assignsByMd[a.masterDudiId].push(a.teacherId);
  });
  var liveAll = dbGetAll_(SHEETS.DUDI_PARTNERS);
  var liveIndex = {};
  liveAll.forEach(function (d) { liveIndex[d.teacherId + "::" + normalizeDudiNameKey_(d.name)] = d; });

  var now = nowIso_();
  var created = 0, skipped = 0;
  var toInsert = [];

  masterDudis.forEach(function (md) {
    var tids = (explicitTeacherIds && explicitTeacherIds.length > 0) ? explicitTeacherIds : (assignsByMd[md.id] || []);
    tids.forEach(function (tid) {
      var k = tid + "::" + (md.nameKey || normalizeDudiNameKey_(md.name));
      if (liveIndex[k]) { skipped++; return; }
      var rec = {
        id: generateId_("dudi"),
        teacherId: tid,
        name: md.name,
        address: md.address || "",
        instructorName: md.instructorName || "Instruktur DUDI",
        instructorContact: md.instructorContact || "",
        instructorSignatureUrl: "",
        concentration: md.concentration || "",
        accessToken: generateAccessToken_(md.name),
        pinCode: encryptPin_(generatePinCode_()),
        pinVersion: "1",
        failedPinAttempts: "0",
        pinLockedUntil: "",
        createdAt: now,
        updatedAt: now
      };
      toInsert.push(rec);
      liveIndex[k] = rec;
      created++;
    });
  });
  if (toInsert.length > 0) dbInsertMany_(SHEETS.DUDI_PARTNERS, toInsert);
  return { created: created, skipped: skipped };
}

function handleAdminBulkMasterDudis_(payload, auth) {
  requireAdmin_(auth.token);
  var action = strTrim_(payload.bulkAction || payload.mode).toUpperCase();
  var ids = Array.isArray(payload.ids) ? payload.ids.map(strTrim_).filter(Boolean) : [];

  return withScriptLock_(function () {
    var now = nowIso_();
    if (action === "PULL_FROM_LIVE") {
      var liveDudis = dbGetAll_(SHEETS.DUDI_PARTNERS);
      var existing = dbGetAll_(SHEETS.MASTER_DUDIS);
      var byKey = {};
      existing.forEach(function (r) { byKey[r.nameKey || normalizeDudiNameKey_(r.name)] = r; });
      var tById = {};
      dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { tById[t.id] = t; });
      var existingAssigns = {};
      dbGetAll_(SHEETS.MASTER_DUDI_ASSIGNMENTS).forEach(function (a) { existingAssigns[a.masterDudiId + "::" + a.teacherId] = true; });

      var added = 0;
      var newAssigns = [];
      liveDudis.forEach(function (d) {
        var nk = normalizeDudiNameKey_(d.name);
        var md = byKey[nk];
        if (!md) {
          md = dbInsert_(SHEETS.MASTER_DUDIS, {
            id: generateId_("mdudi"),
            name: d.name,
            nameKey: nk,
            address: d.address || "",
            instructorName: d.instructorName || "",
            instructorContact: d.instructorContact || "",
            concentration: d.concentration || "",
            notes: "",
            createdAt: now,
            updatedAt: now
          });
          byKey[nk] = md;
          added++;
        }
        var owner = tById[d.teacherId];
        if (owner && owner.role === "TEACHER" && !existingAssigns[md.id + "::" + owner.id]) {
          existingAssigns[md.id + "::" + owner.id] = true;
          newAssigns.push({ id: generateId_("mda"), masterDudiId: md.id, teacherId: owner.id, createdAt: now });
        }
      });
      if (newAssigns.length > 0) dbInsertMany_(SHEETS.MASTER_DUDI_ASSIGNMENTS, newAssigns);
      return { ok: true, pulled: added, assigned: newAssigns.length };
    }

    if (ids.length === 0) throw makeHttpError_(400, "Pilih minimal 1 Master DUDI.");
    var idSet = {};
    ids.forEach(function (x) { idSet[x] = true; });

    if (action === "DELETE") {
      dbDeleteWhere_(SHEETS.MASTER_DUDI_ASSIGNMENTS, function (a) { return Boolean(idSet[a.masterDudiId]); });
      var del = dbDeleteWhere_(SHEETS.MASTER_DUDIS, function (r) { return Boolean(idSet[r.id]); });
      return { ok: true, deletedCount: del };
    }

    if (action === "ASSIGN_TEACHERS" || action === "SYNC_TO_LIVE") {
      var tids = Array.isArray(payload.teacherIds) ? payload.teacherIds.map(strTrim_).filter(Boolean) : [];
      for (var i = 0; i < tids.length; i++) {
        var t = dbFindById_(SHEETS.TEACHERS, tids[i]);
        if (!t || t.role !== "TEACHER") throw makeHttpError_(400, "Hanya akun Guru Pembimbing yang dapat ditugaskan.");
      }
      var selected = dbFilter_(SHEETS.MASTER_DUDIS, function (r) { return Boolean(idSet[r.id]); });
      if (action === "ASSIGN_TEACHERS") {
        var existAss = {};
        dbGetAll_(SHEETS.MASTER_DUDI_ASSIGNMENTS).forEach(function (a) { existAss[a.masterDudiId + "::" + a.teacherId] = true; });
        var toAdd = [];
        selected.forEach(function (md) {
          tids.forEach(function (tid) {
            if (!existAss[md.id + "::" + tid]) {
              existAss[md.id + "::" + tid] = true;
              toAdd.push({ id: generateId_("mda"), masterDudiId: md.id, teacherId: tid, createdAt: now });
            }
          });
        });
        if (toAdd.length > 0) dbInsertMany_(SHEETS.MASTER_DUDI_ASSIGNMENTS, toAdd);
      }
      var syncRes = (action === "SYNC_TO_LIVE" || payload.alsoSyncLive)
        ? syncMasterDudisToLive_(selected, tids)
        : null;
      return { ok: true, affected: selected.length, sync: syncRes };
    }
    throw makeHttpError_(400, "Aksi massal Master DUDI tidak dikenal.");
  });
}

function handleAdminImportMasterDudis_(payload, auth) {
  requireAdmin_(auth.token);
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) throw makeHttpError_(400, "Data impor DUDI kosong.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var existing = dbGetAll_(SHEETS.MASTER_DUDIS);
    var byKey = {};
    existing.forEach(function (r) { byKey[r.nameKey || normalizeDudiNameKey_(r.name)] = r; });

    var created = 0, updated = 0, skipped = 0;
    var toAdd = [];
    rows.forEach(function (r) {
      var name = strTrim_(r && r.name);
      if (name.length < 2) { skipped++; return; }
      var nk = normalizeDudiNameKey_(name);
      if (byKey[nk]) {
        dbUpdateById_(SHEETS.MASTER_DUDIS, byKey[nk].id, {
          address: strTrim_(r.address).slice(0, 300) || byKey[nk].address,
          instructorName: strTrim_(r.instructorName).slice(0, 120) || byKey[nk].instructorName,
          instructorContact: strTrim_(r.instructorContact).slice(0, 60) || byKey[nk].instructorContact,
          concentration: strTrim_(r.concentration).slice(0, 120) || byKey[nk].concentration,
          updatedAt: now
        });
        updated++;
      } else {
        var rec = {
          id: generateId_("mdudi"),
          name: name.slice(0, 140),
          nameKey: nk,
          address: strTrim_(r.address).slice(0, 300),
          instructorName: strTrim_(r.instructorName).slice(0, 120),
          instructorContact: strTrim_(r.instructorContact).slice(0, 60),
          concentration: strTrim_(r.concentration).slice(0, 120),
          notes: strTrim_(r.notes).slice(0, 400),
          createdAt: now,
          updatedAt: now
        };
        toAdd.push(rec);
        byKey[nk] = rec;
        created++;
      }
    });
    if (toAdd.length > 0) dbInsertMany_(SHEETS.MASTER_DUDIS, toAdd);
    return { ok: true, created: created, updated: updated, skipped: skipped };
  });
}

// --- Teacher Self-Service Claim from Master DB ---

function handleMasterListForTeacher_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var targetTeacherId = actor.role === "ADMIN" ? strTrim_(payload && payload.teacherId) : actor.id;
  var type = strTrim_(payload && payload.type).toUpperCase();

  if (type === "DUDI") {
    var assigns = dbGetAll_(SHEETS.MASTER_DUDI_ASSIGNMENTS);
    var assignedMdIds = {};
    assigns.forEach(function (a) {
      if (!targetTeacherId || a.teacherId === targetTeacherId) assignedMdIds[a.masterDudiId] = true;
    });
    var liveByKey = {};
    dbFilter_(SHEETS.DUDI_PARTNERS, function (d) { return !targetTeacherId || d.teacherId === targetTeacherId; })
      .forEach(function (d) { liveByKey[normalizeDudiNameKey_(d.name)] = true; });

    var allMd = dbGetAll_(SHEETS.MASTER_DUDIS);
    var items = allMd.map(function (md) {
      return {
        id: md.id,
        name: md.name,
        address: md.address || "",
        instructorName: md.instructorName || "",
        instructorContact: md.instructorContact || "",
        concentration: md.concentration || "",
        isAssignedToMe: Boolean(assignedMdIds[md.id]),
        alreadyClaimed: Boolean(liveByKey[md.nameKey || normalizeDudiNameKey_(md.name)])
      };
    }).sort(function (a, b) {
      if (a.isAssignedToMe !== b.isAssignedToMe) return a.isAssignedToMe ? -1 : 1;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
    return { items: items };
  }

  var liveNis = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { liveNis[strTrim_(s.nis).toLowerCase()] = s; });
  var allMs = dbGetAll_(SHEETS.MASTER_STUDENTS);
  var stuItems = allMs.filter(function (ms) {
    if (!targetTeacherId) return true;
    return !ms.assignedTeacherId || ms.assignedTeacherId === targetTeacherId;
  }).map(function (ms) {
    var live = liveNis[strTrim_(ms.nis).toLowerCase()];
    return {
      id: ms.id,
      nis: ms.nis,
      name: ms.name,
      className: ms.className,
      concentration: ms.concentration,
      programKeahlian: ms.programKeahlian,
      isAssignedToMe: Boolean(targetTeacherId && ms.assignedTeacherId === targetTeacherId),
      alreadyClaimed: Boolean(live),
      claimedByOther: Boolean(live && targetTeacherId && live.teacherId !== targetTeacherId)
    };
  }).sort(function (a, b) {
    if (a.isAssignedToMe !== b.isAssignedToMe) return a.isAssignedToMe ? -1 : 1;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
  return { items: stuItems };
}

function handleMasterClaim_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ownerId = resolveOwnerTeacherId_(actor, payload.teacherId);
  var type = strTrim_(payload.type).toUpperCase();
  var ids = Array.isArray(payload.ids) ? payload.ids.map(strTrim_).filter(Boolean) : [];
  if (ids.length === 0) throw makeHttpError_(400, "Pilih minimal 1 data dari Master Database.");
  var idSet = {};
  ids.forEach(function (x) { idSet[x] = true; });

  return withScriptLock_(function () {
    if (type === "DUDI") {
      var selectedD = dbFilter_(SHEETS.MASTER_DUDIS, function (m) { return Boolean(idSet[m.id]); });
      var resD = syncMasterDudisToLive_(selectedD, [ownerId]);
      recordAuditLog_({
        teacherId: ownerId,
        actorRole: actor.role,
        actorLabel: actor.name,
        action: "CLAIM_MASTER_DUDI",
        entityType: "DudiPartner",
        entityId: "",
        summary: "Mengambil " + resD.created + " Mitra DUDI dari Master Database sekolah."
      });
      return { ok: true, created: resD.created, skipped: resD.skipped };
    }

    var selectedS = dbFilter_(SHEETS.MASTER_STUDENTS, function (m) { return Boolean(idSet[m.id]); });
    // Pastikan guru tidak merebut murid yang sudah diplot ke guru lain
    var allowedS = selectedS.filter(function (m) { return !m.assignedTeacherId || m.assignedTeacherId === ownerId || actor.role === "ADMIN"; });
    var resS = syncMasterStudentsToLive_(allowedS, ownerId);
    recordAuditLog_({
      teacherId: ownerId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "CLAIM_MASTER_STUDENTS",
      entityType: "Student",
      entityId: "",
      summary: "Mengambil " + resS.created + " murid bimbingan dari Master Database sekolah."
    });
    return { ok: true, created: resS.created, updated: resS.updated, skipped: resS.skipped };
  });
}

// ============================================================================
// PORTAL INSTRUKTUR DUDI (MAGIC LINK + PIN 6-DIGIT + TRS ISOLATED)
// ============================================================================

function handleDudiInfo_(payload) {
  var accessToken = strTrim_(payload && (payload.accessToken || payload.token));
  if (!accessToken) throw makeHttpError_(400, "Token akses DUDI tidak ditemukan.");
  var dudi = dbFindOne_(SHEETS.DUDI_PARTNERS, function (d) { return d.accessToken === accessToken; });
  if (!dudi) throw makeHttpError_(404, "Tautan Portal DUDI tidak valid atau sudah diganti oleh Guru Pembimbing.");

  var owner = dbFindById_(SHEETS.TEACHERS, dudi.teacherId);
  var sys = getGlobalSystemSettings_();
  var isLocked = Boolean(dudi.pinLockedUntil && new Date(dudi.pinLockedUntil).getTime() > Date.now());
  return {
    dudi: {
      id: dudi.id,
      name: dudi.name,
      address: dudi.address || "",
      instructorName: dudi.instructorName,
      concentration: dudi.concentration || "",
      accessToken: dudi.accessToken,
      isLocked: isLocked,
      pinLockedUntil: isLocked ? dudi.pinLockedUntil : null
    },
    teacher: owner ? { name: owner.name, phone: owner.phone || "" } : null,
    school: {
      schoolName: sys.schoolName,
      schoolAddress: sys.schoolAddress,
      logoUrl: sys.logoUrl,
      academicYear: sys.academicYear
    }
  };
}

function handleDudiVerifyPin_(payload) {
  var accessToken = strTrim_(payload.accessToken || payload.token);
  var pinInput = strTrim_(payload.pin);
  if (!accessToken || !/^\d{6}$/.test(pinInput)) {
    throw makeHttpError_(400, "Masukkan tepat 6 digit angka PIN akses DUDI.");
  }

  return withScriptLock_(function () {
    var dudi = dbFindOne_(SHEETS.DUDI_PARTNERS, function (d) { return d.accessToken === accessToken; });
    if (!dudi) throw makeHttpError_(404, "Tautan Portal DUDI tidak valid.");

    if (dudi.pinLockedUntil && new Date(dudi.pinLockedUntil).getTime() > Date.now()) {
      var remMin = Math.ceil((new Date(dudi.pinLockedUntil).getTime() - Date.now()) / 60000);
      throw makeHttpError_(429, "Portal terkunci sementara karena 5x salah PIN. Coba lagi dalam " + remMin + " menit atau hubungi Guru Pembimbing.");
    }

    var expectedPin = decryptPin_(dudi.pinCode);
    if (!constantTimeEqual_(pinInput, expectedPin)) {
      var attempts = toInt_(dudi.failedPinAttempts, 0) + 1;
      var lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : "";
      dbUpdateById_(SHEETS.DUDI_PARTNERS, dudi.id, {
        failedPinAttempts: String(attempts),
        pinLockedUntil: lockUntil,
        updatedAt: nowIso_()
      });
      if (attempts >= 5) {
        throw makeHttpError_(429, "Salah PIN 5 kali. Portal dikunci 15 menit. Hubungi Guru Pembimbing untuk membuka kunci.");
      }
      throw makeHttpError_(401, "PIN salah. Sisa percobaan: " + (5 - attempts) + " kali.");
    }

    dbUpdateById_(SHEETS.DUDI_PARTNERS, dudi.id, {
      failedPinAttempts: "0",
      pinLockedUntil: "",
      updatedAt: nowIso_()
    });

    return {
      ok: true,
      dudiToken: createDudiToken_(dudi),
      dudi: {
        id: dudi.id,
        name: dudi.name,
        instructorName: dudi.instructorName,
        accessToken: dudi.accessToken
      }
    };
  });
}

function handleDudiStudents_(payload, auth) {
  var sess = requireDudi_(auth.dudiToken, strTrim_(payload && payload.accessToken));
  var dudi = sess.dudi;
  var cfg = getTeacherConfigOrDefault_(dudi.teacherId);
  var sys = getGlobalSystemSettings_();

  var pls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.dudiId === dudi.id; })
    .sort(function (a, b) { return toInt_(a.rotationOrder, 1) - toInt_(b.rotationOrder, 1); });

  var instLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
    return o.dudiId === dudi.id && o.assessorRole === "INSTRUCTOR";
  }).sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var stuById = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { stuById[s.id] = s; });
  var allAss = dbGetAll_(SHEETS.ASSESSMENTS);
  var finMap = getFinalizedStudentMap_();
  var detailsByAss = {};
  dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (dt) {
    if (!detailsByAss[dt.assessmentId]) detailsByAss[dt.assessmentId] = [];
    detailsByAss[dt.assessmentId].push(dt);
  });

  var items = pls.map(function (p) {
    var st = stuById[p.studentId];
    if (!st) return null;
    var plAss = allAss.filter(function (a) { return a.placementId === p.id && a.assessedByRole === "INSTRUCTOR"; });
    var assessedCount = 0;
    var tpScoreItems = [];
    instLos.forEach(function (lo) {
      var loAss = plAss.filter(function (a) { return a.learningObjectiveId === lo.id; });
      if (loAss.length === 0) return;
      assessedCount++;
      var rawScores = loAss.map(function (a) {
        var dets = detailsByAss[a.id] || [];
        return dets.length > 0
          ? calculateTaskScoreRaw_(dets.map(function (d) { return toInt_(d.value, 0); }))
          : (toFloat_(a.score, 0) || 0);
      });
      var rawAvg = calculateAverageRaw_(rawScores);
      if (rawAvg !== null) {
        tpScoreItems.push({ score: rawAvg, weight: toFloat_(lo.weight, 1) || 1 });
      }
    });
    var totalLo = instLos.length;
    var avg = calculateFinalAggregate_(tpScoreItems, cfg);
    var evalRes = avg !== null ? evaluatePredicate_(avg, cfg) : null;

    return {
      placementId: p.id,
      studentId: st.id,
      nis: st.nis,
      name: st.name,
      className: st.className,
      concentration: st.concentration,
      avatarUrl: st.avatarUrl || "",
      jobTitle: p.jobTitle || "",
      startDate: p.startDate,
      endDate: p.endDate,
      rotationOrder: toInt_(p.rotationOrder, 1),
      status: p.status || "ACTIVE",
      hasInstructorNote: Boolean(strTrim_(p.instructorNote)),
      isFinalized: Boolean(finMap[st.id]),
      assessedTpCount: assessedCount,
      totalTpCount: totalLo,
      totalTasksRecorded: plAss.length,
      progressPercent: totalLo === 0 ? 0 : Math.round((assessedCount / totalLo) * 100),
      averageScore: avg,
      averageScoreDisplay: formatScoreDisplay_(avg, cfg.roundingMode),
      predicate: evalRes ? evalRes.predicate : "Belum Dinilai",
      severity: evalRes ? evalRes.severity : "slate"
    };
  }).filter(Boolean);

  return {
    dudi: {
      id: dudi.id,
      name: dudi.name,
      address: dudi.address || "",
      instructorName: dudi.instructorName,
      concentration: dudi.concentration || "",
      accessToken: dudi.accessToken
    },
    teacher: { name: sess.owner.name, phone: sess.owner.phone || "" },
    school: sys,
    config: cfg,
    totalObjectives: instLos.length,
    placements: items
  };
}

function handleDudiPlacementDetail_(payload, auth) {
  var sess = requireDudi_(auth.dudiToken, strTrim_(payload && payload.accessToken));
  var dudi = sess.dudi;
  var placementId = strTrim_(payload.placementId);
  var pl = dbFindById_(SHEETS.PLACEMENTS, placementId);
  if (!pl || pl.dudiId !== dudi.id) {
    throw makeHttpError_(404, "Penempatan murid tidak ditemukan di Mitra DUDI ini.");
  }
  var student = dbFindById_(SHEETS.STUDENTS, pl.studentId);
  if (!student) throw makeHttpError_(404, "Data murid tidak ditemukan.");

  var cfg = getTeacherConfigOrDefault_(dudi.teacherId);
  var instLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
    return o.dudiId === dudi.id && o.assessorRole === "INSTRUCTOR";
  }).sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var allInds = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allInds.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });

  var plAss = dbFilter_(SHEETS.ASSESSMENTS, function (a) {
    return a.placementId === pl.id && a.assessedByRole === "INSTRUCTOR";
  });
  var assIds = {};
  plAss.forEach(function (a) { assIds[a.id] = true; });
  var detsByAss = {};
  dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (d) {
    if (!assIds[d.assessmentId]) return;
    if (!detsByAss[d.assessmentId]) detsByAss[d.assessmentId] = [];
    detsByAss[d.assessmentId].push({ indicatorId: d.indicatorId, value: toInt_(d.value, 0), note: d.note || "" });
  });

  var objectives = instLos.map(function (lo) {
    var tasks = plAss
      .filter(function (a) { return a.learningObjectiveId === lo.id; })
      .sort(function (a, b) { return toInt_(a.taskNumber, 1) - toInt_(b.taskNumber, 1); })
      .map(function (a) {
        return {
          id: a.id,
          taskNumber: toInt_(a.taskNumber, 1),
          assessedAt: a.assessedAt,
          score: toFloat_(a.score, 0),
          predicate: a.predicate,
          notes: a.notes || "",
          followUpRecommendation: a.followUpRecommendation || "",
          details: detsByAss[a.id] || []
        };
      });
    return {
      id: lo.id,
      title: lo.title,
      description: lo.description || "",
      weight: toFloat_(lo.weight, 1) || 1,
      defaultFollowUp: lo.defaultFollowUp || "",
      indicators: (indsByLo[lo.id] || []).map(function (ind) {
        return { id: ind.id, category: ind.category || "", description: ind.description, orderIndex: toInt_(ind.orderIndex, 0) };
      }),
      assessments: tasks
    };
  });

  return {
    dudi: { id: dudi.id, name: dudi.name, instructorName: dudi.instructorName, accessToken: dudi.accessToken },
    student: { id: student.id, nis: student.nis, name: student.name, className: student.className, concentration: student.concentration, avatarUrl: student.avatarUrl || "" },
    placement: {
      id: pl.id,
      jobTitle: pl.jobTitle || "",
      startDate: pl.startDate,
      endDate: pl.endDate,
      rotationOrder: toInt_(pl.rotationOrder, 1),
      status: pl.status || "ACTIVE",
      instructorNote: pl.instructorNote || ""
    },
    isFinalized: isStudentFinalized_(student.id),
    config: cfg,
    objectives: objectives,
    school: getGlobalSystemSettings_()
  };
}

function handleDudiSaveAssessment_(payload, auth) {
  var sess = requireDudi_(auth.dudiToken, strTrim_(payload && payload.accessToken));
  var dudi = sess.dudi;
  var placementId = strTrim_(payload.placementId);
  var loId = strTrim_(payload.learningObjectiveId);
  var taskNumber = Math.max(1, Math.min(20, toInt_(payload.taskNumber, 1)));

  var pl = dbFindById_(SHEETS.PLACEMENTS, placementId);
  if (!pl || pl.dudiId !== dudi.id) throw makeHttpError_(404, "Penempatan murid tidak cocok dengan DUDI ini.");
  assertStudentNotFinalized_(pl.studentId, "Rapor murid ini sudah difinalisasi oleh Guru Pembimbing sehingga nilai tidak dapat diubah.");

  var lo = dbFindById_(SHEETS.LEARNING_OBJECTIVES, loId);
  if (!lo || lo.dudiId !== dudi.id || lo.assessorRole !== "INSTRUCTOR") {
    throw makeHttpError_(400, "Tujuan Pembelajaran tidak valid untuk DUDI ini.");
  }

  var loInds = dbFilter_(SHEETS.INDICATORS, function (ind) { return ind.learningObjectiveId === lo.id; });
  if (loInds.length === 0) throw makeHttpError_(400, "TP belum memiliki indikator observasi.");

  var detailsIn = Array.isArray(payload.details) ? payload.details : [];
  var valMap = {};
  detailsIn.forEach(function (d) {
    if (d && d.indicatorId && (d.value === 0 || d.value === 1 || d.value === "0" || d.value === "1")) {
      valMap[String(d.indicatorId)] = { value: Number(d.value) === 1 ? 1 : 0, note: strTrim_(d.note).slice(0, 300) };
    }
  });
  for (var i = 0; i < loInds.length; i++) {
    if (!valMap.hasOwnProperty(loInds[i].id)) {
      throw makeHttpError_(400, "Harap nilai seluruh indikator (Ya=1 / Tidak=0) sebelum menyimpan.");
    }
  }

  return withScriptLock_(function () {
    assertStudentNotFinalized_(pl.studentId);
    var cfg = getTeacherConfigOrDefault_(dudi.teacherId);
    var vals = loInds.map(function (ind) { return valMap[ind.id].value; });
    var score = calculateTaskScore_(vals, cfg.roundingMode);
    var evalRes = evaluatePredicate_(score, cfg);
    var followUp = strTrim_(payload.followUpRecommendation).slice(0, 1000) ||
      generateDefaultFollowUp_(score, cfg, lo.defaultFollowUp, "INSTRUCTOR");
    var assessedAt = formatDateYmdSafe_(payload.assessedAt, todayWitaStr_());
    var now = nowIso_();

    var existing = dbFindOne_(SHEETS.ASSESSMENTS, function (a) {
      return a.placementId === pl.id && a.learningObjectiveId === lo.id && toInt_(a.taskNumber, 1) === taskNumber && a.assessedByRole === "INSTRUCTOR";
    });
    var assId;
    if (existing) {
      assId = existing.id;
      dbUpdateById_(SHEETS.ASSESSMENTS, assId, {
        assessedAt: assessedAt,
        score: String(score),
        predicate: evalRes.predicate,
        notes: strTrim_(payload.notes).slice(0, 1000),
        followUpRecommendation: followUp,
        updatedAt: now
      });
      dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return d.assessmentId === assId; });
    } else {
      assId = generateId_("ass");
      dbInsert_(SHEETS.ASSESSMENTS, {
        id: assId,
        studentId: pl.studentId,
        placementId: pl.id,
        learningObjectiveId: lo.id,
        taskNumber: String(taskNumber),
        assessedAt: assessedAt,
        score: String(score),
        predicate: evalRes.predicate,
        notes: strTrim_(payload.notes).slice(0, 1000),
        followUpRecommendation: followUp,
        assessedByRole: "INSTRUCTOR",
        createdAt: now,
        updatedAt: now
      });
    }

    dbInsertMany_(SHEETS.ASSESSMENT_DETAILS, loInds.map(function (ind) {
      return {
        id: generateId_("ad"),
        assessmentId: assId,
        indicatorId: ind.id,
        value: String(valMap[ind.id].value),
        note: valMap[ind.id].note
      };
    }));

    var stu = dbFindById_(SHEETS.STUDENTS, pl.studentId);
    recordAuditLog_({
      teacherId: dudi.teacherId,
      studentId: pl.studentId,
      actorRole: "INSTRUCTOR",
      actorLabel: dudi.instructorName + " (" + dudi.name + ")",
      action: "DUDI_SAVE_ASSESSMENT",
      entityType: "Assessment",
      entityId: assId,
      summary: "Instruktur menilai '" + lo.title.slice(0, 50) + "' (Penugasan #" + taskNumber + ") untuk " + (stu ? stu.name : pl.studentId) + " → Skor " + score + "."
    });

    return { ok: true, assessmentId: assId, score: score, predicate: evalRes.predicate, evaluation: evalRes };
  });
}

function handleDudiDeleteAssessment_(payload, auth) {
  var sess = requireDudi_(auth.dudiToken, strTrim_(payload && payload.accessToken));
  var dudi = sess.dudi;
  var assId = strTrim_(payload.assessmentId || payload.id);
  var ass = dbFindById_(SHEETS.ASSESSMENTS, assId);
  if (!ass || ass.assessedByRole !== "INSTRUCTOR") throw makeHttpError_(404, "Penilaian tidak ditemukan.");
  var pl = dbFindById_(SHEETS.PLACEMENTS, ass.placementId);
  if (!pl || pl.dudiId !== dudi.id) throw makeHttpError_(403, "Anda tidak berhak menghapus penilaian DUDI lain.");
  assertStudentNotFinalized_(pl.studentId);

  return withScriptLock_(function () {
    assertStudentNotFinalized_(pl.studentId);
    dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return d.assessmentId === ass.id; });
    dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return a.id === ass.id; });
    recordAuditLog_({
      teacherId: dudi.teacherId,
      studentId: pl.studentId,
      actorRole: "INSTRUCTOR",
      actorLabel: dudi.instructorName + " (" + dudi.name + ")",
      action: "DUDI_DELETE_ASSESSMENT",
      entityType: "Assessment",
      entityId: ass.id,
      summary: "Instruktur menghapus Penugasan #" + ass.taskNumber + "."
    });
    return { ok: true, deletedId: ass.id };
  });
}

function handleDudiSaveFinalNote_(payload, auth) {
  var sess = requireDudi_(auth.dudiToken, strTrim_(payload && payload.accessToken));
  var dudi = sess.dudi;
  var placementId = strTrim_(payload.placementId);
  var pl = dbFindById_(SHEETS.PLACEMENTS, placementId);
  if (!pl || pl.dudiId !== dudi.id) throw makeHttpError_(404, "Penempatan murid tidak ditemukan di DUDI ini.");
  assertStudentNotFinalized_(pl.studentId);

  var note = strTrim_(payload.instructorNote).slice(0, 2000);
  return withScriptLock_(function () {
    assertStudentNotFinalized_(pl.studentId);
    // INVARIAN TRS: Catatan Instruktur disimpan TERISOLASI pada Placement masing-masing DUDI!
    dbUpdateById_(SHEETS.PLACEMENTS, pl.id, {
      instructorNote: note,
      updatedAt: nowIso_()
    });
    recordAuditLog_({
      teacherId: dudi.teacherId,
      studentId: pl.studentId,
      actorRole: "INSTRUCTOR",
      actorLabel: dudi.instructorName + " (" + dudi.name + ")",
      action: "DUDI_SAVE_NOTE",
      entityType: "Placement",
      entityId: pl.id,
      summary: "Instruktur " + dudi.name + " memperbarui catatan akhir (Rotasi " + pl.rotationOrder + ")."
    });
    return { ok: true, instructorNote: note };
  });
}

// ============================================================================
// PORTAL MURID (PANDUAN 2026)
// ============================================================================

function handleStudentLogin_(payload) {
  var sys = getGlobalSystemSettings_();
  if (!sys.studentPortalEnabled) {
    throw makeHttpError_(403, "Portal Murid sedang dinonaktifkan oleh Administrator Sekolah.");
  }
  var nis = strTrim_(payload.nis);
  var pin = strTrim_(payload.pin);
  if (nis.length < 2 || !/^\d{6}$/.test(pin)) {
    throw makeHttpError_(400, "Masukkan NIS dan tepat 6 digit angka PIN Portal Murid.");
  }

  return withScriptLock_(function () {
    var student = dbFindOne_(SHEETS.STUDENTS, function (s) {
      return strTrim_(s.nis).toLowerCase() === nis.toLowerCase();
    });
    if (!student) throw makeHttpError_(401, "NIS atau PIN Portal Murid salah.");

    if (student.portalPinLockedUntil && new Date(student.portalPinLockedUntil).getTime() > Date.now()) {
      var remMin = Math.ceil((new Date(student.portalPinLockedUntil).getTime() - Date.now()) / 60000);
      throw makeHttpError_(429, "Akun portal murid terkunci sementara karena 5x salah PIN. Coba lagi dalam " + remMin + " menit atau hubungi Guru Pembimbing.");
    }

    var expectedPin = decryptPin_(student.portalPin);
    if (!expectedPin || !constantTimeEqual_(pin, expectedPin)) {
      var attempts = toInt_(student.failedPortalPinAttempts, 0) + 1;
      var lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : "";
      dbUpdateById_(SHEETS.STUDENTS, student.id, {
        failedPortalPinAttempts: String(attempts),
        portalPinLockedUntil: lockUntil,
        updatedAt: nowIso_()
      });
      if (attempts >= 5) {
        throw makeHttpError_(429, "Salah PIN 5 kali. Portal dikunci 15 menit. Hubungi Guru Pembimbing.");
      }
      throw makeHttpError_(401, "NIS atau PIN Portal Murid salah. Sisa percobaan: " + (5 - attempts) + " kali.");
    }

    dbUpdateById_(SHEETS.STUDENTS, student.id, {
      failedPortalPinAttempts: "0",
      portalPinLockedUntil: "",
      updatedAt: nowIso_()
    });

    return {
      ok: true,
      studentToken: createStudentToken_(student),
      student: { id: student.id, nis: student.nis, name: student.name, className: student.className }
    };
  });
}

function handleStudentMe_(auth) {
  var sess = requireStudent_(auth.studentToken);
  var student = sess.student;
  var sys = getGlobalSystemSettings_();
  var consolidation = getStudentConsolidation_(student.id, student.teacherId);
  var portfolio = getStudentPortfolioBundle_(student.id, student.teacherId);

  var canShowScores = Boolean(consolidation && (consolidation.isFinalized || sys.studentPortalShowInterimScore));

  // Ambil Modul Ajar terkait DUDI penempatan murid — WAJIB STRIP expectedAnswer di server!
  var placementDudiIds = (consolidation ? consolidation.placements : []).map(function (p) { return p.dudiId; });
  var rawModules = dbFilter_(SHEETS.TEACHING_MODULES, function (m) {
    return m.teacherId === student.teacherId && placementDudiIds.indexOf(m.dudiId) >= 0;
  }).sort(function (a, b) {
    return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  });

  var dudiById = {};
  dbGetAll_(SHEETS.DUDI_PARTNERS).forEach(function (d) { dudiById[d.id] = d; });

  var safeModules = rawModules.map(function (m) {
    var content = parseJsonObjectSafe_(m.contentJson, {});
    // INVARIAN KEAMANAN KRITIS: Hapus expectedAnswer agar kunci B/S tidak bocor ke murid!
    var strippedAsesmen = Array.isArray(content.asesmenMandiri)
      ? content.asesmenMandiri.map(function (item) {
          return { category: item.category || "", statement: item.statement || "" };
        })
      : [];
    return {
      id: m.id,
      dudiId: m.dudiId,
      dudiName: dudiById[m.dudiId] ? dudiById[m.dudiId].name : "-",
      title: m.title,
      concentration: m.concentration,
      duration: m.duration,
      phase: m.phase,
      classSemester: m.classSemester,
      content: Object.assign({}, content, { asesmenMandiri: strippedAsesmen })
    };
  });

  // Ringkasan TP & Nilai (menyembunyikan skor sementara bila kebijakan sekolah belum membuka)
  var safeRows = (consolidation ? consolidation.allRows : []).map(function (r) {
    return {
      rowKey: r.rowKey,
      learningObjectiveId: r.learningObjectiveId,
      title: r.title,
      assessorRole: r.assessorRole,
      dudiName: r.dudiName,
      indicatorCount: r.indicatorCount,
      tasksCount: r.tasks.length,
      averageScore: canShowScores ? r.averageScore : null,
      averageScoreDisplay: canShowScores ? formatScoreDisplay_(r.averageScore, consolidation.config.roundingMode) : null,
      predicate: canShowScores && r.evaluation ? r.evaluation.predicate : null,
      severity: canShowScores && r.evaluation ? r.evaluation.severity : "slate",
      finalDescription: canShowScores ? r.finalDescription : null
    };
  });

  var allInds = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allInds.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push({ category: ind.category || "", description: ind.description, orderIndex: toInt_(ind.orderIndex, 0) });
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return a.orderIndex - b.orderIndex; });
  });
  safeRows.forEach(function (r) { r.indicators = indsByLo[r.learningObjectiveId] || []; });

  return {
    student: portfolio.student,
    teacher: portfolio.teacher,
    school: {
      schoolName: sys.schoolName,
      schoolAddress: sys.schoolAddress,
      logoUrl: sys.logoUrl,
      academicYear: sys.academicYear,
      showInterimScore: sys.studentPortalShowInterimScore
    },
    isFinalized: consolidation ? consolidation.isFinalized : false,
    canShowScores: canShowScores,
    finalScore: canShowScores && consolidation ? consolidation.finalScore : null,
    finalScoreDisplay: canShowScores && consolidation ? formatScoreDisplay_(consolidation.finalScore, consolidation.config.roundingMode) : null,
    finalPredicate: canShowScores && consolidation && consolidation.finalEvaluation ? consolidation.finalEvaluation.predicate : null,
    progress: consolidation ? consolidation.progress : { overallAssessed: 0, overallTotal: 0, overallPercent: 0 },
    attendance: consolidation ? {
      sickDays: consolidation.attendance.sickDays,
      permitDays: consolidation.attendance.permitDays,
      absentDays: consolidation.attendance.absentDays,
      teacherFinalNote: canShowScores ? consolidation.attendance.teacherFinalNote : "",
      instructorFinalNote: canShowScores ? consolidation.attendance.instructorFinalNote : ""
    } : { sickDays: 0, permitDays: 0, absentDays: 0 },
    placements: portfolio.placements,
    objectives: portfolio.objectives,
    rows: safeRows,
    modules: safeModules,
    defaultSelfAssessmentItems: getDefaultSelfAssessmentItems_(student.concentration),
    defaultReflectionQuestions: getDefaultReflectionQuestions_(student.concentration),
    logbooks: portfolio.logbooks,
    submissions: portfolio.submissions
  };
}

function handleStudentUpdateProfile_(payload, auth) {
  var sess = requireStudent_(auth.studentToken);
  var student = sess.student;

  return withScriptLock_(function () {
    var fresh = dbFindById_(SHEETS.STUDENTS, student.id);
    var patch = { updatedAt: nowIso_() };
    if (payload.hasOwnProperty("phone")) patch.phone = strTrim_(payload.phone).slice(0, 30);
    if (payload.hasOwnProperty("email")) patch.email = strTrim_(payload.email).slice(0, 120);
    if (payload.hasOwnProperty("avatarUrl")) {
      patch.avatarUrl = persistImageValueToDrive_(payload.avatarUrl, "avatar_stu_" + student.id + ".png", "avatars");
    }
    if (payload.hasOwnProperty("signatureUrl")) {
      patch.signatureUrl = persistImageValueToDrive_(payload.signatureUrl, "ttd_stu_" + student.id + ".png", "signatures");
    }

    var newToken = null;
    if (payload.newPin) {
      var curPin = strTrim_(payload.currentPin);
      var newPin = strTrim_(payload.newPin);
      if (!/^\d{6}$/.test(newPin)) throw makeHttpError_(400, "PIN baru wajib tepat 6 digit angka.");
      if (!constantTimeEqual_(curPin, decryptPin_(fresh.portalPin))) {
        throw makeHttpError_(401, "PIN saat ini tidak sesuai.");
      }
      patch.portalPin = encryptPin_(newPin);
      patch.portalPinVersion = String(toInt_(fresh.portalPinVersion, 1) + 1);
      patch.failedPortalPinAttempts = "0";
      patch.portalPinLockedUntil = "";
    }

    var updated = dbUpdateById_(SHEETS.STUDENTS, student.id, patch);
    if (payload.newPin) {
      newToken = createStudentToken_(updated);
    }
    return { ok: true, studentToken: newToken, avatarUrl: updated.avatarUrl, signatureUrl: updated.signatureUrl };
  });
}

function handleStudentAddLogbook_(payload, auth) {
  var sess = requireStudent_(auth.studentToken);
  var student = sess.student;
  var title = strTrim_(payload.title || payload.activityTitle);
  var detail = strTrim_(payload.description || payload.activityDetail);
  if (title.length < 3) throw makeHttpError_(400, "Judul kegiatan jurnal minimal 3 karakter.");
  if (detail.length < 5) throw makeHttpError_(400, "Uraian kegiatan jurnal minimal 5 karakter.");

  var entryDate = formatDateYmdSafe_(payload.activityDate || payload.entryDate, todayWitaStr_());

  return withScriptLock_(function () {
    var now = nowIso_();
    var id = strTrim_(payload.id);
    if (id) {
      var exist = dbFindById_(SHEETS.STUDENT_LOGBOOKS, id);
      if (!exist || exist.studentId !== student.id) throw makeHttpError_(404, "Entri logbook tidak ditemukan.");
      var upd = dbUpdateById_(SHEETS.STUDENT_LOGBOOKS, id, {
        entryDate: entryDate,
        activityTitle: title.slice(0, 180),
        activityDetail: detail.slice(0, 2500),
        reflection: strTrim_(payload.reflection).slice(0, 1500),
        updatedAt: now
      });
      return { ok: true, logbook: upd };
    }
    var created = dbInsert_(SHEETS.STUDENT_LOGBOOKS, {
      id: generateId_("logb"),
      studentId: student.id,
      entryDate: entryDate,
      activityTitle: title.slice(0, 180),
      activityDetail: detail.slice(0, 2500),
      reflection: strTrim_(payload.reflection).slice(0, 1500),
      createdAt: now,
      updatedAt: now
    });
    return { ok: true, logbook: created };
  });
}

function handleStudentDeleteLogbook_(payload, auth) {
  var sess = requireStudent_(auth.studentToken);
  var id = strTrim_(payload.id);
  return withScriptLock_(function () {
    var exist = dbFindById_(SHEETS.STUDENT_LOGBOOKS, id);
    if (!exist || exist.studentId !== sess.student.id) throw makeHttpError_(404, "Entri logbook tidak ditemukan.");
    dbDeleteWhere_(SHEETS.STUDENT_LOGBOOKS, function (l) { return l.id === id; });
    return { ok: true, deletedId: id };
  });
}

function handleStudentSaveSubmission_(payload, auth) {
  var sess = requireStudent_(auth.studentToken);
  var student = sess.student;
  var taskType = strTrim_(payload.taskType).toUpperCase();
  if (TASK_TYPES_.indexOf(taskType) < 0) throw makeHttpError_(400, "Jenis tugas tidak valid.");

  var title = strTrim_(payload.title);
  if (title.length < 3) throw makeHttpError_(400, "Judul tugas minimal 3 karakter.");

  var valid = validateDeliverablePayload_(taskType, payload.payload);
  if (!valid.ok) throw makeHttpError_(400, valid.error);

  var evidenceUrl = strTrim_(payload.evidenceUrl);
  if (evidenceUrl && !isSafeEvidenceUrl_(evidenceUrl)) {
    throw makeHttpError_(400, "Tautan bukti harus berupa URL http:// atau https:// yang valid.");
  }

  var workDate = formatDateYmdSafe_(payload.workDate, todayWitaStr_());
  var taskNumber = Math.max(1, Math.min(30, toInt_(payload.taskNumber, 1)));
  var loId = strTrim_(payload.learningObjectiveId);
  if (loId) {
    var loCheck = dbFindById_(SHEETS.LEARNING_OBJECTIVES, loId);
    if (!loCheck || loCheck.teacherId !== student.teacherId) {
      throw makeHttpError_(400, "Tujuan Pembelajaran yang dipilih tidak termasuk dalam bimbingan Anda.");
    }
  }

  return withScriptLock_(function () {
    var now = nowIso_();
    var subId = strTrim_(payload.id);
    var existing = subId ? dbFindById_(SHEETS.STUDENT_SUBMISSIONS, subId) : null;
    if (subId && (!existing || existing.studentId !== student.id)) {
      throw makeHttpError_(404, "Tugas murid tidak ditemukan.");
    }
    // INVARIAN KRITIS: Tugas yang sudah REVIEWED tidak boleh diubah oleh murid (409 Conflict)!
    if (existing && existing.status === "REVIEWED") {
      throw makeHttpError_(409, "Tugas ini sudah diperiksa & disetujui (REVIEWED) oleh Guru Pembimbing sehingga terkunci dari pengubahan.");
    }

    var attDriveId = existing ? (existing.attachmentDriveId || "") : "";
    var attUrl = existing ? (existing.attachmentUrl || "") : "";
    var attName = existing ? (existing.attachmentName || "") : "";
    var attMime = existing ? (existing.attachmentMime || "") : "";

    if (payload.clearAttachment && attDriveId) {
      deleteDriveFileSafe_(attDriveId);
      attDriveId = ""; attUrl = ""; attName = ""; attMime = "";
    }

    if (payload.attachmentDataUri && strTrim_(payload.attachmentDataUri).indexOf("data:") === 0) {
      var uploaded = uploadDataUriToDrive_(
        payload.attachmentDataUri,
        payload.attachmentName || (taskType.toLowerCase() + "_" + student.nis),
        "submissions",
        true
      );
      if (attDriveId) deleteDriveFileSafe_(attDriveId);
      attDriveId = uploaded.fileId;
      attUrl = uploaded.viewUrl;
      attName = uploaded.name;
      attMime = uploaded.mime;
    }

    var recData = {
      learningObjectiveId: loId,
      taskType: taskType,
      taskNumber: String(taskNumber),
      title: title.slice(0, 200),
      workDate: workDate,
      payloadJson: JSON.stringify(valid.data),
      evidenceUrl: evidenceUrl.slice(0, 500),
      attachmentDriveId: attDriveId,
      attachmentUrl: attUrl,
      attachmentName: attName.slice(0, 180),
      attachmentMime: attMime.slice(0, 120),
      status: "SUBMITTED",
      updatedAt: now
    };

    var saved;
    if (existing) {
      saved = dbUpdateById_(SHEETS.STUDENT_SUBMISSIONS, existing.id, recData);
    } else {
      saved = dbInsert_(SHEETS.STUDENT_SUBMISSIONS, Object.assign({
        id: generateId_("sub"),
        studentId: student.id,
        reviewerNote: "",
        createdAt: now
      }, recData));
    }

    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: "STUDENT",
      actorLabel: student.name + " (" + student.nis + ")",
      action: existing ? "STUDENT_UPDATE_SUBMISSION" : "STUDENT_CREATE_SUBMISSION",
      entityType: "StudentTaskSubmission",
      entityId: saved.id,
      summary: "Murid mengirim tugas " + taskType + ": " + title.slice(0, 80) + "."
    });

    return { ok: true, submission: saved };
  });
}

function handleStudentDeleteSubmission_(payload, auth) {
  var sess = requireStudent_(auth.studentToken);
  var id = strTrim_(payload.id);
  return withScriptLock_(function () {
    var exist = dbFindById_(SHEETS.STUDENT_SUBMISSIONS, id);
    if (!exist || exist.studentId !== sess.student.id) throw makeHttpError_(404, "Tugas tidak ditemukan.");
    if (exist.status === "REVIEWED") {
      throw makeHttpError_(409, "Tugas yang sudah disetujui (REVIEWED) tidak dapat dihapus.");
    }
    if (exist.attachmentDriveId) deleteDriveFileSafe_(exist.attachmentDriveId);
    dbDeleteWhere_(SHEETS.STUDENT_SUBMISSIONS, function (s) { return s.id === id; });
    return { ok: true, deletedId: id };
  });
}

// ============================================================================
// MIGRASI DATA TERAUTENTIKASI (KHUSUS ADMIN)
// ============================================================================

function handleAdminImportFullMigration_(payload, auth) {
  var admin = requireAdmin_(auth.token);
  if (!payload || typeof payload.tables !== "object") {
    throw makeHttpError_(400, "Payload tables migrasi tidak valid.");
  }

  return withScriptLock_(function () {
    setupSheets();
    var tables = payload.tables;
    var summary = {};

    // Proses Teachers: hash plaintext password jika disediakan
    if (Array.isArray(tables.Teachers) && tables.Teachers.length > 0) {
      var processedTeachers = tables.Teachers.map(function (t) {
        var copy = Object.assign({}, t);
        if (copy.plainPassword) {
          copy.passwordHash = hashPassword_(copy.plainPassword);
          delete copy.plainPassword;
        } else if (!copy.passwordHash || copy.passwordHash.indexOf(PW_HASH_PREFIX_) !== 0) {
          copy.passwordHash = hashPassword_("GuruPKL#2026");
        }
        return copy;
      });
      dbReplaceAllRows_(SHEETS.TEACHERS, processedTeachers);
      summary.Teachers = processedTeachers.length;
    }

    // Proses DudiPartners: enkripsi PIN 6-digit
    if (Array.isArray(tables.DudiPartners)) {
      var processedDudis = tables.DudiPartners.map(function (d) {
        var copy = Object.assign({}, d);
        var plainPin = /^\d{6}$/.test(strTrim_(copy.pinCode)) ? strTrim_(copy.pinCode) : generatePinCode_();
        copy.pinCode = encryptPin_(plainPin);
        return copy;
      });
      dbReplaceAllRows_(SHEETS.DUDI_PARTNERS, processedDudis);
      summary.DudiPartners = processedDudis.length;
    }

    // Proses Students: enkripsi portalPin 6-digit
    if (Array.isArray(tables.Students)) {
      var processedStudents = tables.Students.map(function (s) {
        var copy = Object.assign({}, s);
        var plainPin = /^\d{6}$/.test(strTrim_(copy.portalPin)) ? strTrim_(copy.portalPin) : generatePinCode_();
        copy.portalPin = encryptPin_(plainPin);
        return copy;
      });
      dbReplaceAllRows_(SHEETS.STUDENTS, processedStudents);
      summary.Students = processedStudents.length;
    }

    // Tabel langsung lainnya
    var directSheets = [
      SHEETS.ASSESSMENT_CONFIGS,
      SHEETS.PLACEMENTS,
      SHEETS.LEARNING_OBJECTIVES,
      SHEETS.INDICATORS,
      SHEETS.ASSESSMENTS,
      SHEETS.ASSESSMENT_DETAILS,
      SHEETS.ATTENDANCE_NOTES,
      SHEETS.AUDIT_LOGS,
      SHEETS.TEACHING_MODULES,
      SHEETS.STUDENT_LOGBOOKS,
      SHEETS.STUDENT_SUBMISSIONS,
      SHEETS.MASTER_STUDENTS,
      SHEETS.MASTER_TEACHERS,
      SHEETS.MASTER_DUDIS,
      SHEETS.MASTER_DUDI_ASSIGNMENTS
    ];
    directSheets.forEach(function (name) {
      if (Array.isArray(tables[name])) {
        dbReplaceAllRows_(name, tables[name]);
        summary[name] = tables[name].length;
      }
    });

    if (Array.isArray(tables.SystemSettings) && tables.SystemSettings.length > 0) {
      var pairs = tables.SystemSettings.map(function (kv) { return [kv.key, kv.value]; });
      upsertSystemSettings_(pairs);
      summary.SystemSettings = pairs.length;
    }

    ensureDefaultSystemSettings_();
    // Kembalikan token Admin baru agar sesi tetap valid bila ID admin berubah saat migrasi
    var migratedAdmin = dbFindOne_(SHEETS.TEACHERS, function (t) { return t.role === "ADMIN" && toBool_(t.isActive, true); });
    return {
      ok: true,
      summary: summary,
      adminToken: migratedAdmin ? createTeacherToken_(migratedAdmin) : null
    };
  });
}
