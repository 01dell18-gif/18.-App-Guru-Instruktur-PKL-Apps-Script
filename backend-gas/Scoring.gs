/**
 * Mesin Skor Biner 0/1, Predikat, Auto-Deskripsi Non-Kontradiktif,
 * Konsolidasi Multi-DUDI (TRS), Pencocokan Konsentrasi DUDI,
 * Validasi Tugas Murid 2026, & Direktori Akun Portal.
 */

var DEFAULT_SCORING_CONFIG_ = {
  minPassingScore: 70,
  followUpThreshold: null,
  predicateMode: "KOMPETEN_BK",
  aggregationMode: "WEIGHTED",
  roundingMode: "ONE_DECIMAL"
};

function getEffectiveFollowUpThreshold_(cfg) {
  if (typeof cfg.followUpThreshold === "number" && isFinite(cfg.followUpThreshold) && cfg.followUpThreshold >= 1 && cfg.followUpThreshold <= 100) {
    return cfg.followUpThreshold;
  }
  return cfg.minPassingScore;
}

function normalizeScoringConfig_(raw) {
  if (!raw) return Object.assign({}, DEFAULT_SCORING_CONFIG_);
  var kkm = Number(raw.minPassingScore);
  if (!isFinite(kkm) || kkm < 1 || kkm > 100) kkm = 70;
  var rawTl = (raw.followUpThreshold !== "" && raw.followUpThreshold !== null && raw.followUpThreshold !== undefined)
    ? Number(raw.followUpThreshold)
    : NaN;
  var followUp = isFinite(rawTl) && rawTl >= 1 && rawTl <= 100 ? rawTl : null;
  return {
    minPassingScore: kkm,
    followUpThreshold: followUp,
    predicateMode: raw.predicateMode === "PREDIKAT_4_LEVEL" ? "PREDIKAT_4_LEVEL" : "KOMPETEN_BK",
    aggregationMode: raw.aggregationMode === "WEIGHTED" ? "WEIGHTED" : "AVERAGE",
    roundingMode: raw.roundingMode === "INTEGER" ? "INTEGER" : "ONE_DECIMAL"
  };
}

function roundScore_(value, roundingMode) {
  if (!isFinite(value)) return 0;
  var clamped = Math.max(0, Math.min(100, value));
  if (roundingMode === "INTEGER") return Math.round(clamped);
  return Math.round(clamped * 10) / 10;
}

function formatScoreDisplay_(score, roundingMode) {
  if (score === null || score === undefined || !isFinite(score)) return "—";
  var rounded = roundScore_(score, roundingMode || "ONE_DECIMAL");
  if (roundingMode === "INTEGER" || Math.floor(rounded) === rounded) {
    return String(Math.round(rounded));
  }
  return rounded.toFixed(1).replace(".", ",");
}

function calculateTaskScoreRaw_(values) {
  if (!values || values.length === 0) return 0;
  var passed = 0;
  for (var i = 0; i < values.length; i++) {
    if (Number(values[i]) === 1) passed++;
  }
  return (passed / values.length) * 100;
}

function calculateTaskScore_(values, roundingMode) {
  return roundScore_(calculateTaskScoreRaw_(values), roundingMode || "ONE_DECIMAL");
}

function calculateAverageRaw_(scores) {
  if (!scores || scores.length === 0) return null;
  var sum = 0;
  for (var i = 0; i < scores.length; i++) sum += scores[i];
  return sum / scores.length;
}

function calculateFinalAggregate_(items, config) {
  if (!items || items.length === 0) return null;
  if (config.aggregationMode === "WEIGHTED") {
    var totalW = 0;
    var sumW = 0;
    for (var i = 0; i < items.length; i++) {
      var w = items[i].weight > 0 ? items[i].weight : 0;
      totalW += w;
      sumW += items[i].score * w;
    }
    if (totalW > 0) {
      return roundScore_(sumW / totalW, config.roundingMode);
    }
  }
  var avg = calculateAverageRaw_(items.map(function (it) { return it.score; }));
  return avg === null ? null : roundScore_(avg, config.roundingMode);
}

function evaluatePredicate_(score, config) {
  var kkm = config.minPassingScore;
  var followUpLimit = getEffectiveFollowUpThreshold_(config);
  var isCompetent = score >= kkm;
  var needsFollowUp = score < followUpLimit;

  if (!isCompetent) {
    return {
      predicate: config.predicateMode === "PREDIKAT_4_LEVEL" ? "Perlu Bimbingan" : "Belum Kompeten",
      isCompetent: false,
      needsFollowUp: true,
      followUpThreshold: followUpLimit,
      bandLabel: "< " + kkm,
      bandDescription: "Belum mencapai batas ketuntasan minimal indikator unjuk kerja",
      severity: "red"
    };
  }
  if (score >= 91) {
    return {
      predicate: config.predicateMode === "PREDIKAT_4_LEVEL" ? "Sangat Baik" : "Kompeten",
      isCompetent: true,
      needsFollowUp: needsFollowUp,
      followUpThreshold: followUpLimit,
      bandLabel: Math.max(91, kkm) + " – 100",
      bandDescription: "Memenuhi kriteria unjuk kerja sangat tinggi dengan mutu hasil kerja optimal",
      severity: needsFollowUp ? "amber" : "emerald"
    };
  }
  if (score >= 81) {
    return {
      predicate: config.predicateMode === "PREDIKAT_4_LEVEL" ? "Baik" : "Kompeten",
      isCompetent: true,
      needsFollowUp: needsFollowUp,
      followUpThreshold: followUpLimit,
      bandLabel: Math.max(81, kkm) + " – 90",
      bandDescription: "Memenuhi mayoritas tinggi indikator unjuk kerja tanpa pengulangan berarti",
      severity: needsFollowUp ? "amber" : "teal"
    };
  }
  return {
    predicate: config.predicateMode === "PREDIKAT_4_LEVEL" ? "Cukup" : "Kompeten",
    isCompetent: true,
    needsFollowUp: needsFollowUp,
    followUpThreshold: followUpLimit,
    bandLabel: kkm + " – 80",
    bandDescription: "Mencapai batas minimal ketuntasan; sebagian indikator masih memerlukan pengulangan/pemantapan",
    severity: "amber"
  };
}

function generateDefaultFollowUp_(score, config, tpDefaultFollowUp, assessorRole) {
  var followUpLimit = getEffectiveFollowUpThreshold_(config);
  if (score < followUpLimit) {
    if (tpDefaultFollowUp && strTrim_(tpDefaultFollowUp).length > 0) {
      return strTrim_(tpDefaultFollowUp);
    }
    if (assessorRole === "TEACHER") {
      return "Perlu tindak lanjut: diberikan penguatan karakter, pembimbingan penyusunan logbook/laporan, atau pengulangan presentasi hingga memenuhi standar ketuntasan.";
    }
    return "Perlu tindak lanjut: mendapat pendampingan intensif dari guru pembimbing PKL dan instruktur dunia kerja, serta wajib mengulang praktik pada indikator yang belum dikuasai.";
  }
  if (score >= 91) {
    return "Diberikan penguatan dan penugasan yang lebih kompleks secara lebih mandiri dengan supervisi.";
  }
  if (score >= 81) {
    return "Kompetensi tercapai dengan baik; pertahankan ketelitian dan konsistensi standar kerja.";
  }
  return "Mendapatkan pendampingan ringan untuk memantapkan indikator yang masih memerlukan pengulangan.";
}

var PRESERVED_PREFIXES_ = ["APD", "K3", "SOP", "FEFO", "FIFO", "5R", "PKB", "B3"];

function formatCategoryName_(raw) {
  var cleaned = strTrim_(raw);
  for (var i = 0; i < PRESERVED_PREFIXES_.length; i++) {
    if (cleaned.indexOf(PRESERVED_PREFIXES_[i]) === 0) return cleaned;
  }
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
}

