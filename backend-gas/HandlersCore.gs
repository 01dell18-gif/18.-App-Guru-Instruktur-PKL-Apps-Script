/**
 * Handler Inti: Auth, Profil, Konfigurasi KKM, Dashboard,
 * Murid, Penempatan (TRS), Penilaian Guru, Absensi/Finalisasi, & Mitra DUDI.
 */

function resolveOwnerTeacherId_(actor, requestedTeacherId) {
  if (actor.role === "ADMIN") {
    var tid = strTrim_(requestedTeacherId);
    if (!tid) {
      throw makeHttpError_(400, "Admin wajib memilih Guru Pembimbing pemilik data (bukan akun Administrator).");
    }
    var target = dbFindById_(SHEETS.TEACHERS, tid);
    if (!target || target.role !== "TEACHER") {
      throw makeHttpError_(400, "Guru Pembimbing tidak valid. Akun Administrator Sekolah tidak dapat dijadikan Guru Pembimbing.");
    }
    return target.id;
  }
  return actor.id;
}

function assertOwnershipOrAdmin_(actor, ownerTeacherId, label) {
  if (actor.role === "ADMIN") return;
  if (actor.id !== ownerTeacherId) {
    throw makeHttpError_(403, "Anda tidak memiliki akses ke data " + (label || "ini") + ".");
  }
}

function getTeacherConfigOrDefault_(teacherId) {
  var sys = getGlobalSystemSettings_();
  var raw = dbFindOne_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return c.teacherId === teacherId; });
  var norm = normalizeScoringConfig_(raw || sys.defaultKkm);
  return Object.assign({}, norm, {
    academicYear: sys.academicYear,
    cityName: sys.cityName,
    logoUrl: sys.logoUrl,
    letterheadUrl: sys.letterheadUrl
  });
}

// ============================================================================
// PUBLIC & AUTH
// ============================================================================

function handleGetPublicBranding_() {
  var sys = getGlobalSystemSettings_();
  return {
    schoolName: sys.schoolName,
    schoolAddress: sys.schoolAddress,
    cityName: sys.cityName,
    academicYear: sys.academicYear,
    logoUrl: sys.logoUrl,
    letterheadUrl: sys.letterheadUrl,
    studentPortalEnabled: sys.studentPortalEnabled,
    portalBaseUrl: sys.portalBaseUrl,
    headmasterName: sys.headmasterName,
    headmasterNip: sys.headmasterNip,
    webAppUrl: sys.webAppUrl
  };
}

function handleLogin_(payload) {
  var identifier = strTrim_(payload.identifier || payload.email).toLowerCase();
  var password = String(payload.password || "");
  if (!identifier || !password) {
    throw makeHttpError_(400, "Email/username dan kata sandi wajib diisi.");
  }

  var bucket = "login:" + identifier;
  var rl = checkRateLimit_(bucket, 10, 900);
  if (!rl.allowed) {
    throw makeHttpError_(429, "Terlalu banyak percobaan login gagal. Coba lagi dalam " + Math.ceil((rl.retryAfterSec || 60) / 60) + " menit.");
  }

  ensureInitialAdminAccount_();
  var teacher = dbFindOne_(SHEETS.TEACHERS, function (t) {
    return strTrim_(t.email).toLowerCase() === identifier || (strTrim_(t.username) && strTrim_(t.username).toLowerCase() === identifier);
  });

  if (!teacher || !verifyPassword_(password, teacher.passwordHash)) {
    recordRateLimitHit_(bucket, 10, 900, 900);
    throw makeHttpError_(401, "Email/username atau kata sandi salah.");
  }
  if (!toBool_(teacher.isActive, false)) {
    throw makeHttpError_(403, "Akun Anda sedang dinonaktifkan oleh Administrator Sekolah.");
  }

  clearRateLimit_(bucket);
  var token = createTeacherToken_(teacher);
  var sys = getGlobalSystemSettings_();
  return {
    token: token,
    user: sanitizeTeacherPublic_(teacher),
    systemSettings: sys,
    config: getTeacherConfigOrDefault_(teacher.id)
  };
}

function handleMe_(auth) {
  var teacher = requireTeacher_(auth.token);
  return {
    user: sanitizeTeacherPublic_(teacher),
    systemSettings: getGlobalSystemSettings_(),
    config: getTeacherConfigOrDefault_(teacher.id)
  };
}

function handleChangePassword_(payload, auth) {
  var teacher = requireTeacher_(auth.token);
  var currentPassword = String(payload.currentPassword || "");
  var newPassword = String(payload.newPassword || "");
  if (!currentPassword || !newPassword) {
    throw makeHttpError_(400, "Kata sandi lama dan baru wajib diisi.");
  }
  if (newPassword.length < 8) {
    throw makeHttpError_(400, "Kata sandi baru minimal 8 karakter.");
  }
  if (!verifyPassword_(currentPassword, teacher.passwordHash)) {
    throw makeHttpError_(400, "Kata sandi saat ini tidak sesuai.");
  }

  return withScriptLock_(function () {
    var fresh = dbFindById_(SHEETS.TEACHERS, teacher.id);
    var nextVer = toInt_(fresh.sessionVersion, 1) + 1;
    var updated = dbUpdateById_(SHEETS.TEACHERS, teacher.id, {
      passwordHash: hashPassword_(newPassword),
      sessionVersion: String(nextVer),
      updatedAt: nowIso_()
    });
    recordAuditLog_({
      teacherId: teacher.id,
      actorRole: teacher.role,
      actorLabel: teacher.name,
      action: "CHANGE_PASSWORD",
      entityType: "Teacher",
      entityId: teacher.id,
      summary: teacher.name + " memperbarui kata sandi akun."
    });
    return {
      ok: true,
      token: createTeacherToken_(updated),
      user: sanitizeTeacherPublic_(updated)
    };
  });
}

// ============================================================================
// PROFIL AKUN
// ============================================================================

function handleGetProfile_(auth) {
  var teacher = requireTeacher_(auth.token);
  return {
    user: sanitizeTeacherPublic_(teacher),
    school: handleGetPublicBranding_()
  };
}

function handleUpdateProfile_(payload, auth) {
  var teacher = requireTeacher_(auth.token);
  var name = strTrim_(payload.name);
  if (name.length < 2) throw makeHttpError_(400, "Nama lengkap minimal 2 karakter.");

  var username = strTrim_(payload.username).toLowerCase();
  if (username && !/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw makeHttpError_(400, "Username hanya boleh huruf kecil, angka, titik, strip, atau underscore (3-40 karakter).");
  }

  return withScriptLock_(function () {
    if (username) {
      var clash = dbFindOne_(SHEETS.TEACHERS, function (t) {
        return t.id !== teacher.id && strTrim_(t.username).toLowerCase() === username;
      });
      if (clash) throw makeHttpError_(409, 'Username "' + username + '" sudah dipakai akun lain.');
    }

    var avatarUrl = payload.hasOwnProperty("avatarUrl")
      ? persistImageValueToDrive_(payload.avatarUrl, "avatar_" + teacher.id + ".png", "avatars")
      : teacher.avatarUrl;
    var signatureUrl = payload.hasOwnProperty("signatureUrl")
      ? persistImageValueToDrive_(payload.signatureUrl, "ttd_guru_" + teacher.id + ".png", "signatures")
      : teacher.signatureUrl;

    var updated = dbUpdateById_(SHEETS.TEACHERS, teacher.id, {
      name: name.slice(0, 120),
      nip: strTrim_(payload.nip).slice(0, 50),
      username: username,
      phone: strTrim_(payload.phone).slice(0, 30),
      avatarUrl: avatarUrl,
      signatureUrl: signatureUrl,
      updatedAt: nowIso_()
    });

    recordAuditLog_({
      teacherId: teacher.id,
      actorRole: teacher.role,
      actorLabel: updated.name,
      action: "UPDATE_PROFILE",
      entityType: "Teacher",
      entityId: teacher.id,
      summary: "Memperbarui profil & tanda tangan akun."
    });

    return { ok: true, user: sanitizeTeacherPublic_(updated) };
  });
}

// ============================================================================
// KONFIGURASI KKM & PENILAIAN
// ============================================================================

function handleGetConfig_(auth) {
  var teacher = requireTeacher_(auth.token);
  var sys = getGlobalSystemSettings_();
  return {
    config: getTeacherConfigOrDefault_(teacher.id),
    school: sys,
    isAdmin: teacher.role === "ADMIN"
  };
}

