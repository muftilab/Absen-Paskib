/**
 * Absensi.gs — Pencatatan absensi manual & QR Code dengan LockService dan pencegahan duplikasi
 */

var VALID_STATUS = ['H', 'I', 'S', 'A', 'T'];

function saveManualAttendance(token, data) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var sesiId = sanitizeInput_(data.sesi_id, 40);
  var entries = Array.isArray(data.entries) ? data.entries : [];

  if (!sesiId || entries.length === 0) {
    throw new Error('Sesi dan daftar kehadiran wajib diisi.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sesiList = sheetToObjects_(getSheet_('SESI_ABSENSI'));
    var sesi = null;
    for (var i = 0; i < sesiList.length; i++) {
      if (sesiList[i].sesi_id === sesiId) {
        sesi = sesiList[i];
        break;
      }
    }
    if (!sesi) throw new Error('Sesi tidak ditemukan.');
    if (sesi.status !== 'DIBUKA') {
      throw new Error('Sesi belum dibuka atau sudah ditutup. Absensi baru ditolak.');
    }

    var absSheet = getSheet_('ABSENSI');
    var existing = sheetToObjects_(absSheet).filter(function (a) {
      return a.sesi_id === sesiId;
    });
    var existingMap = {};
    existing.forEach(function (a) {
      existingMap[a.siswa_id] = true;
    });

    var waktu = getJakartaTime_();
    var updatedAt = getJakartaDateTime_();
    var savedCount = 0;
    var skippedCount = 0;

    entries.forEach(function (entry) {
      var siswaId = sanitizeInput_(entry.siswa_id, 40);
      var status = String(entry.status || '').toUpperCase();
      if (!siswaId || VALID_STATUS.indexOf(status) === -1) return;

      if (existingMap[siswaId]) {
        skippedCount++;
        return;
      }

      absSheet.appendRow([
        generateId_('ABS'),
        sesiId,
        siswaId,
        sesi.tanggal,
        waktu,
        status,
        'MANUAL',
        sanitizeInput_(entry.keterangan || '', 200),
        actor.user_id,
        updatedAt,
      ]);
      existingMap[siswaId] = true;
      savedCount++;
    });

    logActivityInternal_(
      actor.user_id,
      'SAVE_MANUAL_ABSENSI',
      'ABSENSI',
      sesiId,
      'Simpan absensi manual: ' + savedCount + ' baru, ' + skippedCount + ' dilewati (duplikat)'
    );

    return { savedCount: savedCount, skippedCount: skippedCount };
  } finally {
    lock.releaseLock();
  }
}

function scanQrAttendance(token, qrToken, sessionId) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var cleanQr = sanitizeInput_(qrToken, 80);
  var cleanSesiId = sanitizeInput_(sessionId, 40);

  if (!cleanQr || !cleanSesiId) {
    throw new Error('Token QR dan ID sesi wajib diisi.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sesiList = sheetToObjects_(getSheet_('SESI_ABSENSI'));
    var sesi = null;
    for (var i = 0; i < sesiList.length; i++) {
      if (sesiList[i].sesi_id === cleanSesiId) {
        sesi = sesiList[i];
        break;
      }
    }
    if (!sesi) throw new Error('Sesi absensi tidak ditemukan.');
    if (sesi.status !== 'DIBUKA') {
      throw new Error('Pemindaian ditolak: Sesi absensi sudah ditutup atau belum dibuka.');
    }

    var siswaList = sheetToObjects_(getSheet_('SISWA'));
    var student = null;
    for (var j = 0; j < siswaList.length; j++) {
      if (siswaList[j].qr_token === cleanQr) {
        student = siswaList[j];
        break;
      }
    }
    if (!student) {
      throw new Error('QR Code tidak valid atau tidak terdaftar di sistem.');
    }
    if (student.status !== 'AKTIF') {
      throw new Error('Siswa ' + student.nama + ' berstatus NONAKTIF.');
    }

    var absSheet = getSheet_('ABSENSI');
    var existing = sheetToObjects_(absSheet);
    for (var k = 0; k < existing.length; k++) {
      if (existing[k].sesi_id === cleanSesiId && existing[k].siswa_id === student.siswa_id) {
        throw new Error('Siswa ' + student.nama + ' (' + student.kelas + ') sudah tercatat hadir pada sesi ini.');
      }
    }

    var absensiId = generateId_('ABS');
    var waktu = getJakartaTime_();
    var updatedAt = getJakartaDateTime_();

    absSheet.appendRow([
      absensiId,
      cleanSesiId,
      student.siswa_id,
      sesi.tanggal,
      waktu,
      'H',
      'QR',
      'Scan QR Code',
      actor.user_id,
      updatedAt,
    ]);

    logActivityInternal_(
      actor.user_id,
      'SCAN_QR_ABSENSI',
      'ABSENSI',
      absensiId,
      'Absensi QR siswa ' + student.nama + ' (' + student.kelas + ')'
    );

    return {
      absensi_id: absensiId,
      siswa_id: student.siswa_id,
      nama: student.nama,
      kelas: student.kelas,
      waktu: waktu,
      status: 'H',
    };
  } finally {
    lock.releaseLock();
  }
}