function cleanIndicatorPhrase_(raw) {
  var text = strTrim_(raw).replace(/\.+$/, "").replace(/\s+/g, " ");
  text = text.replace(/^([^:]{3,30}):\s*/i, function (match, label) {
    return label.split(" ").length <= 3 ? "" : match;
  });
  text = text.replace(/^(murid\s+dapat|murid\s+mampu|murid|mampu)\s+/i, "").trim();
  if (!text) return strTrim_(raw);
  var isAcronym = PRESERVED_PREFIXES_.some(function (p) {
    return text === p || text.indexOf(p + " ") === 0 || text.indexOf(p + "/") === 0;
  });
  return isAcronym ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

function joinIndonesianList_(parts) {
  if (!parts || parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] + " serta " + parts[1];
  return parts.slice(0, -1).join(", ") + ", serta " + parts[parts.length - 1];
}

function summarizeExplicitItems_(items, maxExplicit) {
  if (!items || items.length === 0) return "";
  if (items.length <= maxExplicit) {
    return joinIndonesianList_(items.map(function (i) { return cleanIndicatorPhrase_(i.description); }));
  }
  var head = items.slice(0, maxExplicit).map(function (i) { return cleanIndicatorPhrase_(i.description); });
  return head.join(", ") + ", serta " + (items.length - maxExplicit) + " indikator lainnya";
}

function generateAutoDescription_(latestDetails) {
  if (!latestDetails || latestDetails.length === 0) {
    return "Belum dilakukan penilaian.";
  }
  var passed = latestDetails.filter(function (d) { return Number(d.value) === 1; });
  var failed = latestDetails.filter(function (d) { return Number(d.value) === 0; });

  if (failed.length === 0) {
    var catSet = {};
    var categories = [];
    for (var i = 0; i < passed.length; i++) {
      var c = strTrim_(passed[i].category);
      if (c && !catSet[c]) { catSet[c] = true; categories.push(c); }
    }
    var summary = passed.length > 4 && categories.length >= 2 && categories.length <= 8
      ? joinIndonesianList_(categories.map(formatCategoryName_))
      : summarizeExplicitItems_(passed, 4);
    return "Murid telah menguasai seluruh kompetensi sesuai harapan secara penuh, mencakup " + summary + ".";
  }

  if (passed.length === 0) {
    return "Murid belum menguasai kriteria ketercapaian pada penugasan terakhir dan perlu pendampingan intensif dalam hal " + summarizeExplicitItems_(failed, 5) + ".";
  }

  var passedSummary;
  if (passed.length <= 4) {
    passedSummary = summarizeExplicitItems_(passed, 4);
  } else {
    var catStats = {};
    var catOrder = [];
    for (var j = 0; j < latestDetails.length; j++) {
      var cat = strTrim_(latestDetails[j].category);
      if (!cat) continue;
      if (!catStats[cat]) {
        catStats[cat] = { passed: 0, total: 0 };
        catOrder.push(cat);
      }
      catStats[cat].total++;
      if (Number(latestDetails[j].value) === 1) catStats[cat].passed++;
    }
    var fullCats = [];
    var partialCats = [];
    for (var k = 0; k < catOrder.length; k++) {
      var cn = catOrder[k];
      var st = catStats[cn];
      if (st.passed === st.total && st.total > 0) fullCats.push(formatCategoryName_(cn));
      else if (st.passed > 0) partialCats.push("sebagian aspek " + formatCategoryName_(cn));
    }
    var combined = fullCats.concat(partialCats);
    passedSummary = combined.length >= 2 && combined.length <= 8
      ? joinIndonesianList_(combined)
      : summarizeExplicitItems_(passed, 4);
  }

  var failedSummary = summarizeExplicitItems_(failed, 5);
  return "Murid sudah menguasai kompetensi sesuai harapan dalam " + passedSummary + ", namun masih perlu ditingkatkan dalam hal " + failedSummary + ".";
}

// ============================================================================
// Pencocokan Konsentrasi Keahlian & DUDI (dudi-matching.ts)
// ============================================================================

function normalizeConcentrationKey_(concentration) {
  var s = strTrim_(concentration).toLowerCase().replace(/\s+/g, " ");
  if (s === "layanan penunjang farmasi klinis dan komunitas") {
    return "layanan penunjang kefarmasian klinis dan komunitas";
  }
  return s;
}

function matchesConcentration_(tpConcentration, studentConcentration) {
  if (!tpConcentration || strTrim_(tpConcentration) === "") return true;
  return normalizeConcentrationKey_(tpConcentration) === normalizeConcentrationKey_(studentConcentration);
}

function inferCanonicalConcentrationFromText_(raw) {
  var norm = normalizeConcentrationKey_(raw);
  if (!norm) return null;
  for (var i = 0; i < CONCENTRATION_OPTIONS.length; i++) {
    if (normalizeConcentrationKey_(CONCENTRATION_OPTIONS[i].concentration) === norm) {
      return CONCENTRATION_OPTIONS[i].concentration;
    }
  }
  if (/\b(dkv|fotografi|videografi|foto|video|percetakan|printing|grafis|desain komunikasi|branding|animasi|multimedia|studio kreatif)\b/.test(norm)) {
    return "Desain Komunikasi Visual";
  }
  if (/\b(tkj|jaringan|networking|isp|fiber|ftth|mikrotik|cisco|it support|server|komputer dan jaringan)\b/.test(norm)) {
    return "Teknik Komputer dan Jaringan";
  }
  if (/\b(tsm|sepeda motor|bengkel motor|otomotif motor|ahass|yamaha|honda motor)\b/.test(norm)) {
    return "Teknik Sepeda Motor";
  }
  if (/\b(farmasi|kefarmasian|apotek|klinik farmasi|ifrs|obat|puskesmas|pbf)\b/.test(norm)) {
    return "Layanan Penunjang Kefarmasian Klinis dan Komunitas";
  }
  if (/\b(perbankan|bank|bpr|bprs|lkm|koperasi simpan|lpd)\b/.test(norm)) {
    return "Layanan Perbankan";
  }
  if (/\b(akuntansi|akuntan|kap|kja|kkp|pembukuan|perpajakan|audit)\b/.test(norm)) {
    return "Akuntansi";
  }
  if (/\b(bisnis digital|digital marketing|e-commerce|ecommerce|marketplace|omnichannel|sosial media marketing)\b/.test(norm)) {
    return "Bisnis Digital";
  }
  if (/\b(manajemen perkantoran|perkantoran|administrasi kantor|kesekretariatan|tata usaha|kearsipan)\b/.test(norm)) {
    return "Manajemen Perkantoran";
  }
  return null;
}

function collectDudiConcentrationKeys_(dudi, dudiInstructorObjectives, placedStudentConcentrations) {
  var keys = {};
  function addSignal(val) {
    var k = normalizeConcentrationKey_(val);
    if (!k) return;
    keys[k] = true;
    var canon = inferCanonicalConcentrationFromText_(val);
    if (canon) keys[normalizeConcentrationKey_(canon)] = true;
  }
  addSignal(dudi.concentration);
  (dudiInstructorObjectives || []).forEach(function (lo) { addSignal(lo.concentration); });
  (placedStudentConcentrations || []).forEach(function (sc) { addSignal(sc); });
  return keys;
}

function resolveDudiDisplayConcentration_(dudi, dudiInstructorObjectives, placedStudentConcentrations) {
  var rawDudiConc = strTrim_(dudi.concentration);
  var i, canon;
  var scList = placedStudentConcentrations || [];
  for (i = 0; i < scList.length; i++) {
    canon = inferCanonicalConcentrationFromText_(scList[i]);
    if (canon) {
      return {
        concentration: canon,
        sectorLabel: rawDudiConc && normalizeConcentrationKey_(rawDudiConc) !== normalizeConcentrationKey_(canon) ? rawDudiConc : ""
      };
    }
  }
  var instList = dudiInstructorObjectives || [];
  for (i = 0; i < instList.length; i++) {
    canon = inferCanonicalConcentrationFromText_(instList[i].concentration);
    if (canon) {
      return {
        concentration: canon,
        sectorLabel: rawDudiConc && normalizeConcentrationKey_(rawDudiConc) !== normalizeConcentrationKey_(canon) ? rawDudiConc : ""
      };
    }
  }
  canon = inferCanonicalConcentrationFromText_(rawDudiConc);
  if (canon) {
    return {
      concentration: canon,
      sectorLabel: rawDudiConc && normalizeConcentrationKey_(rawDudiConc) !== normalizeConcentrationKey_(canon) ? rawDudiConc : ""
    };
  }
  var fallback = rawDudiConc;
  if (!fallback) {
    for (i = 0; i < instList.length; i++) {
      if (strTrim_(instList[i].concentration)) { fallback = strTrim_(instList[i].concentration); break; }
    }
  }
  if (!fallback) {
    for (i = 0; i < scList.length; i++) {
      if (strTrim_(scList[i])) { fallback = strTrim_(scList[i]); break; }
    }
  }
  return { concentration: fallback, sectorLabel: "" };
}

function matchTeacherObjectivesForDudi_(dudi, dudiInstructorObjectives, placedStudentConcentrations, allObjectivesPool) {
  var ownerTeacherTps = allObjectivesPool.filter(function (o) {
    return o.teacherId === dudi.teacherId && o.assessorRole === "TEACHER" && (o.dudiId === dudi.id || !o.dudiId);
  });
  var targetKeys = collectDudiConcentrationKeys_(dudi, dudiInstructorObjectives, placedStudentConcentrations);
  var hasTargets = Object.keys(targetKeys).length > 0;
  var distinctConcs = {};
  ownerTeacherTps.forEach(function (x) {
    var k = normalizeConcentrationKey_(x.concentration);
    if (k) distinctConcs[k] = true;
  });
  var distinctCount = Object.keys(distinctConcs).length;

  return ownerTeacherTps.filter(function (lo) {
    if (lo.dudiId === dudi.id) return true;
    var loKey = normalizeConcentrationKey_(lo.concentration);
    if (!loKey) return true;
    if (!hasTargets) return distinctCount <= 1;
    if (targetKeys[loKey]) return true;
    var loCanon = inferCanonicalConcentrationFromText_(lo.concentration);
    if (loCanon && targetKeys[normalizeConcentrationKey_(loCanon)]) return true;
    return false;
  });
}

// ============================================================================
// Mesin Konsolidasi Murid & Multi-DUDI (TRS) — 1:1 consolidation.ts
// ============================================================================

function parseJsonObjectSafe_(raw, fallbackObj) {
  if (!raw) return fallbackObj || {};
  try {
    var p = JSON.parse(raw);
    if (p && typeof p === "object" && !Array.isArray(p)) return p;
    return fallbackObj || {};
  } catch (e) {
    return fallbackObj || {};
  }
}

function buildConsolidationContext_() {
  var sysSettings = getGlobalSystemSettings_();
  var teacherById = {};
  dbGetAll_(SHEETS.TEACHERS).forEach(function (t) { teacherById[t.id] = t; });
  var cfgByTeacher = {};
  dbGetAll_(SHEETS.ASSESSMENT_CONFIGS).forEach(function (c) { cfgByTeacher[c.teacherId] = c; });
  var attByStudent = {};
  dbGetAll_(SHEETS.ATTENDANCE_NOTES).forEach(function (a) { attByStudent[a.studentId] = a; });
  var dudiById = {};
  dbGetAll_(SHEETS.DUDI_PARTNERS).forEach(function (d) { dudiById[d.id] = d; });
  var allObjectives = dbGetAll_(SHEETS.LEARNING_OBJECTIVES);
  var indicatorsByLo = {};
  var indicatorById = {};
  dbGetAll_(SHEETS.INDICATORS).forEach(function (ind) {
    indicatorById[ind.id] = ind;
    if (!indicatorsByLo[ind.learningObjectiveId]) indicatorsByLo[ind.learningObjectiveId] = [];
    indicatorsByLo[ind.learningObjectiveId].push(ind);
  });
  Object.keys(indicatorsByLo).forEach(function (loId) {
    indicatorsByLo[loId].sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });
  });
  var placementsByStudent = {};
  dbGetAll_(SHEETS.PLACEMENTS).forEach(function (p) {
    if (!placementsByStudent[p.studentId]) placementsByStudent[p.studentId] = [];
    placementsByStudent[p.studentId].push(p);
  });
  var assessmentsByStudent = {};
  dbGetAll_(SHEETS.ASSESSMENTS).forEach(function (a) {
    if (!assessmentsByStudent[a.studentId]) assessmentsByStudent[a.studentId] = [];
    assessmentsByStudent[a.studentId].push(a);
  });
  var detailsByAss = {};
  dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (dt) {
    if (!detailsByAss[dt.assessmentId]) detailsByAss[dt.assessmentId] = [];
    detailsByAss[dt.assessmentId].push(dt);
  });
  return {
    sysSettings: sysSettings,
    teacherById: teacherById,
    cfgByTeacher: cfgByTeacher,
    attByStudent: attByStudent,
    dudiById: dudiById,
    allObjectives: allObjectives,
    indicatorsByLo: indicatorsByLo,
    indicatorById: indicatorById,
    placementsByStudent: placementsByStudent,
    assessmentsByStudent: assessmentsByStudent,
    detailsByAss: detailsByAss
  };
}