function handleUpdateConfig_(payload, auth) {
  var teacher = requireTeacher_(auth.token);
  var kkm = Number(payload.minPassingScore);
  if (!isFinite(kkm) || kkm < 1 || kkm > 100) {
    throw makeHttpError_(400, "Nilai KKM harus antara 1 sampai 100.");
  }
  var tlStr = payload.followUpThreshold === "" || payload.followUpThreshold === null || payload.followUpThreshold === undefined
    ? ""
    : String(payload.followUpThreshold);
  var tlVal = tlStr ? Number(tlStr) : null;
  if (tlStr && (!isFinite(tlVal) || tlVal < 1 || tlVal > 100)) {
    throw makeHttpError_(400, "Ambang batas tindak lanjut harus antara 1 sampai 100 atau dikosongkan.");
  }

  var predMode = payload.predicateMode === "PREDIKAT_4_LEVEL" ? "PREDIKAT_4_LEVEL" : "KOMPETEN_BK";
  var aggMode = payload.aggregationMode === "WEIGHTED" ? "WEIGHTED" : "AVERAGE";
  var roundMode = payload.roundingMode === "INTEGER" ? "INTEGER" : "ONE_DECIMAL";
  var applyToAll = teacher.role === "ADMIN" && Boolean(payload.applyToAllTeachers);

  return withScriptLock_(function () {
    var now = nowIso_();
    var sys = getGlobalSystemSettings_();
    var affectedTeacherIds = [teacher.id];

    function upsertTeacherCfg(tid) {
      var existing = dbFindOne_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return c.teacherId === tid; });
      if (existing) {
        dbUpdateById_(SHEETS.ASSESSMENT_CONFIGS, existing.id, {
          minPassingScore: String(kkm),
          followUpThreshold: tlVal !== null ? String(tlVal) : "",
          predicateMode: predMode,
          aggregationMode: aggMode,
          roundingMode: roundMode,
          updatedAt: now
        });
      } else {
        dbInsert_(SHEETS.ASSESSMENT_CONFIGS, {
          id: generateId_("cfg"),
          teacherId: tid,
          minPassingScore: String(kkm),
          followUpThreshold: tlVal !== null ? String(tlVal) : "",
          predicateMode: predMode,
          aggregationMode: aggMode,
          roundingMode: roundMode,
          academicYear: sys.academicYear,
          cityName: sys.cityName,
          logoUrl: sys.logoUrl,
          letterheadUrl: sys.letterheadUrl,
          updatedAt: now
        });
      }
    }

    upsertTeacherCfg(teacher.id);

    if (applyToAll) {
      upsertSystemSettings_([
        [SYSTEM_SETTING_KEYS.DEFAULT_KKM, String(kkm)],
        [SYSTEM_SETTING_KEYS.DEFAULT_FOLLOWUP, tlVal !== null ? String(tlVal) : ""],
        [SYSTEM_SETTING_KEYS.DEFAULT_PREDICATE_MODE, predMode],
        [SYSTEM_SETTING_KEYS.DEFAULT_AGGREGATION_MODE, aggMode],
        [SYSTEM_SETTING_KEYS.DEFAULT_ROUNDING_MODE, roundMode]
      ]);
      var allTeachers = dbGetAll_(SHEETS.TEACHERS);
      allTeachers.forEach(function (t) {
        if (t.id !== teacher.id) {
          upsertTeacherCfg(t.id);
          affectedTeacherIds.push(t.id);
        }
      });
    }

    recalculateAssessmentsForTeachers_(affectedTeacherIds);

    recordAuditLog_({
      teacherId: teacher.id,
      actorRole: teacher.role,
      actorLabel: teacher.name,
      action: applyToAll ? "UPDATE_CONFIG_ALL" : "UPDATE_CONFIG",
      entityType: "AssessmentConfig",
      entityId: teacher.id,
      summary: "Memperbarui KKM=" + kkm + ", Predikat=" + predMode + ", Agregasi=" + aggMode + ", Pembulatan=" + roundMode + (applyToAll ? " (diterapkan ke semua guru)." : ".")
    });

    return {
      ok: true,
      config: getTeacherConfigOrDefault_(teacher.id),
      appliedToAll: applyToAll
    };
  });
}

// ============================================================================
// DASHBOARD
// ============================================================================

function handleGetDashboard_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var scopeTeacherId = actor.role === "ADMIN" ? strTrim_(payload && payload.teacherId) : actor.id;

  var consolidations = getAllStudentConsolidations_(scopeTeacherId || null);
  var dudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) {
    return scopeTeacherId ? d.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  var allPlacements = dbGetAll_(SHEETS.PLACEMENTS);
  var stuCountByDudi = {};
  allPlacements.forEach(function (p) {
    if (!stuCountByDudi[p.dudiId]) stuCountByDudi[p.dudiId] = {};
    stuCountByDudi[p.dudiId][p.studentId] = true;
  });

  var objectives = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
    return scopeTeacherId ? o.teacherId === scopeTeacherId : true;
  });
  var modules = dbFilter_(SHEETS.TEACHING_MODULES, function (m) {
    return scopeTeacherId ? m.teacherId === scopeTeacherId : true;
  });
  var submissions = dbGetAll_(SHEETS.STUDENT_SUBMISSIONS);
  var stuScopeSet = {};
  consolidations.forEach(function (c) { stuScopeSet[c.student.id] = true; });
  var pendingReviewCount = submissions.filter(function (s) {
    return stuScopeSet[s.studentId] && s.status === "SUBMITTED";
  }).length;

  var finalizedCount = 0;
  var completeCount = 0;
  var belowPassingCount = 0;
  var trsCount = 0;
  var scoreSum = 0;
  var scoreCount = 0;

  var studentSummaries = consolidations.map(function (c) {
    if (c.isFinalized) finalizedCount++;
    if (c.isComplete) completeCount++;
    if (c.hasBelowPassingTp) belowPassingCount++;
    if (c.isTrsRotation) trsCount++;
    if (c.finalScore !== null) {
      scoreSum += c.finalScore;
      scoreCount++;
    }
    return {
      id: c.student.id,
      nis: c.student.nis,
      name: c.student.name,
      className: c.student.className,
      concentration: c.student.concentration,
      programKeahlian: c.student.programKeahlian,
      teacherId: c.teacher.id,
      teacherName: c.teacher.name,
      placements: c.placements.map(function (p) {
        return {
          id: p.id,
          dudiId: p.dudiId,
          dudiName: p.dudiName,
          rotationOrder: p.rotationOrder,
          status: p.status,
          jobTitle: p.jobTitle
        };
      }),
      isTrsRotation: c.isTrsRotation,
      isFinalized: c.isFinalized,
      isComplete: c.isComplete,
      hasBelowPassingTp: c.hasBelowPassingTp,
      finalScore: c.finalScore,
      finalScoreDisplay: formatScoreDisplay_(c.finalScore, c.config.roundingMode),
      finalPredicate: c.finalEvaluation ? c.finalEvaluation.predicate : "Belum Lengkap",
      finalSeverity: c.finalEvaluation ? c.finalEvaluation.severity : "slate",
      progress: c.progress,
      attendance: {
        sickDays: c.attendance.sickDays,
        permitDays: c.attendance.permitDays,
        absentDays: c.attendance.absentDays
      },
      belowPassingTitles: c.belowPassingRows.map(function (r) { return r.title; })
    };
  });

  var logs = dbFilter_(SHEETS.AUDIT_LOGS, function (l) {
    return scopeTeacherId ? l.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) {
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  }).slice(0, 12);

  var teacherById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { teacherById[t.id] = t; });

  return {
    user: sanitizeTeacherPublic_(actor),
    school: getGlobalSystemSettings_(),
    config: getTeacherConfigOrDefault_(scopeTeacherId || actor.id),
    stats: {
      totalStudents: consolidations.length,
      totalDudis: dudis.length,
      totalObjectives: objectives.length,
      totalModules: modules.length,
      finalizedCount: finalizedCount,
      completeCount: completeCount,
      belowPassingCount: belowPassingCount,
      trsCount: trsCount,
      pendingReviewCount: pendingReviewCount,
      averageFinalScore: scoreCount > 0 ? roundScore_(scoreSum / scoreCount, "ONE_DECIMAL") : null
    },
    students: studentSummaries,
    dudis: dudis.map(function (d) {
      var stMap = stuCountByDudi[d.id] || {};
      return {
        id: d.id,
        name: d.name,
        instructorName: d.instructorName,
        instructorContact: d.instructorContact || "",
        concentration: d.concentration || "",
        accessToken: d.accessToken,
        portalPath: "portal-dudi.html?token=" + encodeURIComponent(d.accessToken),
        pinCode: decryptPin_(d.pinCode),
        studentCount: Object.keys(stMap).length,
        teacherId: d.teacherId,
        teacherName: teacherById[d.teacherId] ? teacherById[d.teacherId].name : "-"
      };
    }),
    recentLogs: logs,
    teachers: actor.role === "ADMIN"
      ? dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "TEACHER" && toBool_(t.isActive, true); })
          .map(function (t) { return { id: t.id, name: t.name, email: t.email }; })
      : []
  };
}

// ============================================================================
// MURID & PENEMPATAN (TRS) & PENILAIAN GURU
// ============================================================================

