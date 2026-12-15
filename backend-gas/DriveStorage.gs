/**
 * Penyimpanan File Upload ke Google Drive Folder Resmi Sekolah
 * Folder ID: 1hSIuwB4JjVVROR7eq-WArp_1TumJVoCD
 * Mencegah penyimpanan Base64 raksasa di sel Google Spreadsheet (limit 50.000 karakter/sel).
 */

var ALLOWED_IMAGE_MIMES_ = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif"
};

var ALLOWED_DOC_MIMES_ = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx"
};

function getOrCreateUploadSubfolder_(subName) {
  var root = DriveApp.getFolderById(APP_CONFIG.UPLOAD_FOLDER_ID);
  var cleanSub = strTrim_(subName).replace(/[^a-zA-Z0-9_-]/g, "") || "uploads";
  var it = root.getFoldersByName(cleanSub);
  if (it.hasNext()) {
    return it.next();
  }
  return root.createFolder(cleanSub);
}

/**
 * Mengunggah Data URI (gambar raster atau dokumen PDF/Word) ke Google Drive.
 * Menolak keras SVG atau tipe berbahaya untuk mencegah XSS.
 */
function uploadDataUriToDrive_(dataUri, originalName, subfolder, allowDocs) {
  var raw = strTrim_(dataUri);
  if (!raw) throw makeHttpError_(400, "Data file upload kosong.");

  var m = raw.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (!m) {
    throw makeHttpError_(400, "Format unggahan harus berupa Data URI base64 yang valid.");
  }

  var mime = m[1].toLowerCase().trim();
  if (mime === "image/svg+xml" || mime.indexOf("svg") >= 0 || mime.indexOf("html") >= 0 || mime.indexOf("script") >= 0) {
    throw makeHttpError_(400, "Tipe file " + mime + " ditolak demi keamanan.");
  }

  var ext = ALLOWED_IMAGE_MIMES_[mime] || (allowDocs ? ALLOWED_DOC_MIMES_[mime] : null);
  if (!ext) {
    throw makeHttpError_(
      400,
      allowDocs
        ? "Format file tidak didukung. Gunakan Foto (PNG/JPG/WebP/GIF), PDF, atau Word (.doc/.docx)."
        : "Format gambar tidak didukung. Gunakan PNG, JPG, WebP, atau GIF (SVG ditolak)."
    );
  }

  var b64Clean = m[2].replace(/\s+/g, "");
  var bytes = Utilities.base64Decode(b64Clean);
  var maxBytes = allowDocs ? 4 * 1024 * 1024 : 2 * 1024 * 1024;
  if (bytes.length === 0) {
    throw makeHttpError_(400, "File unggahan kosong (0 byte).");
  }
  if (bytes.length > maxBytes) {
    throw makeHttpError_(400, "Ukuran file terlalu besar (maksimal " + Math.round(maxBytes / 1024 / 1024) + " MB).");
  }

  // Validasi Magic Bytes nyata untuk mencegah pemalsuan header MIME (misal HTML/JS disamarkan jadi PNG)
  if (!verifyFileMagicBytes_(bytes, mime)) {
    throw makeHttpError_(400, "Isi biner file tidak cocok dengan format " + mime + ". Unggahan ditolak demi keamanan.");
  }

  var safeBase = strTrim_(originalName || "file")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(0, 60) || "upload";
  var stamp = Utilities.formatDate(new Date(), "Asia/Singapore", "yyyyMMdd_HHmmss");
  var finalName = safeBase + "_" + stamp + "." + ext;

  var blob = Utilities.newBlob(bytes, mime, finalName);
  var folder = getOrCreateUploadSubfolder_(subfolder || "general");
  var file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    Logger.log("setSharing warning (domain policy): " + shareErr);
  }

  var fileId = file.getId();
  var isImage = Boolean(ALLOWED_IMAGE_MIMES_[mime]);
  return {
    fileId: fileId,
    name: strTrim_(originalName) || finalName,
    mime: mime,
    viewUrl: "https://drive.google.com/file/d/" + fileId + "/view?usp=drive_link",
    thumbUrl: isImage ? "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1200" : "",
    downloadUrl: "https://drive.google.com/uc?export=download&id=" + fileId,
    directUrl: isImage
      ? "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1200"
      : "https://drive.google.com/file/d/" + fileId + "/view?usp=drive_link"
  };
}