function getStudentConsolidation_(studentId, teacherIdScope, sharedCtx) {
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) return null;
  if (teacherIdScope && student.teacherId !== teacherIdScope) return null;

  var ctx = sharedCtx || buildConsolidationContext_();
  var teacher = ctx.teacherById[student.teacherId];
  if (!teacher) return null;

  var sysSettings = ctx.sysSettings;
  var rawCfg = ctx.cfgByTeacher[teacher.id] || null;
  var scoringConfig = normalizeScoringConfig_(rawCfg || sysSettings.defaultKkm);
  var fullConfig = Object.assign({}, scoringConfig, {
    academicYear: sysSettings.academicYear || (rawCfg && rawCfg.academicYear) || APP_CONFIG.DEFAULT_ACADEMIC_YEAR,
    cityName: sysSettings.cityName || (rawCfg && rawCfg.cityName) || APP_CONFIG.DEFAULT_CITY_NAME,
    headmasterName: sysSettings.headmasterName,
    headmasterNip: sysSettings.headmasterNip
  });

  var att = ctx.attByStudent[student.id] || null;
  var customDescriptions = parseJsonObjectSafe_(att && att.customDescriptionsJson, {});
  var dudiById = ctx.dudiById;
  var allObjectives = ctx.allObjectives;
  var indicatorsByLo = ctx.indicatorsByLo;
  var indicatorById = ctx.indicatorById;
  var detailsByAss = ctx.detailsByAss;

  var placements = (ctx.placementsByStudent[student.id] || []).slice()
    .sort(function (a, b) {
      var diff = toInt_(a.rotationOrder, 1) - toInt_(b.rotationOrder, 1);
      if (diff !== 0) return diff;
      return String(a.startDate || "").localeCompare(String(b.startDate || ""));
    });

  var studentAssessments = ctx.assessmentsByStudent[student.id] || [];

  var isTrsRotation = placements.length > 1;
  var placementDudiIds = placements.map(function (p) { return p.dudiId; });

  function buildTasks(loAssessments, loIndicators) {
    return loAssessments.map(function (a) {
      var dets = detailsByAss[a.id] || [];
      var passedCount = 0;
      for (var i = 0; i < dets.length; i++) {
        if (toInt_(dets[i].value, 0) === 1) passedCount++;
      }
      var totalIndicators = dets.length;
      var rawScore = totalIndicators > 0
        ? calculateTaskScoreRaw_(dets.map(function (d) { return toInt_(d.value, 0); }))
        : (toFloat_(a.score, 0) || 0);
      var displayScore = roundScore_(rawScore, scoringConfig.roundingMode);
      var evalRes = evaluatePredicate_(displayScore, scoringConfig);
      return {
        id: a.id,
        taskNumber: toInt_(a.taskNumber, 1),
        assessedAt: a.assessedAt || a.createdAt || nowIso_(),
        score: displayScore,
        rawScore: rawScore,
        predicate: evalRes.predicate,
        isCompetent: evalRes.isCompetent,
        needsFollowUp: evalRes.needsFollowUp,
        notes: a.notes || null,
        followUpRecommendation: a.followUpRecommendation || null,
        passedCount: passedCount,
        totalIndicators: totalIndicators || loIndicators.length,
        rubricMismatch: totalIndicators > 0 && totalIndicators !== loIndicators.length
      };
    });
  }

  function buildLatestOrderedDetails(latestAss) {
    if (!latestAss) return [];
    var dets = detailsByAss[latestAss.id] || [];
    return dets
      .map(function (d) {
        var ind = indicatorById[d.indicatorId];
        return {
          orderIndex: ind ? toInt_(ind.orderIndex, 0) : 0,
          value: toInt_(d.value, 0),
          description: ind ? ind.description : "",
          category: ind ? (ind.category || null) : null
        };
      })
      .filter(function (x) { return x.description; })
      .sort(function (a, b) { return a.orderIndex - b.orderIndex; });
  }

  var instructorRows = [];
  placements.forEach(function (pl) {
    var dudi = dudiById[pl.dudiId];
    if (!dudi) return;
    var dudiLos = allObjectives
      .filter(function (o) { return o.dudiId === dudi.id && o.assessorRole === "INSTRUCTOR"; })
      .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

    dudiLos.forEach(function (lo) {
      var loInds = indicatorsByLo[lo.id] || [];
      var rowKey = pl.id + ":" + lo.id;
      var loAssessments = studentAssessments
        .filter(function (a) {
          return a.placementId === pl.id && a.learningObjectiveId === lo.id && a.assessedByRole === "INSTRUCTOR";
        })
        .sort(function (a, b) { return toInt_(a.taskNumber, 1) - toInt_(b.taskNumber, 1); });

      var tasks = buildTasks(loAssessments, loInds);
      var rawAvg = calculateAverageRaw_(tasks.map(function (t) { return t.rawScore; }));
      var avgScore = rawAvg !== null ? roundScore_(rawAvg, scoringConfig.roundingMode) : null;
      var evaluation = avgScore !== null ? evaluatePredicate_(avgScore, scoringConfig) : null;
      var latestAss = loAssessments.length > 0 ? loAssessments[loAssessments.length - 1] : null;
      var autoDesc = generateAutoDescription_(buildLatestOrderedDetails(latestAss));
      var customDesc = customDescriptions[rowKey] || customDescriptions[lo.id] || null;
      var finalDesc = customDesc && strTrim_(customDesc) ? strTrim_(customDesc) : autoDesc;
      var defaultFollowUp = avgScore !== null
        ? (strTrim_(latestAss && latestAss.followUpRecommendation) || generateDefaultFollowUp_(avgScore, scoringConfig, lo.defaultFollowUp, "INSTRUCTOR"))
        : (lo.defaultFollowUp || null);

      instructorRows.push({
        rowKey: rowKey,
        learningObjectiveId: lo.id,
        placementId: pl.id,
        dudiId: dudi.id,
        dudiName: dudi.name,
        rotationOrder: toInt_(pl.rotationOrder, 1),
        instructorName: dudi.instructorName,
        title: lo.title,
        description: lo.description || null,
        assessorRole: "INSTRUCTOR",
        weight: toFloat_(lo.weight, 1) || 1,
        indicatorCount: loInds.length,
        tasks: tasks,
        latestTaskNumber: latestAss ? toInt_(latestAss.taskNumber, 1) : null,
        averageScore: avgScore,
        rawAverageScore: rawAvg,
        evaluation: evaluation,
        defaultFollowUp: defaultFollowUp,
        autoDescription: autoDesc,
        customDescription: customDesc,
        finalDescription: finalDesc
      });
    });
  });

  var teacherLos = allObjectives
    .filter(function (lo) {
      if (lo.teacherId !== student.teacherId || lo.assessorRole !== "TEACHER") return false;
      if (lo.dudiId && placementDudiIds.indexOf(lo.dudiId) >= 0) return true;
      if (!lo.dudiId) return matchesConcentration_(lo.concentration, student.concentration);
      return false;
    })
    .sort(function (a, b) { return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0); });

  var teacherRows = [];
  teacherLos.forEach(function (lo) {
    var loInds = indicatorsByLo[lo.id] || [];
    var rowKey = "teacher:" + lo.id;
    var loAssessments = studentAssessments
      .filter(function (a) { return a.learningObjectiveId === lo.id && a.assessedByRole === "TEACHER"; })
      .sort(function (a, b) { return toInt_(a.taskNumber, 1) - toInt_(b.taskNumber, 1); });

    var tasks = buildTasks(loAssessments, loInds);
    var rawAvg = calculateAverageRaw_(tasks.map(function (t) { return t.rawScore; }));
    var avgScore = rawAvg !== null ? roundScore_(rawAvg, scoringConfig.roundingMode) : null;
    var evaluation = avgScore !== null ? evaluatePredicate_(avgScore, scoringConfig) : null;
    var latestAss = loAssessments.length > 0 ? loAssessments[loAssessments.length - 1] : null;
    var autoDesc = generateAutoDescription_(buildLatestOrderedDetails(latestAss));
    var customDesc = customDescriptions[rowKey] || customDescriptions[lo.id] || null;
    var finalDesc = customDesc && strTrim_(customDesc) ? strTrim_(customDesc) : autoDesc;
    var defaultFollowUp = avgScore !== null
      ? (strTrim_(latestAss && latestAss.followUpRecommendation) || generateDefaultFollowUp_(avgScore, scoringConfig, lo.defaultFollowUp, "TEACHER"))
      : (lo.defaultFollowUp || null);

    teacherRows.push({
      rowKey: rowKey,
      learningObjectiveId: lo.id,
      placementId: placements[0] ? placements[0].id : null,
      dudiId: lo.dudiId || null,
      dudiName: null,
      rotationOrder: null,
      instructorName: null,
      title: lo.title,
      description: lo.description || null,
      assessorRole: "TEACHER",
      weight: toFloat_(lo.weight, 1) || 1,
      indicatorCount: loInds.length,
      tasks: tasks,
      latestTaskNumber: latestAss ? toInt_(latestAss.taskNumber, 1) : null,
      averageScore: avgScore,
      rawAverageScore: rawAvg,
      evaluation: evaluation,
      defaultFollowUp: defaultFollowUp,
      autoDescription: autoDesc,
      customDescription: customDesc,
      finalDescription: finalDesc
    });
  });

  var allRows = instructorRows.concat(teacherRows);
  var scoredRows = allRows.filter(function (r) { return r.rawAverageScore !== null; });
  var finalScore = calculateFinalAggregate_(
    scoredRows.map(function (r) { return { score: r.rawAverageScore, weight: r.weight }; }),
    scoringConfig
  );
  var finalEvaluation = finalScore !== null ? evaluatePredicate_(finalScore, scoringConfig) : null;
  var belowPassingRows = allRows.filter(function (r) { return r.evaluation && r.evaluation.needsFollowUp === true; });

  var instAssessed = instructorRows.filter(function (r) { return r.averageScore !== null; }).length;
  var instTotal = instructorRows.length;
  var teachAssessed = teacherRows.filter(function (r) { return r.averageScore !== null; }).length;
  var teachTotal = teacherRows.length;
  var ovAssessed = instAssessed + teachAssessed;
  var ovTotal = instTotal + teachTotal;
  var isComplete = ovTotal > 0 && ovAssessed === ovTotal;

  var mappedPlacements = placements.map(function (p) {
    var d = dudiById[p.dudiId] || {};
    return {
      id: p.id,
      dudiId: p.dudiId,
      dudiName: d.name || "-",
      dudiAddress: d.address || "",
      instructorName: d.instructorName || "-",
      instructorContact: d.instructorContact || "",
      jobTitle: p.jobTitle || "",
      startDate: p.startDate || "",
      endDate: p.endDate || "",
      status: p.status || "ACTIVE",
      rotationOrder: toInt_(p.rotationOrder, 1),
      instructorNote: p.instructorNote || "",
      instructorSignatureUrl: d.instructorSignatureUrl || null
    };
  });

  var composedParts = mappedPlacements
    .filter(function (p) { return strTrim_(p.instructorNote).length > 0; })
    .map(function (p) {
      return isTrsRotation
        ? "Rotasi " + p.rotationOrder + " (" + p.dudiName + "): " + strTrim_(p.instructorNote)
        : strTrim_(p.instructorNote);
    });
  var composedInstructorNote = composedParts.join(" ");
  var instructorFinalNoteOverride = strTrim_(att && att.instructorFinalNote);
  var effectiveInstructorNote = instructorFinalNoteOverride || composedInstructorNote;
  var finalizedAt = strTrim_(att && att.finalizedAt) || null;

  return {
    student: {
      id: student.id,
      nis: student.nis,
      name: student.name,
      className: student.className,
      concentration: student.concentration,
      programKeahlian: student.programKeahlian,
      phone: student.phone || "",
      email: student.email || "",
      avatarUrl: student.avatarUrl || "",
      signatureUrl: student.signatureUrl || ""
    },
    teacher: {
      id: teacher.id,
      name: teacher.name,
      nip: teacher.nip || "",
      email: teacher.email,
      schoolName: sysSettings.schoolName || teacher.schoolName || APP_CONFIG.DEFAULT_SCHOOL_NAME,
      schoolAddress: sysSettings.schoolAddress || teacher.schoolAddress || "",
      signatureUrl: teacher.signatureUrl || null
    },
    config: fullConfig,
    isTrsRotation: isTrsRotation,
    isFinalized: finalizedAt !== null,
    isComplete: isComplete,
    placements: mappedPlacements,
    instructorRows: instructorRows,
    teacherRows: teacherRows,
    allRows: allRows,
    progress: {
      instructorAssessed: instAssessed,
      instructorTotal: instTotal,
      instructorPercent: instTotal === 0 ? 0 : Math.round((instAssessed / instTotal) * 100),
      teacherAssessed: teachAssessed,
      teacherTotal: teachTotal,
      teacherPercent: teachTotal === 0 ? 0 : Math.round((teachAssessed / teachTotal) * 100),
      overallAssessed: ovAssessed,
      overallTotal: ovTotal,
      overallPercent: ovTotal === 0 ? 0 : Math.round((ovAssessed / ovTotal) * 100)
    },
    finalScore: finalScore,
    finalEvaluation: finalEvaluation,
    hasBelowPassingTp: belowPassingRows.length > 0 || Boolean(finalEvaluation && finalEvaluation.needsFollowUp),
    belowPassingRows: belowPassingRows,
    attendance: {
      sickDays: toInt_(att && att.sickDays, 0),
      permitDays: toInt_(att && att.permitDays, 0),
      absentDays: toInt_(att && att.absentDays, 0),
      teacherFinalNote: (att && att.teacherFinalNote) || "",
      instructorFinalNote: effectiveInstructorNote,
      instructorFinalNoteOverride: instructorFinalNoteOverride,
      composedInstructorNote: composedInstructorNote,
      customDescriptions: customDescriptions,
      finalizedAt: finalizedAt
    }
  };
}