function handleListStudents_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var scopeTeacherId = actor.role === "ADMIN" ? strTrim_(payload && payload.teacherId) : actor.id;
  var q = strTrim_(payload && payload.q).toLowerCase();
  var classFilter = strTrim_(payload && payload.className);
  var concFilter = strTrim_(payload && payload.concentration);

  var consolidations = getAllStudentConsolidations_(scopeTeacherId || null);
  var logCount = {};
  dbGetAll_(SHEETS.STUDENT_LOGBOOKS).forEach(function (l) { logCount[l.studentId] = (logCount[l.studentId] || 0) + 1; });
  var subCount = {};
  var pendingSubCount = {};
  dbGetAll_(SHEETS.STUDENT_SUBMISSIONS).forEach(function (s) {
    subCount[s.studentId] = (subCount[s.studentId] || 0) + 1;
    if (s.status === "SUBMITTED") pendingSubCount[s.studentId] = (pendingSubCount[s.studentId] || 0) + 1;
  });

  var rawStuById = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { rawStuById[s.id] = s; });

  var items = consolidations.map(function (c) {
    var rawS = rawStuById[c.student.id] || {};
    return {
      id: c.student.id,
      nis: c.student.nis,
      name: c.student.name,
      className: c.student.className,
      concentration: c.student.concentration,
      programKeahlian: c.student.programKeahlian,
      phone: c.student.phone,
      email: c.student.email,
      avatarUrl: c.student.avatarUrl,
      teacherId: c.teacher.id,
      teacherName: c.teacher.name,
      portalPin: decryptPin_(rawS.portalPin),
      portalLocked: Boolean(rawS.portalPinLockedUntil && new Date(rawS.portalPinLockedUntil).getTime() > Date.now()),
      placements: c.placements,
      isTrsRotation: c.isTrsRotation,
      isFinalized: c.isFinalized,
      isComplete: c.isComplete,
      hasBelowPassingTp: c.hasBelowPassingTp,
      finalScore: c.finalScore,
      finalScoreDisplay: formatScoreDisplay_(c.finalScore, c.config.roundingMode),
      finalPredicate: c.finalEvaluation ? c.finalEvaluation.predicate : "Belum Lengkap",
      finalSeverity: c.finalEvaluation ? c.finalEvaluation.severity : "slate",
      progress: c.progress,
      attendance: c.attendance,
      logbookCount: logCount[c.student.id] || 0,
      submissionCount: subCount[c.student.id] || 0,
      pendingSubmissionCount: pendingSubCount[c.student.id] || 0
    };
  }).filter(function (item) {
    if (classFilter && item.className !== classFilter) return false;
    if (concFilter && item.concentration !== concFilter) return false;
    if (q) {
      var hay = [item.nis, item.name, item.className, item.concentration, item.teacherName, item.placements.map(function (p) { return p.dudiName; }).join(" ")].join(" ").toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  });

  var totalCount = items.length;
  var offset = Math.max(0, Number(payload && payload.offset) || 0);
  var limit = Number(payload && payload.limit) || 0;
  var pagedItems = limit > 0 ? items.slice(offset, offset + limit) : items;

  var dudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) {
    return scopeTeacherId ? d.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); })
    .map(function (d) { return { id: d.id, name: d.name, teacherId: d.teacherId, instructorName: d.instructorName, concentration: d.concentration }; });

  var teachers = actor.role === "ADMIN"
    ? dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "TEACHER" && toBool_(t.isActive, true); })
        .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); })
        .map(function (t) { return { id: t.id, name: t.name, email: t.email }; })
    : [];

  return {
    students: pagedItems,
    totalCount: totalCount,
    offset: offset,
    limit: limit,
    dudis: dudis,
    teachers: teachers,
    concentrations: CONCENTRATION_OPTIONS,
    school: getGlobalSystemSettings_()
  };
}

function handleCreateStudent_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ownerTeacherId = resolveOwnerTeacherId_(actor, payload.teacherId);
  var nis = strTrim_(payload.nis);
  var name = strTrim_(payload.name);
  var className = strTrim_(payload.className);
  var concentration = strTrim_(payload.concentration);

  if (nis.length < 2) throw makeHttpError_(400, "NIS murid wajib diisi (minimal 2 karakter).");
  if (name.length < 2) throw makeHttpError_(400, "Nama murid wajib diisi.");
  if (!className) throw makeHttpError_(400, "Kelas murid wajib diisi.");
  if (!concentration) throw makeHttpError_(400, "Konsentrasi keahlian wajib dipilih.");

  return withScriptLock_(function () {
    var dup = dbFindOne_(SHEETS.STUDENTS, function (s) {
      return strTrim_(s.nis).toLowerCase() === nis.toLowerCase();
    });
    if (dup) throw makeHttpError_(409, "NIS " + nis + " sudah terdaftar di sistem.");

    var now = nowIso_();
    var pinPlain = /^\d{6}$/.test(strTrim_(payload.portalPin)) ? strTrim_(payload.portalPin) : generatePinCode_();
    var studentId = generateId_("stu");

    var created = dbInsert_(SHEETS.STUDENTS, {
      id: studentId,
      nis: nis.slice(0, 40),
      name: name.slice(0, 120),
      className: className.slice(0, 40),
      concentration: concentration.slice(0, 120),
      programKeahlian: resolveProgramKeahlian_(payload.programKeahlian, concentration),
      phone: strTrim_(payload.phone).slice(0, 30),
      email: strTrim_(payload.email).slice(0, 120),
      avatarUrl: "",
      signatureUrl: "",
      teacherId: ownerTeacherId,
      portalPin: encryptPin_(pinPlain),
      portalPinVersion: "1",
      failedPortalPinAttempts: "0",
      portalPinLockedUntil: "",
      createdAt: now,
      updatedAt: now
    });

    // Opsional: langsung buat penempatan pertama (WAJIB milik guru pembimbing yang sama)
    var dudiId = strTrim_(payload.dudiId);
    if (dudiId) {
      var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
      if (!dudi || dudi.teacherId !== ownerTeacherId) {
        throw makeHttpError_(400, "Mitra DUDI tujuan harus milik Guru Pembimbing yang sama dengan murid ini.");
      }
      var sdStr = formatDateYmdSafe_(payload.startDate, todayWitaStr_());
      var sdObj = parseIsoDateSafe_(sdStr, new Date());
      var edFallback = Utilities.formatDate(new Date(sdObj.getTime() + 180 * 86400000), "Asia/Singapore", "yyyy-MM-dd");
      var edStr = formatDateYmdSafe_(payload.endDate, edFallback);
      dbInsert_(SHEETS.PLACEMENTS, {
        id: generateId_("pl"),
        studentId: studentId,
        dudiId: dudi.id,
        jobTitle: strTrim_(payload.jobTitle).slice(0, 120),
        startDate: sdStr,
        endDate: edStr,
        status: "ACTIVE",
        rotationOrder: "1",
        instructorNote: "",
        createdAt: now,
        updatedAt: now
      });
    }

    recordAuditLog_({
      teacherId: ownerTeacherId,
      studentId: studentId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "CREATE_STUDENT",
      entityType: "Student",
      entityId: studentId,
      summary: "Menambahkan murid bimbingan: " + name + " (" + nis + ")."
    });

    return { ok: true, student: Object.assign({}, created, { portalPin: pinPlain }) };
  });
}

function handleGetStudentDetail_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId || payload.id);
  if (!studentId) throw makeHttpError_(400, "ID murid wajib disertakan.");

  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Data murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");

  var consolidation = getStudentConsolidation_(student.id, student.teacherId);
  if (!consolidation) throw makeHttpError_(404, "Konsolidasi murid tidak ditemukan.");

  // Auto-heal PIN murid jika kosong
  var pinPlain = decryptPin_(student.portalPin);
  if (!pinPlain) {
    pinPlain = withScriptLock_(function () {
      var fresh = dbFindById_(SHEETS.STUDENTS, student.id);
      var existingPin = decryptPin_(fresh.portalPin);
      if (existingPin) return existingPin;
      var np = generatePinCode_();
      dbUpdateById_(SHEETS.STUDENTS, student.id, { portalPin: encryptPin_(np), updatedAt: nowIso_() });
      return np;
    });
  }

  var placementDudiIds = consolidation.placements.map(function (p) { return p.dudiId; });
  var allIndicators = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allIndicators.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });

  var teacherLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (lo) {
    if (lo.teacherId !== student.teacherId || lo.assessorRole !== "TEACHER") return false;
    if (lo.dudiId && placementDudiIds.indexOf(lo.dudiId) >= 0) return true;
    if (!lo.dudiId) return matchesConcentration_(lo.concentration, student.concentration);
    return false;
  }).sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var teacherAssessments = dbFilter_(SHEETS.ASSESSMENTS, function (a) {
    return a.studentId === student.id && a.assessedByRole === "TEACHER";
  });
  var assIds = {};
  teacherAssessments.forEach(function (a) { assIds[a.id] = true; });
  var detailsByAss = {};
  dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (d) {
    if (!assIds[d.assessmentId]) return;
    if (!detailsByAss[d.assessmentId]) detailsByAss[d.assessmentId] = [];
    detailsByAss[d.assessmentId].push({ indicatorId: d.indicatorId, value: toInt_(d.value, 0), note: d.note || "" });
  });

  var teacherObjectiveBundles = teacherLos.map(function (lo) {
    var assList = teacherAssessments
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
          details: detailsByAss[a.id] || []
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
      assessments: assList
    };
  });

  var ownerDudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) { return d.teacherId === student.teacherId; })
    .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); })
    .map(function (d) { return { id: d.id, name: d.name, instructorName: d.instructorName, concentration: d.concentration }; });

  var portfolio = getStudentPortfolioBundle_(student.id, student.teacherId);
  var logs = dbFilter_(SHEETS.AUDIT_LOGS, function (l) { return l.studentId === student.id; })
    .sort(function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); })
    .slice(0, 30);

  var aiCfg = getEffectiveAiConfig_();

  return {
    consolidation: consolidation,
    portalPin: pinPlain,
    portalLocked: Boolean(student.portalPinLockedUntil && new Date(student.portalPinLockedUntil).getTime() > Date.now()),
    teacherObjectives: teacherObjectiveBundles,
    ownerDudis: ownerDudis,
    logbooks: portfolio ? portfolio.logbooks : [],
    submissions: portfolio ? portfolio.submissions : [],
    auditLogs: logs,
    school: getGlobalSystemSettings_(),
    aiConfigured: Boolean(aiCfg.apiKey),
    aiModel: aiCfg.model
  };
}

