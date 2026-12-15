/**
 * Inisialisasi & Seeding Data Awal Referensi SIM-Nilai PKL SMK (Panduan 2026)
 * Dapat dijalankan langsung dari Editor Google Apps Script (pilih fungsi setupDanSeedAwal -> Jalankan)
 * atau dari panel Admin -> Pengaturan Sistem.
 */

function setupDanSeedAwal() {
  return withScriptLock_(function () {
    var initRes = setupSheets();
    var seedRes = seedReferenceData_();
    return { ok: true, setup: initRes, seed: seedRes };
  });
}

function seedReferenceData_() {
  var existingTeachers = dbGetAll_(SHEETS.TEACHERS);
  if (existingTeachers.length > 1 || dbGetAll_(SHEETS.STUDENTS).length > 0) {
    return { skipped: true, reason: "Database sudah memiliki data guru/murid. Jalankan Reset Data Sekolah terlebih dahulu bila ingin mengisi ulang data awal." };
  }

  var now = nowIso_();
  var sys = getGlobalSystemSettings_();

  // Pastikan Admin utama tersedia
  var admin = dbFindOne_(SHEETS.TEACHERS, function (t) { return t.role === "ADMIN"; });
  if (!admin) {
    ensureInitialAdminAccount_();
    admin = dbFindOne_(SHEETS.TEACHERS, function (t) { return t.role === "ADMIN"; });
  }

  // 1. Guru Pembimbing Awal
  var guruId = generateId_("tch");
  dbInsert_(SHEETS.TEACHERS, {
    id: guruId,
    name: "Budi Santoso, S.Pd., M.Pd.",
    nip: "198205142009031004",
    email: "guru@smk.sch.id",
    username: "guru",
    phone: "081234500001",
    avatarUrl: "",
    signatureUrl: "",
    passwordHash: hashPassword_("GuruPKL#2026"),
    role: "TEACHER",
    isActive: "true",
    sessionVersion: "1",
    schoolName: sys.schoolName,
    schoolAddress: sys.schoolAddress,
    createdAt: now,
    updatedAt: now
  });

  dbInsert_(SHEETS.ASSESSMENT_CONFIGS, {
    id: generateId_("cfg"),
    teacherId: guruId,
    minPassingScore: "70",
    followUpThreshold: "",
    predicateMode: "KOMPETEN_BK",
    aggregationMode: "WEIGHTED",
    roundingMode: "ONE_DECIMAL",
    academicYear: sys.academicYear,
    cityName: sys.cityName,
    logoUrl: sys.logoUrl,
    letterheadUrl: sys.letterheadUrl,
    updatedAt: now
  });

  // 2. Mitra DUDI Awal (3 DUDI: Apotek, Klinik TRS, Bengkel TSM)
  var farmasiPreset = RUBRIC_PRESETS.FARMASI_2026;
  var tsmPreset = RUBRIC_PRESETS.TSM_2026;

  var dudiApotekId = generateId_("dudi");
  var dudiKlinikId = generateId_("dudi");
  var dudiBengkelId = generateId_("dudi");
  var pinEnc = encryptPin_("123456");

  dbInsertMany_(SHEETS.DUDI_PARTNERS, [
    {
      id: dudiApotekId,
      teacherId: guruId,
      name: "Apotek Saras Farma",
      address: "Jl. Kesehatan Raya No. 18, Klungkung",
      instructorName: "apt. Rina Wulandari, S.Farm.",
      instructorContact: "081234567890",
      instructorSignatureUrl: "",
      concentration: farmasiPreset.concentration,
      accessToken: "apotek-saras-farma-2026",
      pinCode: pinEnc,
      pinVersion: "1",
      failedPinAttempts: "0",
      pinLockedUntil: "",
      createdAt: now,
      updatedAt: now
    },
    {
      id: dudiKlinikId,
      teacherId: guruId,
      name: "Klinik & Apotek Medika Nusantara",
      address: "Jl. Puputan No. 88, Klungkung",
      instructorName: "apt. Hendri Saputra, M.Farm.",
      instructorContact: "081298765432",
      instructorSignatureUrl: "",
      concentration: farmasiPreset.concentration,
      accessToken: "klinik-medika-nusantara-2026",
      pinCode: pinEnc,
      pinVersion: "1",
      failedPinAttempts: "0",
      pinLockedUntil: "",
      createdAt: now,
      updatedAt: now
    },
    {
      id: dudiBengkelId,
      teacherId: guruId,
      name: "Bengkel Resmi Mitra Utama Motor",
      address: "Jl. Raya Bypass Kusamba Km. 4, Klungkung",
      instructorName: "Hendra Wijaya, S.T.",
      instructorContact: "081355577788",
      instructorSignatureUrl: "",
      concentration: tsmPreset.concentration,
      accessToken: "bengkel-mitra-motor-2026",
      pinCode: pinEnc,
      pinVersion: "1",
      failedPinAttempts: "0",
      pinLockedUntil: "",
      createdAt: now,
      updatedAt: now
    }
  ]);

  // 3. Rubrik TP & Indikator (Farmasi + TSM)
  var losToInsert = [];
  var indsToInsert = [];
  function buildLo(dudiId, tplGroup, conc, spec, weight, orderIdx) {
    var loId = generateId_("tp");
    losToInsert.push({
      id: loId,
      teacherId: guruId,
      dudiId: dudiId || "",
      templateGroup: tplGroup,
      concentration: conc,
      title: spec.title,
      description: spec.description || "",
      assessorRole: spec.assessorRole,
      defaultFollowUp: spec.defaultFollowUp || "",
      weight: String(weight),
      orderIndex: String(orderIdx),
      createdAt: now,
      updatedAt: now
    });
    var inds = (spec.indicators || []).map(function (ind, idx) {
      var rec = {
        id: generateId_("ind"),
        learningObjectiveId: loId,
        category: ind.category || "",
        description: ind.description,
        orderIndex: String(idx + 1),
        createdAt: now
      };
      indsToInsert.push(rec);
      return rec;
    });
    return { id: loId, assessorRole: spec.assessorRole, defaultFollowUp: spec.defaultFollowUp || "", indicators: inds };
  }

  var fObjs = farmasiPreset.objectives;
  var tpApotekResep = buildLo(dudiApotekId, "FARMASI_2026", farmasiPreset.concentration, fObjs[0], 2, 1);
  var tpApotekAdmin = buildLo(dudiApotekId, "FARMASI_2026", farmasiPreset.concentration, fObjs[3], 1, 2);
  var tpKlinikFarmako = buildLo(dudiKlinikId, "FARMASI_2026", farmasiPreset.concentration, fObjs[1], 1, 1);
  var tpKlinikSwamed = buildLo(dudiKlinikId, "FARMASI_2026", farmasiPreset.concentration, fObjs[2], 1.5, 2);
  var tpGuruFarmasi1 = buildLo("", "FARMASI_2026", farmasiPreset.concentration, fObjs[4], 1, 1);
  var tpGuruFarmasi2 = buildLo("", "FARMASI_2026", farmasiPreset.concentration, fObjs[5], 1, 2);

  var tObjs = tsmPreset.objectives;
  var tpBengkel1 = buildLo(dudiBengkelId, "TSM_2026", tsmPreset.concentration, tObjs[0], 2, 1);
  var tpBengkel2 = buildLo(dudiBengkelId, "TSM_2026", tsmPreset.concentration, tObjs[1], 1, 2);
  var tpGuruTsm1 = buildLo("", "TSM_2026", tsmPreset.concentration, tObjs[2], 1, 3);
  var tpGuruTsm2 = buildLo("", "TSM_2026", tsmPreset.concentration, tObjs[3], 1, 4);

  dbInsertMany_(SHEETS.LEARNING_OBJECTIVES, losToInsert);
  dbInsertMany_(SHEETS.INDICATORS, indsToInsert);

  // 4. 3 Murid Referensi (Ananda: Finalisasi, Nadia: Rotasi TRS 2 DUDI, Rizky: Belum Kompeten <70)
  var stuAnandaId = generateId_("stu");
  var stuNadiaId = generateId_("stu");
  var stuRizkyId = generateId_("stu");

  dbInsertMany_(SHEETS.STUDENTS, [
    {
      id: stuAnandaId, nis: "20241001", name: "Ananda Putri Lestari", className: "XII Farmasi 1",
      concentration: farmasiPreset.concentration, programKeahlian: farmasiPreset.programKeahlian,
      phone: "081900010001", email: "ananda@siswa.smk.sch.id", avatarUrl: "", signatureUrl: "",
      teacherId: guruId, portalPin: pinEnc, portalPinVersion: "1", failedPortalPinAttempts: "0", portalPinLockedUntil: "",
      createdAt: now, updatedAt: now
    },
    {
      id: stuNadiaId, nis: "20241002", name: "Nadia Kusuma Dewi", className: "XII Farmasi 1",
      concentration: farmasiPreset.concentration, programKeahlian: farmasiPreset.programKeahlian,
      phone: "081900010002", email: "nadia@siswa.smk.sch.id", avatarUrl: "", signatureUrl: "",
      teacherId: guruId, portalPin: pinEnc, portalPinVersion: "1", failedPortalPinAttempts: "0", portalPinLockedUntil: "",
      createdAt: now, updatedAt: now
    },
    {
      id: stuRizkyId, nis: "20242001", name: "Rizky Pratama Putra", className: "XII TSM 1",
      concentration: tsmPreset.concentration, programKeahlian: tsmPreset.programKeahlian,
      phone: "081900020001", email: "rizky@siswa.smk.sch.id", avatarUrl: "", signatureUrl: "",
      teacherId: guruId, portalPin: pinEnc, portalPinVersion: "1", failedPortalPinAttempts: "0", portalPinLockedUntil: "",
      createdAt: now, updatedAt: now
    }
  ]);

  var plAnandaId = generateId_("pl");
  var plNadia1Id = generateId_("pl");
  var plNadia2Id = generateId_("pl");
  var plRizkyId = generateId_("pl");

  dbInsertMany_(SHEETS.PLACEMENTS, [
    {
      id: plAnandaId, studentId: stuAnandaId, dudiId: dudiApotekId,
      jobTitle: "Asisten Pelayanan Resep & Administrasi Apotek",
      startDate: "2025-12-01", endDate: "2026-05-30", status: "COMPLETED", rotationOrder: "1",
      instructorNote: "Murid cepat beradaptasi dengan ritme pelayanan resep apotek dan komunikatif terhadap pasien.",
      createdAt: now, updatedAt: now
    },
    {
      id: plNadia1Id, studentId: stuNadiaId, dudiId: dudiApotekId,
      jobTitle: "Rotasi 1 — Unit Pelayanan Resep & Logistik",
      startDate: "2025-12-01", endDate: "2026-02-28", status: "ROTATED", rotationOrder: "1",
      instructorNote: "Teliti pada penyiapan resep dan tertib mengarsipkan faktur.",
      createdAt: now, updatedAt: now
    },
    {
      id: plNadia2Id, studentId: stuNadiaId, dudiId: dudiKlinikId,
      jobTitle: "Rotasi 2 — Unit Swamedikasi & Farmakologi Klinik",
      startDate: "2026-03-02", endDate: "2026-05-30", status: "ACTIVE", rotationOrder: "2",
      instructorNote: "Perkembangan signifikan pada simulasi edukasi swamedikasi pasien.",
      createdAt: now, updatedAt: now
    },
    {
      id: plRizkyId, studentId: stuRizkyId, dudiId: dudiBengkelId,
      jobTitle: "Junior Mekanik Servis Berkala",
      startDate: "2025-12-01", endDate: "2026-05-30", status: "ACTIVE", rotationOrder: "1",
      instructorNote: "Wajib mengikuti sesi remedi praktik K3 kelistrikan, pengukuran multimeter, dan bleeding rem sebelum penarikan PKL.",
      createdAt: now, updatedAt: now
    }
  ]);

  // 5. Penilaian Multi-Tugas (0/1)
  var assToInsert = [];
  var detsToInsert = [];
  var cfg = DEFAULT_SCORING_CONFIG_;

  function addAss(stuId, plId, loObj, taskNo, dateStr, zeroIdxs, notes) {
    var assId = generateId_("ass");
    var vals = [];
    loObj.indicators.forEach(function (ind) {
      var ord = toInt_(ind.orderIndex, 0);
      var v = zeroIdxs.indexOf(ord) >= 0 ? 0 : 1;
      vals.push(v);
      detsToInsert.push({ id: generateId_("ad"), assessmentId: assId, indicatorId: ind.id, value: String(v), note: "" });
    });
    var sc = calculateTaskScore_(vals, cfg.roundingMode);
    var ev = evaluatePredicate_(sc, cfg);
    assToInsert.push({
      id: assId, studentId: stuId, placementId: plId || "", learningObjectiveId: loObj.id,
      taskNumber: String(taskNo), assessedAt: dateStr, score: String(sc), predicate: ev.predicate,
      notes: notes || "", followUpRecommendation: generateDefaultFollowUp_(sc, cfg, loObj.defaultFollowUp, loObj.assessorRole),
      assessedByRole: loObj.assessorRole, createdAt: now, updatedAt: now
    });
  }

  addAss(stuAnandaId, plAnandaId, tpApotekResep, 1, "2026-02-12", [7, 17, 18, 19], "Etiket perlu lebih rapi dan verifikasi pemahaman pasien perlu ditekankan.");
  addAss(stuAnandaId, plAnandaId, tpApotekResep, 2, "2026-04-20", [17], "Peningkatan sangat baik, komunikasi pasien ramah dan teliti.");
  addAss(stuAnandaId, plAnandaId, tpApotekAdmin, 1, "2026-02-25", [3], "Masih adaptasi input software kasir.");
  addAss(stuAnandaId, plAnandaId, tpApotekAdmin, 2, "2026-05-04", [], "Sangat cekatan dalam stok opname dan arsip faktur.");
  addAss(stuAnandaId, plAnandaId, tpGuruFarmasi1, 1, "2026-05-15", [], "Logbook lengkap, rapi, dan dikumpulkan tepat waktu setiap bulan.");
  addAss(stuAnandaId, plAnandaId, tpGuruFarmasi2, 1, "2026-05-22", [5], "Paparan jelas dan percaya diri; tambahkan tangkapan layar alur aplikasi kasir.");

  addAss(stuNadiaId, plNadia1Id, tpApotekResep, 1, "2026-01-18", [5, 7, 9, 17, 18], "Perlu ketelitian ulang saat double check kesesuaian resep.");
  addAss(stuNadiaId, plNadia1Id, tpApotekResep, 2, "2026-02-20", [17, 18], "Siap rotasi ke unit klinik, komunikasi obat terus dilatih.");
  addAss(stuNadiaId, plNadia1Id, tpApotekAdmin, 1, "2026-02-24", [2], "Pencatatan kartu stok tertib.");
  addAss(stuNadiaId, plNadia2Id, tpKlinikFarmako, 1, "2026-04-02", [5], "Pengelompokan FEFO/FIFO sangat rapi.");
  addAss(stuNadiaId, plNadia2Id, tpKlinikFarmako, 2, "2026-05-08", [], "Menguasai seluruh golongan dan penyimpanan sediaan obat.");
  addAss(stuNadiaId, plNadia2Id, tpKlinikSwamed, 1, "2026-04-15", [2, 4], "Masih ragu mengenali gejala yang harus dirujuk ke dokter.");
  addAss(stuNadiaId, plNadia2Id, tpKlinikSwamed, 2, "2026-05-12", [4], "Sudah membaik setelah sesi simulasi bersama apoteker.");
  addAss(stuNadiaId, plNadia1Id, tpGuruFarmasi1, 1, "2026-05-18", [6], "Disiplin lintas dua lokasi PKL terjaga baik.");
  addAss(stuNadiaId, plNadia1Id, tpGuruFarmasi2, 1, "2026-05-23", [], "Mampu membandingkan alur bisnis apotek ritel dan klinik dengan tajam.");

  addAss(stuRizkyId, plRizkyId, tpBengkel1, 1, "2026-02-10", [1, 4, 6, 8, 9, 11, 12, 16], "Belum membuka service manual sebelum bekerja.");
  addAss(stuRizkyId, plRizkyId, tpBengkel1, 2, "2026-04-14", [4, 8, 9, 11, 12, 14, 16], "Penggunaan multimeter dan bleeding rem masih butuh pendampingan.");
  addAss(stuRizkyId, plRizkyId, tpBengkel2, 1, "2026-04-18", [1, 4], "Pemilahan limbah B3 perlu dibiasakan kembali.");
  addAss(stuRizkyId, plRizkyId, tpGuruTsm1, 1, "2026-05-10", [3, 5, 8, 9], "Pengisian logbook harian sempat tertinggal 2 minggu.");

  dbInsertMany_(SHEETS.ASSESSMENTS, assToInsert);
  dbInsertMany_(SHEETS.ASSESSMENT_DETAILS, detsToInsert);

  // 6. Absensi & Catatan Akhir (Ananda sudah difinalisasi!)
  dbInsertMany_(SHEETS.ATTENDANCE_NOTES, [
    {
      id: generateId_("att"), studentId: stuAnandaId, sickDays: "1", permitDays: "0", absentDays: "0",
      teacherFinalNote: "Ananda menunjukkan etos kerja, ketelitian, dan kedisiplinan logbook yang sangat baik sepanjang PKL.",
      instructorFinalNote: "", customDescriptionsJson: "", finalizedAt: "2026-05-28T08:00:00.000Z", updatedAt: now
    },
    {
      id: generateId_("att"), studentId: stuNadiaId, sickDays: "2", permitDays: "1", absentDays: "0",
      teacherFinalNote: "Mampu menuntaskan dua rotasi TRS (Apotek ritel & Klinik) dengan adaptasi budaya kerja yang sangat baik.",
      instructorFinalNote: "", customDescriptionsJson: "", finalizedAt: "", updatedAt: now
    },
    {
      id: generateId_("att"), studentId: stuRizkyId, sickDays: "1", permitDays: "2", absentDays: "3",
      teacherFinalNote: "Memerlukan pendampingan intensif kedisiplinan kehadiran, kelengkapan logbook, dan jadwal ulang presentasi.",
      instructorFinalNote: "", customDescriptionsJson: "", finalizedAt: "", updatedAt: now
    }
  ]);

  // 7. Contoh Modul Ajar 6 Bulan & Master DB sinkron
  var dudiApotek = dbFindById_(SHEETS.DUDI_PARTNERS, dudiApotekId);
  if (dudiApotek) {
    var modCtx = buildModuleContextFromDb_(dudiApotek, {});
    var draft = buildTemplateTeachingModule_(modCtx);
    dbInsert_(SHEETS.TEACHING_MODULES, {
      id: generateId_("mod"),
      teacherId: guruId,
      dudiId: dudiApotekId,
      title: draft.title,
      programKeahlian: modCtx.programKeahlian,
      concentration: modCtx.concentration,
      phase: modCtx.phase,
      classSemester: modCtx.classSemester,
      duration: modCtx.duration,
      sourceMode: "TEMPLATE",
      aiModelUsed: "",
      objectiveIdsJson: JSON.stringify(modCtx.objectiveIds),
      contentJson: JSON.stringify(draft.content),
      createdAt: now,
      updatedAt: now
    });
  }

  // Sinkronkan Master DB awal
  dbInsert_(SHEETS.MASTER_TEACHERS, {
    id: generateId_("mtch"), name: "Budi Santoso, S.Pd., M.Pd.", nip: "198205142009031004",
    email: "guru@smk.sch.id", phone: "081234500001", department: "Farmasi & Otomotif",
    notes: "Guru Pembimbing Awal", linkedTeacherId: guruId, createdAt: now, updatedAt: now
  });

  recordAuditLog_({
    teacherId: guruId,
    studentId: stuAnandaId,
    actorRole: "TEACHER",
    actorLabel: "Budi Santoso, S.Pd., M.Pd.",
    action: "FINALIZE_REPORT",
    entityType: "Student",
    entityId: stuAnandaId,
    summary: "Data awal: Rapor PKL Ananda Putri Lestari difinalisasi dan dikunci."
  });

  return {
    ok: true,
    teachers: 2,
    dudis: 3,
    students: 3,
    objectives: losToInsert.length,
    assessments: assToInsert.length
  };
}