function getAllStudentConsolidations_(teacherIdScope) {
  var students = dbFilter_(SHEETS.STUDENTS, function (s) {
    return teacherIdScope ? s.teacherId === teacherIdScope : true;
  }).sort(function (a, b) {
    var c = String(a.className || "").localeCompare(String(b.className || ""));
    return c !== 0 ? c : String(a.name || "").localeCompare(String(b.name || ""));
  });
  var sharedCtx = buildConsolidationContext_();
  var out = [];
  for (var i = 0; i < students.length; i++) {
    var cons = getStudentConsolidation_(students[i].id, students[i].teacherId, sharedCtx);
    if (cons) out.push(cons);
  }
  return out;
}

/**
 * Rekalkulasi skor & predikat seluruh Assessment ketika KKM / pembulatan / indikator berubah.
 */
function recalculateAssessmentsForTeachers_(teacherIds) {
  var tSet = {};
  teacherIds.forEach(function (id) { tSet[id] = true; });
  var students = dbFilter_(SHEETS.STUDENTS, function (s) { return Boolean(tSet[s.teacherId]); });
  var stuTeacher = {};
  students.forEach(function (s) { stuTeacher[s.id] = s.teacherId; });

  var cfgByTeacher = {};
  dbGetAll_(SHEETS.ASSESSMENT_CONFIGS).forEach(function (c) {
    if (tSet[c.teacherId]) cfgByTeacher[c.teacherId] = normalizeScoringConfig_(c);
  });

  var detailsByAss = {};
  dbGetAll_(SHEETS.ASSESSMENT_DETAILS).forEach(function (d) {
    if (!detailsByAss[d.assessmentId]) detailsByAss[d.assessmentId] = [];
    detailsByAss[d.assessmentId].push(d);
  });

  var allAss = dbGetAll_(SHEETS.ASSESSMENTS);
  var changed = false;
  var now = nowIso_();
  for (var i = 0; i < allAss.length; i++) {
    var a = allAss[i];
    var tid = stuTeacher[a.studentId];
    if (!tid) continue;
    var cfg = cfgByTeacher[tid] || DEFAULT_SCORING_CONFIG_;
    var dets = detailsByAss[a.id] || [];
    var rawScore = dets.length > 0
      ? calculateTaskScoreRaw_(dets.map(function (d) { return toInt_(d.value, 0); }))
      : (toFloat_(a.score, 0) || 0);
    var nextScore = roundScore_(rawScore, cfg.roundingMode);
    var nextPred = evaluatePredicate_(nextScore, cfg).predicate;
    if (String(nextScore) !== String(a.score) || nextPred !== a.predicate) {
      a.score = String(nextScore);
      a.predicate = nextPred;
      a.updatedAt = now;
      changed = true;
    }
  }
  if (changed) {
    dbReplaceAllRows_(SHEETS.ASSESSMENTS, allAss);
  }
}

