/**
 * Security.gs — Password hashing dengan salt, Session Token, Rate Limiting, RBAC, dan XSS protection
 */

var SESSION_TTL_SECONDS = 28800; // 8 jam
var MAX_LOGIN_ATTEMPTS = 5;
var LOCKOUT_SECONDS = 300; // 5 menit

function generateId_(prefix) {
  var rand = Utilities.getUuid().replace(/-/g, '').substring(0, 10).toUpperCase();
  return prefix + '-' + rand;
}

function generateQrToken_() {
  var raw = Utilities.getUuid().replace(/-/g, '') + Math.floor(Math.random() * 1000000);
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw);
  var hex = digest
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('')
    .substring(0, 20)
    .toUpperCase();
  return 'EKS-' + hex;
}

function hashPassword_(password) {
  var salt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var hashBytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + '::' + password,
    Utilities.Charset.UTF_8
  );
  var hashHex = hashBytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');
  return salt + ':' + hashHex;
}

function verifyPassword_(password, storedHash) {
  if (!storedHash || storedHash.indexOf(':') === -1) return false;
  var parts = storedHash.split(':');
  var salt = parts[0];
  var expectedHex = parts[1];
  var hashBytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + '::' + password,
    Utilities.Charset.UTF_8
  );
  var actualHex = hashBytes
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    })
    .join('');

  if (actualHex.length !== expectedHex.length) return false;
  var diff = 0;
  for (var i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

function sanitizeInput_(val, maxLen) {
  if (val === undefined || val === null) return '';
  var str = String(val)
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim();
  return maxLen ? str.substring(0, maxLen) : str;
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createSession_(user) {
  var cache = CacheService.getScriptCache();
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var sessionObj = {
    user_id: user.user_id,
    username: user.username,
    role: user.role,
    ref_id: user.ref_id,
    nama: user.nama,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  cache.put('SES_' + token, JSON.stringify(sessionObj), SESSION_TTL_SECONDS);
  return token;
}

function revokeSession_(token) {
  if (!token) return;
  CacheService.getScriptCache().remove('SES_' + token);
}

function requireAuth_(token, allowedRoles) {
  if (!token) {
    throw new Error('Sesi tidak ditemukan. Silakan login kembali.');
  }
  var cache = CacheService.getScriptCache();
  var raw = cache.get('SES_' + token);
  if (!raw) {
    throw new Error('Sesi berakhir atau tidak valid. Silakan login ulang.');
  }
  var session = JSON.parse(raw);
  if (Date.now() > session.exp) {
    cache.remove('SES_' + token);
    throw new Error('Token sesi sudah kedaluwarsa.');
  }

  // Re-verify user status against USERS sheet (server-side authority)
  var userSheet = getSheet_('USERS');
  var users = sheetToObjects_(userSheet);
  var dbUser = null;
  for (var i = 0; i < users.length; i++) {
    if (users[i].user_id === session.user_id) {
      dbUser = users[i];
      break;
    }
  }
  if (!dbUser || dbUser.status !== 'AKTIF') {
    cache.remove('SES_' + token);
    throw new Error('Akun pengguna tidak aktif atau telah dicabut.');
  }

  if (allowedRoles && allowedRoles.length > 0 && allowedRoles.indexOf(dbUser.role) === -1) {
    throw new Error('Akses ditolak. Anda tidak memiliki izin untuk aksi ini.');
  }

  return {
    user_id: dbUser.user_id,
    username: dbUser.username,
    role: dbUser.role,
    ref_id: dbUser.ref_id,
    nama: dbUser.nama,
  };
}

function checkRateLimit_(username) {
  var cache = CacheService.getScriptCache();
  var key = 'RL_' + username;
  var raw = cache.get(key);
  if (!raw) return;
  var data = JSON.parse(raw);
  if (data.count >= MAX_LOGIN_ATTEMPTS) {
    throw new Error('Terlalu banyak percobaan login gagal. Coba lagi dalam 5 menit.');
  }
}

function recordLoginFailure_(username) {
  var cache = CacheService.getScriptCache();
  var key = 'RL_' + username;
  var raw = cache.get(key);
  var data = raw ? JSON.parse(raw) : { count: 0 };
  data.count += 1;
  cache.put(key, JSON.stringify(data), LOCKOUT_SECONDS);
}

function clearLoginFailures_(username) {
  CacheService.getScriptCache().remove('RL_' + username);
}
