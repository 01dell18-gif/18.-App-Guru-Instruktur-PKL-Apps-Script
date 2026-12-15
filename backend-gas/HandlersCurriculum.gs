/**
 * Handler Kurikulum & Pelaporan:
 * Rubrik TP & 28 Preset (Load/Sync), Modul Ajar PKL 6 Bulan (Lokal & AI Gemini),
 * Direktori Portal, Laporan Cetak (Rapor/Observasi/Rubrik DUDI/Modul/Portofolio),
 * Konversi Gambar Drive ke Base64 untuk Word (.doc), & Upload File Drive.
 */

// ============================================================================
// RUBRIK TUJUAN PEMBELAJARAN & 28 PRESET
// ============================================================================

function handleGetPresets_(auth) {
  requireTeacher_(auth.token);
  var list = PRESET_IDS.map(function (id) {
    var p = RUBRIC_PRESETS[id];
    var totalInds = 0;
    var instCount = 0;
    var teachCount = 0;
    (p.objectives || []).forEach(function (o) {
      totalInds += (o.indicators || []).length;
      if (o.assessorRole === "INSTRUCTOR") instCount++;
      else teachCount++;
    });
    return {
      id: p.id,
      name: p.shortTitle || p.label || p.id,
      label: p.label || p.shortTitle || p.id,
      programKeahlian: p.programKeahlian,
      concentration: p.concentration,
      dudiCategory: p.dudiSector || p.category || "",
      summary: p.sourceNote || p.label || "",
      pageRef: p.pageRef || "",
      instructorTpCount: instCount,
      teacherTpCount: teachCount,
      totalIndicators: totalInds,
      objectives: (p.objectives || []).map(function (o) {
        return {
          title: o.title,
          assessorRole: o.assessorRole,
          weight: o.weight,
          indicatorCount: (o.indicators || []).length
        };
      })
    };
  });
  return {
    presets: list,
    concentrations: CONCENTRATION_OPTIONS
  };
}

function handleListRubrics_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var scopeTeacherId = actor.role === "ADMIN" ? strTrim_(payload && payload.teacherId) : actor.id;

  var dudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) {
    return scopeTeacherId ? d.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  var objectives = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
    return scopeTeacherId ? o.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) {
    var d = toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0);
    return d !== 0 ? d : String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
  });

  var allInds = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allInds.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });

  var assCountByLo = {};
  var finalizedByLo = {};
  var finMap = getFinalizedStudentMap_();
  dbGetAll_(SHEETS.ASSESSMENTS).forEach(function (a) {
    assCountByLo[a.learningObjectiveId] = (assCountByLo[a.learningObjectiveId] || 0) + 1;
    if (finMap[a.studentId]) finalizedByLo[a.learningObjectiveId] = true;
  });

  var dudiById = {};
  dudis.forEach(function (d) { dudiById[d.id] = d; });
  var teacherById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { teacherById[t.id] = t; });

  var stuById = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { stuById[s.id] = s; });
  var stuConcsByDudi = {};
  var stuCountByDudi = {};
  dbGetAll_(SHEETS.PLACEMENTS).forEach(function (p) {
    var st = stuById[p.studentId];
    if (!st) return;
    if (!stuConcsByDudi[p.dudiId]) stuConcsByDudi[p.dudiId] = [];
    if (st.concentration && stuConcsByDudi[p.dudiId].indexOf(st.concentration) < 0) {
      stuConcsByDudi[p.dudiId].push(st.concentration);
    }
    if (!stuCountByDudi[p.dudiId]) stuCountByDudi[p.dudiId] = {};
    stuCountByDudi[p.dudiId][st.id] = true;
  });

  var mappedObjectives = objectives.map(function (o) {
    var inds = (indsByLo[o.id] || []).map(function (ind) {
      return {
        id: ind.id,
        category: ind.category || "",
        description: ind.description,
        orderIndex: toInt_(ind.orderIndex, 0)
      };
    });
    return {
      id: o.id,
      teacherId: o.teacherId,
      teacherName: teacherById[o.teacherId] ? teacherById[o.teacherId].name : "-",
      dudiId: o.dudiId || null,
      dudiName: o.dudiId && dudiById[o.dudiId] ? dudiById[o.dudiId].name : null,
      templateGroup: o.templateGroup || null,
      concentration: o.concentration || "",
      title: o.title,
      description: o.description || "",
      assessorRole: o.assessorRole,
      defaultFollowUp: o.defaultFollowUp || "",
      weight: toFloat_(o.weight, 1) || 1,
      orderIndex: toInt_(o.orderIndex, 0),
      indicators: inds,
      assessmentCount: assCountByLo[o.id] || 0,
      hasFinalizedAssessment: Boolean(finalizedByLo[o.id])
    };
  });

  var mappedDudis = dudis.map(function (d) {
    var instObjs = mappedObjectives.filter(function (o) { return o.dudiId === d.id && o.assessorRole === "INSTRUCTOR"; });
    var resolved = resolveDudiDisplayConcentration_(d, instObjs, stuConcsByDudi[d.id] || []);
    return {
      id: d.id,
      teacherId: d.teacherId,
      teacherName: teacherById[d.teacherId] ? teacherById[d.teacherId].name : "-",
      name: d.name,
      instructorName: d.instructorName,
      concentration: d.concentration || "",
      resolvedConcentration: resolved.concentration,
      sectorLabel: resolved.sectorLabel,
      studentCount: Object.keys(stuCountByDudi[d.id] || {}).length,
      instructorObjectives: instObjs
    };
  });

  var teachers = actor.role === "ADMIN"
    ? dbFilter_(SHEETS.TEACHERS, function (t) { return t.role === "TEACHER" && toBool_(t.isActive, true); })
        .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); })
        .map(function (t) { return { id: t.id, name: t.name, email: t.email }; })
    : [];

  return {
    dudis: mappedDudis,
    objectives: mappedObjectives,
    teacherObjectives: mappedObjectives.filter(function (o) { return o.assessorRole === "TEACHER"; }),
    teachers: teachers,
    concentrations: CONCENTRATION_OPTIONS,
    presetsCount: PRESET_IDS.length
  };
}