function recalculateAssessmentsForObjective_(objectiveId) {
  var lo = dbFindById_(SHEETS.LEARNING_OBJECTIVES, objectiveId);
  if (!lo) return;
  var rawCfg = dbFindOne_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return c.teacherId === lo.teacherId; });
  var cfg = normalizeScoringConfig_(rawCfg);
  var allAss = dbGetAll_(SHEETS.ASSESSMENTS);
  var allDets = dbGetAll_(SHEETS.ASSESSMENT_DETAILS);
  var detsByAss = {};
  allDets.forEach(function (d) {
    if (!detsByAss[d.assessmentId]) detsByAss[d.assessmentId] = [];
    detsByAss[d.assessmentId].push(d);
  });
  var changed = false;
  var now = nowIso_();
  for (var i = 0; i < allAss.length; i++) {
    var a = allAss[i];
    if (a.learningObjectiveId !== objectiveId) continue;
    var dets = detsByAss[a.id] || [];
    if (dets.length === 0) continue;
    var nextScore = calculateTaskScore_(dets.map(function (d) { return toInt_(d.value, 0); }), cfg.roundingMode);
    var nextPred = evaluatePredicate_(nextScore, cfg).predicate;
    if (String(nextScore) !== String(a.score) || nextPred !== a.predicate) {
      a.score = String(nextScore);
      a.predicate = nextPred;
      a.updatedAt = now;
      changed = true;
    }
  }
  if (changed) {
    dbReplaceAllRows_(SHEETS.ASSESSMENTS, allAss);
  }
}

// ============================================================================
// Student Deliverables (Panduan 2026) & Portfolio Bundle
// ============================================================================

var TASK_TYPES_ = ["JOB_SHEET", "SELF_ASSESSMENT", "REFLECTION", "PORTFOLIO_BUSINESS"];

