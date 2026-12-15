/**
 * Entry Point & Router API Google Apps Script
 * SIM-Nilai PKL SMK (Panduan Revisi 27 Agustus 2026)
 * Mendukung Dual-Host:
 *   1) Frontend Eksternal (GitHub Pages / Google Sites / Static Host) via HTTP POST (text/plain) & GET
 *   2) Frontend Internal Google Apps Script via google.script.run.handleRpcRequest(...)
 */

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var action = strTrim_(params.action);

  if (action) {
    var safeGetActions = {
      ping: true,
      getPublicBranding: true,
      dudiInfo: true
    };
    if (!safeGetActions[action]) {
      return jsonResponse_({
        ok: false,
        status: 405,
        error: "Aksi '" + action + "' wajib dikirim melalui HTTP POST (application/json atau text/plain)."
      });
    }
    return jsonResponse_(executeActionSafe_(action, params, {}));
  }

  // Halaman status API profesional bila URL /exec dibuka langsung di browser
  var sys = {};
  try { sys = handleGetPublicBranding_(); } catch (err) { sys = { schoolName: APP_CONFIG.DEFAULT_SCHOOL_NAME }; }
  var portalLink = sys.portalBaseUrl
    ? '<p style="margin-top:16px"><a href="' + sys.portalBaseUrl + '" target="_top" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#0369a1;color:#fff;text-decoration:none;font-weight:700">Buka Aplikasi Web SIM-Nilai PKL →</a></p>'
    : "";
  var html = '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Backend API — SIM-Nilai PKL SMK</title></head>' +
    '<body style="font-family:system-ui,-apple-system,sans-serif;background:linear-gradient(135deg,#e0f2fe,#f0fdf4);min-height:100vh;margin:0;display:flex;align-items:center;justify-content:center;padding:24px;color:#0f172a">' +
    '<div style="max-width:560px;background:#fff;border:1px solid #cbd5e1;border-radius:16px;padding:28px;box-shadow:0 12px 32px rgba(15,23,42,.08)">' +
    '<div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#ecfdf5;color:#047857;font-size:12px;font-weight:700">API AKTIF · GOOGLE APPS SCRIPT</div>' +
    '<h1 style="margin:12px 0 6px;font-size:22px;color:#0c4a6e">SIM-Nilai PKL SMK (Panduan 2026)</h1>' +
    '<p style="margin:0;color:#475569;font-size:14px">' + (sys.schoolName || APP_CONFIG.DEFAULT_SCHOOL_NAME) + '</p>' +
    '<p style="margin:14px 0 0;font-size:13px;color:#334155;line-height:1.6">Endpoint Web App ini berfungsi sebagai backend database Google Spreadsheet, penyimpanan Google Drive, dan integrasi Gemini AI untuk frontend HTML mandiri (GitHub Pages / Google Sites).</p>' +
    portalLink +
    '</div></body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle("Backend API — SIM-Nilai PKL SMK")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : "";
    if (!rawBody) {
      return jsonResponse_({ ok: false, status: 400, error: "Request body kosong." });
    }
    var req;
    try {
      req = JSON.parse(rawBody);
    } catch (parseErr) {
      return jsonResponse_({ ok: false, status: 400, error: "Format JSON request tidak valid." });
    }
    var action = strTrim_(req.action);
    var payload = (req.payload && typeof req.payload === "object") ? req.payload : {};
    var auth = {
      token: strTrim_(req.token || (req.auth && req.auth.token)),
      aiGateToken: strTrim_(req.aiGateToken || (req.auth && req.auth.aiGateToken)),
      dudiToken: strTrim_(req.dudiToken || (req.auth && req.auth.dudiToken)),
      studentToken: strTrim_(req.studentToken || (req.auth && req.auth.studentToken))
    };
    return jsonResponse_(executeActionSafe_(action, payload, auth));
  } catch (err) {
    return jsonResponse_({
      ok: false,
      status: err.httpStatus || 500,
      error: err.message || "Terjadi kesalahan internal pada server Apps Script."
    });
  }
}

/**
 * Dipanggil oleh frontend jika berjalan di dalam Google Apps Script HtmlService.
 */