function handleCreateRubric_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var assessorRole = strTrim_(payload.assessorRole).toUpperCase() === "TEACHER" ? "TEACHER" : "INSTRUCTOR";
  var dudiId = strTrim_(payload.dudiId);
  var ownerTeacherId;

  if (dudiId) {
    var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
    if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
    assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");
    ownerTeacherId = dudi.teacherId;
  } else {
    if (assessorRole === "INSTRUCTOR") {
      throw makeHttpError_(400, "TP Instruktur DUDI wajib ditautkan ke salah satu Mitra DUDI.");
    }
    ownerTeacherId = resolveOwnerTeacherId_(actor, payload.teacherId);
  }

  var title = strTrim_(payload.title);
  if (title.length < 3) throw makeHttpError_(400, "Judul Tujuan Pembelajaran minimal 3 karakter.");
  var rawInds = Array.isArray(payload.indicators) ? payload.indicators : [];
  var cleanInds = rawInds
    .map(function (ind) {
      return {
        category: strTrim_(ind && ind.category).slice(0, 120),
        description: strTrim_(ind && ind.description).slice(0, 400)
      };
    })
    .filter(function (ind) { return ind.description.length >= 2; });
  if (cleanInds.length === 0) throw makeHttpError_(400, "Minimal 1 indikator unjuk kerja wajib diisi.");

  return withScriptLock_(function () {
    var existingLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
      return o.teacherId === ownerTeacherId && o.assessorRole === assessorRole && (dudiId ? o.dudiId === dudiId : !o.dudiId);
    });
    var nextOrder = existingLos.length + 1;
    var now = nowIso_();
    var loId = generateId_("tp");
    var weight = toFloat_(payload.weight, 1);
    if (!weight || weight < 0.1 || weight > 100) weight = 1;

    var created = dbInsert_(SHEETS.LEARNING_OBJECTIVES, {
      id: loId,
      teacherId: ownerTeacherId,
      dudiId: dudiId || "",
      templateGroup: strTrim_(payload.templateGroup).slice(0, 80),
      concentration: strTrim_(payload.concentration).slice(0, 120),
      title: title.slice(0, 260),
      description: strTrim_(payload.description).slice(0, 1000),
      assessorRole: assessorRole,
      defaultFollowUp: strTrim_(payload.defaultFollowUp).slice(0, 1000),
      weight: String(weight),
      orderIndex: String(payload.orderIndex ? toInt_(payload.orderIndex, nextOrder) : nextOrder),
      createdAt: now,
      updatedAt: now
    });

    var indRecs = cleanInds.map(function (ind, idx) {
      return {
        id: generateId_("ind"),
        learningObjectiveId: loId,
        category: ind.category,
        description: ind.description,
        orderIndex: String(idx + 1),
        createdAt: now
      };
    });
    dbInsertMany_(SHEETS.INDICATORS, indRecs);

    recordAuditLog_({
      teacherId: ownerTeacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "CREATE_RUBRIC",
      entityType: "LearningObjective",
      entityId: loId,
      summary: "Menambahkan TP (" + assessorRole + "): " + title.slice(0, 80) + " (" + indRecs.length + " indikator)."
    });

    return { ok: true, objective: Object.assign({}, created, { indicators: indRecs }) };
  });
}

function handleUpdateRubric_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var loId = strTrim_(payload.objectiveId || payload.id);
  var lo = dbFindById_(SHEETS.LEARNING_OBJECTIVES, loId);
  if (!lo) throw makeHttpError_(404, "Tujuan Pembelajaran tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, lo.teacherId, "Tujuan Pembelajaran");

  var title = strTrim_(payload.title || lo.title);
  if (title.length < 3) throw makeHttpError_(400, "Judul Tujuan Pembelajaran minimal 3 karakter.");

  return withScriptLock_(function () {
    var hasFinalized = hasFinalizedAssessmentForObjective_(lo.id);
    var rawInds = Array.isArray(payload.indicators) ? payload.indicators : null;
    if (hasFinalized && rawInds !== null) {
      throw makeHttpError_(423, "TP ini sudah dipakai pada rapor murid yang difinalisasi. Buka kunci finalisasi murid terkait sebelum mengubah susunan indikator.");
    }

    var now = nowIso_();
    var weight = payload.hasOwnProperty("weight") ? toFloat_(payload.weight, 1) : toFloat_(lo.weight, 1);
    if (!weight || weight < 0.1 || weight > 100) weight = 1;

    var patch = {
      title: title.slice(0, 260),
      description: payload.hasOwnProperty("description") ? strTrim_(payload.description).slice(0, 1000) : lo.description,
      concentration: payload.hasOwnProperty("concentration") ? strTrim_(payload.concentration).slice(0, 120) : lo.concentration,
      defaultFollowUp: payload.hasOwnProperty("defaultFollowUp") ? strTrim_(payload.defaultFollowUp).slice(0, 1000) : lo.defaultFollowUp,
      weight: String(weight),
      orderIndex: payload.hasOwnProperty("orderIndex") ? String(toInt_(payload.orderIndex, toInt_(lo.orderIndex, 1))) : lo.orderIndex,
      updatedAt: now
    };
    dbUpdateById_(SHEETS.LEARNING_OBJECTIVES, lo.id, patch);

    if (rawInds !== null) {
      var cleanInds = rawInds
        .map(function (ind) {
          return {
            id: strTrim_(ind && ind.id),
            category: strTrim_(ind && ind.category).slice(0, 120),
            description: strTrim_(ind && ind.description).slice(0, 400)
          };
        })
        .filter(function (ind) { return ind.description.length >= 2; });
      if (cleanInds.length === 0) throw makeHttpError_(400, "Minimal 1 indikator wajib ada.");

      var oldInds = dbFilter_(SHEETS.INDICATORS, function (ind) { return ind.learningObjectiveId === lo.id; });
      var oldById = {};
      oldInds.forEach(function (ind) { oldById[ind.id] = ind; });
      var keepIds = {};

      var allInds = dbGetAll_(SHEETS.INDICATORS).filter(function (ind) { return ind.learningObjectiveId !== lo.id; });
      cleanInds.forEach(function (ind, idx) {
        var useId = ind.id && oldById[ind.id] ? ind.id : generateId_("ind");
        keepIds[useId] = true;
        allInds.push({
          id: useId,
          learningObjectiveId: lo.id,
          category: ind.category,
          description: ind.description,
          orderIndex: String(idx + 1),
          createdAt: (oldById[useId] && oldById[useId].createdAt) || now
        });
      });
      dbReplaceAllRows_(SHEETS.INDICATORS, allInds);

      // Hapus AssessmentDetails dari indikator yang dihapus lalu rekalkulasi skor
      var removedIds = {};
      oldInds.forEach(function (ind) { if (!keepIds[ind.id]) removedIds[ind.id] = true; });
      if (Object.keys(removedIds).length > 0) {
        dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return Boolean(removedIds[d.indicatorId]); });
      }
      recalculateAssessmentsForObjective_(lo.id);
    }

    recordAuditLog_({
      teacherId: lo.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "UPDATE_RUBRIC",
      entityType: "LearningObjective",
      entityId: lo.id,
      summary: "Memperbarui TP: " + title.slice(0, 80) + "."
    });
    return { ok: true, objectiveId: lo.id };
  });
}

