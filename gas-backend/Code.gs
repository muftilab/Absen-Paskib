/**
 * Code.gs — Entry point & Inisialisasi Database Google Spreadsheet EKS-ABSEN
 * Nama Spreadsheet Target: DATABASE_EKS_ABSEN
 */

var TIMEZONE = 'Asia/Jakarta';

var SHEET_HEADERS = {
  USERS: ['user_id', 'username', 'password_hash', 'role', 'ref_id', 'nama', 'status', 'created_at'],
  SISWA: ['siswa_id', 'nis', 'nama', 'kelas', 'jenis_kelamin', 'qr_token', 'status'],
  PEMBINA: ['pembina_id', 'nama', 'nip', 'email', 'no_hp', 'status'],
  EKSKUL: ['ekskul_id', 'nama_ekskul', 'deskripsi', 'pembina_id', 'lokasi', 'status'],
  JADWAL: ['jadwal_id', 'hari', 'jam_mulai', 'jam_selesai', 'lokasi', 'keterangan', 'status'],
  SESI_ABSENSI: ['sesi_id', 'tanggal', 'jadwal_id', 'pembina_id', 'waktu_buka', 'waktu_tutup', 'status', 'keterangan'],
  ABSENSI: ['absensi_id', 'sesi_id', 'siswa_id', 'tanggal', 'waktu', 'status', 'metode', 'keterangan', 'dicatat_oleh', 'updated_at'],
  STRUKTUR_ORGANISASI: ['struktur_id', 'jabatan', 'kategori', 'nama_pemegang', 'ref_role', 'ref_id', 'kontak', 'periode', 'urutan', 'keterangan', 'status', 'updated_at'],
  LOG_AKTIVITAS: ['log_id', 'user_id', 'aktivitas', 'tabel', 'record_id', 'waktu', 'keterangan'],
};

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    return SpreadsheetApp.openById(ssId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('SPREADSHEET_ID belum dikonfigurasi pada Script Properties.');
}

