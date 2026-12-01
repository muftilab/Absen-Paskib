/**
 * Siswa.gs — Manajemen data anggota siswa & token QR Code unik
 */

function getSiswa(token) {
  var actor = requireAuth_(token);
  var list = sheetToObjects_(getSheet_('SISWA'));
  if (actor.role === 'SISWA') {
    return list.filter(function (s) {
      return s.siswa_id === actor.ref_id;
    });
  }
  return list;
}

function addSiswa(token, data) {
  var actor = requireAuth_(token, ['ADMIN']);
  var nis = sanitizeInput_(data.nis, 30);
  var nama = sanitizeInput_(data.nama, 120);
  var kelas = sanitizeInput_(data.kelas, 20);
  var jk = data.jenis_kelamin === 'P' ? 'P' : 'L';

  if (!nis || !nama || !kelas) {
    throw new Error('NIS, nama lengkap, dan kelas wajib diisi.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('SISWA');
    var existing = sheetToObjects_(sheet);
    for (var i = 0; i < existing.length; i++) {
      if (existing[i].nis === nis) {
        throw new Error('NIS "' + nis + '" sudah terdaftar.');
      }
    }

    var siswaId = generateId_('SIS');
    var qrToken = generateQrToken_();
    sheet.appendRow([siswaId, nis, nama, kelas, jk, qrToken, 'AKTIF']);

    if (data.createAccount !== false) {
      var initialPwd = data.password && data.password.length >= 6 ? data.password : nis;
      createUserAccountInternal_({
        username: nis,
        password: initialPwd,
        role: 'SISWA',
        ref_id: siswaId,
        nama: nama,
      });
    }

    logActivityInternal_(actor.user_id, 'ADD_SISWA', 'SISWA', siswaId, 'Menambahkan siswa ' + nama + ' (' + kelas + ')');
    return { siswa_id: siswaId, nis: nis, nama: nama, kelas: kelas, jenis_kelamin: jk, qr_token: qrToken, status: 'AKTIF' };
  } finally {
    lock.releaseLock();
  }
}

function updateSiswa(token, id, data) {
  var actor = requireAuth_(token, ['ADMIN']);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('SISWA');
    var rows = sheetToObjects_(sheet);
    var target = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].siswa_id === id) {
        target = rows[i];
        break;
      }
    }
    if (!target) throw new Error('Data siswa tidak ditemukan.');

    var nis = sanitizeInput_(data.nis || target.nis, 30);
    var nama = sanitizeInput_(data.nama || target.nama, 120);
    var kelas = sanitizeInput_(data.kelas || target.kelas, 20);
    var jk = data.jenis_kelamin === 'P' ? 'P' : 'L';
    var status = data.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

    sheet.getRange(target._rowIndex, 2, 1, 4).setValues([[nis, nama, kelas, jk]]);
    sheet.getRange(target._rowIndex, 7).setValue(status);
    updateUserStatusByRef_(id, status);

    logActivityInternal_(actor.user_id, 'UPDATE_SISWA', 'SISWA', id, 'Memperbarui data siswa ' + nama);
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function deactivateSiswa(token, id) {
  var actor = requireAuth_(token, ['ADMIN']);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('SISWA');
    var rows = sheetToObjects_(sheet);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].siswa_id === id) {
        sheet.getRange(rows[i]._rowIndex, 7).setValue('NONAKTIF');
        updateUserStatusByRef_(id, 'NONAKTIF');
        logActivityInternal_(actor.user_id, 'DEACTIVATE_SISWA', 'SISWA', id, 'Menonaktifkan siswa ' + rows[i].nama);
        return { success: true };
      }
    }
    throw new Error('Data siswa tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}