function handleDeleteRubric_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var loId = strTrim_(payload.objectiveId || payload.id);
  var lo = dbFindById_(SHEETS.LEARNING_OBJECTIVES, loId);
  if (!lo) throw makeHttpError_(404, "Tujuan Pembelajaran tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, lo.teacherId, "Tujuan Pembelajaran");

  return withScriptLock_(function () {
    if (hasFinalizedAssessmentForObjective_(lo.id)) {
      throw makeHttpError_(423, "TP ini sudah digunakan pada rapor murid yang difinalisasi dan tidak dapat dihapus.");
    }
    var asses = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return a.learningObjectiveId === lo.id; });
    var assIds = {};
    asses.forEach(function (a) { assIds[a.id] = true; });
    dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return Boolean(assIds[d.assessmentId]); });
    dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return a.learningObjectiveId === lo.id; });
    dbDeleteWhere_(SHEETS.INDICATORS, function (ind) { return ind.learningObjectiveId === lo.id; });
    dbDeleteWhere_(SHEETS.LEARNING_OBJECTIVES, function (o) { return o.id === lo.id; });

    recordAuditLog_({
      teacherId: lo.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DELETE_RUBRIC",
      entityType: "LearningObjective",
      entityId: lo.id,
      summary: "Menghapus TP: " + lo.title.slice(0, 80) + "."
    });
    return { ok: true, deletedId: lo.id };
  });
}

function handleLoadPreset_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var presetId = strTrim_(payload.presetId);
  var preset = RUBRIC_PRESETS[presetId];
  if (!preset) throw makeHttpError_(404, "Preset rubrik tidak ditemukan: " + presetId);

  var dudiId = strTrim_(payload.dudiId);
  var includeInstructor = payload.includeInstructor !== false;
  var includeTeacher = payload.includeTeacher !== false;
  var replaceExisting = Boolean(payload.replaceExisting);

  var ownerTeacherId;
  var dudi = null;
  if (dudiId) {
    dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
    if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
    assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");
    ownerTeacherId = dudi.teacherId;
  } else {
    ownerTeacherId = resolveOwnerTeacherId_(actor, payload.teacherId);
  }

  if (includeInstructor && !dudi) {
    throw makeHttpError_(400, "Pilih Mitra DUDI tujuan untuk memuat TP Instruktur DUDI.");
  }

  return withScriptLock_(function () {
    var now = nowIso_();
    var presetConcKey = normalizeConcentrationKey_(preset.concentration);

    if (replaceExisting && dudi && includeInstructor) {
      var oldInstLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
        return o.dudiId === dudi.id && o.assessorRole === "INSTRUCTOR";
      });
      for (var k = 0; k < oldInstLos.length; k++) {
        if (hasFinalizedAssessmentForObjective_(oldInstLos[k].id)) {
          throw makeHttpError_(423, "Tidak dapat menimpa rubrik DUDI ini karena sudah ada murid yang rapornya difinalisasi.");
        }
      }
      var oldIds = {};
      oldInstLos.forEach(function (o) { oldIds[o.id] = true; });
      var oldAss = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return Boolean(oldIds[a.learningObjectiveId]); });
      var oldAssIds = {};
      oldAss.forEach(function (a) { oldAssIds[a.id] = true; });
      dbDeleteWhere_(SHEETS.ASSESSMENT_DETAILS, function (d) { return Boolean(oldAssIds[d.assessmentId]); });
      dbDeleteWhere_(SHEETS.ASSESSMENTS, function (a) { return Boolean(oldIds[a.learningObjectiveId]); });
      dbDeleteWhere_(SHEETS.INDICATORS, function (ind) { return Boolean(oldIds[ind.learningObjectiveId]); });
      dbDeleteWhere_(SHEETS.LEARNING_OBJECTIVES, function (o) { return Boolean(oldIds[o.id]); });
    }

    var existingAll = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) { return o.teacherId === ownerTeacherId; });
    var createdLos = [];
    var createdInds = [];
    var skippedCount = 0;

    (preset.objectives || []).forEach(function (tpl, idx) {
      var isInst = tpl.assessorRole === "INSTRUCTOR";
      if (isInst && !includeInstructor) return;
      if (!isInst && !includeTeacher) return;

      var targetDudiId = isInst ? dudi.id : "";
      var tplTitleKey = strTrim_(tpl.title).toLowerCase();

      // INVARIAN KRITIS: Deduplikasi TP GURU (dudiId = "") WAJIB cek concentration!
      var exists = existingAll.some(function (o) {
        if (o.assessorRole !== tpl.assessorRole) return false;
        if (strTrim_(o.title).toLowerCase() !== tplTitleKey) return false;
        if (isInst) return o.dudiId === targetDudiId;
        return !o.dudiId && normalizeConcentrationKey_(o.concentration) === presetConcKey;
      });
      if (exists) {
        skippedCount++;
        return;
      }

      var loId = generateId_("tp");
      var loRec = {
        id: loId,
        teacherId: ownerTeacherId,
        dudiId: targetDudiId,
        templateGroup: preset.id,
        concentration: preset.concentration,
        title: tpl.title,
        description: tpl.description || "",
        assessorRole: tpl.assessorRole,
        defaultFollowUp: tpl.defaultFollowUp || "",
        weight: String(tpl.weight || 1),
        orderIndex: String(idx + 1),
        createdAt: now,
        updatedAt: now
      };
      createdLos.push(loRec);
      existingAll.push(loRec);

      (tpl.indicators || []).forEach(function (ind, iIdx) {
        createdInds.push({
          id: generateId_("ind"),
          learningObjectiveId: loId,
          category: ind.category || "",
          description: ind.description,
          orderIndex: String(iIdx + 1),
          createdAt: now
        });
      });
    });

    if (createdLos.length > 0) dbInsertMany_(SHEETS.LEARNING_OBJECTIVES, createdLos);
    if (createdInds.length > 0) dbInsertMany_(SHEETS.INDICATORS, createdInds);

    // Jika DUDI belum memiliki konsentrasi, otomatis set ke konsentrasi preset
    if (dudi && !strTrim_(dudi.concentration)) {
      dbUpdateById_(SHEETS.DUDI_PARTNERS, dudi.id, { concentration: preset.concentration, updatedAt: now });
    }

    var presetDisplayName = preset.shortTitle || preset.label || preset.id;
    recordAuditLog_({
      teacherId: ownerTeacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "LOAD_PRESET",
      entityType: "LearningObjective",
      entityId: dudi ? dudi.id : preset.id,
      summary: "Memuat preset '" + presetDisplayName + "'" + (dudi ? " ke " + dudi.name : "") + ": " + createdLos.length + " TP baru, " + createdInds.length + " indikator (" + skippedCount + " sudah ada)."
    });

    return {
      ok: true,
      presetName: presetDisplayName,
      createdObjectives: createdLos.length,
      createdIndicators: createdInds.length,
      skippedObjectives: skippedCount
    };
  });
}

