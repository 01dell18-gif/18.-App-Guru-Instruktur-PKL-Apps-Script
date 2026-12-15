/**
 * Pengaturan Google Gemini AI, Auto-Discovery Model, Uji Koneksi,
 * Generator Deskripsi Konsolidasi (Lokal & AI Gemini),
 * serta Generator Modul Ajar PKL 6 Bulan (Lokal & AI Gemini).
 */

var FALLBACK_GEMINI_MODELS_ = [
  { id: "gemini-2.5-flash", displayName: "Gemini 2.5 Flash", description: "Cepat, stabil & hemat kuota" },
  { id: "gemini-2.5-flash-lite", displayName: "Gemini 2.5 Flash Lite", description: "Super cepat & ringan" },
  { id: "gemini-2.5-pro", displayName: "Gemini 2.5 Pro", description: "Analisis mendalam" },
  { id: "gemini-3-flash-preview", displayName: "Gemini 3 Flash Preview", description: "Cepat (~1-2 dtk) & seimbang - direkomendasikan" },
  { id: "gemini-3.5-flash-lite", displayName: "Gemini 3.5 Flash Lite", description: "Cepat & hemat kuota" },
  { id: "gemini-3.5-flash", displayName: "Gemini 3.5 Flash", description: "Deep thinking" },
  { id: "gemini-3.1-pro-preview", displayName: "Gemini 3.1 Pro Preview", description: "Analisis mendalam" },
  { id: "gemini-flash-latest", displayName: "Gemini Flash Latest", description: "Alias flash terbaru" },
  { id: "gemini-pro-latest", displayName: "Gemini Pro Latest", description: "Alias pro terbaru" },
  { id: "gemini-2.0-flash", displayName: "Gemini 2.0 Flash", description: "Kompatibel luas" }
];

function maskApiKey_(raw) {
  var t = strTrim_(raw);
  if (!t) return "";
  if (t.length <= 10) return "••••••••••".slice(0, t.length);
  return t.slice(0, 6) + "••••••••••••••••••••" + t.slice(-4);
}

function redactSecret_(text, secret) {
  var out = String(text || "");
  var sec = strTrim_(secret);
  if (sec.length >= 6) {
    out = out.split(sec).join("[REDACTED]");
  }
  return out.replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
}

function getEffectiveAiConfig_() {
  var map = getSystemSettingMap_();
  var dbKey = decryptAiSecret_(map[SYSTEM_SETTING_KEYS.AI_API_KEY_ENC]);
  var propKey = strTrim_(PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY"));
  var apiKey = dbKey || propKey || "";
  var source = dbKey ? "DATABASE" : (propKey ? "ENV" : "NONE");
  var rawStatus = map[SYSTEM_SETTING_KEYS.AI_LAST_STATUS];
  var lastStatus = rawStatus === "OK" || rawStatus === "ERROR" ? rawStatus : "UNTESTED";
  var lat = Number(map[SYSTEM_SETTING_KEYS.AI_LAST_LATENCY_MS]);
  return {
    apiKey: apiKey,
    source: source,
    model: strTrim_(map[SYSTEM_SETTING_KEYS.AI_MODEL]) || APP_CONFIG.DEFAULT_GEMINI_MODEL,
    lastTestedAt: map[SYSTEM_SETTING_KEYS.AI_LAST_TESTED_AT] || null,
    lastStatus: lastStatus,
    lastMessage: map[SYSTEM_SETTING_KEYS.AI_LAST_MESSAGE] || null,
    lastLatencyMs: isFinite(lat) && map[SYSTEM_SETTING_KEYS.AI_LAST_LATENCY_MS] !== "" ? lat : null
  };
}

function fetchCompatibleGeminiModels_(apiKey) {
  var key = strTrim_(apiKey);
  if (!key) return { ok: false, models: [], error: "API key kosong." };
  try {
    var url = "https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(key);
    var res = UrlFetchApp.fetch(url, { method: "get", muteHttpExceptions: true });
    var code = res.getResponseCode();
    var text = res.getContentText();
    if (code < 200 || code >= 300) {
      var msg = "HTTP " + code;
      try {
        var j = JSON.parse(text);
        if (j && j.error && j.error.message) msg = "HTTP " + code + ": " + j.error.message;
      } catch (e) {}
      return { ok: false, models: [], error: redactSecret_(msg, key) };
    }
    var json = JSON.parse(text);
    var excludeRe = /(tts|image|banana|transcribe|embedding|aqa|robotics|veo|imagen|audio|lyria|deep-research|computer-use|antigravity-preview|customtools)/i;
    var models = (json.models || [])
      .filter(function (m) {
        return m.name &&
          (m.supportedGenerationMethods || []).indexOf("generateContent") >= 0 &&
          !excludeRe.test(m.name);
      })
      .map(function (m) {
        var id = m.name.replace(/^models\//, "");
        return {
          id: id,
          displayName: strTrim_(m.displayName) || id,
          description: strTrim_(m.description).slice(0, 140)
        };
      })
      .sort(function (a, b) {
        function rank(id) {
          if (id === APP_CONFIG.DEFAULT_GEMINI_MODEL) return 0;
          if (id === "gemini-2.5-flash") return 1;
          if (id === "gemini-2.5-flash-lite") return 2;
          if (id === "gemini-3.5-flash-lite") return 3;
          if (id === "gemini-3.5-flash") return 4;
          if (id.indexOf("gemini-3") === 0) return 5;
          if (id.indexOf("gemini-2.5") === 0) return 6;
          if (id.indexOf("gemini-flash-latest") === 0) return 7;
          if (id.indexOf("gemini-2.0") === 0) return 8;
          if (id.indexOf("gemini-") === 0) return 9;
          return 10;
        }
        var d = rank(a.id) - rank(b.id);
        return d !== 0 ? d : a.id.localeCompare(b.id);
      });
    return { ok: true, models: models };
  } catch (err) {
    return { ok: false, models: [], error: redactSecret_(err.message || String(err), key) };
  }
}

function testGeminiConnection_(apiKey, modelId, autoSelectForKey) {
  var requestedModel = strTrim_(modelId) || APP_CONFIG.DEFAULT_GEMINI_MODEL;
  var listRes = fetchCompatibleGeminiModels_(apiKey);
  var discovered = listRes.ok ? listRes.models : [];
  var isSupported = discovered.length === 0 || discovered.some(function (m) { return m.id === requestedModel; });

  var candidates = [];
  var initialReason;
  if (discovered.length > 0) {
    if (autoSelectForKey) {
      var top3 = discovered.slice(0, 3).map(function (m) { return m.id; });
      if (isSupported && top3.indexOf(requestedModel) >= 0) {
        candidates.push(requestedModel);
      } else {
        candidates.push(discovered[0].id);
        initialReason = "Dipilih otomatis model paling kompatibel & cepat untuk Kode API ini (" + discovered[0].id + ").";
      }
    } else if (isSupported) {
      candidates.push(requestedModel);
    } else {
      candidates.push(discovered[0].id);
      initialReason = 'Model "' + requestedModel + '" tidak didukung oleh Kode API ini; dialihkan otomatis ke ' + discovered[0].id + ".";
    }
    for (var m = 0; m < discovered.length && candidates.length < 3; m++) {
      if (candidates.indexOf(discovered[m].id) < 0) candidates.push(discovered[m].id);
    }
  } else {
    candidates.push(requestedModel);
  }

  var lastRes = {
    ok: false,
    statusCode: null,
    latencyMs: 0,
    model: candidates[0] || requestedModel,
    replyPreview: "",
    error: listRes.error || "Gagal menguji koneksi Gemini."
  };

  for (var i = 0; i < candidates.length; i++) {
    var safeModel = candidates[i];
    var started = Date.now();
    try {
      var url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(safeModel) + ":generateContent?key=" + encodeURIComponent(strTrim_(apiKey));
      var res = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Balas singkat dalam 1 kalimat: Koneksi Gemini API aktif." }] }],
          generationConfig: { maxOutputTokens: 256, temperature: 0.1 }
        }),
        muteHttpExceptions: true
      });
      var latencyMs = Date.now() - started;
      var code = res.getResponseCode();
      var raw = res.getContentText();
      if (code < 200 || code >= 300) {
        var errMsg = "HTTP " + code;
        try {
          var ep = JSON.parse(raw);
          if (ep && ep.error && ep.error.message) errMsg = "HTTP " + code + ": " + ep.error.message;
        } catch (e) {
          errMsg = "HTTP " + code + ": " + raw.slice(0, 180);
        }
        lastRes = { ok: false, statusCode: code, latencyMs: latencyMs, model: safeModel, replyPreview: "", error: redactSecret_(errMsg, apiKey) };
        if (code === 401 || code === 403) break;
        if (code === 404 || code === 400) continue;
        break;
      }
      var parsed = JSON.parse(raw);
      var parts = (parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts) || [];
      var reply = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ""; }).join("").trim() || "OK (tanpa teks respons)";
      var autoSelected = safeModel !== requestedModel;
      return {
        ok: true,
        statusCode: code,
        latencyMs: latencyMs,
        model: safeModel,
        requestedModel: requestedModel,
        autoSelectedModel: autoSelected,
        autoSelectReason: autoSelected ? (initialReason || 'Dialihkan otomatis ke ' + safeModel + '.') : undefined,
        replyPreview: reply.slice(0, 200),
        models: discovered
      };
    } catch (err) {
      lastRes = {
        ok: false,
        statusCode: null,
        latencyMs: Date.now() - started,
        model: safeModel,
        replyPreview: "",
        error: redactSecret_(err.message || String(err), apiKey)
      };
      break;
    }
  }

  return Object.assign({}, lastRes, {
    requestedModel: requestedModel,
    autoSelectedModel: lastRes.model !== requestedModel,
    autoSelectReason: initialReason,
    models: discovered
  });
}