function handleUpdateStudent_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId || payload.id);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Data murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");
  assertStudentNotFinalized_(student.id);

  var nis = strTrim_(payload.nis || student.nis);
  var name = strTrim_(payload.name || student.name);
  var className = strTrim_(payload.className || student.className);
  var concentration = strTrim_(payload.concentration || student.concentration);
  if (nis.length < 2 || name.length < 2 || !className || !concentration) {
    throw makeHttpError_(400, "NIS, Nama, Kelas, dan Konsentrasi Keahlian wajib diisi.");
  }

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    var dup = dbFindOne_(SHEETS.STUDENTS, function (s) {
      return s.id !== student.id && strTrim_(s.nis).toLowerCase() === nis.toLowerCase();
    });
    if (dup) throw makeHttpError_(409, "NIS " + nis + " sudah dipakai murid lain.");

    var patch = {
      nis: nis.slice(0, 40),
      name: name.slice(0, 120),
      className: className.slice(0, 40),
      concentration: concentration.slice(0, 120),
      programKeahlian: resolveProgramKeahlian_(payload.programKeahlian, concentration),
      phone: payload.hasOwnProperty("phone") ? strTrim_(payload.phone).slice(0, 30) : student.phone,
      email: payload.hasOwnProperty("email") ? strTrim_(payload.email).slice(0, 120) : student.email,
      updatedAt: nowIso_()
    };
    if (payload.hasOwnProperty("avatarUrl")) {
      patch.avatarUrl = persistImageValueToDrive_(payload.avatarUrl, "avatar_stu_" + student.id + ".png", "avatars");
    }
    if (payload.hasOwnProperty("signatureUrl")) {
      patch.signatureUrl = persistImageValueToDrive_(payload.signatureUrl, "ttd_stu_" + student.id + ".png", "signatures");
    }
    var updated = dbUpdateById_(SHEETS.STUDENTS, student.id, patch);

    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "UPDATE_STUDENT",
      entityType: "Student",
      entityId: student.id,
      summary: "Memperbarui biodata murid " + updated.name + " (" + updated.nis + ")."
    });
    return { ok: true, student: updated };
  });
}

function cascadeDeleteStudents_(studentIds) {
  var idSet = {};
  studentIds.forEach(function (id) { idSet[id] = true; });

  var assToDelete = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return Boolean(idSet[a.studentId]); });
  var assIdSet = {};
  assToDelete.forEach(function (a) { assIdSet[a.id] = true; });

  var subsToDelete = dbFilter_(SHEETS.STUDENT_SUBMISSIONS, function (s) { return Boolean(idSet[s.studentId]); });
  subsToDelete.forEach(function (s) {
    if (s.attachmentDriveId) deleteDriveFileSafe_(s.attachmentDriveId);
  });

  dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return Boolean(assIdSet[d.assessmentId]); });
  dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return Boolean(idSet[a.studentId]); });
  dbDeleteWhere_(SHEETS.PLACEMENTS, function (p) { return Boolean(idSet[p.studentId]); });
  dbDeleteWhere_(SHEETS.ATTENDANCE_NOTES, function (a) { return Boolean(idSet[a.studentId]); });
  dbDeleteWhere_(SHEETS.STUDENT_LOGBOOKS, function (l) { return Boolean(idSet[l.studentId]); });
  dbDeleteWhere_(SHEETS.STUDENT_SUBMISSIONS, function (s) { return Boolean(idSet[s.studentId]); });
  return dbDeleteWhere_(SHEETS.STUDENTS, function (s) { return Boolean(idSet[s.id]); });
}

function handleDeleteStudent_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId || payload.id);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Data murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");
  assertStudentNotFinalized_(student.id, "Murid ini sudah difinalisasi dan tidak dapat dihapus sebelum kunci finalisasi dibuka.");

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    cascadeDeleteStudents_([student.id]);
    recordAuditLog_({
      teacherId: student.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DELETE_STUDENT",
      entityType: "Student",
      entityId: student.id,
      summary: "Menghapus murid " + student.name + " (" + student.nis + ") beserta seluruh rekaman nilainya."
    });
    return { ok: true, deletedId: student.id };
  });
}

function handleBulkDeleteStudents_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ids = Array.isArray(payload.studentIds) ? payload.studentIds.map(strTrim_).filter(Boolean) : [];
  if (ids.length === 0) throw makeHttpError_(400, "Pilih minimal 1 murid untuk dihapus.");

  return withScriptLock_(function () {
    var targets = [];
    var lockedNames = [];
    for (var i = 0; i < ids.length; i++) {
      var s = dbFindById_(SHEETS.STUDENTS, ids[i]);
      if (!s) continue;
      assertOwnershipOrAdmin_(actor, s.teacherId, "murid");
      if (isStudentFinalized_(s.id)) lockedNames.push(s.name);
      targets.push(s);
    }
    if (lockedNames.length > 0) {
      throw makeHttpError_(423, "Tidak dapat menghapus karena " + lockedNames.length + " murid sudah difinalisasi: " + lockedNames.slice(0, 5).join(", ") + ".");
    }
    if (targets.length === 0) throw makeHttpError_(404, "Tidak ada murid yang ditemukan.");

    var delCount = cascadeDeleteStudents_(targets.map(function (t) { return t.id; }));
    recordAuditLog_({
      teacherId: actor.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "BULK_DELETE_STUDENTS",
      entityType: "Student",
      entityId: "",
      summary: "Menghapus massal " + delCount + " data murid bimbingan."
    });
    return { ok: true, deletedCount: delCount };
  });
}

function handleSetStudentPortalPin_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId || payload.id);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Data murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");

  var mode = strTrim_(payload.mode || "RANDOM").toUpperCase();
  return withScriptLock_(function () {
    var fresh = dbFindById_(SHEETS.STUDENTS, student.id);
    if (mode === "UNLOCK") {
      dbUpdateById_(SHEETS.STUDENTS, student.id, {
        failedPortalPinAttempts: "0",
        portalPinLockedUntil: "",
        updatedAt: nowIso_()
      });
      return { ok: true, studentId: student.id, portalPin: decryptPin_(fresh.portalPin), unlocked: true };
    }
    var newPin = mode === "CUSTOM" ? strTrim_(payload.pin || payload.customPin) : generatePinCode_();
    if (!/^\d{6}$/.test(newPin)) {
      throw makeHttpError_(400, "PIN Portal Murid wajib tepat 6 digit angka.");
    }
    var nextVer = toInt_(fresh.portalPinVersion, 1) + 1;
    dbUpdateById_(SHEETS.STUDENTS, student.id, {
      portalPin: encryptPin_(newPin),
      portalPinVersion: String(nextVer),
      failedPortalPinAttempts: "0",
      portalPinLockedUntil: "",
      updatedAt: nowIso_()
    });
    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "UPDATE_STUDENT_PIN",
      entityType: "Student",
      entityId: student.id,
      summary: "Memperbarui PIN Portal Murid untuk " + student.name + " (" + student.nis + ")."
    });
    return { ok: true, studentId: student.id, portalPin: newPin };
  });
}

function handleBulkSetStudentPin_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var mode = strTrim_(payload.mode || "RANDOM").toUpperCase();
  var customPin = strTrim_(payload.customPin || payload.pin);
  if (mode === "CUSTOM" && !/^\d{6}$/.test(customPin)) {
    throw makeHttpError_(400, "PIN kustom massal wajib tepat 6 digit angka.");
  }
  var explicitIds = Array.isArray(payload.studentIds) ? payload.studentIds.map(strTrim_).filter(Boolean) : [];
  var idSet = {};
  explicitIds.forEach(function (x) { idSet[x] = true; });

  return withScriptLock_(function () {
    var all = dbGetAll_(SHEETS.STUDENTS);
    var now = nowIso_();
    var updatedCount = 0;
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (actor.role !== "ADMIN" && s.teacherId !== actor.id) continue;
      if (explicitIds.length > 0 && !idSet[s.id]) continue;
      var pin = mode === "CUSTOM" ? customPin : generatePinCode_();
      s.portalPin = encryptPin_(pin);
      s.portalPinVersion = String(toInt_(s.portalPinVersion, 1) + 1);
      s.failedPortalPinAttempts = "0";
      s.portalPinLockedUntil = "";
      s.updatedAt = now;
      updatedCount++;
    }
    if (updatedCount > 0) {
      dbReplaceAllRows_(SHEETS.STUDENTS, all);
      recordAuditLog_({
        teacherId: actor.id,
        actorRole: actor.role,
        actorLabel: actor.name,
        action: "BULK_UPDATE_STUDENT_PIN",
        entityType: "Student",
        entityId: "",
        summary: "Mengatur PIN Portal Murid massal (" + mode + ") untuk " + updatedCount + " murid."
      });
    }
    return { ok: true, updatedCount: updatedCount };
  });
}