function handleSyncPreset_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var presetId = strTrim_(payload.presetId);
  var preset = RUBRIC_PRESETS[presetId];
  if (!preset) throw makeHttpError_(404, "Preset tidak ditemukan: " + presetId);

  var dudiId = strTrim_(payload.dudiId);
  var ownerTeacherId = dudiId
    ? (function () {
        var d = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
        if (!d) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
        assertOwnershipOrAdmin_(actor, d.teacherId, "Mitra DUDI");
        return d.teacherId;
      })()
    : resolveOwnerTeacherId_(actor, payload.teacherId);

  return withScriptLock_(function () {
    var now = nowIso_();
    var presetConcKey = normalizeConcentrationKey_(preset.concentration);
    var teacherLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) { return o.teacherId === ownerTeacherId; });
    var updatedObjectives = 0;
    var addedIndicators = 0;

    (preset.objectives || []).forEach(function (tpl) {
      var isInst = tpl.assessorRole === "INSTRUCTOR";
      if (isInst && !dudiId) return;

      var targetLo = teacherLos.find(function (o) {
        if (o.assessorRole !== tpl.assessorRole) return false;
        if (strTrim_(o.title).toLowerCase() !== strTrim_(tpl.title).toLowerCase()) return false;
        if (isInst) return o.dudiId === dudiId;
        return !o.dudiId && normalizeConcentrationKey_(o.concentration) === presetConcKey;
      });
      if (!targetLo) return;
      if (hasFinalizedAssessmentForObjective_(targetLo.id)) return;

      var currentInds = dbFilter_(SHEETS.INDICATORS, function (ind) { return ind.learningObjectiveId === targetLo.id; });
      var existingDescSet = {};
      currentInds.forEach(function (ind) { existingDescSet[strTrim_(ind.description).toLowerCase()] = true; });

      var nextOrder = currentInds.length;
      var newInds = [];
      (tpl.indicators || []).forEach(function (tplInd) {
        var dk = strTrim_(tplInd.description).toLowerCase();
        if (!existingDescSet[dk]) {
          nextOrder++;
          newInds.push({
            id: generateId_("ind"),
            learningObjectiveId: targetLo.id,
            category: tplInd.category || "",
            description: tplInd.description,
            orderIndex: String(nextOrder),
            createdAt: now
          });
          existingDescSet[dk] = true;
        }
      });

      if (newInds.length > 0) {
        dbInsertMany_(SHEETS.INDICATORS, newInds);
        addedIndicators += newInds.length;
        updatedObjectives++;
        dbUpdateById_(SHEETS.LEARNING_OBJECTIVES, targetLo.id, {
          templateGroup: preset.id,
          defaultFollowUp: tpl.defaultFollowUp || targetLo.defaultFollowUp,
          updatedAt: now
        });
      }
    });

    var presetDisplayName = preset.shortTitle || preset.label || preset.id;
    recordAuditLog_({
      teacherId: ownerTeacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "SYNC_PRESET",
      entityType: "LearningObjective",
      entityId: dudiId || preset.id,
      summary: "Sinkronisasi/Upgrade preset '" + presetDisplayName + "': " + updatedObjectives + " TP diperbarui, +" + addedIndicators + " indikator baru."
    });

    return { ok: true, updatedObjectives: updatedObjectives, addedIndicators: addedIndicators };
  });
}