function validateDeliverablePayload_(taskType, raw) {
  var p = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  if (taskType === "JOB_SHEET") {
    var brief = strTrim_(p.briefSummary);
    var steps = strTrim_(p.workStepsResult);
    if (brief.length < 5) return { ok: false, error: "Ringkasan brief / instruksi kerja minimal 5 karakter." };
    if (steps.length < 10) return { ok: false, error: "Catatan tahapan kerja & hasil minimal 10 karakter." };
    var k3 = Array.isArray(p.k3lhChecklist)
      ? p.k3lhChecklist.map(function (x) { return strTrim_(x).slice(0, 300); }).filter(function (x) { return x.length >= 2; }).slice(0, 20)
      : [];
    return {
      ok: true,
      data: {
        briefSummary: brief.slice(0, 2000),
        k3lhChecklist: k3,
        toolsUsed: strTrim_(p.toolsUsed).slice(0, 500),
        workStepsResult: steps.slice(0, 3000),
        challengesAndSolution: strTrim_(p.challengesAndSolution).slice(0, 1500)
      }
    };
  }
  if (taskType === "SELF_ASSESSMENT") {
    var items = Array.isArray(p.items) ? p.items : [];
    var cleanItems = items.map(function (it) {
      return {
        category: strTrim_(it && it.category).slice(0, 120),
        statement: strTrim_(it && it.statement).slice(0, 500),
        answer: (it && it.answer === "SALAH") ? "SALAH" : "BENAR"
      };
    }).filter(function (it) { return it.statement.length >= 3; }).slice(0, 30);
    if (cleanItems.length === 0) return { ok: false, error: "Minimal 1 pernyataan asesmen mandiri wajib dijawab." };
    return {
      ok: true,
      data: {
        moduleTitle: strTrim_(p.moduleTitle || "Asesmen Mandiri PKL").slice(0, 200),
        items: cleanItems
      }
    };
  }
  if (taskType === "REFLECTION") {
    var answers = Array.isArray(p.answers) ? p.answers : [];
    var cleanAns = answers.map(function (qa) {
      return {
        question: strTrim_(qa && qa.question).slice(0, 500),
        answer: strTrim_(qa && qa.answer).slice(0, 2000)
      };
    }).filter(function (qa) { return qa.question.length >= 3; }).slice(0, 15);
    if (cleanAns.length === 0) return { ok: false, error: "Minimal 1 pertanyaan refleksi wajib dijawab." };
    for (var i = 0; i < cleanAns.length; i++) {
      if (cleanAns[i].answer.length < 5) {
        return { ok: false, error: "Jawaban refleksi nomor " + (i + 1) + " minimal 5 karakter." };
      }
    }
    return {
      ok: true,
      data: {
        moduleTitle: strTrim_(p.moduleTitle || "Jurnal Refleksi Murid").slice(0, 200),
        answers: cleanAns
      }
    };
  }
  if (taskType === "PORTFOLIO_BUSINESS") {
    var flow = strTrim_(p.businessFlowObservation);
    var port = strTrim_(p.portfolioSummary);
    var idea = strTrim_(p.entrepreneurshipIdea);
    if (flow.length < 10) return { ok: false, error: "Uraian alur bisnis DUDI minimal 10 karakter." };
    if (port.length < 5) return { ok: false, error: "Ringkasan portofolio/produk karya minimal 5 karakter." };
    if (idea.length < 5) return { ok: false, error: "Gagasan peluang wirausaha minimal 5 karakter." };
    return {
      ok: true,
      data: {
        businessFlowObservation: flow.slice(0, 3000),
        teamAndSopNotes: strTrim_(p.teamAndSopNotes).slice(0, 2000),
        portfolioSummary: port.slice(0, 2000),
        entrepreneurshipIdea: idea.slice(0, 2000)
      }
    };
  }
  return { ok: false, error: "Jenis tugas tidak dikenal." };
}

function getDefaultSelfAssessmentItems_(concentration) {
  var c = strTrim_(concentration).toLowerCase();
  var base = [
    { category: "Orientasi & Tata Tertib", statement: "Saya wajib memahami POS (Prosedur Operasional Standar), K3LH, serta aturan kerahasiaan data (NDA) tempat PKL sebelum mengerjakan tugas nyata." },
    { category: "Kesiapan Kerja", statement: "Saya dapat mengabaikan instruksi keselamatan kerja (APD / pengecekan alat) apabila tenggat waktu pekerjaan sudah mendesak." },
    { category: "Etika & Dokumentasi", statement: "Setiap tugas praktik PKL harus dicatat pada jurnal/lembar kerja dan dikonsultasikan kepada instruktur DUDI." }
  ];
  if (c.indexOf("dkv") >= 0 || c.indexOf("desain komunikasi visual") >= 0) {
    return base.concat([
      { category: "Prinsip & Teknis DKV", statement: "Desain untuk kebutuhan cetak offset/digital wajib memakai mode warna CMYK, resolusi minimal 300 DPI, serta pengaturan bleed & safety margin." },
      { category: "Hak Cipta & NDA", statement: "Desainer boleh mengunggah hasil desain proyek klien yang belum dirilis resmi ke media sosial pribadi sebagai portofolio." }
    ]);
  }
  if (c.indexOf("komputer") >= 0 || c.indexOf("tkj") >= 0) {
    return base.concat([
      { category: "K3LH Optik & Jaringan", statement: "Backup konfigurasi perangkat router/switch wajib dilakukan sebelum mengubah konfigurasi jaringan produksi." },
      { category: "Penanganan Limbah Optik", statement: "Potongan pecahan serat optik (fiber optic) aman dibuang ke tempat sampah kertas biasa tanpa wadah khusus." }
    ]);
  }
  if (c.indexOf("farmasi") >= 0) {
    return base.concat([
      { category: "Keselamatan Pasien", statement: "Penulisan etiket, pengecekan ED (kedaluwarsa), serta prinsip LASA/High Alert wajib melalui double check Apoteker atau TTK." },
      { category: "Penyimpanan FEFO", statement: "Obat yang tanggal kedaluwarsanya lebih lambat harus diletakkan paling depan agar keluar terlebih dahulu." }
    ]);
  }
  if (c.indexOf("sepeda motor") >= 0 || c.indexOf("tsm") >= 0) {
    return base.concat([
      { category: "K3LH & Standar BPR", statement: "Pengencangan baut komponen kritis (as roda, kepala silinder) wajib mengacu pada torsi standar pada Buku Pedoman Reparasi (BPR)." },
      { category: "Pengelolaan Limbah B3", statement: "Oli bekas dan aki bekas bengkel boleh dibuang langsung ke saluran air biasa bersama air cucian." }
    ]);
  }
  if (c.indexOf("akuntansi") >= 0 || c.indexOf("perbankan") >= 0) {
    return base.concat([
      { category: "Integritas & Dokumen Sumber", statement: "Setiap transaksi pencatatan jurnal atau pelayanan nasabah wajib diverifikasi kelengkapan dokumen sumber/KYC-nya secara teliti." },
      { category: "Kerahasiaan Data", statement: "Data saldo rekening nasabah atau laporan pajak perusahaan klien boleh difoto untuk dibagikan ke grup percakapan umum." }
    ]);
  }
  return base.concat([
    { category: "Kualitas Output & Mutu", statement: "Pemeriksaan kualitas akhir (quality control) dilakukan sebelum hasil pekerjaan diserahkan kepada instruktur atau pelanggan." },
    { category: "Komunikasi Profesional", statement: "Apabila menemui kendala teknis di lapangan, murid cukup berdiam diri tanpa melaporkan kepada instruktur." }
  ]);
}

function getDefaultReflectionQuestions_(concentration) {
  return [
    "Menghadapi Masalah: Selama mengerjakan tugas di bidang " + (concentration || "PKL") + ", kendala teknis atau komunikasi apa yang paling menantang, dan bagaimana Anda menyelesaikannya bersama instruktur DUDI?",
    "Keberhasilan: Tahapan kerja atau kompetensi apa yang menurut Anda sudah terlaksana dengan sangat baik sesuai SOP & budaya kerja DUDI?",
    "Pengembangan Diri: Keterampilan lanjutan apa yang ingin Anda tingkatkan pada penugasan berikutnya atau setelah lulus SMK?"
  ];
}

