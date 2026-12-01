/**
 * Pembina.gs — Manajemen data pembina & akun login pembina
 */

function getPembina(token) {
  requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var list = sheetToObjects_(getSheet_('PEMBINA'));
  var users = sheetToObjects_(getSheet_('USERS'));
  var userByRef = {};
  users.forEach(function (u) {
    if (u.role === 'PEMBINA') {
      userByRef[u.ref_id] = u;
    }
  });
  return list.map(function (p) {
    p.username = userByRef[p.pembina_id] ? userByRef[p.pembina_id].username : '';
    p.has_account = Boolean(userByRef[p.pembina_id]);
    return p;
  });
}

function addPembina(token, data) {
  var actor = requireAuth_(token, ['ADMIN']);
  var nama = sanitizeInput_(data.nama, 120);
  var nip = sanitizeInput_(data.nip, 40);
  var email = sanitizeInput_(data.email, 100);
  var noHp = sanitizeInput_(data.no_hp, 25);
  var username = sanitizeInput_(data.username, 60).toLowerCase();

  if (!nama) {
    throw new Error('Nama pembina wajib diisi.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('PEMBINA');
    var pembinaId = generateId_('PMB');
    sheet.appendRow([pembinaId, nama, nip, email, noHp, 'AKTIF']);

    if (username && data.password && data.password.length >= 6) {
      createUserAccountInternal_({
        username: username,
        password: data.password,
        role: 'PEMBINA',
        ref_id: pembinaId,
        nama: nama,
      });
    }

    logActivityInternal_(actor.user_id, 'ADD_PEMBINA', 'PEMBINA', pembinaId, 'Menambahkan pembina ' + nama);
    return { pembina_id: pembinaId, nama: nama, nip: nip, email: email, no_hp: noHp, status: 'AKTIF' };
  } finally {
    lock.releaseLock();
  }
}

function updatePembina(token, id, data) {
  var actor = requireAuth_(token, ['ADMIN']);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('PEMBINA');
    var rows = sheetToObjects_(sheet);
    var target = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].pembina_id === id) {
        target = rows[i];
        break;
      }
    }
    if (!target) throw new Error('Data pembina tidak ditemukan.');

    var nama = sanitizeInput_(data.nama || target.nama, 120);
    var nip = sanitizeInput_(data.nip !== undefined ? data.nip : target.nip, 40);
    var email = sanitizeInput_(data.email !== undefined ? data.email : target.email, 100);
    var noHp = sanitizeInput_(data.no_hp !== undefined ? data.no_hp : target.no_hp, 25);
    var status = data.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

    sheet.getRange(target._rowIndex, 2, 1, 5).setValues([[nama, nip, email, noHp, status]]);
    updateUserStatusByRef_(id, status);

    if (data.password && data.password.length >= 6 && data.username) {
      var userSheet = getSheet_('USERS');
      var users = sheetToObjects_(userSheet);
      var existingUser = null;
      for (var j = 0; j < users.length; j++) {
        if (users[j].ref_id === id && users[j].role === 'PEMBINA') {
          existingUser = users[j];
          break;
        }
      }
      if (existingUser) {
        userSheet.getRange(existingUser._rowIndex, 2).setValue(sanitizeInput_(data.username, 60).toLowerCase());
        userSheet.getRange(existingUser._rowIndex, 3).setValue(hashPassword_(data.password));
      } else {
        createUserAccountInternal_({
          username: data.username,
          password: data.password,
          role: 'PEMBINA',
          ref_id: id,
          nama: nama,
        });
      }
    }

    logActivityInternal_(actor.user_id, 'UPDATE_PEMBINA', 'PEMBINA', id, 'Memperbarui pembina ' + nama);
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}