function handleDuplicateRubricToDudi_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var sourceLoId = strTrim_(payload.objectiveId);
  var targetDudiId = strTrim_(payload.targetDudiId);
  var srcLo = dbFindById_(SHEETS.LEARNING_OBJECTIVES, sourceLoId);
  if (!srcLo || srcLo.assessorRole !== "INSTRUCTOR") throw makeHttpError_(404, "TP Instruktur sumber tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, srcLo.teacherId, "Tujuan Pembelajaran");

  var targetDudi = dbFindById_(SHEETS.DUDI_PARTNERS, targetDudiId);
  if (!targetDudi) throw makeHttpError_(404, "Mitra DUDI tujuan tidak ditemukan.");
  if (targetDudi.teacherId !== srcLo.teacherId) {
    throw makeHttpError_(400, "DUDI tujuan harus milik Guru Pembimbing yang sama.");
  }

  return withScriptLock_(function () {
    var srcInds = dbFilter_(SHEETS.INDICATORS, function (ind) { return ind.learningObjectiveId === srcLo.id; })
      .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
    var existingLos = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
      return o.dudiId === targetDudi.id && o.assessorRole === "INSTRUCTOR";
    });
    var now = nowIso_();
    var newLoId = generateId_("tp");
    dbInsert_(SHEETS.LEARNING_OBJECTIVES, {
      id: newLoId,
      teacherId: targetDudi.teacherId,
      dudiId: targetDudi.id,
      templateGroup: srcLo.templateGroup || "",
      concentration: srcLo.concentration || targetDudi.concentration || "",
      title: srcLo.title,
      description: srcLo.description || "",
      assessorRole: "INSTRUCTOR",
      defaultFollowUp: srcLo.defaultFollowUp || "",
      weight: srcLo.weight || "1",
      orderIndex: String(existingLos.length + 1),
      createdAt: now,
      updatedAt: now
    });
    var clonedInds = srcInds.map(function (ind, idx) {
      return {
        id: generateId_("ind"),
        learningObjectiveId: newLoId,
        category: ind.category || "",
        description: ind.description,
        orderIndex: String(idx + 1),
        createdAt: now
      };
    });
    if (clonedInds.length > 0) dbInsertMany_(SHEETS.INDICATORS, clonedInds);
    recordAuditLog_({
      teacherId: targetDudi.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DUPLICATE_RUBRIC",
      entityType: "LearningObjective",
      entityId: newLoId,
      summary: "Menyalin TP '" + srcLo.title.slice(0, 60) + "' ke DUDI " + targetDudi.name + "."
    });
    return { ok: true, objectiveId: newLoId, indicatorCount: clonedInds.length };
  });
}

// ============================================================================
// MODUL AJAR PKL 6 BULAN (LOKAL & AI GEMINI)
// ============================================================================

function handleListModules_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var scopeTeacherId = actor.role === "ADMIN" ? strTrim_(payload && payload.teacherId) : actor.id;

  var modules = dbFilter_(SHEETS.TEACHING_MODULES, function (m) {
    return scopeTeacherId ? m.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) {
    return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
  });

  var dudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) {
    return scopeTeacherId ? d.teacherId === scopeTeacherId : true;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  var dudiById = {};
  dbGetAll_(SHEETS.DUDI_PARTNERS).forEach(function (d) { dudiById[d.id] = d; });
  var teacherById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { teacherById[t.id] = t; });
  var aiCfg = getEffectiveAiConfig_();

  return {
    modules: modules.map(function (m) {
      var d = dudiById[m.dudiId] || {};
      var t = teacherById[m.teacherId] || {};
      return {
        id: m.id,
        teacherId: m.teacherId,
        teacherName: t.name || "-",
        dudiId: m.dudiId,
        dudiName: d.name || "-",
        instructorName: d.instructorName || "-",
        title: m.title,
        programKeahlian: m.programKeahlian,
        concentration: m.concentration,
        phase: m.phase || "Fase F",
        classSemester: m.classSemester || "XII / Gasal-Genap",
        duration: m.duration || "6 Bulan / 24 Minggu",
        sourceMode: m.sourceMode || "TEMPLATE",
        aiModelUsed: m.aiModelUsed || "",
        updatedAt: m.updatedAt || m.createdAt
      };
    }),
    dudis: dudis.map(function (d) {
      return {
        id: d.id,
        teacherId: d.teacherId,
        name: d.name,
        address: d.address || "",
        instructorName: d.instructorName,
        concentration: d.concentration || ""
      };
    }),
    concentrations: CONCENTRATION_OPTIONS,
    profilLulusanOptions: PROFIL_LULUSAN_OPTIONS,
    aiConfigured: Boolean(aiCfg.apiKey),
    aiModel: aiCfg.model,
    school: getGlobalSystemSettings_()
  };
}

function handleGetModule_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var modId = strTrim_(payload.moduleId || payload.id);
  var mod = dbFindById_(SHEETS.TEACHING_MODULES, modId);
  if (!mod) throw makeHttpError_(404, "Modul Ajar tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, mod.teacherId, "Modul Ajar");

  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, mod.dudiId);
  var teacher = dbFindById_(SHEETS.TEACHERS, mod.teacherId);
  var sys = getGlobalSystemSettings_();
  var cfg = getTeacherConfigOrDefault_(mod.teacherId);

  return {
    module: {
      id: mod.id,
      teacherId: mod.teacherId,
      dudiId: mod.dudiId,
      title: mod.title,
      programKeahlian: mod.programKeahlian,
      concentration: mod.concentration,
      phase: mod.phase || "Fase F",
      classSemester: mod.classSemester || "XII / Gasal-Genap",
      duration: mod.duration || "6 Bulan / 24 Minggu",
      sourceMode: mod.sourceMode || "TEMPLATE",
      aiModelUsed: mod.aiModelUsed || "",
      objectiveIds: (function () { try { return JSON.parse(mod.objectiveIdsJson || "[]"); } catch (e) { return []; } })(),
      content: parseJsonObjectSafe_(mod.contentJson, {}),
      createdAt: mod.createdAt,
      updatedAt: mod.updatedAt
    },
    dudi: dudi ? {
      id: dudi.id,
      name: dudi.name,
      address: dudi.address || "",
      instructorName: dudi.instructorName,
      instructorContact: dudi.instructorContact || "",
      instructorSignatureUrl: dudi.instructorSignatureUrl || "",
      concentration: dudi.concentration || ""
    } : null,
    teacher: teacher ? sanitizeTeacherPublic_(teacher) : null,
    school: sys,
    config: cfg
  };
}

