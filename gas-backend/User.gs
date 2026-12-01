/**
 * User.gs — Manajemen akun pengguna internal (USERS sheet)
 */

function createUserAccountInternal_(params) {
  var sheet = getSheet_('USERS');
  var users = sheetToObjects_(sheet);
  var cleanUsername = sanitizeInput_(params.username, 60).toLowerCase();

  for (var i = 0; i < users.length; i++) {
    if (users[i].username.toLowerCase() === cleanUsername) {
      throw new Error('Username "' + cleanUsername + '" sudah digunakan.');
    }
  }

  var userId = generateId_('USR');
  var hash = hashPassword_(params.password);
  var now = getJakartaDateTime_();

  sheet.appendRow([
    userId,
    cleanUsername,
    hash,
    params.role,
    params.ref_id || '',
    sanitizeInput_(params.nama, 120),
    'AKTIF',
    now,
  ]);

  return userId;
}

function updateUserStatusByRef_(refId, newStatus) {
  var sheet = getSheet_('USERS');
  var users = sheetToObjects_(sheet);
  for (var i = 0; i < users.length; i++) {
    if (users[i].ref_id === refId) {
      sheet.getRange(users[i]._rowIndex, 7).setValue(newStatus);
    }
  }
}