// ============================================================================
// Generator Deskripsi Konsolidasi (Lokal & AI Gemini)
// ============================================================================

function buildLocalConsolidatedDescription_(row, studentName, config) {
  if (row.averageScore === null || !row.evaluation) {
    return studentName + ' belum memiliki rekaman penilaian untuk TP "' + row.title + '" (' + (row.assessorRole === "INSTRUCTOR" ? ("Instruktur " + (row.dudiName || "DUDI")) : "Guru Pembimbing") + "). Lengkapi penilaian indikator 0/1 terlebih dahulu.";
  }
  var scoreStr = formatScoreDisplay_(row.averageScore, config.roundingMode);
  var assessorLabel = row.assessorRole === "INSTRUCTOR"
    ? ("penilaian Instruktur DUDI" + (row.dudiName ? " (" + row.dudiName + ")" : ""))
    : "penilaian Guru Pembimbing PKL";
  var baseEvidence = strTrim_(row.autoDescription) || (studentName + ' telah mengikuti pembelajaran pada TP "' + row.title + '".');
  var predicateSummary = row.evaluation.isCompetent
    ? "Berdasarkan " + assessorLabel + " (" + row.tasks.length + " penugasan), " + studentName + " meraih rerata skor " + scoreStr + " dengan status " + row.evaluation.predicate + " (memenuhi KKM " + config.minPassingScore + ")."
    : "Berdasarkan " + assessorLabel + " (" + row.tasks.length + " penugasan), " + studentName + " meraih rerata skor " + scoreStr + " dengan status " + row.evaluation.predicate + " (belum memenuhi KKM " + config.minPassingScore + ").";
  var followUpPart = row.evaluation.needsFollowUp
    ? " Tindak lanjut: " + (strTrim_(row.defaultFollowUp) || generateDefaultFollowUp_(row.averageScore, config, row.defaultFollowUp, row.assessorRole))
    : "";
  return (predicateSummary + " " + baseEvidence + followUpPart).trim();
}

function buildLocalTeacherFinalNote_(c) {
  var dudiList = c.placements.length > 0
    ? c.placements.map(function (p) { return p.dudiName + " (R" + p.rotationOrder + ")"; }).join(", ")
    : "Mitra DUDI";
  var finalScoreStr = c.finalScore !== null ? formatScoreDisplay_(c.finalScore, c.config.roundingMode) : "belum lengkap";
  var predLabel = (c.finalEvaluation && c.finalEvaluation.predicate) || "Belum Lengkap";
  var totalAbsent = c.attendance.sickDays + c.attendance.permitDays + c.attendance.absentDays;
  var attendanceNote = totalAbsent === 0
    ? "Tingkat kehadiran sangat disiplin (nihil ketidakhadiran Sakit/Izin/Tanpa Keterangan)."
    : "Rekap ketidakhadiran selama PKL: Sakit " + c.attendance.sickDays + " hari, Izin " + c.attendance.permitDays + " hari, Tanpa Keterangan " + c.attendance.absentDays + " hari.";

  if (c.hasBelowPassingTp && c.belowPassingRows.length > 0) {
    var lowTitles = c.belowPassingRows.slice(0, 2).map(function (r) { return '"' + r.title + '"'; }).join(" dan ");
    return c.student.name + " (" + c.student.concentration + ") telah melaksanakan PKL pada " + dudiList + " dengan nilai akhir sementara " + finalScoreStr + " (" + predLabel + "; progres " + c.progress.overallAssessed + "/" + c.progress.overallTotal + " TP). " + attendanceNote + " Diperlukan pendampingan lanjutan serta remidial terarah pada " + lowTitles + " sebelum penerbitan sertifikat PKL.";
  }
  return c.student.name + " (" + c.student.concentration + ") telah menyelesaikan seluruh rangkaian PKL pada " + dudiList + " dengan capaian nilai akhir " + finalScoreStr + " (" + predLabel + "; progres " + c.progress.overallAssessed + "/" + c.progress.overallTotal + " TP). " + attendanceNote + " Ananda siap mempertahankan etos kerja profesional di dunia kerja.";
}

function extractJsonObjectFromText_(rawText) {
  var cleaned = String(rawText || "").replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    var p = JSON.parse(cleaned);
    if (p && typeof p === "object" && !Array.isArray(p)) return p;
  } catch (e) {
    var s = cleaned.indexOf("{");
    var end = cleaned.lastIndexOf("}");
    if (s >= 0 && end > s) {
      try {
        var sliced = JSON.parse(cleaned.slice(s, end + 1));
        if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) return sliced;
      } catch (e2) {}
    }
  }
  return null;
}

function generateDescriptionsWithGemini_(params) {
  var aiCfg = getEffectiveAiConfig_();
  if (!aiCfg.apiKey) {
    return { ok: false, descriptions: {}, error: "Kode API Gemini belum dikonfigurasi oleh Admin pada menu Kunci API AI." };
  }
  var c = params.consolidation;
  var targetRows = (params.targetRowKeys && params.targetRowKeys.length > 0)
    ? c.allRows.filter(function (r) { return params.targetRowKeys.indexOf(r.rowKey) >= 0; })
    : c.allRows;

  var promptRows = targetRows.map(function (r) {
    return {
      rowKey: r.rowKey,
      peranPenilai: r.assessorRole === "INSTRUCTOR" ? "Instruktur DUDI" : "Guru Pembimbing",
      dudi: r.dudiName || "-",
      judulTP: r.title,
      rerataSkor: r.averageScore !== null ? formatScoreDisplay_(r.averageScore, c.config.roundingMode) : "Belum dinilai",
      predikat: (r.evaluation && r.evaluation.predicate) || "Belum dinilai",
      autoDeskripsiDasar: r.autoDescription,
      saranTindakLanjut: r.defaultFollowUp || ""
    };
  });

  var prompt = [
    "Anda adalah Guru Pembimbing PKL SMK Indonesia yang menulis deskripsi rapor PKL resmi selaras Panduan Mapel PKL SMK 2026.",
    "Tugas: Buat narasi deskripsi rapor yang ringkas (2-3 kalimat per TP, Bahasa Indonesia baku, objektif, menyebut capaian kompetensi berdasarkan data dan saran tindak lanjut bila nilai < KKM).",
    params.includeFinalNote
      ? 'Sertakan pula field "teacherFinalNote" berupa Catatan Akhir Guru Pembimbing (2-3 kalimat merangkum capaian akhir, absensi S/I/A, dan rekomendasi pembinaan).'
      : 'Kosongkan field "teacherFinalNote" jika tidak diminta.',
    'Kembalikan HANYA JSON valid dengan format persis: { "descriptions": { "<rowKey>": "<teks deskripsi>" }, "teacherFinalNote": "<teks catatan akhir opsional>" }.',
    "",
    "DATA MURID:\n" + JSON.stringify({
      murid: c.student.name,
      kelas: c.student.className,
      konsentrasi: c.student.concentration,
      kkm: c.config.minPassingScore,
      nilaiAkhir: c.finalScore !== null ? formatScoreDisplay_(c.finalScore, c.config.roundingMode) : "Belum lengkap",
      predikatAkhir: (c.finalEvaluation && c.finalEvaluation.predicate) || "Belum lengkap",
      absensi: { sakit: c.attendance.sickDays, izin: c.attendance.permitDays, alpha: c.attendance.absentDays },
      daftarTP: promptRows
    })
  ].join("\n");

  var candidates = [aiCfg.model || APP_CONFIG.DEFAULT_GEMINI_MODEL, "gemini-3-flash-preview", "gemini-3.5-flash-lite"];
  candidates = candidates.filter(function (v, idx, arr) { return v && arr.indexOf(v) === idx; });

  var lastErr = "Gagal memanggil Google Gemini.";
  for (var i = 0; i < candidates.length; i++) {
    var modelId = candidates[i];
    try {
      var url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelId) + ":generateContent?key=" + encodeURIComponent(strTrim_(aiCfg.apiKey));
      var res = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 2048, responseMimeType: "application/json" }
        }),
        muteHttpExceptions: true
      });
      var code = res.getResponseCode();
      var raw = res.getContentText();
      if (code < 200 || code >= 300) {
        lastErr = redactSecret_("HTTP " + code + ": " + raw.slice(0, 180), aiCfg.apiKey);
        if (code === 401 || code === 403) break;
        if (code === 404 || code === 400 || code === 503) continue;
        break;
      }
      var env = JSON.parse(raw);
      var parts = (env.candidates && env.candidates[0] && env.candidates[0].content && env.candidates[0].content.parts) || [];
      var text = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ""; }).join("");
      var parsedJson = extractJsonObjectFromText_(text);
      if (!parsedJson) {
        lastErr = "Format JSON respons Gemini tidak sesuai struktur deskripsi.";
        continue;
      }
      var cleanDescs = {};
      if (parsedJson.descriptions && typeof parsedJson.descriptions === "object") {
        targetRows.forEach(function (r) {
          var val = parsedJson.descriptions[r.rowKey];
          if (typeof val === "string" && strTrim_(val)) cleanDescs[r.rowKey] = strTrim_(val);
        });
      }
      var noteVal = typeof parsedJson.teacherFinalNote === "string" ? strTrim_(parsedJson.teacherFinalNote) : undefined;
      return { ok: true, descriptions: cleanDescs, teacherFinalNote: params.includeFinalNote ? noteVal : undefined, modelUsed: modelId };
    } catch (err) {
      lastErr = redactSecret_(err.message || String(err), aiCfg.apiKey);
    }
  }
  return { ok: false, descriptions: {}, error: lastErr };
}