function handleRpcRequest(action, payload, auth) {
  return executeActionSafe_(strTrim_(action), payload || {}, auth || {});
}

function executeActionSafe_(action, payload, auth) {
  clearDbCache_();
  try {
    var data = dispatchAction_(action, payload || {}, auth || {});
    return { ok: true, status: 200, data: data };
  } catch (err) {
    var status = err.httpStatus || 500;
    var msg = err.message || "Terjadi kesalahan pada server.";
    Logger.log("[ERROR " + status + "] action=" + action + " msg=" + msg);
    return { ok: false, status: status, error: msg };
  }
}

function dispatchAction_(action, payload, auth) {
  switch (action) {
    // --- System / Public ---
    case "ping":
      return {
        ok: true,
        service: "SIM-Nilai PKL SMK (GAS)",
        version: "2.2",
        timestamp: nowIso_(),
        spreadsheetId: APP_CONFIG.SPREADSHEET_ID
      };
    case "batch":
      return handleBatchCalls_(payload, auth);
    case "setupDatabase":
      requireAdmin_(auth.token);
      return withScriptLock_(function () { return setupSheets(); });
    case "getPublicBranding":
      return handleGetPublicBranding_();

    // --- Auth & Profile ---
    case "login":
      return handleLogin_(payload);
    case "logout":
      return { ok: true };
    case "me":
      return handleMe_(auth);
    case "changePassword":
      return handleChangePassword_(payload, auth);
    case "getProfile":
      return handleGetProfile_(auth);
    case "updateProfile":
      return handleUpdateProfile_(payload, auth);

    // --- KKM Config & Dashboard ---
    case "getConfig":
      return handleGetConfig_(auth);
    case "updateConfig":
      return handleUpdateConfig_(payload, auth);
    case "getDashboard":
      return handleGetDashboard_(payload, auth);

    // --- Students, Placements (TRS), Teacher Assessments, Attendance ---
    case "listStudents":
      return handleListStudents_(payload, auth);
    case "createStudent":
      return handleCreateStudent_(payload, auth);
    case "getStudentDetail":
      return handleGetStudentDetail_(payload, auth);
    case "updateStudent":
      return handleUpdateStudent_(payload, auth);
    case "deleteStudent":
      return handleDeleteStudent_(payload, auth);
    case "bulkDeleteStudents":
      return handleBulkDeleteStudents_(payload, auth);
    case "setStudentPortalPin":
      return handleSetStudentPortalPin_(payload, auth);
    case "bulkSetStudentPin":
      return handleBulkSetStudentPin_(payload, auth);
    case "importStudents":
      return handleImportStudents_(payload, auth);
    case "createPlacement":
      return handleCreatePlacement_(payload, auth);
    case "updatePlacement":
      return handleUpdatePlacement_(payload, auth);
    case "deletePlacement":
      return handleDeletePlacement_(payload, auth);
    case "saveTeacherAssessment":
      return handleSaveTeacherAssessment_(payload, auth);
    case "deleteTeacherAssessment":
      return handleDeleteTeacherAssessment_(payload, auth);
    case "updateStudentAttendance":
      return handleUpdateStudentAttendance_(payload, auth);
    case "generateDescriptions":
      return handleGenerateDescriptions_(payload, auth);
    case "reviewSubmission":
      return handleReviewSubmission_(payload, auth);

    // --- DUDI Partners ---
    case "listDudis":
      return handleListDudis_(payload, auth);
    case "createDudi":
      return handleCreateDudi_(payload, auth);
    case "updateDudi":
      return handleUpdateDudi_(payload, auth);
    case "deleteDudi":
      return handleDeleteDudi_(payload, auth);
    case "bulkDeleteDudis":
      return handleBulkDeleteDudis_(payload, auth);
    case "regenerateDudi":
      return handleRegenerateDudi_(payload, auth);
    case "importDudis":
      return handleImportDudis_(payload, auth);

    // --- Rubrics & 28 Presets ---
    case "getPresets":
      return handleGetPresets_(auth);
    case "listRubrics":
      return handleListRubrics_(payload, auth);
    case "createRubric":
      return handleCreateRubric_(payload, auth);
    case "updateRubric":
      return handleUpdateRubric_(payload, auth);
    case "deleteRubric":
      return handleDeleteRubric_(payload, auth);
    case "loadPreset":
      return handleLoadPreset_(payload, auth);
    case "syncPreset":
      return handleSyncPreset_(payload, auth);
    case "duplicateRubricToDudi":
      return handleDuplicateRubricToDudi_(payload, auth);

    // --- Teaching Modules (6 Months) ---
    case "listModules":
      return handleListModules_(payload, auth);
    case "getModule":
      return handleGetModule_(payload, auth);
    case "generateModule":
      return handleGenerateModule_(payload, auth);
    case "createModule":
      return handleCreateModule_(payload, auth);
    case "updateModule":
      return handleUpdateModule_(payload, auth);
    case "deleteModule":
      return handleDeleteModule_(payload, auth);

    // --- Portals Directory, Reports, Word Image Helper, Drive Upload ---
    case "getPortalsDirectory":
      return handleGetPortalsDirectory_(payload, auth);
    case "getReportStudent":
      return handleGetReportStudent_(payload, auth);
    case "getReportDudiRubric":
      return handleGetReportDudiRubric_(payload, auth);
    case "getReportModule":
      return handleGetModule_(payload, auth);
    case "getReportPortfolio":
      return handleGetReportPortfolio_(payload, auth);
    case "getImagesAsDataUri":
      return handleGetImagesAsDataUri_(payload, auth);
    case "uploadFile":
      return handleUploadFile_(payload, auth);

    // --- Admin Management, System Settings, Safe Reset, AI Gate ---
    case "adminOverview":
      return handleAdminOverview_(payload, auth);
    case "adminCreateTeacher":
      return handleAdminCreateTeacher_(payload, auth);
    case "adminUpdateTeacher":
      return handleAdminUpdateTeacher_(payload, auth);
    case "adminDeleteTeacher":
      return handleAdminDeleteTeacher_(payload, auth);
    case "adminDeleteAuditLog":
      return handleAdminDeleteAuditLog_(payload, auth);
    case "adminGetSystemSettings":
      return handleAdminGetSystemSettings_(auth);
    case "adminUpdateSystemSettings":
      return handleAdminUpdateSystemSettings_(payload, auth);
    case "adminGetResetPreview":
      return handleAdminGetResetPreview_(auth);
    case "adminExecuteSchoolReset":
      return handleAdminExecuteSchoolReset_(payload, auth);
    case "adminGetAiSettings":
      return handleAdminGetAiSettings_(auth);
    case "adminUnlockAiSettings":
      return handleAdminUnlockAiSettings_(payload, auth);
    case "adminLockAiSettings":
      requireAdmin_(auth.token);
      return { ok: true, locked: true };
    case "adminUpdateAiSettings":
      return handleAdminUpdateAiSettings_(payload, auth);
    case "adminTestAiSettings":
      return handleAdminTestAiSettings_(payload, auth);
    case "adminDiscoverAiModels":
      return handleAdminDiscoverAiModels_(payload, auth);

    // --- Master Database & Teacher Claim ---
    case "adminListMasterStudents":
      return handleAdminListMasterStudents_(payload, auth);
    case "adminSaveMasterStudent":
      return handleAdminSaveMasterStudent_(payload, auth);
    case "adminDeleteMasterStudent":
      return handleAdminBulkMasterStudents_({ bulkAction: "DELETE", ids: [payload.id] }, auth);
    case "adminBulkMasterStudents":
      return handleAdminBulkMasterStudents_(payload, auth);
    case "adminImportMasterStudents":
      return handleAdminImportMasterStudents_(payload, auth);
    case "adminListMasterTeachers":
      return handleAdminListMasterTeachers_(payload, auth);
    case "adminSaveMasterTeacher":
      return handleAdminSaveMasterTeacher_(payload, auth);
    case "adminDeleteMasterTeacher":
      return handleAdminDeleteMasterTeacher_(payload, auth);
    case "adminSyncLiveMasterTeachers":
      return handleAdminSyncLiveMasterTeachers_(auth);
    case "adminProvisionMasterTeacher":
      return handleAdminProvisionMasterTeacher_(payload, auth);
    case "adminImportMasterTeachers":
      return handleAdminImportMasterTeachers_(payload, auth);
    case "adminListMasterDudis":
      return handleAdminListMasterDudis_(payload, auth);
    case "adminSaveMasterDudi":
      return handleAdminSaveMasterDudi_(payload, auth);
    case "adminDeleteMasterDudi":
      return handleAdminBulkMasterDudis_({ bulkAction: "DELETE", ids: [payload.id] }, auth);
    case "adminBulkMasterDudis":
      return handleAdminBulkMasterDudis_(payload, auth);
    case "adminImportMasterDudis":
      return handleAdminImportMasterDudis_(payload, auth);
    case "masterListForTeacher":
      return handleMasterListForTeacher_(payload, auth);
    case "masterClaim":
      return handleMasterClaim_(payload, auth);

    // --- Portal Instruktur DUDI ---
    case "dudiInfo":
      return handleDudiInfo_(payload);
    case "dudiVerifyPin":
      return handleDudiVerifyPin_(payload);
    case "dudiLogout":
      return { ok: true };
    case "dudiStudents":
      return handleDudiStudents_(payload, auth);
    case "dudiPlacementDetail":
      return handleDudiPlacementDetail_(payload, auth);
    case "dudiSaveAssessment":
      return handleDudiSaveAssessment_(payload, auth);
    case "dudiDeleteAssessment":
      return handleDudiDeleteAssessment_(payload, auth);
    case "dudiSaveFinalNote":
      return handleDudiSaveFinalNote_(payload, auth);

    // --- Portal Murid ---
    case "studentLogin":
      return handleStudentLogin_(payload);
    case "studentLogout":
      return { ok: true };
    case "studentMe":
      return handleStudentMe_(auth);
    case "studentUpdateProfile":
      return handleStudentUpdateProfile_(payload, auth);
    case "studentAddLogbook":
      return handleStudentAddLogbook_(payload, auth);
    case "studentDeleteLogbook":
      return handleStudentDeleteLogbook_(payload, auth);
    case "studentSaveSubmission":
      return handleStudentSaveSubmission_(payload, auth);
    case "studentDeleteSubmission":
      return handleStudentDeleteSubmission_(payload, auth);
    case "studentGetPortfolio":
      return handleGetReportPortfolio_(payload, auth);

    // --- Migrasi & Seed Terautentikasi Admin ---
    case "adminSeedDemoData":
      requireAdmin_(auth.token);
      return withScriptLock_(function () { return seedReferenceData_(); });
    case "adminImportFullMigration":
      return handleAdminImportFullMigration_(payload, auth);

    default:
      throw makeHttpError_(404, "Action API tidak dikenal: " + action);
  }
}

