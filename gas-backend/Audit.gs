/**
 * Audit.gs — Pencatatan & Pembacaan Log Aktivitas (LOG_AKTIVITAS)
 */

function logActivityInternal_(userId, aktivitas, tabel, recordId, keterangan) {
  var sheet = getSheet_('LOG_AKTIVITAS');
  sheet.appendRow([
    generateId_('LOG'),
    sanitizeInput_(userId, 40),
    sanitizeInput_(aktivitas, 60),
    sanitizeInput_(tabel, 40),
    sanitizeInput_(recordId, 60),
    getJakartaDateTime_(),
    sanitizeInput_(keterangan, 300),
  ]);
}

function logActivity(token, data) {
  var actor = requireAuth_(token);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    logActivityInternal_(
      actor.user_id,
      data.aktivitas || 'CUSTOM',
      data.tabel || '-',
      data.record_id || '-',
      data.keterangan || ''
    );
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function getActivityLogs(token, filter) {
  requireAuth_(token, ['ADMIN']);
  var logs = sheetToObjects_(getSheet_('LOG_AKTIVITAS'));
  var users = sheetToObjects_(getSheet_('USERS'));
  var userMap = {};
  users.forEach(function (u) {
    userMap[u.user_id] = u.nama;
  });

  var result = logs
    .map(function (l) {
      l.user_nama = userMap[l.user_id] || l.user_id;
      return l;
    })
    .reverse();

  if (filter && filter.tabel) {
    result = result.filter(function (l) {
      return l.tabel === filter.tabel;
    });
  }
  return result.slice(0, 200);
}