function buildModuleContextFromDb_(dudi, payload) {
  var ownerTeacher = dbFindById_(SHEETS.TEACHERS, dudi.teacherId);
  var sys = getGlobalSystemSettings_();
  var cfg = getTeacherConfigOrDefault_(dudi.teacherId);

  var allObjectives = dbGetAll_(SHEETS.LEARNING_OBJECTIVES);
  var allInds = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allInds.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });

  var pls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.dudiId === dudi.id; });
  var stuById = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { stuById[s.id] = s; });
  var placedConcs = [];
  var jobTitles = [];
  pls.forEach(function (p) {
    var st = stuById[p.studentId];
    if (st && st.concentration && placedConcs.indexOf(st.concentration) < 0) placedConcs.push(st.concentration);
    if (strTrim_(p.jobTitle) && jobTitles.indexOf(strTrim_(p.jobTitle)) < 0) jobTitles.push(strTrim_(p.jobTitle));
  });

  var instLos = allObjectives
    .filter(function (o) { return o.dudiId === dudi.id && o.assessorRole === "INSTRUCTOR"; })
    .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  var teachLos = matchTeacherObjectivesForDudi_(dudi, instLos, placedConcs, allObjectives)
    .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var combinedLos = instLos.concat(teachLos);
  var resolved = resolveDudiDisplayConcentration_(dudi, instLos, placedConcs);
  var concentration = strTrim_(payload.concentration) || resolved.concentration || dudi.concentration || "Konsentrasi Keahlian SMK";
  var programKeahlian = resolveProgramKeahlian_(payload.programKeahlian, concentration);

  var objectivesWithInds = combinedLos.map(function (o) {
    return {
      id: o.id,
      title: o.title,
      assessorRole: o.assessorRole,
      weight: toFloat_(o.weight, 1) || 1,
      defaultFollowUp: o.defaultFollowUp || "",
      indicators: (indsByLo[o.id] || []).map(function (ind) {
        return { category: ind.category || "", description: ind.description };
      })
    };
  });

  return {
    dudiId: dudi.id,
    dudiName: dudi.name,
    dudiAddress: dudi.address || "",
    instructorName: dudi.instructorName,
    teacherId: dudi.teacherId,
    teacherName: ownerTeacher ? ownerTeacher.name : "Guru Pembimbing",
    teacherNip: ownerTeacher ? (ownerTeacher.nip || "") : "",
    schoolName: sys.schoolName,
    schoolAddress: sys.schoolAddress,
    headmasterName: sys.headmasterName,
    headmasterNip: sys.headmasterNip,
    concentration: concentration,
    programKeahlian: programKeahlian,
    phase: strTrim_(payload.phase) || "Fase F",
    classSemester: strTrim_(payload.classSemester) || "XII / Gasal-Genap",
    duration: strTrim_(payload.duration) || "6 Bulan / 24 Minggu",
    kkm: cfg.minPassingScore,
    jobTitles: jobTitles,
    customTitle: strTrim_(payload.customTitle),
    focusTopic: strTrim_(payload.focusTopic),
    objectives: objectivesWithInds,
    objectiveIds: combinedLos.map(function (o) { return o.id; })
  };
}

function handleGenerateModule_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var dudiId = strTrim_(payload.dudiId);
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");

  var ctx = buildModuleContextFromDb_(dudi, payload);
  var mode = strTrim_(payload.mode || "LOCAL").toUpperCase();

  var genResult;
  var sourceMode = "TEMPLATE";
  var aiModelUsed = "";
  var warning = null;

  if (mode === "GEMINI") {
    var aiRes = generateTeachingModuleWithGemini_(ctx);
    genResult = { title: aiRes.title, content: aiRes.content };
    if (aiRes.ok) {
      sourceMode = "GEMINI_AI";
      aiModelUsed = aiRes.modelUsed || "";
    } else {
      sourceMode = "TEMPLATE";
      warning = aiRes.warning || "Menggunakan Template Lokal 2026 sebagai cadangan.";
    }
  } else {
    genResult = buildTemplateTeachingModule_(ctx);
  }

  return {
    ok: true,
    draft: {
      dudiId: dudi.id,
      teacherId: dudi.teacherId,
      title: genResult.title,
      programKeahlian: ctx.programKeahlian,
      concentration: ctx.concentration,
      phase: ctx.phase,
      classSemester: ctx.classSemester,
      duration: ctx.duration,
      sourceMode: sourceMode,
      aiModelUsed: aiModelUsed,
      objectiveIds: ctx.objectiveIds,
      content: genResult.content
    },
    warning: warning
  };
}

function handleCreateModule_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var dudiId = strTrim_(payload.dudiId);
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");

  var title = strTrim_(payload.title);
  if (title.length < 3) throw makeHttpError_(400, "Judul modul minimal 3 karakter.");
  if (!payload.content || typeof payload.content !== "object") {
    throw makeHttpError_(400, "Konten modul tidak valid.");
  }
  var contentStr = JSON.stringify(payload.content);
  if (contentStr.length > APP_CONFIG.MAX_CELL_CHARS) {
    throw makeHttpError_(400, "Ukuran konten modul terlalu panjang (>49.500 karakter). Ringkas beberapa uraian agar muat di Google Spreadsheet.");
  }

  return withScriptLock_(function () {
    var now = nowIso_();
    var id = generateId_("mod");
    var rec = dbInsert_(SHEETS.TEACHING_MODULES, {
      id: id,
      teacherId: dudi.teacherId,
      dudiId: dudi.id,
      title: title.slice(0, 220),
      programKeahlian: resolveProgramKeahlian_(payload.programKeahlian, payload.concentration || dudi.concentration),
      concentration: strTrim_(payload.concentration || dudi.concentration).slice(0, 120),
      phase: strTrim_(payload.phase || "Fase F").slice(0, 40),
      classSemester: strTrim_(payload.classSemester || "XII / Gasal-Genap").slice(0, 60),
      duration: strTrim_(payload.duration || "6 Bulan / 24 Minggu").slice(0, 80),
      sourceMode: strTrim_(payload.sourceMode || "TEMPLATE").slice(0, 30),
      aiModelUsed: strTrim_(payload.aiModelUsed).slice(0, 80),
      objectiveIdsJson: JSON.stringify(Array.isArray(payload.objectiveIds) ? payload.objectiveIds : []),
      contentJson: contentStr,
      createdAt: now,
      updatedAt: now
    });

    recordAuditLog_({
      teacherId: dudi.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "CREATE_MODULE",
      entityType: "TeachingModule",
      entityId: id,
      summary: "Menyimpan Modul Ajar PKL: " + title.slice(0, 80) + " (" + dudi.name + ")."
    });

    return { ok: true, moduleId: id, module: rec };
  });
}