function handleBatchCalls_(payload, auth) {
  var calls = payload && payload.calls;
  if (!Array.isArray(calls) || calls.length === 0) {
    throw makeHttpError_(400, "Parameter batch 'calls' harus berupa array minimal 1 aksi.");
  }
  if (calls.length > 6) {
    throw makeHttpError_(400, "Maksimal 6 aksi dalam satu panggilan batch.");
  }
  for (var v = 0; v < calls.length; v++) {
    var checkAct = strTrim_(calls[v] && calls[v].action);
    if (!checkAct) throw makeHttpError_(400, "Setiap item batch wajib memiliki properti 'action'.");
    if (checkAct === "batch") throw makeHttpError_(400, "Nested batch tidak diperbolehkan.");
  }
  var results = [];
  for (var i = 0; i < calls.length; i++) {
    var item = calls[i] || {};
    var subAction = strTrim_(item.action);
    var subPayload = (item.payload && typeof item.payload === "object") ? item.payload : {};
    try {
      var resData = dispatchAction_(subAction, subPayload, auth);
      results.push({
        id: item.id || String(i),
        action: subAction,
        ok: true,
        status: 200,
        data: resData
      });
    } catch (err) {
      results.push({
        id: item.id || String(i),
        action: subAction,
        ok: false,
        status: err.httpStatus || 500,
        error: err.message || "Terjadi kesalahan pada sub-aksi batch."
      });
    }
  }
  return { results: results, count: results.length };
}