function getStudentPortfolioBundle_(studentId, teacherIdScope) {
  var student = dbFindById_(SHEETS.STUDENTS, studentId);
  if (!student) return null;
  if (teacherIdScope && student.teacherId !== teacherIdScope) return null;

  var teacher = dbFindById_(SHEETS.TEACHERS, student.teacherId);
  if (!teacher) return null;

  var sys = getGlobalSystemSettings_();
  var rawCfg = dbFindOne_(SHEETS.ASSESSMENT_CONFIGS, function (c) { return c.teacherId === teacher.id; });
  var dudiById = {};
  dbGetAll_(SHEETS.DUDI_PARTNERS).forEach(function (d) { dudiById[d.id] = d; });

  var placements = dbFilter_(SHEETS.PLACEMENTS, function (p) { return p.studentId === student.id; })
    .sort(function (a, b) { return toInt_(a.rotationOrder, 1) - toInt_(b.rotationOrder, 1); });
  var placementDudiIds = placements.map(function (p) { return p.dudiId; });

  var allObjectives = dbFilter_(SHEETS.LEARNING_OBJECTIVES, function (o) {
    if (o.teacherId !== student.teacherId) return false;
    if (o.dudiId && placementDudiIds.indexOf(o.dudiId) >= 0) return true;
    if (!o.dudiId && o.assessorRole === "TEACHER") return matchesConcentration_(o.concentration, student.concentration);
    return false;
  }).sort(function (a, b) {
    if (a.assessorRole !== b.assessorRole) return a.assessorRole === "INSTRUCTOR" ? -1 : 1;
    return toInt_(a.orderIndex, 0) - toInt_(b.orderIndex, 0);
  });

  var objById = {};
  allObjectives.forEach(function (o) { objById[o.id] = o; });
  dbGetAll_(SHEETS.LEARNING_OBJECTIVES).forEach(function (o) {
    if (!objById[o.id]) objById[o.id] = o;
  });

  var logbooks = dbFilter_(SHEETS.STUDENT_LOGBOOKS, function (l) { return l.studentId === student.id; })
    .sort(function (a, b) { return String(b.entryDate || "").localeCompare(String(a.entryDate || "")); });

  var submissions = dbFilter_(SHEETS.STUDENT_SUBMISSIONS, function (s) { return s.studentId === student.id; })
    .sort(function (a, b) { return String(b.workDate || "").localeCompare(String(a.workDate || "")); });

  return {
    student: {
      id: student.id,
      nis: student.nis,
      name: student.name,
      className: student.className,
      programKeahlian: student.programKeahlian,
      concentration: student.concentration,
      phone: student.phone || "",
      email: student.email || "",
      avatarUrl: student.avatarUrl || "",
      signatureUrl: student.signatureUrl || ""
    },
    teacher: {
      id: teacher.id,
      name: teacher.name,
      nip: teacher.nip || "",
      signatureUrl: teacher.signatureUrl || "",
      schoolName: sys.schoolName || teacher.schoolName || APP_CONFIG.DEFAULT_SCHOOL_NAME,
      schoolAddress: sys.schoolAddress || teacher.schoolAddress || ""
    },
    config: {
      cityName: sys.cityName || (rawCfg && rawCfg.cityName) || APP_CONFIG.DEFAULT_CITY_NAME,
      academicYear: sys.academicYear || (rawCfg && rawCfg.academicYear) || APP_CONFIG.DEFAULT_ACADEMIC_YEAR,
      headmasterName: sys.headmasterName,
      headmasterNip: sys.headmasterNip
    },
    letterheadUrl: sys.letterheadUrl,
    placements: placements.map(function (p) {
      var d = dudiById[p.dudiId] || {};
      return {
        id: p.id,
        dudiId: p.dudiId,
        dudiName: d.name || "-",
        dudiAddress: d.address || "",
        instructorName: d.instructorName || "-",
        instructorSignatureUrl: d.instructorSignatureUrl || "",
        jobTitle: p.jobTitle || "",
        startDate: p.startDate || "",
        endDate: p.endDate || "",
        rotationOrder: toInt_(p.rotationOrder, 1),
        status: p.status || "ACTIVE"
      };
    }),
    objectives: allObjectives.map(function (o) {
      return {
        id: o.id,
        title: o.title,
        assessorRole: o.assessorRole,
        dudiName: o.dudiId && dudiById[o.dudiId] ? dudiById[o.dudiId].name : null
      };
    }),
    logbooks: logbooks.map(function (l) {
      return {
        id: l.id,
        activityDate: l.entryDate,
        title: l.activityTitle,
        description: l.activityDetail,
        reflection: l.reflection || ""
      };
    }),
    submissions: submissions.map(function (s) {
      var lo = s.learningObjectiveId ? objById[s.learningObjectiveId] : null;
      return {
        id: s.id,
        taskType: s.taskType,
        learningObjectiveId: s.learningObjectiveId || null,
        learningObjectiveTitle: lo ? lo.title : null,
        learningObjectiveRole: lo ? lo.assessorRole : null,
        taskNumber: toInt_(s.taskNumber, 1),
        title: s.title,
        workDate: s.workDate,
        payload: parseJsonObjectSafe_(s.payloadJson, {}),
        evidenceUrl: s.evidenceUrl || "",
        attachmentDriveId: s.attachmentDriveId || "",
        attachmentUrl: s.attachmentUrl || "",
        attachmentName: s.attachmentName || "",
        attachmentMime: s.attachmentMime || "",
        hasAttachment: Boolean(s.attachmentUrl || s.attachmentDriveId),
        status: s.status || "SUBMITTED",
        reviewerNote: s.reviewerNote || "",
        updatedAt: s.updatedAt || s.createdAt
      };
    })
  };
}

// ============================================================================
// Direktori Akun Portal Murid & DUDI (Admin semua guru / Teacher khusus bimbingan)
// ============================================================================

