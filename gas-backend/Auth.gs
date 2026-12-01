/**
 * Auth.gs — Autentikasi pengguna EKS-ABSEN
 */

function login(username, password) {
  var cleanUsername = sanitizeInput_(username, 60).toLowerCase();
  if (!cleanUsername || !password) {
    throw new Error('Username dan password wajib diisi.');
  }

  checkRateLimit_(cleanUsername);

  var sheet = getSheet_('USERS');
  var users = sheetToObjects_(sheet);
  var found = null;
  for (var i = 0; i < users.length; i++) {
    if (users[i].username.toLowerCase() === cleanUsername) {
      found = users[i];
      break;
    }
  }

  if (!found || !verifyPassword_(password, found.password_hash)) {
    recordLoginFailure_(cleanUsername);
    throw new Error('Username atau password salah.');
  }

  if (found.status !== 'AKTIF') {
    throw new Error('Akun Anda berstatus NONAKTIF. Hubungi Admin sekolah.');
  }

  clearLoginFailures_(cleanUsername);
  var token = createSession_(found);

  logActivityInternal_(found.user_id, 'LOGIN', 'USERS', found.user_id, 'Login berhasil (' + found.role + ')');

  return {
    token: token,
    user: {
      user_id: found.user_id,
      username: found.username,
      role: found.role,
      ref_id: found.ref_id,
      nama: found.nama,
      status: found.status,
      created_at: found.created_at,
    },
  };
}

function logout(token) {
  if (token) {
    try {
      var user = requireAuth_(token);
      logActivityInternal_(user.user_id, 'LOGOUT', 'USERS', user.user_id, 'Logout pengguna');
    } catch (e) {
      // Abaikan jika token sudah expired
    }
    revokeSession_(token);
  }
  return { success: true };
}

function getCurrentUser(token) {
  return requireAuth_(token);
}

function changePassword(token, oldPassword, newPassword) {
  var actor = requireAuth_(token);
  if (!oldPassword || !newPassword || newPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('USERS');
    var users = sheetToObjects_(sheet);
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (users[i].user_id === actor.user_id) {
        target = users[i];
        break;
      }
    }
    if (!target || !verifyPassword_(oldPassword, target.password_hash)) {
      throw new Error('Password lama tidak sesuai.');
    }

    var newHash = hashPassword_(newPassword);
    sheet.getRange(target._rowIndex, 3).setValue(newHash);
    logActivityInternal_(actor.user_id, 'CHANGE_PASSWORD', 'USERS', actor.user_id, 'Mengubah password akun');
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}