function handleUpdateModule_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var modId = strTrim_(payload.moduleId || payload.id);
  var mod = dbFindById_(SHEETS.TEACHING_MODULES, modId);
  if (!mod) throw makeHttpError_(404, "Modul Ajar tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, mod.teacherId, "Modul Ajar");

  var title = strTrim_(payload.title || mod.title);
  if (title.length < 3) throw makeHttpError_(400, "Judul modul minimal 3 karakter.");
  var contentStr = payload.content ? JSON.stringify(payload.content) : mod.contentJson;
  if (contentStr.length > APP_CONFIG.MAX_CELL_CHARS) {
    throw makeHttpError_(400, "Ukuran konten modul terlalu panjang (>49.500 karakter).");
  }

  return withScriptLock_(function () {
    var patch = {
      title: title.slice(0, 220),
      programKeahlian: payload.hasOwnProperty("programKeahlian") ? strTrim_(payload.programKeahlian).slice(0, 120) : mod.programKeahlian,
      concentration: payload.hasOwnProperty("concentration") ? strTrim_(payload.concentration).slice(0, 120) : mod.concentration,
      phase: payload.hasOwnProperty("phase") ? strTrim_(payload.phase).slice(0, 40) : mod.phase,
      classSemester: payload.hasOwnProperty("classSemester") ? strTrim_(payload.classSemester).slice(0, 60) : mod.classSemester,
      duration: payload.hasOwnProperty("duration") ? strTrim_(payload.duration).slice(0, 80) : mod.duration,
      contentJson: contentStr,
      updatedAt: nowIso_()
    };
    if (Array.isArray(payload.objectiveIds)) {
      patch.objectiveIdsJson = JSON.stringify(payload.objectiveIds);
    }
    dbUpdateById_(SHEETS.TEACHING_MODULES, mod.id, patch);

    recordAuditLog_({
      teacherId: mod.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "UPDATE_MODULE",
      entityType: "TeachingModule",
      entityId: mod.id,
      summary: "Memperbarui Modul Ajar PKL: " + title.slice(0, 80) + "."
    });
    return { ok: true, moduleId: mod.id };
  });
}

function handleDeleteModule_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var modId = strTrim_(payload.moduleId || payload.id);
  var mod = dbFindById_(SHEETS.TEACHING_MODULES, modId);
  if (!mod) throw makeHttpError_(404, "Modul Ajar tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, mod.teacherId, "Modul Ajar");

  return withScriptLock_(function () {
    dbDeleteWhere_(SHEETS.TEACHING_MODULES, function (m) { return m.id === mod.id; });
    recordAuditLog_({
      teacherId: mod.teacherId,
      actorRole: actor.role,
      actorLabel: actor.name,
      action: "DELETE_MODULE",
      entityType: "TeachingModule",
      entityId: mod.id,
      summary: "Menghapus Modul Ajar PKL: " + mod.title.slice(0, 80) + "."
    });
    return { ok: true, deletedId: mod.id };
  });
}

// ============================================================================
// DIREKTORI PORTAL & LAPORAN CETAK & HELPER GAMBAR WORD (.DOC)
// ============================================================================

function handleGetPortalsDirectory_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var scope = actor.role === "ADMIN" ? "" : actor.id;
  return getAdminPortalDirectory_(payload || {}, scope);
}

function handleGetReportStudent_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var studentId = strTrim_(payload.studentId || payload.id);
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) throw makeHttpError_(404, "Data murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, student.teacherId, "murid");

  var consolidation = getStudentConsolidation_(student.id, student.teacherId);
  var sys = getGlobalSystemSettings_();

  // Sertakan detail indikator per TP + matriks penugasan untuk mode Observation & Multitask
  var allInds = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allInds.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });

  var stuAssess = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return a.studentId === student.id; });
  var assIds = {};
  stuAssess.forEach(function (a) { assIds[a.id] = true; });
  var detsByAss = {};
  dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (d) {
    if (!assIds[d.assessmentId]) return;
    if (!detsByAss[d.assessmentId]) detsByAss[d.assessmentId] = {};
    detsByAss[d.assessmentId][d.indicatorId] = { value: toInt_(d.value, 0), note: d.note || "" };
  });

  var detailedRows = consolidation.allRows.map(function (row) {
    var loInds = indsByLo[row.learningObjectiveId] || [];
    var rowTasks = row.tasks.map(function (t) {
      return Object.assign({}, t, {
        detailMap: detsByAss[t.id] || {}
      });
    });
    return Object.assign({}, row, {
      indicators: loInds.map(function (ind) {
        return { id: ind.id, category: ind.category || "", description: ind.description, orderIndex: toInt_(ind.orderIndex, 0) };
      }),
      tasksDetailed: rowTasks
    });
  });

  return {
    consolidation: consolidation,
    detailedRows: detailedRows,
    school: sys
  };
}