function getAdminPortalDirectory_(rawFilters, ownerTeacherIdScope) {
  var scopedOwner = strTrim_(ownerTeacherIdScope);
  var filters = {
    teacherId: scopedOwner || strTrim_(rawFilters && rawFilters.teacherId),
    className: strTrim_(rawFilters && rawFilters.className),
    concentration: strTrim_(rawFilters && rawFilters.concentration),
    dudiId: strTrim_(rawFilters && rawFilters.dudiId),
    status: strTrim_(rawFilters && rawFilters.status) || "ALL",
    q: strTrim_(rawFilters && rawFilters.q)
  };

  var sys = getGlobalSystemSettings_();
  var allTeachers = dbGetAll_(SHEETS.TEACHERS);
  var teacherById = {};
  allTeachers.forEach(function (t) { teacherById[t.id] = t; });

  var activeTeachers = allTeachers.filter(function (t) {
    if (scopedOwner) return t.id === scopedOwner && toBool_(t.isActive, true);
    return t.role === "TEACHER" && toBool_(t.isActive, true);
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  var allStudents = dbFilter_(SHEETS.STUDENTS, function (s) {
    return scopedOwner ? s.teacherId === scopedOwner : true;
  }).sort(function (a, b) {
    var c = String(a.className || "").localeCompare(String(b.className || ""));
    return c !== 0 ? c : String(a.name || "").localeCompare(String(b.name || ""));
  });

  var allDudis = dbFilter_(SHEETS.DUDI_PARTNERS, function (d) {
    return scopedOwner ? d.teacherId === scopedOwner : true;
  }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

  var dudiById = {};
  allDudis.forEach(function (d) { dudiById[d.id] = d; });
  var stuById = {};
  allStudents.forEach(function (s) { stuById[s.id] = s; });

  // Auto-heal PIN murid kosong
  var needSaveStudents = false;
  var rawStudentsAll = dbGetAll_(SHEETS.STUDENTS);
  var generatedPinMap = {};
  allStudents.forEach(function (s) {
    var p = decryptPin_(s.portalPin);
    if (!p) {
      p = generatePinCode_();
      generatedPinMap[s.id] = p;
      for (var i = 0; i < rawStudentsAll.length; i++) {
        if (rawStudentsAll[i].id === s.id) {
          rawStudentsAll[i].portalPin = encryptPin_(p);
          rawStudentsAll[i].updatedAt = nowIso_();
          needSaveStudents = true;
          break;
        }
      }
    }
  });
  if (needSaveStudents) {
    dbReplaceAllRows_(SHEETS.STUDENTS, rawStudentsAll);
  }

  var allPlacements = dbGetAll_(SHEETS.PLACEMENTS);
  var plsByStudent = {};
  var plsByDudi = {};
  allPlacements.forEach(function (p) {
    if (!plsByStudent[p.studentId]) plsByStudent[p.studentId] = [];
    plsByStudent[p.studentId].push(p);
    if (!plsByDudi[p.dudiId]) plsByDudi[p.dudiId] = [];
    plsByDudi[p.dudiId].push(p);
  });

  var logCountByStu = {};
  dbGetAll_(SHEETS.STUDENT_LOGBOOKS).forEach(function (l) {
    logCountByStu[l.studentId] = (logCountByStu[l.studentId] || 0) + 1;
  });
  var subCountByStu = {};
  dbGetAll_(SHEETS.STUDENT_SUBMISSIONS).forEach(function (s) {
    subCountByStu[s.studentId] = (subCountByStu[s.studentId] || 0) + 1;
  });

  var objCountByDudi = {};
  var objToDudi = {};
  dbGetAll_(SHEETS.LEARNING_OBJECTIVES).forEach(function (o) {
    if (o.assessorRole === "INSTRUCTOR" && o.dudiId) {
      objCountByDudi[o.dudiId] = (objCountByDudi[o.dudiId] || 0) + 1;
      objToDudi[o.id] = o.dudiId;
    }
  });
  var assessCountByDudi = {};
  dbGetAll_(SHEETS.ASSESSMENTS).forEach(function (a) {
    var did = objToDudi[a.learningObjectiveId];
    if (did) assessCountByDudi[did] = (assessCountByDudi[did] || 0) + 1;
  });

  var mappedStudents = allStudents.map(function (s) {
    var t = teacherById[s.teacherId] || {};
    var pls = (plsByStudent[s.id] || []).slice().sort(function (a, b) {
      return toInt_(a.rotationOrder, 1) - toInt_(b.rotationOrder, 1);
    });
    var activePl = pls.find(function (p) { return p.status === "ACTIVE"; }) || pls[0] || null;
    var activeDudi = activePl ? dudiById[activePl.dudiId] : null;
    var rotSum = pls.length === 0
      ? "Belum Ditempatkan"
      : pls.map(function (p) {
          var dn = dudiById[p.dudiId] ? dudiById[p.dudiId].name : "-";
          return "R" + toInt_(p.rotationOrder, 1) + ": " + dn;
        }).join(" · ");
    var pin = generatedPinMap[s.id] || decryptPin_(s.portalPin);
    return {
      id: s.id,
      nis: s.nis,
      name: s.name,
      className: s.className,
      programKeahlian: s.programKeahlian,
      concentration: s.concentration,
      portalPin: pin,
      portalPath: "portal-murid.html?nis=" + encodeURIComponent(s.nis),
      teacherId: s.teacherId,
      teacherName: t.name || "-",
      teacherEmail: t.email || "",
      placementsCount: pls.length,
      dudiIds: pls.map(function (p) { return p.dudiId; }),
      activeDudiId: activePl ? activePl.dudiId : null,
      activeDudiName: activeDudi ? activeDudi.name : null,
      rotationSummary: rotSum,
      logbookCount: logCountByStu[s.id] || 0,
      submissionCount: subCountByStu[s.id] || 0,
      submittedTaskCount: subCountByStu[s.id] || 0,
      updatedAt: s.updatedAt || s.createdAt
    };
  });

  var mappedDudis = allDudis.map(function (d) {
    var t = teacherById[d.teacherId] || {};
    var pls = plsByDudi[d.id] || [];
    var stuNamesMap = {};
    var stuNames = [];
    pls.forEach(function (p) {
      var st = stuById[p.studentId];
      if (st && !stuNamesMap[st.id]) {
        stuNamesMap[st.id] = true;
        stuNames.push(st.name + " (" + st.nis + ")");
      }
    });
    return {
      id: d.id,
      name: d.name,
      address: d.address || "",
      instructorName: d.instructorName,
      instructorContact: d.instructorContact || "",
      concentration: d.concentration || "",
      accessSlug: d.accessToken,
      portalPath: "portal-dudi.html?token=" + encodeURIComponent(d.accessToken),
      accessPin: decryptPin_(d.pinCode),
      hasSignature: Boolean(strTrim_(d.instructorSignatureUrl)),
      teacherId: d.teacherId,
      teacherName: t.name || "-",
      teacherEmail: t.email || "",
      studentCount: stuNames.length,
      studentNames: stuNames,
      objectiveCount: objCountByDudi[d.id] || 0,
      assessmentCount: assessCountByDudi[d.id] || 0,
      pinAttempts: toInt_(d.failedPinAttempts, 0),
      pinLockedUntil: strTrim_(d.pinLockedUntil) || null,
      updatedAt: d.updatedAt || d.createdAt
    };
  });

  var qLower = filters.q.toLowerCase();
  var filteredStudents = mappedStudents.filter(function (s) {
    if (filters.teacherId && s.teacherId !== filters.teacherId) return false;
    if (filters.className && s.className.toLowerCase() !== filters.className.toLowerCase()) return false;
    if (filters.concentration && s.concentration.toLowerCase() !== filters.concentration.toLowerCase()) return false;
    if (filters.dudiId && s.dudiIds.indexOf(filters.dudiId) < 0) return false;
    if (filters.status === "ACTIVE" && s.placementsCount === 0) return false;
    if (filters.status === "BELUM_DITEMPATKAN" && s.placementsCount > 0) return false;
    if (filters.status === "WITH_ACTIVITY" && s.logbookCount === 0 && s.submissionCount === 0) return false;
    if (qLower) {
      var hay = [s.name, s.nis, s.className, s.concentration, s.portalPin, s.teacherName, s.rotationSummary].join(" ").toLowerCase();
      if (hay.indexOf(qLower) < 0) return false;
    }
    return true;
  });

  var filteredDudis = mappedDudis.filter(function (d) {
    if (filters.teacherId && d.teacherId !== filters.teacherId) return false;
    if (filters.concentration && d.concentration.toLowerCase() !== filters.concentration.toLowerCase()) return false;
    if (filters.dudiId && d.id !== filters.dudiId) return false;
    if (filters.status === "ACTIVE" && d.studentCount === 0) return false;
    if (filters.status === "BELUM_DITEMPATKAN" && d.studentCount > 0) return false;
    if (filters.status === "WITH_ACTIVITY" && d.assessmentCount === 0) return false;
    if (qLower) {
      var hay = [d.name, d.instructorName, d.concentration, d.accessSlug, d.accessPin, d.teacherName, d.studentNames.join(" ")].join(" ").toLowerCase();
      if (hay.indexOf(qLower) < 0) return false;
    }
    return true;
  });

  var classSet = {};
  mappedStudents.forEach(function (s) { if (s.className) classSet[s.className] = true; });
  var concSet = {};
  mappedStudents.forEach(function (s) { if (s.concentration) concSet[s.concentration] = true; });
  mappedDudis.forEach(function (d) { if (d.concentration) concSet[d.concentration] = true; });
  var nowMs = Date.now();

  return {
    school: {
      name: sys.schoolName,
      address: sys.schoolAddress,
      cityName: sys.cityName,
      academicYear: sys.academicYear,
      logoUrl: sys.logoUrl,
      letterheadUrl: sys.letterheadUrl,
      studentPortalEnabled: sys.studentPortalEnabled,
      portalBaseUrl: sys.portalBaseUrl,
      headmasterName: sys.headmasterName,
      headmasterNip: sys.headmasterNip
    },
    filters: filters,
    filterOptions: {
      teachers: activeTeachers.map(function (t) { return { id: t.id, name: t.name, email: t.email }; }),
      classes: Object.keys(classSet).sort(),
      concentrations: Object.keys(concSet).sort(),
      dudis: mappedDudis.map(function (d) { return { id: d.id, name: d.name, teacherId: d.teacherId }; })
    },
    stats: {
      totalStudents: mappedStudents.length,
      filteredStudents: filteredStudents.length,
      studentsWithPlacement: mappedStudents.filter(function (s) { return s.placementsCount > 0; }).length,
      studentsWithDeliverables: mappedStudents.filter(function (s) { return s.submissionCount > 0 || s.logbookCount > 0; }).length,
      totalDudis: mappedDudis.length,
      filteredDudis: filteredDudis.length,
      dudisWithStudents: mappedDudis.filter(function (d) { return d.studentCount > 0; }).length,
      dudisLocked: mappedDudis.filter(function (d) { return d.pinLockedUntil && new Date(d.pinLockedUntil).getTime() > nowMs; }).length
    },
    students: filteredStudents,
    dudis: filteredDudis,
    generatedAt: nowIso_()
  };
}
