/**
 * Sesi.gs — Manajemen sesi pertemuan & buka/tutup absensi (SESI_ABSENSI)
 */

function createSession(token, data) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var tanggal = sanitizeInput_(data.tanggal || getJakartaDate_(), 10);
  var jadwalId = sanitizeInput_(data.jadwal_id, 40);
  var pembinaId = sanitizeInput_(data.pembina_id || actor.ref_id, 40);
  var keterangan = sanitizeInput_(data.keterangan, 250);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    throw new Error('Format tanggal harus yyyy-MM-dd.');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('SESI_ABSENSI');
    var sesiId = generateId_('SES');
    var initialStatus = data.openImmediately ? 'DIBUKA' : 'DRAFT';
    var waktuBuka = data.openImmediately ? getJakartaDateTime_() : '';

    sheet.appendRow([sesiId, tanggal, jadwalId, pembinaId, waktuBuka, '', initialStatus, keterangan]);
    logActivityInternal_(actor.user_id, 'CREATE_SESI', 'SESI_ABSENSI', sesiId, 'Membuat sesi tanggal ' + tanggal);
    return { sesi_id: sesiId, status: initialStatus };
  } finally {
    lock.releaseLock();
  }
}

function openSession(token, id) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_('SESI_ABSENSI');
    var rows = sheetToObjects_(sheet);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].sesi_id === id) {
        var now = getJakartaDateTime_();
        sheet.getRange(rows[i]._rowIndex, 5).setValue(rows[i].waktu_buka || now);
        sheet.getRange(rows[i]._rowIndex, 6).setValue('');
        sheet.getRange(rows[i]._rowIndex, 7).setValue('DIBUKA');
        logActivityInternal_(actor.user_id, 'OPEN_SESI', 'SESI_ABSENSI', id, 'Membuka sesi absensi');
        return { success: true, status: 'DIBUKA' };
      }
    }
    throw new Error('Sesi absensi tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

function closeSession(token, id, autoAlpa) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_('SESI_ABSENSI');
    var rows = sheetToObjects_(sheet);
    var target = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].sesi_id === id) {
        target = rows[i];
        break;
      }
    }
    if (!target) throw new Error('Sesi absensi tidak ditemukan.');

    var now = getJakartaDateTime_();
    sheet.getRange(target._rowIndex, 6).setValue(now);
    sheet.getRange(target._rowIndex, 7).setValue('DITUTUP');

    var autoAlpaCount = 0;
    if (autoAlpa) {
      var siswaAktif = sheetToObjects_(getSheet_('SISWA')).filter(function (s) {
        return s.status === 'AKTIF';
      });
      var absSheet = getSheet_('ABSENSI');
      var absRows = sheetToObjects_(absSheet).filter(function (a) {
        return a.sesi_id === id;
      });
      var recordedSet = {};
      absRows.forEach(function (a) {
        recordedSet[a.siswa_id] = true;
      });

      var waktu = getJakartaTime_();
      siswaAktif.forEach(function (s) {
        if (!recordedSet[s.siswa_id]) {
          absSheet.appendRow([
            generateId_('ABS'),
            id,
            s.siswa_id,
            target.tanggal,
            waktu,
            'A',
            'MANUAL',
            'Otomatis Alpa saat sesi ditutup',
            actor.user_id,
            now,
          ]);
          autoAlpaCount++;
        }
      });
    }

    logActivityInternal_(
      actor.user_id,
      'CLOSE_SESI',
      'SESI_ABSENSI',
      id,
      'Menutup sesi absensi' + (autoAlpaCount > 0 ? ' (Auto Alpa: ' + autoAlpaCount + ' siswa)' : '')
    );
    return { success: true, status: 'DITUTUP', autoAlpaCount: autoAlpaCount };
  } finally {
    lock.releaseLock();
  }
}

function getSession(token, id) {
  requireAuth_(token);
  var sessions = sheetToObjects_(getSheet_('SESI_ABSENSI'));
  var siswaAktif = sheetToObjects_(getSheet_('SISWA')).filter(function (s) {
    return s.status === 'AKTIF';
  });
  var absensi = sheetToObjects_(getSheet_('ABSENSI'));

  if (id) {
    for (var i = 0; i < sessions.length; i++) {
      if (sessions[i].sesi_id === id) {
        var recorded = absensi.filter(function (a) {
          return a.sesi_id === id;
        }).length;
        sessions[i].sudah_absen = recorded;
        sessions[i].total_siswa_aktif = siswaAktif.length;
        sessions[i].belum_absen = Math.max(0, siswaAktif.length - recorded);
        return sessions[i];
      }
    }
    throw new Error('Sesi tidak ditemukan.');
  }

  return sessions.map(function (s) {
    var recorded = absensi.filter(function (a) {
      return a.sesi_id === s.sesi_id;
    }).length;
    s.sudah_absen = recorded;
    s.total_siswa_aktif = siswaAktif.length;
    s.belum_absen = Math.max(0, siswaAktif.length - recorded);
    return s;
  });
}