// ============================================================================
// Generator Modul Ajar PKL 6 Bulan (Lokal & AI Gemini)
// ============================================================================

function resolveMajorProfile_(concentration) {
  var c = strTrim_(concentration).toLowerCase();
  if (c.indexOf("desain komunikasi visual") >= 0 || c.indexOf("dkv") >= 0) {
    return {
      dimensi: ["Kreativitas", "Kolaborasi", "Kemandirian", "Komunikasi", "Penalaran Kritis"],
      lintasDisiplin: ["Dasar-dasar DKV (nirmana, tipografi, warna, fotografi)", "Bahasa Indonesia & Bahasa Inggris (copywriting & pemahaman brief)", "Informatika & Kewirausahaan Kreatif"],
      digitalTools: ["Perangkat lunak kreatif industri (Adobe Photoshop/Illustrator/Premiere/After Effects, CorelDRAW, Figma, atau Canva Pro).", "Penyimpanan awan (Google Drive/NAS) untuk manajemen file kerja, revisi, dan penamaan versi Final Artwork.", "Dokumentasi logbook harian, portofolio karya (dengan mematuhi NDA klien), serta komunikasi WhatsApp/email resmi."],
      k3lh: ["Memeriksa keamanan kabel daya, lampu studio, komputer/mesin cetak sebelum dioperasikan.", "Menerapkan ergonomi duduk & istirahat mata berkala (aturan 20-20-20) saat kerja di depan monitor.", "Mematuhi ketentuan kerahasiaan proyek (NDA), hak cipta aset/font/musik legal, serta 5R area studio."],
      selfCheckExtra: [
        { category: "Pra-produksi & Brief", statement: "Desain atau pemotretan dapat langsung diproduksi tanpa membaca brief klien terlebih dahulu.", expectedAnswer: "Salah" },
        { category: "Etika & NDA", statement: "File proyek klien yang belum dirilis boleh dibagikan bebas ke media sosial pribadi.", expectedAnswer: "Salah" }
      ],
      pedagogiFocus: "observasi alur brief-ke-produksi, asistensi kreatif, review/kritik karya (critique session), dan praktik produksi nyata",
      lingkunganDesc: "studio kreatif, ruang produksi foto/video, unit percetakan, atau divisi kreatif mitra dunia kerja dengan ritme kerja berbasis tenggat (deadline) dan standar mutu klien"
    };
  }
  if (c.indexOf("komputer dan jaringan") >= 0 || c.indexOf("tkj") >= 0) {
    return {
      dimensi: ["Penalaran Kritis", "Kemandirian", "Kolaborasi", "Komunikasi", "Kreativitas"],
      lintasDisiplin: ["Dasar-dasar TJKT (pengalamatan IP, transmisi, perangkat jaringan)", "Matematika (subnetting biner/CIDR, perhitungan redaman dBm)", "Bahasa Inggris Teknis (membaca manual perangkat & log sistem)"],
      digitalTools: ["Utilitas konfigurasi & diagnostik (Winbox/CLI MikroTik/Cisco, SSH, ping/traceroute, OPM/LAN tester).", "Dashboard NMS/monitoring jaringan (The Dude/Zabbix/PRTG/Grafana) dan sistem ticketing gangguan.", "Dokumentasi topologi, backup konfigurasi, dan pelaporan Work Order digital (mematuhi NDA klien)."],
      k3lh: ["Mengenakan APD sesuai area kerja (sepatu safety, rompi, sarung tangan; helm/body harness bila bekerja di ketinggian).", "Membuang potongan pecahan serat optik ke wadah khusus (sharps container) dan mencegah muatan elektrostatis (ESD).", "Mengamankan sumber listrik sebelum membongkar perangkat serta menjaga kerahasiaan kredensial/IP klien (NDA)."],
      selfCheckExtra: [
        { category: "K3LH Optik & Listrik", statement: "Sisa potongan serat optik aman dibuang ke tempat sampah kertas biasa.", expectedAnswer: "Salah" },
        { category: "Keamanan Jaringan", statement: "Backup konfigurasi perangkat wajib dilakukan sebelum mengubah konfigurasi jaringan produksi.", expectedAnswer: "Benar" }
      ],
      pedagogiFocus: "pembacaan Work Order & topologi, staging di lab/workshop, instalasi lapangan terawasi, serta troubleshooting sistematis",
      lingkunganDesc: "kantor ISP, ruang NOC/server/data center, workshop IT, dan lokasi instalasi pelanggan nyata sesuai standar SLA dan K3LH telekomunikasi"
    };
  }
  if (c.indexOf("farmasi") >= 0) {
    return {
      dimensi: ["Penalaran Kritis", "Kemandirian", "Kolaborasi", "Komunikasi", "Kesehatan"],
      lintasDisiplin: ["Farmasetika, Farmakologi Dasar & Kimia Farmasi", "Matematika (perhitungan dosis, pengenceran, persentase, dan stok)", "Etika Profesi Kesehatan & Komunikasi Terapeutik"],
      digitalTools: ["Sistem informasi apotek/SIMRS untuk pencatatan resep, kartu stok digital, dan pengecekan harga/ketersediaan.", "Pustaka obat digital resmi (ISO, MIMS, Farmakope Indonesia, Pionas BPOM) sebagai rujukan ilmiah.", "Koordinasi daring (WhatsApp/logbook) antara murid, guru pembimbing, dan apoteker tanpa menyebarkan data pribadi pasien."],
      k3lh: ["Menerapkan cuci tangan higienis (5 momen PPI) serta mengenakan jas/seragam kerja, masker, dan sarung tangan bersih.", "Menerapkan kewaspadaan obat LASA, High Alert, serta prinsip FEFO/FIFO & suhu cold chain.", "Melakukan pemeriksaan ganda (double check) di bawah supervisi Apoteker/TVF dan menjaga kerahasiaan rekam medis pasien."],
      selfCheckExtra: [
        { category: "Keselamatan Pasien", statement: "Peracikan obat boleh dilakukan tanpa membersihkan mortir/stamper dan tanpa verifikasi perhitungan dosis.", expectedAnswer: "Salah" },
        { category: "Penyimpanan Obat", statement: "Prinsip FEFO berarti obat yang tanggal kedaluwarsanya lebih dekat dikeluarkan terlebih dahulu.", expectedAnswer: "Benar" }
      ],
      pedagogiFocus: "observasi alur pelayanan kefarmasian, simulasi & verifikasi perhitungan, diskusi kasus resep, dan praktik langsung di bawah supervisi Apoteker/TVF",
      lingkunganDesc: "fasilitas pelayanan kefarmasian nyata (Apotek, IFRS, Puskesmas, Klinik, atau PBF) yang menerapkan Standar Pelayanan Kefarmasian dan prinsip patient safety"
    };
  }
  if (c.indexOf("perbankan") >= 0) {
    return {
      dimensi: ["Kemandirian", "Kolaborasi", "Komunikasi", "Penalaran Kritis", "Kewargaan"],
      lintasDisiplin: ["Akuntansi Perbankan & Ekonomi Keuangan", "Matematika Keuangan (bunga flat/anuitas, margin syariah, balancing)", "Bahasa Indonesia & Etika Komunikasi Layanan Prima (Service Excellence)"],
      digitalTools: ["Core Banking System (CBS) / aplikasi koperasi (sesuai hak akses simulasi/supervisi) dan spreadsheet rekonsiliasi.", "Kanal perbankan digital (Mobile Banking, QRIS, e-channel) untuk asistensi edukasi nasabah.", "Alat bantu scanner arsip warkat, mesin hitung/detektor UV, dan logbook harian."],
      k3lh: ["Menerapkan standar grooming perbankan, clean desk policy, dan ergonomi kerja loket/kantor.", "Menjaga ketat rahasia bank, saldo, PIN, OTP, dan data pribadi nasabah sesuai UU Perbankan & prinsip KYC/APU-PPT.", "Mematuhi prosedur dual control pada penanganan uang tunai, warkat, dan dokumen agunan/arsip."],
      selfCheckExtra: [
        { category: "Kerahasiaan Bank", statement: "Petugas boleh meminta kode OTP atau PIN Mobile Banking nasabah untuk mempercepat aktivasi aplikasi.", expectedAnswer: "Salah" },
        { category: "Prinsip KYC/CDD", statement: "Identitas nasabah harus diverifikasi kelengkapan dan keabsahannya saat pembukaan rekening.", expectedAnswer: "Benar" }
      ],
      pedagogiFocus: "role-play Service Excellence, observasi front office/back office, verifikasi dokumen terpandu, dan praktik balancing harian di bawah supervisi",
      lingkunganDesc: "kantor layanan perbankan/BPR/LKM/KSP nyata dengan budaya kerja integritas tinggi, ketepatan batas cut-off, dan kepatuhan regulasi"
    };
  }
  if (c.indexOf("akuntansi") >= 0) {
    return {
      dimensi: ["Penalaran Kritis", "Kemandirian", "Kolaborasi", "Komunikasi", "Kewargaan"],
      lintasDisiplin: ["Akuntansi Keuangan, Perpajakan & Komputer Akuntansi", "Matematika Bisnis & Pengolahan Angka (Spreadsheet)", "Etika Profesi Akuntan & Regulasi Perpajakan (SAK / KUP)"],
      digitalTools: ["Perangkat lunak akuntansi / Cloud ERP (Accurate, MYOB, Zahir, Jurnal, atau sistem internal instansi).", "Microsoft Excel / Google Sheets (SUMIF, VLOOKUP/XLOOKUP, Pivot Table) untuk rekonsiliasi & KKP.", "Aplikasi administrasi pajak (draf e-Faktur/Coretax/bukti potong sesuai supervisi) dan pengarsipan PDF digital."],
      k3lh: ["Menerapkan kerapian meja kerja (5R), ergonomi kerja komputer, serta keamanan kabel dan mesin kantor.", "Menjaga kerahasiaan penuh data keuangan, gaji, pajak, dan dokumen klien (NDA).", "Melakukan backup file kerja secara rutin dan tidak mengubah/menghapus dokumen transaksi tanpa otorisasi."],
      selfCheckExtra: [
        { category: "Integritas Data", statement: "Bukti transaksi yang kurang lengkap boleh langsung dijurnal dengan angka perkiraan tanpa konfirmasi.", expectedAnswer: "Salah" },
        { category: "Siklus Akuntansi", statement: "Rekonsiliasi bank bertujuan mencocokkan saldo buku bank perusahaan dengan rekening koran.", expectedAnswer: "Benar" }
      ],
      pedagogiFocus: "verifikasi dokumen sumber, studi kasus penjurnalan & rekonsiliasi, asistensi KKP/pajak, dan umpan balik ketelitian oleh akuntan senior",
      lingkunganDesc: "kantor jasa akuntan (KAP/KJA/KKP), divisi finance perusahaan, atau instansi pemerintah/BUMD dengan standar ketelitian & tenggat tutup buku"
    };
  }
  if (c.indexOf("bisnis digital") >= 0) {
    return {
      dimensi: ["Kreativitas", "Komunikasi", "Kolaborasi", "Kemandirian", "Penalaran Kritis"],
      lintasDisiplin: ["Pemasaran Digital, Perencanaan Bisnis & Komunikasi Bisnis", "Bahasa Indonesia & Inggris (copywriting AIDA/PAS & SEO keyword)", "Matematika & Statistika Dasar (analitik CTR, ER, margin, ROAS)"],
      digitalTools: ["Platform media sosial & marketplace (Instagram, TikTok, Shopee, Tokopedia, Meta Business Suite, Seller Center).", "Aplikasi produksi konten (CapCut, Canva, Adobe) & manajemen kalender editorial (Notion/Trello/Google Sheets).", "Dashboard analitik performa, WhatsApp Business CRM, dan alat cetak resi/fulfillment."],
      k3lh: ["Memastikan keamanan instalasi listrik lampu/kamera/charger saat sesi foto atau live streaming.", "Menerapkan etika komunikasi digital, anti-spam, perlindungan privasi data pembeli, serta bebas klaim menyesatkan.", "Menjaga keamanan alat potong (cutter/tape) dan 5R area packing apabila menangani order fulfillment."],
      selfCheckExtra: [
        { category: "Etika Digital", statement: "Data nomor telepon dan alamat pembeli dapat dibagikan ke pihak luar tanpa izin.", expectedAnswer: "Salah" },
        { category: "Copywriting & SEO", statement: "Judul produk di marketplace sebaiknya memuat kata kunci relevan dan spesifikasi akurat.", expectedAnswer: "Benar" }
      ],
      pedagogiFocus: "riset audiens & produk, produksi konten/listing berbasis brief, eksekusi kampanye/live terawasi, dan evaluasi metrik performa nyata",
      lingkunganDesc: "agensi pemasaran digital, studio live commerce, brand enabler, atau divisi digital ritel yang dinamis dan berorientasi data konversi"
    };
  }
  if (c.indexOf("perkantoran") >= 0) {
    return {
      dimensi: ["Komunikasi", "Kolaborasi", "Kemandirian", "Penalaran Kritis", "Kewargaan"],
      lintasDisiplin: ["Kearsipan, Korespondensi, Teknologi Perkantoran & Humas/Protokol", "Bahasa Indonesia Baku (tata naskah dinas & surat bisnis)", "Informatika (pengolah kata, spreadsheet, E-Office/DMS)"],
      digitalTools: ["Aplikasi perkantoran (Microsoft Office / Google Workspace) dan manajemen agenda (Google Calendar / Outlook).", "Sistem E-Office / DMS (seperti Srikandi) serta alat pemindai alih media arsip digital.", "Mesin kantor multifungsi (printer, scanner, fotokopi, paper shredder) dan sistem buku tamu digital."],
      k3lh: ["Menerapkan grooming rapi, ergonomi kerja kantor, serta keselamatan pengoperasian mesin fotokopi/paper shredder.", "Menjaga kerahasiaan surat/naskah dinas, data kepegawaian, serta arsip klien sesuai klasifikasi keamanan dokumen.", "Menerapkan budaya kerja 5R pada meja layanan, lemari arsip, dan ruang rapat."],
      selfCheckExtra: [
        { category: "Kearsipan", statement: "Dokumen digital hasil pemindaian tidak memerlukan standar penamaan file karena cukup disimpan acak.", expectedAnswer: "Salah" },
        { category: "Layanan Prima", statement: "Tamu dan panggilan telepon harus dicatat identitas serta keperluannya secara lengkap dan sopan.", expectedAnswer: "Benar" }
      ],
      pedagogiFocus: "observasi tata kelola kantor, simulasi layanan prima & tata naskah, praktik registrasi-disposisi-arsip, dan pendampingan staf administrasi",
      lingkunganDesc: "lingkungan kerja kantor korporasi/BUMN, instansi pemerintah/PTSP, atau back office jasa profesional dengan budaya tertib administrasi dan etika kerja"
    };
  }
  if (c.indexOf("sepeda motor") >= 0 || c.indexOf("tsm") >= 0) {
    return {
      dimensi: ["Kemandirian", "Penalaran Kritis", "Kolaborasi", "Komunikasi", "Kesehatan"],
      lintasDisiplin: ["Teknologi Dasar Otomotif, Mesin, Sasis & Kelistrikan Sepeda Motor", "Matematika & Fisika (pengukuran mikrometer/feeler gauge, torsi, hukum Ohm)", "Bahasa Inggris Teknis (Buku Pedoman Reparasi & kode DTC scanner)"],
      digitalTools: ["Diagnostic scanner EFI & multimeter digital untuk pengukuran parameter kelistrikan/sensor.", "Buku Pedoman Reparasi (BPR) / service manual digital serta sistem pencatatan PKB (Work Order).", "Dokumentasi jobsheet, logbook harian, dan foto hasil servis (sesuai izin bengkel)."],
      k3lh: ["Wajib mengenakan wearpack rapi, sepatu safety, serta sarung tangan isolator & prosedur LOTO bila menangani motor listrik (EV).", "Memasang fender cover, menyiapkan baki penampung oli/aki, serta memilah limbah B3 bengkel sesuai aturan.", "Melepas terminal negatif baterai terlebih dahulu, memastikan area bebas percikan api, dan mengencangkan baut kritis sesuai torsi."],
      selfCheckExtra: [
        { category: "K3 Kelistrikan", statement: "Saat melepas baterai sepeda motor, kabel kutub negatif (-) harus dilepas terlebih dahulu.", expectedAnswer: "Benar" },
        { category: "Keselamatan Kerja", statement: "Oli bekas dan aki rusak boleh dibuang langsung ke saluran air biasa.", expectedAnswer: "Salah" }
      ],
      pedagogiFocus: "pembacaan PKB & BPR, demonstrasi oleh mekanik senior, praktik langsung di stall kerja terawasi, dan final inspection berbasis checklist",
      lingkunganDesc: "bengkel resmi 3S, bengkel umum/multi-merek, atau unit perakitan/motor listrik (EV) dengan standar K3LH, budaya 5R, dan ketepatan teknis tinggi"
    };
  }
  return {
    dimensi: ["Penalaran Kritis", "Kreativitas", "Kolaborasi", "Kemandirian", "Komunikasi"],
    lintasDisiplin: ["Mata pelajaran Dasar-dasar Program Keahlian " + (concentration || "terkait"), "Bahasa Indonesia & Bahasa Inggris (komunikasi kerja & pemahaman POS)", "Informatika & Projek Kreatif dan Kewirausahaan (PKK)"],
    digitalTools: ["Perangkat lunak/aplikasi operasional yang berlaku di unit kerja mitra DUDI.", "Dokumentasi kegiatan belajar melalui foto/catatan kerja sesuai izin & NDA mitra.", "Aplikasi komunikasi daring untuk koordinasi antara murid, guru pembimbing, dan instruktur DUDI."],
    k3lh: ["Mengenakan seragam kerja/APD sesuai ketentuan keselamatan tempat PKL.", "Menerapkan budaya kerja 5R (Ringkas, Rapi, Resik, Rawat, Rajin) di area kerja.", "Mematuhi POS, etika profesi, tata tertib jam kerja, dan kerahasiaan data mitra DUDI."],
    selfCheckExtra: [
      { category: "Budaya Kerja & K3LH", statement: "Setiap pekerjaan di tempat PKL harus mengikuti Prosedur Operasional Standar (POS) dan K3LH yang berlaku.", expectedAnswer: "Benar" },
      { category: "Kerahasiaan", statement: "Data internal tempat PKL boleh dipublikasikan bebas tanpa persetujuan instruktur.", expectedAnswer: "Salah" }
    ],
    pedagogiFocus: "observasi proses kerja, diskusi & tanya jawab POS, demonstrasi terpandu, serta praktik kerja langsung di bawah supervisi instruktur",
    lingkunganDesc: "lingkungan kerja nyata di mitra dunia kerja yang membentuk kebiasaan kerja, target mutu, disiplin waktu, dan karakter profesional"
  };
}