function getSheet_(name) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    throw new Error('Sheet "' + name + '" tidak ditemukan. Jalankan initializeDatabase() terlebih dahulu.');
  }
  return sheet;
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'ping') {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, app: 'EKS-ABSEN GAS Backend', time: getJakartaDateTime_() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('EKS-ABSEN — Sistem Informasi Kehadiran Ekstrakurikuler')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Endpoint JSON Web App untuk integrasi bridge eksternal (doPost).
 * Memvalidasi token sesi di payload kecuali untuk login / status.
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var action = body.action || '';
    var token = body.token || '';
    var params = body.params || {};

    var result;
    switch (action) {
      case 'login':
        result = login(params.username, params.password);
        break;
      case 'logout':
        result = logout(token);
        break;
      case 'getCurrentUser':
        result = getCurrentUser(token);
        break;
      case 'changePassword':
        result = changePassword(token, params.oldPassword, params.newPassword);
        break;
      case 'getSiswa':
        result = getSiswa(token);
        break;
      case 'addSiswa':
        result = addSiswa(token, params);
        break;
      case 'updateSiswa':
        result = updateSiswa(token, params.siswa_id, params);
        break;
      case 'deactivateSiswa':
        result = deactivateSiswa(token, params.siswa_id);
        break;
      case 'getPembina':
        result = getPembina(token);
        break;
      case 'addPembina':
        result = addPembina(token, params);
        break;
      case 'updatePembina':
        result = updatePembina(token, params.pembina_id, params);
        break;
      case 'getJadwal':
        result = getJadwal(token);
        break;
      case 'saveJadwal':
        result = saveJadwal(token, params);
        break;
      case 'deleteJadwal':
        result = deleteJadwal(token, params.jadwal_id);
        break;
      case 'createSession':
        result = createSession(token, params);
        break;
      case 'openSession':
        result = openSession(token, params.sesi_id);
        break;
      case 'closeSession':
        result = closeSession(token, params.sesi_id, params.autoAlpa);
        break;
      case 'getSession':
        result = getSession(token, params.sesi_id);
        break;
      case 'saveManualAttendance':
        result = saveManualAttendance(token, params);
        break;
      case 'scanQrAttendance':
        result = scanQrAttendance(token, params.qr_token, params.sesi_id);
        break;
      case 'scanBarcodePaskib':
        result = scanBarcodePaskib(token, params.barcode, params.sesi_id, params.status);
        break;
      case 'getAttendanceBySession':
        result = getAttendanceBySession(token, params.sesi_id);
        break;
      case 'updateAttendance':
        result = updateAttendance(token, params.absensi_id, params);
        break;
      case 'getAttendanceSummary':
        result = getAttendanceSummary(token, params);
        break;
      case 'getAttendanceByStudent':
        result = getAttendanceByStudent(token, params.siswa_id);
        break;
      case 'getMonthlyReport':
        result = getMonthlyReport(token, params.month, params.year);
        break;
      case 'exportReport':
        result = exportReport(token, params);
        break;
      case 'getStrukturOrganisasi':
        result = getStrukturOrganisasi(token);
        break;
      case 'saveStrukturOrganisasi':
        result = saveStrukturOrganisasi(token, params);
        break;
      case 'deleteStrukturOrganisasi':
        result = deleteStrukturOrganisasi(token, params.struktur_id);
        break;
      case 'getPrintableBarcodeCards':
        result = getPrintableBarcodeCards(token);
        break;
      case 'getActivityLogs':
        result = getActivityLogs(token, params);
        break;
      default:
        throw new Error('Action tidak dikenal: ' + action);
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Inisialisasi seluruh sheet dan header secara otomatis.
 * Tidak akan menimpa atau menghapus sheet yang sudah berisi data.
 */
function initializeDatabase() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = getSpreadsheet_();
    var created = [];
    var skipped = [];

    Object.keys(SHEET_HEADERS).forEach(function (sheetName) {
      var headers = SHEET_HEADERS[sheetName];
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
        sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0B1B36').setFontColor('#FFFFFF');
        created.push(sheetName);
      } else if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
        sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0B1B36').setFontColor('#FFFFFF');
        created.push(sheetName + ' (header)');
      } else {
        skipped.push(sheetName);
      }
    });

    return {
      success: true,
      spreadsheetName: ss.getName(),
      created: created,
      skipped: skipped,
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Membuat akun Admin pertama secara aman (hanya jika belum ada ADMIN aktif).
 */
function createInitialAdmin(username, password, nama) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    initializeDatabase();
    var sheet = getSheet_('USERS');
    var rows = sheetToObjects_(sheet);
    var existingAdmin = rows.filter(function (r) {
      return r.role === 'ADMIN' && r.status === 'AKTIF';
    });
    if (existingAdmin.length > 0) {
      throw new Error('Akun ADMIN sudah terdaftar. Pembuatan admin awal dikunci.');
    }

    var cleanUsername = sanitizeInput_(username, 50).toLowerCase();
    var cleanNama = sanitizeInput_(nama || 'Administrator Sekolah', 100);
    if (!cleanUsername || !password || password.length < 6) {
      throw new Error('Username wajib diisi dan password minimal 6 karakter.');
    }

    var userId = generateId_('USR');
    var hash = hashPassword_(password);
    var now = getJakartaDateTime_();

    sheet.appendRow([userId, cleanUsername, hash, 'ADMIN', 'ADMIN-01', cleanNama, 'AKTIF', now]);
    logActivityInternal_(userId, 'CREATE_INITIAL_ADMIN', 'USERS', userId, 'Akun admin pertama dibuat');
    return { success: true, user_id: userId, username: cleanUsername };
  } finally {
    lock.releaseLock();
  }
}

/* ==================== HELPER SHEET UTILITIES ==================== */

function sheetToObjects_(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0];
  var list = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.join('') === '') continue;
    var obj = { _rowIndex: i + 1 };
    for (var c = 0; c < headers.length; c++) {
      var val = row[c];
      if (val instanceof Date) {
        obj[headers[c]] = Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
      } else {
        obj[headers[c]] = val !== undefined && val !== null ? String(val) : '';
      }
    }
    list.push(obj);
  }
  return list;
}

function getJakartaDate_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

function getJakartaTime_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'HH:mm:ss');
}

function getJakartaDateTime_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}