function handleImportStudents_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ownerTeacherId = resolveOwnerTeacherId_(actor, payload.teacherId);
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) throw makeHttpError_(400, "Tidak ada baris data murid untuk diimpor.");
  if (rows.length > 500) throw makeHttpError_(400, "Maksimal 500 baris per impor.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var existingStudents = dbGetAll_(SHEETS.STUDENTS);
    var stuByNis = {};
    existingStudents.forEach(function (s) { stuByNis[strTrim_(s.nis).toLowerCase()] = s; });

    var ownerDudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) { return d.teacherId === ownerTeacherId; });
    var dudiByKey = {};
    ownerDudis.forEach(function (d) { dudiByKey[normalizeDudiNameKey_(d.name)] = d; });

    var created = 0, updated = 0, skipped = 0;
    var errors = [];
    var toInsertStudents = [];
    var toInsertPlacements = [];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      var nis = strTrim_(r.nis);
      var name = strTrim_(r.name);
      var className = strTrim_(r.className);
      var concentration = strTrim_(r.concentration);
      if (!nis || !name || !className || !concentration) {
        skipped++;
        errors.push("Baris " + (i + 1) + ": NIS, Nama, Kelas, dan Konsentrasi wajib diisi.");
        continue;
      }
      var key = nis.toLowerCase();
      var existing = stuByNis[key];
      var studentId;
      if (existing) {
        if (existing.teacherId !== ownerTeacherId && actor.role !== "ADMIN") {
          skipped++;
          errors.push("Baris " + (i + 1) + " (NIS " + nis + "): sudah terdaftar pada guru pembimbing lain.");
          continue;
        }
        if (isStudentFinalized_(existing.id)) {
          skipped++;
          errors.push("Baris " + (i + 1) + " (NIS " + nis + "): rapor sudah difinalisasi (dilewati).");
          continue;
        }
        dbUpdateById_(SHEETS.STUDENTS, existing.id, {
          name: name.slice(0, 120),
          className: className.slice(0, 40),
          concentration: concentration.slice(0, 120),
          programKeahlian: resolveProgramKeahlian_(r.programKeahlian, concentration),
          phone: strTrim_(r.phone).slice(0, 30) || existing.phone,
          email: strTrim_(r.email).slice(0, 120) || existing.email,
          updatedAt: now
        });
        studentId = existing.id;
        updated++;
      } else {
        studentId = generateId_("stu");
        var rec = {
          id: studentId,
          nis: nis.slice(0, 40),
          name: name.slice(0, 120),
          className: className.slice(0, 40),
          concentration: concentration.slice(0, 120),
          programKeahlian: resolveProgramKeahlian_(r.programKeahlian, concentration),
          phone: strTrim_(r.phone).slice(0, 30),
          email: strTrim_(r.email).slice(0, 120),
          avatarUrl: "",
          signatureUrl: "",
          teacherId: ownerTeacherId,
          portalPin: encryptPin_(generatePinCode_()),
          portalPinVersion: "1",
          failedPortalPinAttempts: "0",
          portalPinLockedUntil: "",
          createdAt: now,
          updatedAt: now
        };
        toInsertStudents.push(rec);
        stuByNis[key] = rec;
        created++;
      }

      var dudiName = strTrim_(r.dudiName);
      if (dudiName) {
        var matchedDudi = dudiByKey[normalizeDudiNameKey_(dudiName)];
        if (matchedDudi) {
          var existingPls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.studentId === studentId; });
          var already = existingPls.some(function (p) { return p.dudiId === matchedDudi.id; });
          if (!already) {
            var sd = parseIsoDateSafe_(r.startDate, new Date());
            var ed = parseIsoDateSafe_(r.endDate, new Date(sd.getTime() + 180 * 86400000));
            toInsertPlacements.push({
              id: generateId_("pl"),
              studentId: studentId,
              dudiId: matchedDudi.id,
              jobTitle: strTrim_(r.jobTitle).slice(0, 120),
              startDate: sd.toISOString().slice(0, 10),
              endDate: ed.toISOString().slice(0, 10),
              status: "ACTIVE",
              rotationOrder: String(existingPls.length + 1),
              instructorNote: "",
              createdAt: now,
              updatedAt: now
            });
          }
        }
      }
    }

    if (toInsertStudents.length > 0) dbInsertMany_(SHEETS.STUDENTS, toInsertStudents);
    if (toInsertPlacements.length > 0) dbInsertMany_(SHEETS.PLACEMENTS, toInsertPlacements);

    recordAuditLog_({
      teacherId: ownerTeacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "IMPORT_STUDENTS",
      entityType: "Student",
      entityId: "",
      summary: "Impor Excel murid: " + created + " baru, " + updated + " diperbarui, " + skipped + " dilewati."
    });

    return { ok: true, created: created, updated: updated, skipped: skipped, errors: errors.slice(0, 30) };
  });
}

// ============================================================================
// PLACEMENTS (ROTASI TRS)
// ============================================================================

function handleCreatePlacement_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId);
  var dudiId = strTrim_(payload.dudiId);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");
  assertStudentNotFinalized_(student.id);

  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  if (dudi.teacherId !== student.teacherId) {
    throw makeHttpError_(400, "Mitra DUDI tujuan harus milik Guru Pembimbing yang sama dengan murid ini.");
  }

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    var existing = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.studentId === student.id; });
    var maxRot = 0;
    existing.forEach(function (p) { maxRot = Math.max(maxRot, toInt_(p.rotationOrder, 1)); });
    var rotOrder = payload.rotationOrder ? Math.max(1, toInt_(payload.rotationOrder, maxRot + 1)) : (maxRot + 1);
    var sdStr = formatDateYmdSafe_(payload.startDate, todayWitaStr_());
    var sdObj = parseIsoDateSafe_(sdStr, new Date());
    var edStr = formatDateYmdSafe_(payload.endDate, Utilities.formatDate(new Date(sdObj.getTime() + 90 * 86400000), "Asia/Singapore", "yyyy-MM-dd"));
    var now = nowIso_();

    var created = dbInsert_(SHEETS.PLACEMENTS, {
      id: generateId_("pl"),
      studentId: student.id,
      dudiId: dudi.id,
      jobTitle: strTrim_(payload.jobTitle).slice(0, 120),
      startDate: sdStr,
      endDate: edStr,
      status: strTrim_(payload.status) || "ACTIVE",
      rotationOrder: String(rotOrder),
      instructorNote: "",
      createdAt: now,
      updatedAt: now
    });

    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "CREATE_PLACEMENT",
      entityType: "Placement",
      entityId: created.id,
      summary: "Menambahkan penempatan Rotasi " + rotOrder + " untuk " + student.name + " di " + dudi.name + "."
    });
    return { ok: true, placement: created };
  });
}

function handleUpdatePlacement_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var plId = strTrim_(payload.placementId || payload.id);
  var pl = dbFindById_(SHEETS.PLACEMENTS, plId);
  if (!pl) throw makeHttpError_(404, "Penempatan tidak ditemukan.");
  var student = dbFindById_(SHEETS.STUDENTS, pl.studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "penempatan");
  assertStudentNotFinalized_(student.id);

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    var patch = { updatedAt: nowIso_() };
    if (payload.dudiId) {
      var d = dbFindById_(SHEETS.DUDI_PARTNERS, strTrim_(payload.dudiId));
      if (!d || d.teacherId !== student.teacherId) throw makeHttpError_(400, "Mitra DUDI tujuan harus milik Guru Pembimbing murid ini.");
      patch.dudiId = d.id;
    }
    if (payload.hasOwnProperty("jobTitle")) patch.jobTitle = strTrim_(payload.jobTitle).slice(0, 120);
    if (payload.startDate) patch.startDate = formatDateYmdSafe_(payload.startDate, pl.startDate);
    if (payload.endDate) patch.endDate = formatDateYmdSafe_(payload.endDate, pl.endDate);
    if (payload.status && ["ACTIVE", "COMPLETED", "ROTATED"].indexOf(payload.status) >= 0) {
      patch.status = payload.status;
    }
    if (payload.rotationOrder) patch.rotationOrder = String(Math.max(1, toInt_(payload.rotationOrder, 1)));
    if (payload.hasOwnProperty("instructorNote")) patch.instructorNote = strTrim_(payload.instructorNote).slice(0, 2000);

    var updated = dbUpdateById_(SHEETS.PLACEMENTS, pl.id, patch);
    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "UPDATE_PLACEMENT",
      entityType: "Placement",
      entityId: pl.id,
      summary: "Memperbarui data penempatan PKL untuk " + student.name + "."
    });
    return { ok: true, placement: updated };
  });
}

function handleDeletePlacement_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var plId = strTrim_(payload.placementId || payload.id);
  var pl = dbFindById_(SHEETS.PLACEMENTS, plId);
  if (!pl) throw makeHttpError_(404, "Penempatan tidak ditemukan.");
  var student = dbFindById_(SHEETS.STUDENTS, pl.studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "penempatan");
  assertStudentNotFinalized_(student.id);

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    var assList = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return a.placementId === pl.id; });
    var assIds = {};
    assList.forEach(function (a) { assIds[a.id] = true; });
    dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return Boolean(assIds[d.assessmentId]); });
    dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return a.placementId === pl.id; });
    dbDeleteWhere_(SHEETS.PLACEMENTS, function (p) { return p.id === pl.id; });

    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DELETE_PLACEMENT",
      entityType: "Placement",
      entityId: pl.id,
      summary: "Menghapus penempatan rotasi PKL dari " + student.name + "."
    });
    return { ok: true, deletedId: pl.id };
  });
}

// ============================================================================
// PENILAIAN TP GURU & ABSENSI / FINALISASI / DESKRIPSI / REVIEW TUGAS
// ============================================================================