function buildTemplateTeachingModule_(ctx) {
  var profile = resolveMajorProfile_(ctx.concentration);
  var instObjs = ctx.objectives.filter(function (o) { return o.assessorRole === "INSTRUCTOR"; });
  var teachObjs = ctx.objectives.filter(function (o) { return o.assessorRole === "TEACHER"; });
  var primaryObjs = instObjs.length > 0 ? instObjs : ctx.objectives;

  var catSeen = {};
  var uniqueCategories = [];
  primaryObjs.forEach(function (o) {
    (o.indicators || []).forEach(function (ind) {
      var cat = strTrim_(ind.category);
      if (cat && !catSeen[cat]) { catSeen[cat] = true; uniqueCategories.push(cat); }
    });
  });

  var defaultTitle = strTrim_(ctx.customTitle) || (strTrim_(ctx.focusTopic)
    ? "Perencanaan Pembelajaran PKL: " + strTrim_(ctx.focusTopic) + " — " + ctx.dudiName
    : "Perencanaan Pembelajaran PKL " + ctx.concentration + " — " + ctx.dudiName);

  var tpListInline = primaryObjs.map(function (o, i) { return (i + 1) + ") " + o.title.replace(/\.$/, ""); }).join("; ");
  var jobTitleText = (ctx.jobTitles && ctx.jobTitles.length > 0) ? ctx.jobTitles.join(", ") : "Asisten / Staf Junior " + ctx.concentration;

  var selfItems = [];
  var sampleInds = [];
  primaryObjs.forEach(function (o) {
    (o.indicators || []).forEach(function (ind) {
      sampleInds.push({ cat: strTrim_(ind.category) || "Prosedur Kerja", desc: strTrim_(ind.description).replace(/\.$/, "") });
    });
  });
  var step = Math.max(1, Math.floor(sampleInds.length / 6));
  for (var i = 0; i < sampleInds.length && selfItems.length < 6; i += step) {
    var it = sampleInds[i];
    selfItems.push({
      category: it.cat,
      statement: "Pada pelaksanaan tugas di " + ctx.dudiName + ", murid wajib " + it.desc.charAt(0).toLowerCase() + it.desc.slice(1) + ".",
      expectedAnswer: "Benar"
    });
  }
  profile.selfCheckExtra.forEach(function (ex) { selfItems.push(ex); });
  if (selfItems.length === 0) {
    selfItems.push({ category: "Kesiapan Umum", statement: "Murid memahami alur kerja dasar dan tata tertib K3LH yang berlaku di " + ctx.dudiName + ".", expectedAnswer: "Benar" });
  }

  var applySteps = [
    "Pada tahap ini murid terlibat secara bertahap dalam pekerjaan nyata di " + ctx.dudiName + " (" + jobTitleText + ") di bawah supervisi langsung Instruktur Dunia Kerja (" + ctx.instructorName + ")."
  ];
  if (uniqueCategories.length > 0) {
    uniqueCategories.slice(0, 6).forEach(function (cat) {
      var matched = [];
      primaryObjs.forEach(function (o) {
        (o.indicators || []).forEach(function (ind) {
          if (strTrim_(ind.category) === cat && matched.length < 2) {
            matched.push(ind.description.replace(/\.$/, ""));
          }
        });
      });
      applySteps.push("Tahap " + cat + ": " + matched.join("; serta ") + ".");
    });
  } else {
    primaryObjs.forEach(function (o) {
      applySteps.push('Melaksanakan tugas kerja untuk mencapai TP: "' + o.title + '" sesuai POS dan standar mutu ' + ctx.dudiName + ".");
    });
  }
  applySteps.push(
    "Murid mencatat tahapan pekerjaan, data non-rahasia, dan kendala pada jurnal kegiatan harian (logbook) dan lembar kerja (job sheet) untuk divalidasi instruktur.",
    "Instruktur dunia kerja mengamati unjuk kerja menggunakan rubrik observasi skor biner (0/1) dan memberikan umpan balik langsung; aktivitas ini dapat diulang (Penugasan 1, 2, 3, dst.) hingga mencapai ketuntasan."
  );

  var jobSteps = uniqueCategories.length >= 3
    ? uniqueCategories.slice(0, 6).map(function (cat) {
        var inds = [];
        primaryObjs.forEach(function (o) {
          (o.indicators || []).forEach(function (ind) {
            if (strTrim_(ind.category) === cat) inds.push(ind.description.replace(/\.$/, ""));
          });
        });
        return { title: cat, instruction: "Catat tahapan, alat/bahan, hasil kerja, atau bukti verifikasi untuk aspek: " + inds.join("; ") + "." };
      })
    : [
        { title: "Persiapan & Analisis Tugas (Brief / Work Order)", instruction: "Tuliskan ringkasan instruksi kerja, target mutu, alat/bahan/software yang disiapkan, serta pengecekan K3LH awal." },
        { title: "Pelaksanaan Prosedur Kerja Utama", instruction: "Uraikan langkah kerja yang dilakukan secara runtut sesuai POS " + ctx.dudiName + " beserta catatan parameter/spesifikasi penting." },
        { title: "Pemeriksaan Mutu (Quality Control / Double Check)", instruction: "Catat hasil pemeriksaan mandiri, kendala yang muncul, serta tindakan perbaikan/revisi sebelum diserahkan ke instruktur." },
        { title: "Serah Terima, Dokumentasi & 5R", instruction: "Catat hasil akhir/output, lokasi penyimpanan arsip/file, kebersihan area kerja, serta paraf verifikasi instruktur." }
      ];

  var firstFailFollowUp = "";
  for (var f = 0; f < primaryObjs.length; f++) {
    if (strTrim_(primaryObjs[f].defaultFollowUp)) { firstFailFollowUp = strTrim_(primaryObjs[f].defaultFollowUp); break; }
  }
  if (!firstFailFollowUp) {
    firstFailFollowUp = "Mendapat pendampingan satu lawan satu (one-on-one mentoring) dari Instruktur " + ctx.dudiName + " dan Guru Pembimbing, serta wajib mengulang penugasan pada indikator yang belum tuntas hingga mencapai skor minimal " + ctx.kkm + ".";
  }

  function instShort(idx, fb) {
    return instObjs[idx] && instObjs[idx].title
      ? "TP DUDI " + (idx + 1) + ": " + instObjs[idx].title.slice(0, 48) + (instObjs[idx].title.length > 48 ? "…" : "")
      : fb;
  }
  function teachShort(idx, fb) {
    return teachObjs[idx] && teachObjs[idx].title
      ? "TP Guru " + (idx + 1) + ": " + teachObjs[idx].title.slice(0, 48) + (teachObjs[idx].title.length > 48 ? "…" : "")
      : fb;
  }

  var rencanaEnamBulan = [
    { bulanKe: "Bulan 1 (Minggu 1–4)", fokusTahap: "Orientasi (8 JP), K3LH & Tahap Memahami", keterkaitanTp: instShort(0, "TP DUDI 1 (Pengenalan POS & Dasar)") + "; " + teachShort(0, "TP Guru 1 (Disiplin & Logbook)"), kegiatanUtama: "Pengenalan struktur organisasi, alur bisnis, budaya kerja, POS & K3LH di " + ctx.dudiName + "; demonstrasi instruktur; pengerjaan & validasi Asesmen Mandiri; observasi tugas awal dan mulai mengisi jurnal harian PKL.", targetBukti: "Hasil Asesmen Mandiri tervalidasi, catatan POS/K3LH, logbook Bulan 1 terverifikasi." },
    { bulanKe: "Bulan 2 (Minggu 5–8)", fokusTahap: "Asistensi Terbimbing (Mengaplikasi Awal)", keterkaitanTp: instShort(0, "TP DUDI 1") + "; " + teachShort(0, "TP Guru 1 (Tanggung Jawab)"), kegiatanUtama: "Keterlibatan bertahap pada tugas nyata tahap persiapan & pelaksanaan dasar di bawah supervisi ketat Instruktur " + ctx.instructorName + "; pembiasaan disiplin hadir, dokumentasi pekerjaan, dan evaluasi formatif awal.", targetBukti: "Job Sheet Penugasan 1, skor observasi biner 0/1 Penugasan 1 (TP DUDI 1), logbook Bulan 2." },
    { bulanKe: "Bulan 3 (Minggu 9–12)", fokusTahap: "Praktik Terawasi & Penguatan Mutu (Mengaplikasi)", keterkaitanTp: instShort(0, "TP DUDI 1") + "; " + instShort(1, "TP DUDI 2") + "; " + teachShort(0, "TP Guru 1"), kegiatanUtama: "Pelaksanaan alur kerja penuh pada kompetensi inti (" + (uniqueCategories.slice(0, 4).join(", ") || ctx.concentration) + "), pemeriksaan mutu (QC) mandiri sebelum serah terima, serta kunjungan monitoring tengah PKL oleh Guru Pembimbing (" + ctx.teacherName + ").", targetBukti: "Job Sheet Penugasan 2, skor observasi 0/1 (TP DUDI 1 & 2), catatan monitoring tengah PKL." },
    { bulanKe: "Bulan 4 (Minggu 13–16)", fokusTahap: "Pendalaman Kompetensi, Pengulangan Indikator & Observasi Bisnis", keterkaitanTp: instShort(1, "TP DUDI 2") + "; " + teachShort(1, "TP Guru 2 (Alur Bisnis & Wirausaha)"), kegiatanUtama: "Peningkatan variasi & kompleksitas pekerjaan nyata di " + ctx.dudiName + ", tindak lanjut pengulangan khusus pada indikator yang masih bernilai 0, serta mulai mengumpulkan data observasi alur bisnis, pelanggan, dan peluang wirausaha.", targetBukti: "Job Sheet Penugasan 3, perbaikan indikator skor 0, kerangka laporan observasi bisnis." },
    { bulanKe: "Bulan 5 (Minggu 17–20)", fokusTahap: "Kemandirian Kerja & Penyusunan Portofolio / Laporan PKL", keterkaitanTp: instShort(0, "TP DUDI 1") + "; " + instShort(1, "TP DUDI 2") + "; " + teachShort(0, "TP Guru 1") + "; " + teachShort(1, "TP Guru 2"), kegiatanUtama: "Pelaksanaan pekerjaan secara mandiri terawasi sesuai target waktu & standar mutu industri, kompilasi portofolio hasil kerja non-rahasia, serta pembimbingan penyusunan draf Laporan Akhir PKL bersama Guru Pembimbing.", targetBukti: "Portofolio bukti kerja, skor observasi lanjutan TP DUDI, draf Laporan PKL & logbook Bulan 5." },
    { bulanKe: "Bulan 6 (Minggu 21–24)", fokusTahap: "Refleksi, Asesmen Sumatif Akhir & Presentasi Hasil PKL", keterkaitanTp: "Seluruh TP Aktif (" + instObjs.length + " TP DUDI + " + teachObjs.length + " TP Guru)", kegiatanUtama: "Pengisian Jurnal Refleksi Murid, asesmen sumatif akhir TP DUDI oleh Instruktur, verifikasi kelengkapan logbook (TP Guru 1), presentasi laporan alur bisnis & peluang wirausaha (TP Guru 2), serta konsolidasi Daftar Nilai Akhir PKL.", targetBukti: "Jurnal Refleksi, Laporan Akhir & bahan presentasi, Daftar Nilai Akhir PKL tervalidasi." }
  ];

  var totalInds = ctx.objectives.reduce(function (a, o) { return a + (o.indicators ? o.indicators.length : 0); }, 0);
  var content = {
    dimensiProfilLulusan: profile.dimensi,
    kesiapanMurid: "Murid kelas " + ctx.classSemester + " Fase F konsentrasi " + ctx.concentration + " telah menuntaskan pembelajaran dasar kejuruan di " + ctx.schoolName + ". Kesiapan teknis, sikap kerja, dan pemahaman K3LH selama PKL 6 bulan di " + ctx.dudiName + " dipetakan melalui Asesmen Mandiri awal sebelum terlibat langsung pada pekerjaan nyata." + (strTrim_(ctx.focusTopic) ? " Fokus penugasan khusus: " + strTrim_(ctx.focusTopic) + "." : ""),
    karakteristikMateri: "Materi esensial program PKL 6 bulan mencakup " + ctx.objectives.length + " Tujuan Pembelajaran (" + instObjs.length + " TP teknis oleh Instruktur DUDI dan " + teachObjs.length + " TP monitoring/refleksi/alur bisnis oleh Guru Pembimbing) dengan total " + totalInds + " indikator observasi biner (0/1). Lingkup utama meliputi: " + (uniqueCategories.length > 0 ? uniqueCategories.slice(0, 8).join(", ") : (tpListInline || ctx.concentration)) + ".",
    posisiKerja: jobTitleText,
    lintasDisiplin: profile.lintasDisiplin,
    praktikPedagogis: "Pembelajaran berbasis kontekstual pengalaman kerja nyata (experiential learning) selama 6 bulan dengan pendekatan Pembelajaran Mendalam (berkesadaran, bermakna, menggembirakan) melalui " + profile.pedagogiFocus + " di " + ctx.dudiName + ".",
    lingkunganPembelajaran: "Dilaksanakan pada " + profile.lingkunganDesc + " di " + ctx.dudiName + (ctx.dudiAddress ? " (" + ctx.dudiAddress + ")" : "") + ", terintegrasi dengan budaya kerja profesional, target kualitas, etika komunikasi, keselamatan kerja (K3LH), serta ruang refleksi dan pelaporan bersama guru pembimbing.",
    kemitraanPembelajaran: [
      "Instruktur Dunia Kerja (" + ctx.instructorName + " — " + ctx.dudiName + ") sebagai mentor lapangan, pembimbing teknis harian, dan penilai TP observasi proses selama 6 bulan.",
      "Guru Pembimbing PKL (" + ctx.teacherName + (ctx.teacherNip ? ", NIP. " + ctx.teacherNip : "") + " — " + ctx.schoolName + ") sebagai fasilitator, pemantau logbook/kehadiran berkala, pembimbing laporan, dan penilai TP refleksi/presentasi alur bisnis.",
      "Tim guru produktif konsentrasi " + ctx.concentration + " dan rekan kerja di unit operasional " + ctx.dudiName + "."
    ],
    pemanfaatanDigital: profile.digitalTools.concat(["Portal SIM-Nilai PKL SMK (Magic Link + PIN 6-digit) untuk pencatatan rubrik observasi biner 0/1 oleh instruktur secara cepat dari HP."]),
    deskripsiPelaksanaan: "Perencanaan pembelajaran PKL berdurasi 6 bulan (24 minggu) ini dirancang untuk memfasilitasi murid mencapai " + ctx.objectives.length + " Tujuan Pembelajaran (" + instObjs.length + " TP Instruktur DUDI dan " + teachObjs.length + " TP Guru Pembimbing) secara terstruktur di " + ctx.dudiName + ". Diawali Orientasi 8 JP pada Minggu 1 Bulan 1 mencakup bisnis proses, POS, K3LH, dan validasi Asesmen Mandiri (tahap Memahami); dilanjutkan keterlibatan bertahap sepanjang Bulan 1–5 pada tugas kerja nyata " + (uniqueCategories.length > 0 ? "(" + uniqueCategories.slice(0, 4).join(", ") + ")" : "") + " melalui asistensi, praktik terawasi, praktik mandiri, pengulangan indikator bernilai 0, dan monitoring tengah PKL (tahap Mengaplikasi); serta ditutup pada Bulan 5–6 dengan penelaahan Jurnal Refleksi, verifikasi logbook, penyusunan laporan observasi alur bisnis & peluang wirausaha, presentasi akhir, dan konsolidasi nilai sumatif (tahap Merefleksi).",
    orientasiLokasi: ctx.dudiName + (ctx.dudiAddress ? " — " + ctx.dudiAddress : ""),
    durasiOrientasi: "8 JP (Minggu 1 — Bulan 1)",
    rencanaEnamBulan: rencanaEnamBulan,
    aktivitasMemahami: {
      judul: "Aktivitas 1: Orientasi 8 JP — Alur Bisnis, POS & K3LH di " + ctx.dudiName + " (Bulan 1)",
      prinsip: "Berkesadaran, Bermakna",
      langkah: [
        "Instruktur dunia kerja (" + ctx.instructorName + ") memperkenalkan struktur organisasi, alur bisnis, budaya kerja, dan tata tertib di " + ctx.dudiName + ".",
        "Instruktur menjelaskan Prosedur Operasional Standar (POS), standar mutu hasil kerja, serta ketentuan K3LH dan kerahasiaan data (NDA) untuk ruang lingkup: " + (tpListInline || ctx.concentration) + ".",
        "Murid bersama instruktur berdiskusi mengenai potensi kesalahan kerja umum, risiko keselamatan, serta cara pencegahannya.",
        "Murid mengamati demonstrasi tahapan kerja yang dicontohkan oleh instruktur atau staf senior sambil mencatat poin penting.",
        "Murid mengerjakan Asesmen Mandiri (kesiapan belajar) untuk memetakan pemahaman awal sebelum praktik langsung.",
        "Instruktur memvalidasi hasil Asesmen Mandiri; murid yang belum tuntas mendapatkan penjelasan/penguatan ulang sebelum masuk tahap Mengaplikasi."
      ]
    },
    aktivitasMengaplikasi: {
      judul: "Aktivitas 2: Praktik Kerja Nyata & Penugasan Terawasi (" + jobTitleText + " · Bulan 1–5)",
      prinsip: "Berkesadaran, Bermakna, Menggembirakan",
      langkah: applySteps
    },
    aktivitasMerefleksi: {
      judul: "Aktivitas 3: Refleksi Pengalaman Kerja, Laporan & Presentasi Observasi (Bulan 5–6)",
      prinsip: "Berkesadaran, Bermakna, Menggembirakan",
      langkah: [
        "Murid menelaah kembali pengalaman kerja selama 6 bulan, capaian kompetensi teknis (hard skills), dan sikap kerja (soft skills) yang diperoleh di " + ctx.dudiName + ".",
        "Murid mengisi Jurnal Refleksi mengenai tantangan lapangan, solusi yang dilakukan, serta keterampilan yang perlu ditingkatkan.",
        "Instruktur dan Guru Pembimbing memfasilitasi diskusi umpan balik reflektif guna memperkuat kesiapan kerja dan kemandirian murid.",
        teachObjs.length > 0
          ? "Murid menyusun laporan hasil observasi alur bisnis, menganalisis peluang wirausaha relevan, dan mempresentasikannya di hadapan Guru Pembimbing PKL."
          : "Murid mendokumentasikan portofolio/hasil kerja non-rahasia sebagai bahan laporan akhir PKL."
      ]
    },
    asesmenMandiri: selfItems,
    jurnalRefleksi: [
      "Apa hal yang akan kamu lakukan terlebih dahulu apabila menemukan instruksi kerja atau kondisi teknis yang kurang jelas saat bertugas di " + ctx.dudiName + "?",
      "Bagian mana dari tahapan pekerjaan (" + (uniqueCategories.slice(0, 3).join(", ") || ctx.concentration) + ") yang menurutmu sudah dikuasai dengan baik, dan apa buktinya?",
      "Kendala atau kesalahan apa yang pernah kamu temui selama praktik, serta bagaimana umpan balik instruktur membantu memperbaikinya?",
      "Peluang usaha atau layanan mandiri apa di bidang " + ctx.concentration + " yang dapat kamu pelajari dari alur bisnis " + ctx.dudiName + "?"
    ],
    jobSheet: {
      namaPekerjaan: strTrim_(ctx.focusTopic) || (primaryObjs[0] ? primaryObjs[0].title.replace(/\.$/, "") : "Praktik Kerja " + ctx.concentration + " di " + ctx.dudiName),
      estimasiDurasi: "Menyesuaikan ritme penugasan DUDI (1–5 hari kerja / 180 menit)",
      ketentuanK3lh: profile.k3lh,
      langkahKerja: jobSteps
    },
    strategiAsesmen: {
      awal: "Asesmen Mandiri (pemetaan kesiapan belajar Benar/Salah & tanya jawab awal POS/K3LH) sebelum murid menangani tugas kerja nyata.",
      proses: "Asesmen Formatif melalui observasi unjuk kerja harian oleh Instruktur DUDI (skor biner 0/1), lembar kerja (job sheet), jurnal kegiatan harian (logbook), dan jurnal refleksi.",
      akhir: "Asesmen Sumatif dari konsolidasi nilai observasi TP DUDI (Penugasan 1..n) dan TP Guru Pembimbing (logbook, laporan, presentasi alur bisnis & wirausaha) dengan batas KKM " + ctx.kkm + "."
    },
    tindakLanjut: {
      kompetenTinggi: "Rentang 81–100 (Kompeten tanpa pengulangan): Diberikan penguatan, tantangan tugas kerja yang lebih kompleks di " + ctx.dudiName + ", atau dilibatkan membantu pengecekan/peer review secara mandiri dengan supervisi.",
      kompetenPengulangan: "Rentang " + ctx.kkm + "–80 (Kompeten dengan pengulangan): Fokus latihan perbaikan pada indikator yang masih bernilai 0 dengan pendampingan terjadwal dari instruktur dunia kerja.",
      belumKompeten: firstFailFollowUp
    },
    objectives: ctx.objectives.map(function (o) {
      return {
        id: o.id,
        title: o.title,
        assessorRole: o.assessorRole,
        weight: o.weight,
        defaultFollowUp: o.defaultFollowUp || "",
        indicators: (o.indicators || []).map(function (ind) {
          return { category: ind.category || null, description: ind.description };
        })
      };
    }),
    headmasterName: ctx.headmasterName || "",
    headmasterNip: ctx.headmasterNip || ""
  };

  return { title: defaultTitle, content: content };
}