/**
 * Jika input adalah data URI gambar, otomatis unggah ke Drive dan kembalikan URL Drive yang ringkas.
 * Jika sudah berupa URL biasa atau "NONE" atau kosong, kembalikan langsung.
 */
function persistImageValueToDrive_(rawVal, filename, subfolder) {
  var trimmed = strTrim_(rawVal);
  if (!trimmed || trimmed === APP_CONFIG.BRANDING_DISABLED_VALUE) {
    return trimmed;
  }
  if (!isValidBrandingUrlInput_(trimmed)) {
    throw makeHttpError_(400, "URL atau gambar tidak valid (hanya mendukung PNG/JPG/WebP/GIF atau link HTTPS/Google Drive).");
  }
  if (trimmed.toLowerCase().indexOf("data:image/") === 0) {
    var uploaded = uploadDataUriToDrive_(trimmed, filename || "image.png", subfolder || "images", false);
    return uploaded.viewUrl;
  }
  return trimmed;
}

function deleteDriveFileSafe_(fileId) {
  if (!fileId) return;
  try {
    var f = DriveApp.getFileById(String(fileId));
    f.setTrashed(true);
  } catch (err) {
    Logger.log("deleteDriveFileSafe_ skip: " + err);
  }
}

/**
 * Mengambil file gambar dari Google Drive sebagai Base64 Data URI agar dapat disematkan
 * secara 100% offline pada ekspor dokumen Microsoft Word (.doc).
 */
function getDriveImageAsDataUri_(rawUrlOrId) {
  var trimmed = strTrim_(rawUrlOrId);
  if (!trimmed || trimmed === APP_CONFIG.BRANDING_DISABLED_VALUE) return "";
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  var fileId = extractGoogleDriveFileId_(trimmed);
  if (!fileId) return "";
  try {
    var file = DriveApp.getFileById(fileId);
    var blob = file.getBlob();
    var mime = (blob.getContentType() || "").toLowerCase();
    if (!ALLOWED_IMAGE_MIMES_[mime]) return "";
    var bytes = blob.getBytes();
    if (bytes.length > 2500000) return "";
    return "data:" + mime + ";base64," + Utilities.base64Encode(bytes);
  } catch (err) {
    Logger.log("getDriveImageAsDataUri_ err for " + fileId + ": " + err);
    return "";
  }
}

function verifyFileMagicBytes_(bytes, mime) {
  if (!bytes || bytes.length < 4) return false;
  var b = [bytes[0] & 0xff, bytes[1] & 0xff, bytes[2] & 0xff, bytes[3] & 0xff];
  if (mime === "image/png") {
    return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  }
  if (mime === "image/jpeg" || mime === "image/jpg") {
    return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  }
  if (mime === "image/gif") {
    return b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38;
  }
  if (mime === "image/webp") {
    return bytes.length >= 12 &&
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      (bytes[8] & 0xff) === 0x57 && (bytes[9] & 0xff) === 0x45 && (bytes[10] & 0xff) === 0x42 && (bytes[11] & 0xff) === 0x50;
  }
  if (mime === "application/pdf") {
    return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  }
  if (mime === "application/msword") {
    // OLE2 binary .doc atau MSO HTML/RTF
    var isOle = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
    var isRtf = b[0] === 0x7b && b[1] === 0x5c && b[2] === 0x72 && b[3] === 0x74;
    return isOle || isRtf;
  }
  if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
  }
  return false;
}