function handleSaveTeacherAssessment_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId);
  var loId = strTrim_(payload.learningObjectiveId);
  var taskNumber = Math.max(1, Math.min(20, toInt_(payload.taskNumber, 1)));

  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");
  assertStudentNotFinalized_(student.id);

  var lo = dbFindById_(SHEETS.LEARNING_OBJECTIVES, loId);
  if (!lo || lo.assessorRole !== "TEACHER" || lo.teacherId !== student.teacherId) {
    throw makeHttpError_(400, "Tujuan Pembelajaran Guru tidak valid untuk murid ini.");
  }

  var detailsIn = Array.isArray(payload.details) ? payload.details : [];
  var loInds = dbFilter_(SHEETS.INDICATORS, function (ind) { return ind.learningObjectiveId === lo.id; });
  if (loInds.length === 0) throw makeHttpError_(400, "TP ini belum memiliki indikator observasi.");

  var valMap = {};
  detailsIn.forEach(function (d) {
    if (d && d.indicatorId && (d.value === 0 || d.value === 1 || d.value === "0" || d.value === "1")) {
      valMap[String(d.indicatorId)] = { value: Number(d.value) === 1 ? 1 : 0, note: strTrim_(d.note).slice(0, 300) };
    }
  });
  for (var i = 0; i < loInds.length; i++) {
    if (!valMap.hasOwnProperty(loInds[i].id)) {
      throw makeHttpError_(400, "Semua indikator wajib dinilai (Ya=1 atau Tidak=0) sebelum menyimpan.");
    }
  }

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    var cfg = getTeacherConfigOrDefault_(student.teacherId);
    var vals = loInds.map(function (ind) { return valMap[ind.id].value; });
    var score = calculateTaskScore_(vals, cfg.roundingMode);
    var evalRes = evaluatePredicate_(score, cfg);
    var followUp = strTrim_(payload.followUpRecommendation).slice(0, 1000) ||
      generateDefaultFollowUp_(score, cfg, lo.defaultFollowUp, "TEACHER");

    var pls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.studentId === student.id; })
      .sort(function (a, b) { return toInt_(a.rotationOrder, 1) - toInt_(b.rotationOrder, 1); });
    var primaryPlacementId = pls[0] ? pls[0].id : "";

    var existing = dbFindOne_(SHEETS.ASSESSMENTS, function (a) {
      return a.studentId === student.id && a.learningObjectiveId === lo.id && toInt_(a.taskNumber, 1) === taskNumber && a.assessedByRole === "TEACHER";
    });
    var now = nowIso_();
    var assessedAt = formatDateYmdSafe_(payload.assessedAt, todayWitaStr_());
    var assId;
    if (existing) {
      assId = existing.id;
      dbUpdateById_(SHEETS.ASSESSMENTS, assId, {
        placementId: primaryPlacementId,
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
        studentId: student.id,
        placementId: primaryPlacementId,
        learningObjectiveId: lo.id,
        taskNumber: String(taskNumber),
        assessedAt: assessedAt,
        score: String(score),
        predicate: evalRes.predicate,
        notes: strTrim_(payload.notes).slice(0, 1000),
        followUpRecommendation: followUp,
        assessedByRole: "TEACHER",
        createdAt: now,
        updatedAt: now
      });
    }

    var newDetails = loInds.map(function (ind) {
      return {
        id: generateId_("ad"),
        assessmentId: assId,
        indicatorId: ind.id,
        value: String(valMap[ind.id].value),
        note: valMap[ind.id].note
      };
    });
    dbInsertMany_(SHEETS.ASSESSMENT_DETAILS, newDetails);

    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "SAVE_TEACHER_ASSESSMENT",
      entityType: "Assessment",
      entityId: assId,
      summary: "Menilai TP Guru '" + lo.title.slice(0, 50) + "' (Penugasan #" + taskNumber + ") untuk " + student.name + " → Skor " + score + " (" + evalRes.predicate + ")."
    });

    return { ok: true, assessmentId: assId, score: score, predicate: evalRes.predicate };
  });
}

function handleDeleteTeacherAssessment_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var assId = strTrim_(payload.assessmentId || payload.id);
  var ass = dbFindById_(SHEETS.ASSESSMENTS, assId);
  if (!ass) throw makeHttpError_(404, "Penilaian tidak ditemukan.");
  var student = dbFindById_(SHEETS.STUDENTS, ass.studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "penilaian");
  assertStudentNotFinalized_(student.id);

  return withScriptLock_(function () {
    assertStudentNotFinalized_(student.id);
    dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return d.assessmentId === ass.id; });
    dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return a.id === ass.id; });
    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DELETE_ASSESSMENT",
      entityType: "Assessment",
      entityId: ass.id,
      summary: "Menghapus rekaman Penugasan #" + ass.taskNumber + " (" + ass.assessedByRole + ") untuk " + student.name + "."
    });
    return { ok: true, deletedId: ass.id };
  });
}

function handleUpdateStudentAttendance_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId || payload.id);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");

  var finalizeAction = strTrim_(payload.finalizeAction).toUpperCase(); // "" | "FINALIZE" | "UNLOCK"

  return withScriptLock_(function () {
    var existing = dbFindOne_(SHEETS.ATTENDANCE_NOTES, function (a) { return a.studentId === student.id; });
    var currentlyFinalized = Boolean(existing && strTrim_(existing.finalizedAt));

    if (currentlyFinalized && finalizeAction !== "UNLOCK") {
      throw makeHttpError_(423, "Rapor murid sudah difinalisasi dan dikunci. Buka kunci finalisasi terlebih dahulu untuk mengubah data.");
    }

    var now = nowIso_();
    var nextFinalizedAt = existing ? existing.finalizedAt : "";
    if (finalizeAction === "FINALIZE") {
      var cons = getStudentConsolidation_(student.id, student.teacherId);
      if (cons && !cons.isComplete && !payload.forceFinalize) {
        throw makeHttpError_(400, "Penilaian belum 100% lengkap (" + cons.progress.overallAssessed + "/" + cons.progress.overallTotal + " TP). Centang konfirmasi paksa finalisasi jika tetap ingin mengunci.");
      }
      nextFinalizedAt = now;
    } else if (finalizeAction === "UNLOCK") {
      nextFinalizedAt = "";
    }

    var nextCustomJson = existing ? existing.customDescriptionsJson : "";
    if (payload.hasOwnProperty("customDescriptions") && payload.customDescriptions && typeof payload.customDescriptions === "object") {
      var merged = parseJsonObjectSafe_(nextCustomJson, {});
      Object.keys(payload.customDescriptions).forEach(function (k) {
        var v = strTrim_(payload.customDescriptions[k]);
        if (v) merged[k] = v.slice(0, 2000);
        else delete merged[k];
      });
      nextCustomJson = JSON.stringify(merged);
    }

    var record = {
      sickDays: String(Math.max(0, Math.min(365, payload.hasOwnProperty("sickDays") ? toInt_(payload.sickDays, 0) : toInt_(existing && existing.sickDays, 0)))),
      permitDays: String(Math.max(0, Math.min(365, payload.hasOwnProperty("permitDays") ? toInt_(payload.permitDays, 0) : toInt_(existing && existing.permitDays, 0)))),
      absentDays: String(Math.max(0, Math.min(365, payload.hasOwnProperty("absentDays") ? toInt_(payload.absentDays, 0) : toInt_(existing && existing.absentDays, 0)))),
      teacherFinalNote: payload.hasOwnProperty("teacherFinalNote") ? strTrim_(payload.teacherFinalNote).slice(0, 3000) : (existing ? existing.teacherFinalNote : ""),
      instructorFinalNote: payload.hasOwnProperty("instructorFinalNote") ? strTrim_(payload.instructorFinalNote).slice(0, 3000) : (existing ? existing.instructorFinalNote : ""),
      customDescriptionsJson: nextCustomJson,
      finalizedAt: nextFinalizedAt,
      updatedAt: now
    };

    if (existing) {
      dbUpdateById_(SHEETS.ATTENDANCE_NOTES, existing.id, record);
    } else {
      dbInsert_(SHEETS.ATTENDANCE_NOTES, Object.assign({ id: generateId_("att"), studentId: student.id }, record));
    }

    var actionName = finalizeAction === "FINALIZE"
      ? "FINALIZE_REPORT"
      : (finalizeAction === "UNLOCK" ? "UNLOCK_REPORT" : "UPDATE_ATTENDANCE_NOTES");
    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: actionName,
      entityType: "AttendanceAndFinalNotes",
      entityId: student.id,
      summary: finalizeAction === "FINALIZE"
        ? "Memfinalisasi & mengunci Daftar Nilai Akhir PKL " + student.name + "."
        : (finalizeAction === "UNLOCK"
          ? "Membuka kunci finalisasi rapor PKL " + student.name + "."
          : "Memperbarui absensi/catatan akhir/deskripsi konsolidasi " + student.name + ".")
    });

    return { ok: true, finalizedAt: nextFinalizedAt || null };
  });
}

