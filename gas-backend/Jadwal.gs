/**
 * Jadwal.gs — Manajemen jadwal latihan ekstrakurikuler (JADWAL)
 */

function getJadwal(token) {
  requireAuth_(token);
  return sheetToObjects_(getSheet_('JADWAL'));
}

function saveJadwal(token, data) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var hari = sanitizeInput_(data.hari, 30);
  var jamMulai = sanitizeInput_(data.jam_mulai, 10);
  var jamSelesai = sanitizeInput_(data.jam_selesai, 10);
  var lokasi = sanitizeInput_(data.lokasi, 120);
  var keterangan = sanitizeInput_(data.keterangan, 250);
  var status = data.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

  if (!hari || !jamMulai || !jamSelesai || !lokasi) {
    throw new Error('Hari, jam mulai, jam selesai, dan lokasi wajib diisi.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('JADWAL');
    if (data.jadwal_id) {
      var rows = sheetToObjects_(sheet);
      var target = null;
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].jadwal_id === data.jadwal_id) {
          target = rows[i];
          break;
        }
      }
      if (!target) throw new Error('Jadwal tidak ditemukan.');
      sheet.getRange(target._rowIndex, 2, 1, 6).setValues([[hari, jamMulai, jamSelesai, lokasi, keterangan, status]]);
      logActivityInternal_(actor.user_id, 'UPDATE_JADWAL', 'JADWAL', data.jadwal_id, 'Memperbarui jadwal ' + hari);
      return { jadwal_id: data.jadwal_id, success: true };
    }

    var jadwalId = generateId_('JDW');
    sheet.appendRow([jadwalId, hari, jamMulai, jamSelesai, lokasi, keterangan, status]);
    logActivityInternal_(actor.user_id, 'ADD_JADWAL', 'JADWAL', jadwalId, 'Menambahkan jadwal ' + hari + ' ' + jamMulai);
    return { jadwal_id: jadwalId, success: true };
  } finally {
    lock.releaseLock();
  }
}

function deleteJadwal(token, id) {
  var actor = requireAuth_(token, ['ADMIN']);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('JADWAL');
    var rows = sheetToObjects_(sheet);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].jadwal_id === id) {
        // Nonaktifkan jadwal untuk menjaga integritas historis sesi absensi
        sheet.getRange(rows[i]._rowIndex, 7).setValue('NONAKTIF');
        logActivityInternal_(actor.user_id, 'DEACTIVATE_JADWAL', 'JADWAL', id, 'Menonaktifkan jadwal ' + rows[i].hari);
        return { success: true };
      }
    }
    throw new Error('Jadwal tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}