function handleGetReportDudiRubric_(payload, auth) {
  var actor = requireTeacher_(auth.token);
  var dudiId = strTrim_(payload.dudiId || payload.id);
  var dudi = dbFindById_(SHEETS.DUDI_PARTNERS, dudiId);
  if (!dudi) throw makeHttpError_(404, "Mitra DUDI tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, dudi.teacherId, "Mitra DUDI");

  var teacher = dbFindById_(SHEETS.TEACHERS, dudi.teacherId);
  var sys = getGlobalSystemSettings_();
  var cfg = getTeacherConfigOrDefault_(dudi.teacherId);

  var allInds = dbGetAll_(SHEETS.INDICATORS);
  var indsByLo = {};
  allInds.forEach(function (ind) {
    if (!indsByLo[ind.learningObjectiveId]) indsByLo[ind.learningObjectiveId] = [];
    indsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indsByLo).forEach(function (k) {
    indsByLo[k].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });

  var allLos = dbGetAll_(SHEETS.LEARNING_OBJECTIVES);
  var instLos = allLos
    .filter(function (o) { return o.dudiId === dudi.id && o.assessorRole === "INSTRUCTOR"; })
    .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var pls = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.dudiId === dudi.id; });
  var stuById = {};
  dbGetAll_(SHEETS.STUDENTS).forEach(function (s) { stuById[s.id] = s; });
  var placedStudents = [];
  var placedConcs = [];
  pls.forEach(function (p) {
    var st = stuById[p.studentId];
    if (!st) return;
    if (st.concentration && placedConcs.indexOf(st.concentration) < 0) placedConcs.push(st.concentration);
    placedStudents.push({
      id: st.id,
      nis: st.nis,
      name: st.name,
      className: st.className,
      concentration: st.concentration,
      placementId: p.id,
      jobTitle: p.jobTitle || "",
      startDate: p.startDate,
      endDate: p.endDate,
      rotationOrder: toInt_(p.rotationOrder, 1)
    });
  });

  var teacherLos = matchTeacherObjectivesForDudi_(dudi, instLos, placedConcs, allLos)
    .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var selectedStudentId = strTrim_(payload.studentId);
  var prefillAssessments = {};
  var selectedStudent = null;
  if (selectedStudentId) {
    selectedStudent = placedStudents.find(function (s) { return s.id === selectedStudentId; }) || null;
    if (selectedStudent) {
      var stAss = dbFilter_(SHEETS.ASSESSMENTS, function (a) { return a.studentId === selectedStudent.id; });
      var assIdSet = {};
      stAss.forEach(function (a) { assIdSet[a.id] = true; });
      var detsByAss = {};
      dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (d) {
        if (!assIdSet[d.assessmentId]) return;
        if (!detsByAss[d.assessmentId]) detsByAss[d.assessmentId] = {};
        detsByAss[d.assessmentId][d.indicatorId] = toInt_(d.value, 0);
      });
      stAss.forEach(function (a) {
        if (!prefillAssessments[a.learningObjectiveId]) prefillAssessments[a.learningObjectiveId] = [];
        prefillAssessments[a.learningObjectiveId].push({
          taskNumber: toInt_(a.taskNumber, 1),
          assessedAt: a.assessedAt,
          score: toFloat_(a.score, 0),
          predicate: a.predicate,
          notes: a.notes || "",
          followUpRecommendation: a.followUpRecommendation || "",
          details: detsByAss[a.id] || {}
        });
      });
    }
  }

  function mapLo(o) {
    return {
      id: o.id,
      title: o.title,
      description: o.description || "",
      assessorRole: o.assessorRole,
      weight: toFloat_(o.weight, 1) || 1,
      defaultFollowUp: o.defaultFollowUp || "",
      indicators: (indsByLo[o.id] || []).map(function (ind) {
        return { id: ind.id, category: ind.category || "", description: ind.description, orderIndex: toInt_(ind.orderIndex, 0) };
      }),
      prefillTasks: (prefillAssessments[o.id] || []).sort(function (a, b) { return a.taskNumber - b.taskNumber; })
    };
  }

  return {
    dudi: {
      id: dudi.id,
      name: dudi.name,
      address: dudi.address || "",
      instructorName: dudi.instructorName,
      instructorContact: dudi.instructorContact || "",
      instructorSignatureUrl: dudi.instructorSignatureUrl || "",
      concentration: resolveDudiDisplayConcentration_(dudi, instLos, placedConcs).concentration || dudi.concentration || ""
    },
    teacher: teacher ? sanitizeTeacherPublic_(teacher) : null,
    school: sys,
    config: cfg,
    instructorObjectives: instLos.map(mapLo),
    teacherObjectives: teacherLos.map(mapLo),
    placedStudents: placedStudents,
    selectedStudent: selectedStudent
  };
}

function handleGetReportPortfolio_(payload, auth) {
  var studentId = strTrim_(payload && (payload.studentId || payload.id));
  if (auth.studentToken && !auth.token) {
    var stSess = requireStudent_(auth.studentToken);
    return getStudentPortfolioBundle_(stSess.student.id, stSess.student.teacherId);
  }
  var actor = requireTeacher_(auth.token);
  if (!studentId) throw makeHttpError_(400, "ID murid wajib diisi.");
  var stu = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!stu) throw makeHttpError_(404, "Murid tidak ditemukan.");
  assertOwnershipOrAdmin_(actor, stu.teacherId, "portofolio murid");
  return getStudentPortfolioBundle_(stu.id, stu.teacherId);
}

function handleGetImagesAsDataUri_(payload, auth) {
  // Validasi bahwa pemanggil memiliki salah satu sesi sah (Guru/Admin, DUDI, atau Murid)
  if (auth.token) {
    requireTeacher_(auth.token);
  } else if (auth.studentToken) {
    requireStudent_(auth.studentToken);
  } else if (auth.dudiToken) {
    requireDudi_(auth.dudiToken);
  } else {
    throw makeHttpError_(401, "Sesi aktif diperlukan untuk memuat aset gambar ekspor Word.");
  }

  var urls = Array.isArray(payload.urls) ? payload.urls.slice(0, 15) : [];
  var result = {};
  for (var i = 0; i < urls.length; i++) {
    var u = strTrim_(urls[i]);
    if (!u || result.hasOwnProperty(u)) continue;
    result[u] = getDriveImageAsDataUri_(u);
  }
  return { ok: true, images: result };
}

function handleUploadFile_(payload, auth) {
  var actorLabel = "";
  var allowDocs = false;
  var subfolder = "general";
  var purpose = strTrim_(payload.purpose || "general").toLowerCase();

  if (auth.token) {
    var teacher = requireTeacher_(auth.token);
    actorLabel = teacher.name;
    if (purpose === "branding" && teacher.role !== "ADMIN") {
      throw makeHttpError_(403, "Hanya Admin yang dapat mengunggah aset branding sekolah.");
    }
    subfolder = ["avatars", "signatures", "branding", "submissions"].indexOf(purpose) >= 0 ? purpose : "uploads";
    allowDocs = purpose === "submissions";
  } else if (auth.studentToken) {
    var stuSess = requireStudent_(auth.studentToken);
    actorLabel = stuSess.student.name;
    if (["avatars", "signatures", "submissions"].indexOf(purpose) < 0) {
      throw makeHttpError_(403, "Murid hanya dapat mengunggah foto profil, tanda tangan, atau lampiran tugas.");
    }
    subfolder = purpose;
    allowDocs = purpose === "submissions";
  } else {
    throw makeHttpError_(401, "Sesi login diperlukan untuk mengunggah file ke Google Drive.");
  }

  var uploaded = uploadDataUriToDrive_(payload.dataUri, payload.filename || (purpose + "_" + actorLabel), subfolder, allowDocs);
  return { ok: true, file: uploaded };
}