function handleGenerateDescriptions_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");
  if (payload.saveToStudent) {
    assertStudentNotFinalized_(student.id);
  }

  var consolidation = getStudentConsolidation_(student.id, student.teacherId);
  if (!consolidation) throw makeHttpError_(404, "Konsolidasi murid tidak ditemukan.");

  var mode = strTrim_(payload.mode || "LOCAL").toUpperCase();
  var targetRowKeys = Array.isArray(payload.targetRowKeys) ? payload.targetRowKeys.map(strTrim_).filter(Boolean) : [];
  var includeFinalNote = Boolean(payload.includeFinalNote);
  var descriptions = {};
  var teacherFinalNote;
  var warning = null;
  var usedMode = "LOCAL";
  var modelUsed = null;

  if (mode === "GEMINI") {
    var aiRes = generateDescriptionsWithGemini_({
      consolidation: consolidation,
      targetRowKeys: targetRowKeys,
      includeFinalNote: includeFinalNote
    });
    if (aiRes.ok && Object.keys(aiRes.descriptions).length > 0) {
      descriptions = aiRes.descriptions;
      teacherFinalNote = aiRes.teacherFinalNote;
      usedMode = "GEMINI";
      modelUsed = aiRes.modelUsed;
    } else {
      warning = aiRes.error || "Gemini tidak tersedia; menggunakan generator narasi lokal.";
    }
  }

  if (usedMode === "LOCAL") {
    var rows = targetRowKeys.length > 0
      ? consolidation.allRows.filter(function (r) { return targetRowKeys.indexOf(r.rowKey) >= 0; })
      : consolidation.allRows;
    rows.forEach(function (r) {
      descriptions[r.rowKey] = buildLocalConsolidatedDescription_(r, consolidation.student.name, consolidation.config);
    });
    if (includeFinalNote) {
      teacherFinalNote = buildLocalTeacherFinalNote_(consolidation);
    }
  }

  if (payload.saveToStudent) {
    handleUpdateStudentAttendance_({
      studentId: student.id,
      customDescriptions: descriptions,
      teacherFinalNote: includeFinalNote && teacherFinalNote ? teacherFinalNote : undefined
    }, auth);
  }

  return {
    ok: true,
    mode: usedMode,
    modelUsed: modelUsed,
    warning: warning,
    descriptions: descriptions,
    teacherFinalNote: teacherFinalNote || null
  };
}

function handleReviewSubmission_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var subId = strTrim_(payload.submissionId || payload.id);
  var sub = dbFindById_(SHEETS.STUDENT_SUBMISSIONS, subId);
  if (!sub) throw makeHttpError_(404, "Tugas murid tidak ditemukan.");
  var student = dbFindById_(SHEETS.STUDENTS, sub.studentId);
  if (!student) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "tugas murid");

  var status = strTrim_(payload.status).toUpperCase();
  if (["SUBMITTED", "REVIEWED", "NEEDS_REVISION"].indexOf(status) < 0) {
    throw makeHttpError_(400, "Status review harus SUBMITTED, REVIEWED, atau NEEDS_REVISION.");
  }

  return withScriptLock_(function () {
    var updated = dbUpdateById_(SHEETS.STUDENT_SUBMISSIONS, sub.id, {
      status: status,
      reviewerNote: strTrim_(payload.reviewerNote).slice(0, 1500),
      updatedAt: nowIso_()
    });
    recordAuditLog_({
      teacherId: student.teacherId,
      studentId: student.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "REVIEW_SUBMISSION",
      entityType: "StudentTaskSubmission",
      entityId: sub.id,
      summary: "Memeriksa tugas '" + sub.title + "' milik " + student.name + " → Status " + status + "."
    });
    return { ok: true, submission: updated };
  });
}

// ============================================================================
// MITRA DUDI
// ============================================================================

function handleListDudis_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var scopeTeacherId = actor.role === "ADMIN" ? strTrim_(payload && payload.teacherId) : actor.id;
  var q = strTrim_(payload && payload.q).toLowerCase();

  var dudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) {
    return scopeTeacherId ? d.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  var teacherById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { teacherById[t.id] = t; });
  var stuById = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { stuById[s.id] = s; });

  var plsByDudi = {};
  dbGetAll_(SHEETS.PLACEMENTS).forEach(function (p) {
    if (!plsByDudi[p.dudiId]) plsByDudi[p.dudiId] = [];
    plsByDudi[p.dudiId].push(p);
  });

  var objCountByDudi = {};
  var objToDudi = {};
  dbGetAll_(SHEETS.LEARNING_OBJECTIVES).forEach(function (o) {
    if (o.assessorRole === "INSTRUCTOR" && o.dudiId) {
      objCountByDudi[o.dudiId] = (objCountByDudi[o.dudiId] || 0) + 1;
      objToDudi[o.id] = o.dudiId;
    }
  });
  var assCountByDudi = {};
  dbGetAll_(SHEETS.ASSESSMENTS).forEach(function (a) {
    var did = objToDudi[a.learningObjectiveId];
    if (did) assCountByDudi[did] = (assCountByDudi[did] || 0) + 1;
  });

  var nowMs = Date.now();
  var finMap = getFinalizedStudentMap_();
  var items = dudis.map(function (d) {
    var pls = plsByDudi[d.id] || [];
    var stuList = [];
    var seen = {};
    var hasFin = false;
    pls.forEach(function (p) {
      var st = stuById[p.studentId];
      if (st && !seen[st.id]) {
        seen[st.id] = true;
        if (finMap[st.id]) hasFin = true;
        stuList.push({ id: st.id, nis: st.nis, name: st.name, className: st.className, rotationOrder: toInt_(p.rotationOrder, 1) });
      }
    });
    return {
      id: d.id,
      teacherId: d.teacherId,
      teacherName: teacherById[d.teacherId] ? teacherById[d.teacherId].name : "-",
      name: d.name,
      address: d.address || "",
      instructorName: d.instructorName,
      instructorContact: d.instructorContact || "",
      instructorSignatureUrl: d.instructorSignatureUrl || "",
      concentration: d.concentration || "",
      accessToken: d.accessToken,
      portalPath: "portal-dudi.html?token=" + encodeURIComponent(d.accessToken),
      pinCode: decryptPin_(d.pinCode),
      failedPinAttempts: toInt_(d.failedPinAttempts, 0),
      pinLockedUntil: d.pinLockedUntil || null,
      isLocked: Boolean(d.pinLockedUntil && new Date(d.pinLockedUntil).getTime() > nowMs),
      studentCount: stuList.length,
      students: stuList,
      objectiveCount: objCountByDudi[d.id] || 0,
      assessmentCount: assCountByDudi[d.id] || 0,
      hasFinalizedStudent: hasFin,
      updatedAt: d.updatedAt || d.createdAt
    };
  }).filter(function (d) {
    if (!q) return true;
    var hay = [d.name, d.address, d.instructorName, d.concentration, d.teacherName, d.accessToken].join(" ").toLowerCase();
    return hay.indexOf(q) >= 0;
  });

  var teachers = actor.role === "ADMIN"
    ? dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "TEACHER" && toBool_(t.isActive, true); })
        .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); })
        .map(function (t) { return { id: t.id, name: t.name, email: t.email }; })
    : [];

  return {
    dudis: items,
    teachers: teachers,
    concentrations: CONCENTRATION_OPTIONS,
    school: getGlobalSystemSettings_()
  };
}

function handleCreateDudi_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ownerTeacherId = resolveOwnerTeacherId_(actor, payload.teacherId);
  var name = strTrim_(payload.name);
  var instructorName = strTrim_(payload.instructorName);
  if (name.length < 2) throw makeHttpError_(400, "Nama Mitra DUDI wajib diisi.");
  if (instructorName.length < 2) throw makeHttpError_(400, "Nama Instruktur DUDI wajib diisi.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var id = generateId_("dudi");
    var pinPlain = /^\d{6}$/.test(strTrim_(payload.pinCode)) ? strTrim_(payload.pinCode) : generatePinCode_();
    var token = generateAccessToken_(name);
    var sigUrl = payload.instructorSignatureUrl
      ? persistImageValueToDrive_(payload.instructorSignatureUrl, "ttd_dudi_" + id + ".png", "signatures")
      : "";

    var created = dbInsert_(SHEETS.DUDI_PARTNERS, {
      id: id,
      teacherId: ownerTeacherId,
      name: name.slice(0, 140),
      address: strTrim_(payload.address).slice(0, 300),
      instructorName: instructorName.slice(0, 120),
      instructorContact: strTrim_(payload.instructorContact).slice(0, 60),
      instructorSignatureUrl: sigUrl,
      concentration: strTrim_(payload.concentration).slice(0, 120),
      accessToken: token,
      pinCode: encryptPin_(pinPlain),
      pinVersion: "1",
      failedPinAttempts: "0",
      pinLockedUntil: "",
      createdAt: now,
      updatedAt: now
    });

    recordAuditLog_({
      teacherId: ownerTeacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "CREATE_DUDI",
      entityType: "DudiPartner",
      entityId: id,
      summary: "Menambahkan Mitra DUDI: " + name + " (Instruktur: " + instructorName + ")."
    });

    return { ok: true, dudi: Object.assign({}, created, { pinCode: pinPlain }) };
  });
}