function generateTeachingModuleWithGemini_(ctx) {
  var aiCfg = getEffectiveAiConfig_();
  var fallback = buildTemplateTeachingModule_(ctx);
  if (!aiCfg.apiKey) {
    return {
      ok: false,
      title: fallback.title,
      content: fallback.content,
      modelUsed: "",
      warning: "API Key Gemini belum disetel. Admin dapat mengaturnya di menu Kunci API AI. Draf Template Lokal 2026 digunakan sebagai cadangan."
    };
  }

  var tpBrief = ctx.objectives.map(function (o, i) {
    var inds = (o.indicators || []).map(function (ind, j) {
      return "    " + (j + 1) + ". " + (ind.category ? "[" + ind.category + "] " : "") + ind.description;
    }).join("\n");
    return "TP " + (i + 1) + " (" + (o.assessorRole === "INSTRUCTOR" ? "Instruktur DUDI" : "Guru Pembimbing") + ", bobot " + o.weight + "): " + o.title + "\n" + inds;
  }).join("\n\n");

  var prompt = [
    "Anda adalah pakar kurikulum SMK Indonesia (Pusat Kurikulum dan Pembelajaran 2026).",
    "Susun Modul Perencanaan Pembelajaran Mendalam PKL (Durasi 6 Bulan / 24 Minggu) berbahasa Indonesia formal, operasional, konkret, dan 100% spesifik untuk mitra dunia kerja berikut, mengacu pada Panduan Mata Pelajaran PKL SMK Revisi 27 Agustus 2026.",
    "",
    "DATA KONTEKS ASLI:",
    "- Sekolah: " + ctx.schoolName,
    "- Guru Pembimbing: " + ctx.teacherName + (ctx.teacherNip ? " (NIP. " + ctx.teacherNip + ")" : ""),
    "- Mitra DUDI: " + ctx.dudiName + (ctx.dudiAddress ? " (" + ctx.dudiAddress + ")" : ""),
    "- Instruktur DUDI: " + ctx.instructorName,
    "- Program Keahlian: " + ctx.programKeahlian,
    "- Konsentrasi Keahlian: " + ctx.concentration,
    "- Posisi/Job Title Murid: " + ((ctx.jobTitles || []).join(", ") || "Sesuai unit kerja DUDI"),
    "- Kelas / Semester: " + ctx.classSemester + " (Fase F)",
    "- Alokasi Waktu: " + ctx.duration,
    "- KKM Sekolah: " + ctx.kkm,
    ctx.customTitle ? ("- Permintaan Judul: " + ctx.customTitle) : "",
    ctx.focusTopic ? ("- Fokus / Catatan Khusus Guru: " + ctx.focusTopic) : "",
    "",
    "DAFTAR TUJUAN PEMBELAJARAN & INDIKATOR OBSERVASI (0/1):",
    tpBrief || "(Sesuaikan dengan konsentrasi keahlian dan karakteristik DUDI tersebut.)",
    "",
    'Kembalikan HANYA 1 objek JSON valid dengan kunci PERSIS: {"title","dimensiProfilLulusan","kesiapanMurid","karakteristikMateri","posisiKerja","lintasDisiplin","praktikPedagogis","lingkunganPembelajaran","kemitraanPembelajaran","pemanfaatanDigital","deskripsiPelaksanaan","orientasiLokasi","durasiOrientasi","rencanaEnamBulan":[{"bulanKe","fokusTahap","keterkaitanTp","kegiatanUtama","targetBukti"}],"aktivitasMemahami":{"judul","prinsip","langkah":[]},"aktivitasMengaplikasi":{"judul","prinsip","langkah":[]},"aktivitasMerefleksi":{"judul","prinsip","langkah":[]},"asesmenMandiri":[{"category","statement","expectedAnswer":"Benar|Salah"}],"jurnalRefleksi":[],"jobSheet":{"namaPekerjaan","estimasiDurasi","ketentuanK3lh":[],"langkahKerja":[{"title","instruction"}]},"strategiAsesmen":{"awal","proses","akhir"},"tindakLanjut":{"kompetenTinggi","kompetenPengulangan","belumKompeten"}}.',
    'Pastikan rencanaEnamBulan berisi 6 bulan (Bulan 1 s.d. Bulan 6), asesmenMandiri 8 pernyataan (campuran Benar & Salah), jobSheet.langkahKerja 5-6 tahapan nyata.'
  ].filter(Boolean).join("\n");

  var queue = [aiCfg.model || APP_CONFIG.DEFAULT_GEMINI_MODEL, "gemini-3-flash-preview", "gemini-3.5-flash", "gemini-3.5-flash-lite"];
  var tried = {};
  var model = queue[0];
  var rawText = "";
  var okResp = false;
  var lastErr = "";

  for (var idx = 0; idx < queue.length; idx++) {
    var nextM = queue[idx];
    if (!nextM || tried[nextM]) continue;
    tried[nextM] = true;
    model = nextM;
    try {
      var url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(strTrim_(aiCfg.apiKey));
      var res = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 12288, responseMimeType: "application/json" }
        }),
        muteHttpExceptions: true
      });
      var code = res.getResponseCode();
      rawText = res.getContentText();
      if (code >= 200 && code < 300) {
        okResp = true;
        break;
      }
      lastErr = "HTTP " + code;
      try {
        var ej = JSON.parse(rawText);
        if (ej && ej.error && ej.error.message) lastErr = "HTTP " + code + ": " + ej.error.message;
      } catch (e) {}
      if (code === 401 || code === 403) break;
      if (code === 503 && idx === 0) {
        Utilities.sleep(1200);
        var retry = UrlFetchApp.fetch(url, {
          method: "post",
          contentType: "application/json",
          payload: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.35, maxOutputTokens: 12288, responseMimeType: "application/json" }
          }),
          muteHttpExceptions: true
        });
        if (retry.getResponseCode() >= 200 && retry.getResponseCode() < 300) {
          rawText = retry.getContentText();
          okResp = true;
          break;
        }
      }
    } catch (err) {
      lastErr = err.message || String(err);
    }
  }

  if (!okResp) {
    return {
      ok: false,
      title: fallback.title,
      content: fallback.content,
      modelUsed: model,
      warning: "Gagal memanggil Gemini (" + redactSecret_(lastErr || "HTTP error", aiCfg.apiKey) + "). Draf Template Lokal 2026 digunakan sebagai cadangan."
    };
  }

  try {
    var env = JSON.parse(rawText);
    var cand = env.candidates && env.candidates[0];
    if (cand && cand.finishReason === "MAX_TOKENS") {
      return {
        ok: false,
        title: fallback.title,
        content: fallback.content,
        modelUsed: model,
        warning: "Respons AI Gemini melebihi batas panjang token (MAX_TOKENS). Draf Template Lokal 2026 digunakan sebagai cadangan."
      };
    }
    var parts = (cand && cand.content && cand.content.parts) || [];
    var modelText = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ""; }).join("").trim();
    var rawObj = extractJsonObjectFromText_(modelText);
    if (!rawObj) throw new Error("JSON modul dari Gemini tidak valid.");

    function clampStr(v, fb, max, min) {
      if (typeof v !== "string") return fb;
      var t = v.trim();
      return t.length >= (min || 1) ? t.slice(0, max) : fb;
    }
    function clampArr(v, fb, maxItems, maxChars, minChars, minItems) {
      if (!Array.isArray(v)) return fb;
      var cleaned = v.filter(function (x) { return typeof x === "string"; })
        .map(function (x) { return x.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, "").trim().slice(0, maxChars); })
        .filter(function (x) { return x.length >= (minChars || 3); })
        .slice(0, maxItems);
      return cleaned.length >= (minItems === undefined ? 1 : minItems) ? cleaned : fb;
    }
    function clampPhase(v, fb, maxSteps) {
      var o = v && typeof v === "object" ? v : {};
      return {
        judul: clampStr(o.judul, fb.judul, 200, 2),
        prinsip: clampStr(o.prinsip, fb.prinsip, 160, 2),
        langkah: clampArr(o.langkah, fb.langkah, maxSteps, 500, 3, 1)
      };
    }

    var rawJob = rawObj.jobSheet && typeof rawObj.jobSheet === "object" ? rawObj.jobSheet : {};
    var rawStrat = rawObj.strategiAsesmen && typeof rawObj.strategiAsesmen === "object" ? rawObj.strategiAsesmen : {};
    var rawFollow = rawObj.tindakLanjut && typeof rawObj.tindakLanjut === "object" ? rawObj.tindakLanjut : {};
    var clampedMandiri = Array.isArray(rawObj.asesmenMandiri)
      ? rawObj.asesmenMandiri.filter(function (x) { return x && typeof x === "object"; }).map(function (item) {
          return {
            category: clampStr(item.category, "Umum", 120, 0),
            statement: clampStr(item.statement, "", 400, 3),
            expectedAnswer: item.expectedAnswer === "Salah" ? "Salah" : "Benar"
          };
        }).filter(function (x) { return x.statement.length >= 3; }).slice(0, 15)
      : [];
    var clampedJobSteps = Array.isArray(rawJob.langkahKerja)
      ? rawJob.langkahKerja.filter(function (x) { return x && typeof x === "object"; }).map(function (st) {
          return { title: clampStr(st.title, "", 160, 2), instruction: clampStr(st.instruction, "", 500, 3) };
        }).filter(function (st) { return st.title.length >= 2 && st.instruction.length >= 3; }).slice(0, 12)
      : [];
    var clampedMonths = Array.isArray(rawObj.rencanaEnamBulan)
      ? rawObj.rencanaEnamBulan.filter(function (x) { return x && typeof x === "object"; }).map(function (m, idx) {
          return {
            bulanKe: clampStr(m.bulanKe, "Bulan " + (idx + 1), 80, 2),
            fokusTahap: clampStr(m.fokusTahap, "", 200, 3),
            keterkaitanTp: clampStr(m.keterkaitanTp, "", 500, 0),
            kegiatanUtama: clampStr(m.kegiatanUtama, "", 700, 5),
            targetBukti: clampStr(m.targetBukti, "", 400, 0)
          };
        }).filter(function (m) { return m.fokusTahap.length >= 3 && m.kegiatanUtama.length >= 5; }).slice(0, 12)
      : [];

    var fc = fallback.content;
    var merged = {
      dimensiProfilLulusan: clampArr(rawObj.dimensiProfilLulusan, fc.dimensiProfilLulusan, 8, 120, 2, 1),
      kesiapanMurid: clampStr(rawObj.kesiapanMurid, fc.kesiapanMurid, 1200, 5),
      karakteristikMateri: clampStr(rawObj.karakteristikMateri, fc.karakteristikMateri, 1200, 5),
      posisiKerja: clampStr(rawObj.posisiKerja, fc.posisiKerja, 240, 0),
      lintasDisiplin: clampArr(rawObj.lintasDisiplin, fc.lintasDisiplin, 10, 200, 2, 0),
      praktikPedagogis: clampStr(rawObj.praktikPedagogis, fc.praktikPedagogis, 1500, 5),
      lingkunganPembelajaran: clampStr(rawObj.lingkunganPembelajaran, fc.lingkunganPembelajaran, 1200, 5),
      kemitraanPembelajaran: clampArr(rawObj.kemitraanPembelajaran, fc.kemitraanPembelajaran, 10, 300, 3, 1),
      pemanfaatanDigital: clampArr(rawObj.pemanfaatanDigital, fc.pemanfaatanDigital, 10, 300, 3, 1),
      deskripsiPelaksanaan: clampStr(rawObj.deskripsiPelaksanaan, fc.deskripsiPelaksanaan, 2500, 10),
      orientasiLokasi: clampStr(rawObj.orientasiLokasi, fc.orientasiLokasi, 200, 1),
      durasiOrientasi: clampStr(rawObj.durasiOrientasi, fc.durasiOrientasi, 120, 2),
      rencanaEnamBulan: clampedMonths.length >= 4 ? clampedMonths : fc.rencanaEnamBulan,
      aktivitasMemahami: clampPhase(rawObj.aktivitasMemahami, fc.aktivitasMemahami, 15),
      aktivitasMengaplikasi: clampPhase(rawObj.aktivitasMengaplikasi, fc.aktivitasMengaplikasi, 15),
      aktivitasMerefleksi: clampPhase(rawObj.aktivitasMerefleksi, fc.aktivitasMerefleksi, 12),
      asesmenMandiri: clampedMandiri.length > 0 ? clampedMandiri : fc.asesmenMandiri,
      jurnalRefleksi: clampArr(rawObj.jurnalRefleksi, fc.jurnalRefleksi, 10, 400, 5, 1),
      jobSheet: {
        namaPekerjaan: clampStr(rawJob.namaPekerjaan, fc.jobSheet.namaPekerjaan, 240, 3),
        estimasiDurasi: clampStr(rawJob.estimasiDurasi, fc.jobSheet.estimasiDurasi, 120, 1),
        ketentuanK3lh: clampArr(rawJob.ketentuanK3lh, fc.jobSheet.ketentuanK3lh, 10, 300, 3, 1),
        langkahKerja: clampedJobSteps.length > 0 ? clampedJobSteps : fc.jobSheet.langkahKerja
      },
      strategiAsesmen: {
        awal: clampStr(rawStrat.awal, fc.strategiAsesmen.awal, 600, 5),
        proses: clampStr(rawStrat.proses, fc.strategiAsesmen.proses, 600, 5),
        akhir: clampStr(rawStrat.akhir, fc.strategiAsesmen.akhir, 600, 5)
      },
      tindakLanjut: {
        kompetenTinggi: clampStr(rawFollow.kompetenTinggi, fc.tindakLanjut.kompetenTinggi, 600, 5),
        kompetenPengulangan: clampStr(rawFollow.kompetenPengulangan, fc.tindakLanjut.kompetenPengulangan, 600, 5),
        belumKompeten: clampStr(rawFollow.belumKompeten, fc.tindakLanjut.belumKompeten, 600, 5)
      },
      objectives: fc.objectives, // KUNCI snapshot objectives asli DB!
      headmasterName: ctx.headmasterName || "",
      headmasterNip: ctx.headmasterNip || ""
    };

    var aiTitle = typeof rawObj.title === "string" && rawObj.title.trim().length >= 5
      ? rawObj.title.trim().slice(0, 210)
      : fallback.title;

    return {
      ok: true,
      title: strTrim_(ctx.customTitle) || aiTitle,
      content: merged,
      modelUsed: model
    };
  } catch (parseErr) {
    return {
      ok: false,
      title: fallback.title,
      content: fallback.content,
      modelUsed: model,
      warning: "Respons AI tidak dapat diproses (" + redactSecret_(parseErr.message || String(parseErr), aiCfg.apiKey) + "). Draf Template Lokal 2026 digunakan."
    };
  }
}