function scanBarcodePaskib(token, barcodeValue, sessionId, statusCode) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var cleanCode = sanitizeInput_(barcodeValue, 80);
  var cleanSesiId = sanitizeInput_(sessionId, 40);
  var finalStatus = String(statusCode || 'H').toUpperCase() === 'T' ? 'T' : 'H';

  if (!cleanCode || !cleanSesiId) {
    throw new Error('Kode barcode dan ID sesi wajib diisi.');
  }

  var upper = cleanCode.toUpperCase();
  var extractedNis = upper.indexOf('PASKIB-') === 0 ? upper.substring(7) : upper;

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sesiList = sheetToObjects_(getSheet_('SESI_ABSENSI'));
    var sesi = null;
    for (var i = 0; i < sesiList.length; i++) {
      if (sesiList[i].sesi_id === cleanSesiId) {
        sesi = sesiList[i];
        break;
      }
    }
    if (!sesi) throw new Error('Sesi absensi tidak ditemukan.');
    if (sesi.status !== 'DIBUKA') {
      throw new Error('Pemindaian ditolak: Sesi absensi sudah ditutup atau belum dibuka.');
    }

    var siswaList = sheetToObjects_(getSheet_('SISWA'));
    var student = null;
    for (var j = 0; j < siswaList.length; j++) {
      var sQr = String(siswaList[j].qr_token || '').toUpperCase();
      var sNis = String(siswaList[j].nis || '').toUpperCase();
      if (sQr === upper || sNis === upper || sNis === extractedNis) {
        student = siswaList[j];
        break;
      }
    }
    if (!student) {
      throw new Error('Barcode anggota Paskib tidak dikenali atau belum terdaftar.');
    }
    if (student.status !== 'AKTIF') {
      throw new Error('Anggota ' + student.nama + ' berstatus NONAKTIF.');
    }

    var absSheet = getSheet_('ABSENSI');
    var existing = sheetToObjects_(absSheet);
    for (var k = 0; k < existing.length; k++) {
      if (existing[k].sesi_id === cleanSesiId && existing[k].siswa_id === student.siswa_id) {
        throw new Error('Anggota ' + student.nama + ' (' + student.kelas + ') sudah tercatat pada sesi ini.');
      }
    }

    var absensiId = generateId_('ABS');
    var waktu = getJakartaTime_();
    var updatedAt = getJakartaDateTime_();

    absSheet.appendRow([
      absensiId,
      cleanSesiId,
      student.siswa_id,
      sesi.tanggal,
      waktu,
      finalStatus,
      'BARCODE',
      finalStatus === 'T' ? 'Scan Barcode Paskib (Terlambat)' : 'Scan Barcode Anggota Paskib',
      actor.user_id,
      updatedAt,
    ]);

    logActivityInternal_(
      actor.user_id,
      'SCAN_BARCODE_PASKIB',
      'ABSENSI',
      absensiId,
      'Barcode Paskib (' + finalStatus + ') ' + student.nama + ' (' + student.kelas + ')'
    );

    return {
      absensi_id: absensiId,
      siswa_id: student.siswa_id,
      nama: student.nama,
      kelas: student.kelas,
      nis: student.nis,
      waktu: waktu,
      status: finalStatus,
    };
  } finally {
    lock.releaseLock();
  }
}

function getAttendanceBySession(token, sessionId) {
  requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var records = sheetToObjects_(getSheet_('ABSENSI')).filter(function (a) {
    return a.sesi_id === sessionId;
  });
  var siswaMap = {};
  sheetToObjects_(getSheet_('SISWA')).forEach(function (s) {
    siswaMap[s.siswa_id] = s;
  });
  return records.map(function (r) {
    var s = siswaMap[r.siswa_id];
    r.siswa_nama = s ? s.nama : r.siswa_id;
    r.siswa_kelas = s ? s.kelas : '-';
    r.siswa_nis = s ? s.nis : '-';
    return r;
  });
}

function updateAttendance(token, id, data) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var newStatus = String(data.status || '').toUpperCase();
  var alasan = sanitizeInput_(data.alasan || data.keterangan, 250);

  if (VALID_STATUS.indexOf(newStatus) === -1) {
    throw new Error('Status kehadiran tidak valid.');
  }
  if (!alasan || alasan.length < 3) {
    throw new Error('Alasan perubahan absensi wajib diisi.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('ABSENSI');
    var rows = sheetToObjects_(sheet);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].absensi_id === id) {
        var now = getJakartaDateTime_();
        sheet.getRange(rows[i]._rowIndex, 6).setValue(newStatus);
        sheet.getRange(rows[i]._rowIndex, 8).setValue(alasan);
        sheet.getRange(rows[i]._rowIndex, 9).setValue(actor.user_id);
        sheet.getRange(rows[i]._rowIndex, 10).setValue(now);

        logActivityInternal_(
          actor.user_id,
          'UPDATE_ABSENSI',
          'ABSENSI',
          id,
          'Koreksi status ' + rows[i].status + ' -> ' + newStatus + ' | Alasan: ' + alasan
        );
        return { success: true };
      }
    }
    throw new Error('Catatan absensi tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}