function handleUpdateDudi_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var dudiId = strTrim_(payload.dudiId || payload.id);
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");

  var name = strTrim_(payload.name || dudi.name);
  var instructorName = strTrim_(payload.instructorName || dudi.instructorName);
  if (name.length < 2 || instructorName.length < 2) {
    throw makeHttpError_(400, "Nama Mitra DUDI dan Nama Instruktur wajib diisi.");
  }

  return withScriptLock_(function () {
    var fresh = dbFindById_(SHEETS.DUDI_PARTNERS, dudi.id);
    var patch = {
      name: name.slice(0, 140),
      address: payload.hasOwnProperty("address") ? strTrim_(payload.address).slice(0, 300) : fresh.address,
      instructorName: instructorName.slice(0, 120),
      instructorContact: payload.hasOwnProperty("instructorContact") ? strTrim_(payload.instructorContact).slice(0, 60) : fresh.instructorContact,
      concentration: payload.hasOwnProperty("concentration") ? strTrim_(payload.concentration).slice(0, 120) : fresh.concentration,
      updatedAt: nowIso_()
    };
    if (payload.hasOwnProperty("instructorSignatureUrl")) {
      patch.instructorSignatureUrl = persistImageValueToDrive_(payload.instructorSignatureUrl, "ttd_dudi_" + dudi.id + ".png", "signatures");
    }
    if (payload.pinCode && strTrim_(payload.pinCode) !== "") {
      var p = strTrim_(payload.pinCode);
      if (!/^\d{6}$/.test(p)) throw makeHttpError_(400, "PIN DUDI wajib tepat 6 digit angka.");
      patch.pinCode = encryptPin_(p);
      patch.pinVersion = String(toInt_(fresh.pinVersion, 1) + 1);
      patch.failedPinAttempts = "0";
      patch.pinLockedUntil = "";
    }
    var updated = dbUpdateById_(SHEETS.DUDI_PARTNERS, dudi.id, patch);

    recordAuditLog_({
      teacherId: dudi.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "UPDATE_DUDI",
      entityType: "DudiPartner",
      entityId: dudi.id,
      summary: "Memperbarui profil Mitra DUDI: " + updated.name + "."
    });
    return { ok: true, dudi: Object.assign({}, updated, { pinCode: decryptPin_(updated.pinCode) }) };
  });
}

function cascadeDeleteDudis_(dudiIds) {
  var dSet = {};
  dudiIds.forEach(function (id) { dSet[id] = true; });

  var pls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return Boolean(dSet[p.dudiId]); });
  var plIds = {};
  pls.forEach(function (p) { plIds[p.id] = true; });

  var los = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) { return Boolean(dSet[o.dudiId]); });
  var loIds = {};
  los.forEach(function (o) { loIds[o.id] = true; });

  var asses = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return Boolean(plIds[a.placementId] || loIds[a.learningObjectiveId]); });
  var assIds = {};
  asses.forEach(function (a) { assIds[a.id] = true; });

  dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return Boolean(assIds[d.assessmentId]); });
  dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return Boolean(assIds[a.id]); });
  dbDeleteWhere_(SHEETS.INDICATORS, function (ind) { return Boolean(loIds[ind.learningObjectiveId]); });
  dbDeleteWhere_(SHEETS.LEARNING_OBJECTIVES, function (o) { return Boolean(loIds[o.id]); });
  dbDeleteWhere_(SHEETS.PLACEMENTS, function (p) { return Boolean(plIds[p.id]); });
  dbDeleteWhere_(SHEETS.TEACHING_MODULES, function (m) { return Boolean(dSet[m.dudiId]); });
  return dbDeleteWhere_(SHEETS.DUDI_PARTNERS, function (d) { return Boolean(dSet[d.id]); });
}

function handleDeleteDudi_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var dudiId = strTrim_(payload.dudiId || payload.id);
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");

  return withScriptLock_(function () {
    if (hasFinalizedStudentInDudi_(dudi.id)) {
      throw makeHttpError_(423, "Mitra DUDI ini memiliki murid yang rapornya sudah difinalisasi. Buka kunci finalisasi murid terkait terlebih dahulu.");
    }
    cascadeDeleteDudis_([dudi.id]);
    recordAuditLog_({
      teacherId: dudi.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DELETE_DUDI",
      entityType: "DudiPartner",
      entityId: dudi.id,
      summary: "Menghapus Mitra DUDI " + dudi.name + " beserta penempatan & rubrik khususnya."
    });
    return { ok: true, deletedId: dudi.id };
  });
}

function handleBulkDeleteDudis_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ids = Array.isArray(payload.dudiIds) ? payload.dudiIds.map(strTrim_).filter(Boolean) : [];
  if (ids.length === 0) throw makeHttpError_(400, "Pilih minimal 1 Mitra DUDI untuk dihapus.");

  return withScriptLock_(function () {
    var targets = [];
    var lockedNames = [];
    for (var i = 0; i < ids.length; i++) {
      var d = dbFindById_(SHEETS.DUDI_PARTNERS, ids[i]);
      if (!d) continue;
      assertOwnershipOrAdmin_(actor, d.teacherId, "Mitra DUDI");
      if (hasFinalizedStudentInDudi_(d.id)) lockedNames.push(d.name);
      targets.push(d);
    }
    if (lockedNames.length > 0) {
      throw makeHttpError_(423, "DUDI berikut memiliki murid yang sudah difinalisasi: " + lockedNames.slice(0, 5).join(", ") + ".");
    }
    var delCount = cascadeDeleteDudis_(targets.map(function (t) { return t.id; }));
    recordAuditLog_({
      teacherId: actor.id,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "BULK_DELETE_DUDIS",
      entityType: "DudiPartner",
      entityId: "",
      summary: "Menghapus massal " + delCount + " Mitra DUDI."
    });
    return { ok: true, deletedCount: delCount };
  });
}

function handleRegenerateDudi_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var dudiId = strTrim_(payload.dudiId || payload.id);
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");

  var mode = strTrim_(payload.mode || "PIN").toUpperCase();
  return withScriptLock_(function () {
    var fresh = dbFindById_(SHEETS.DUDI_PARTNERS, dudi.id);
    var patch = {
      failedPinAttempts: "0",
      pinLockedUntil: "",
      updatedAt: nowIso_()
    };
    var nextPin = decryptPin_(fresh.pinCode);
    var nextToken = fresh.accessToken;

    if (mode === "PIN" || mode === "BOTH") {
      nextPin = /^\d{6}$/.test(strTrim_(payload.customPin)) ? strTrim_(payload.customPin) : generatePinCode_();
      patch.pinCode = encryptPin_(nextPin);
      patch.pinVersion = String(toInt_(fresh.pinVersion, 1) + 1);
    }
    if (mode === "TOKEN" || mode === "BOTH") {
      nextToken = generateAccessToken_(fresh.name);
      patch.accessToken = nextToken;
      patch.pinVersion = String(toInt_(fresh.pinVersion, 1) + 1);
    }

    dbUpdateById_(SHEETS.DUDI_PARTNERS, dudi.id, patch);
    recordAuditLog_({
      teacherId: dudi.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "REGENERATE_DUDI_" + mode,
      entityType: "DudiPartner",
      entityId: dudi.id,
      summary: "Aksi keamanan Portal DUDI (" + mode + ") untuk " + dudi.name + "."
    });
    return {
      ok: true,
      dudiId: dudi.id,
      accessToken: nextToken,
      pinCode: nextPin,
      portalPath: "portal-dudi.html?token=" + encodeURIComponent(nextToken)
    };
  });
}

function handleImportDudis_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var ownerTeacherId = resolveOwnerTeacherId_(actor, payload.teacherId);
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) throw makeHttpError_(400, "Tidak ada baris data DUDI untuk diimpor.");
  if (rows.length > 300) throw makeHttpError_(400, "Maksimal 300 baris DUDI per impor.");

  return withScriptLock_(function () {
    var now = nowIso_();
    var existing = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) { return d.teacherId === ownerTeacherId; });
    var byKey = {};
    existing.forEach(function (d) { byKey[normalizeDudiNameKey_(d.name)] = d; });

    var created = 0, updated = 0, skipped = 0;
    var toInsert = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      var name = strTrim_(r.name);
      var inst = strTrim_(r.instructorName) || "Instruktur DUDI";
      if (name.length < 2) { skipped++; continue; }
      var key = normalizeDudiNameKey_(name);
      if (byKey[key]) {
        dbUpdateById_(SHEETS.DUDI_PARTNERS, byKey[key].id, {
          address: strTrim_(r.address).slice(0, 300) || byKey[key].address,
          instructorName: inst.slice(0, 120),
          instructorContact: strTrim_(r.instructorContact).slice(0, 60) || byKey[key].instructorContact,
          concentration: strTrim_(r.concentration).slice(0, 120) || byKey[key].concentration,
          updatedAt: now
        });
        updated++;
      } else {
        var rec = {
          id: generateId_("dudi"),
          teacherId: ownerTeacherId,
          name: name.slice(0, 140),
          address: strTrim_(r.address).slice(0, 300),
          instructorName: inst.slice(0, 120),
          instructorContact: strTrim_(r.instructorContact).slice(0, 60),
          instructorSignatureUrl: "",
          concentration: strTrim_(r.concentration).slice(0, 120),
          accessToken: generateAccessToken_(name),
          pinCode: encryptPin_(generatePinCode_()),
          pinVersion: "1",
          failedPinAttempts: "0",
          pinLockedUntil: "",
          createdAt: now,
          updatedAt: now
        };
        toInsert.push(rec);
        byKey[key] = rec;
        created++;
      }
    }
    if (toInsert.length > 0) dbInsertMany_(SHEETS.DUDI_PARTNERS, toInsert);
    recordAuditLog_({
      teacherId: ownerTeacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "IMPORT_DUDIS",
      entityType: "DudiPartner",
      entityId: "",
      summary: "Impor Excel Mitra DUDI: " + created + " baru, " + updated + " diperbarui, " + skipped + " dilewati."
    });
    return { ok: true, created: created, updated: updated, skipped: skipped };
  });
}
