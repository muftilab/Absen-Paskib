/**
 * Struktur.gs — Manajemen Struktur Organisasi Paskibra & Data Kartu Barcode Anggota
 */

function getStrukturOrganisasi(token) {
  requireAuth_(token, ['ADMIN', 'PEMBINA', 'SISWA']);
  var sheet = getSheet_('STRUKTUR_ORGANISASI');
  var rows = sheetToObjects_(sheet);
  rows.sort(function (a, b) {
    return Number(a.urutan || 999) - Number(b.urutan || 999);
  });
  return rows;
}

function saveStrukturOrganisasi(token, params) {
  var user = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet_('STRUKTUR_ORGANISASI');
    var jabatan = sanitizeInput_(params.jabatan, 80);
    if (!jabatan) throw new Error('Nama jabatan wajib diisi.');

    var kategori = sanitizeInput_(params.kategori || 'BIDANG', 30);
    var namaPemegang = sanitizeInput_(params.nama_pemegang || 'Belum Ditentukan', 120);
    var refRole = sanitizeInput_(params.ref_role || 'EKSTERNAL', 20);
    var refId = sanitizeInput_(params.ref_id || '', 40);
    var kontak = sanitizeInput_(params.kontak || '', 40);
    var periode = sanitizeInput_(params.periode || '2026/2027', 30);
    var urutan = Number(params.urutan) > 0 ? Math.round(Number(params.urutan)) : sheet.getLastRow();
    var keterangan = sanitizeInput_(params.keterangan || '', 250);
    var status = params.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
    var now = getJakartaDateTime_();

    if (params.struktur_id) {
      var rows = sheetToObjects_(sheet);
      var target = rows.filter(function (r) {
        return r.struktur_id === params.struktur_id;
      })[0];
      if (!target) throw new Error('Data struktur organisasi tidak ditemukan.');
      sheet.getRange(target._rowIndex, 2, 1, 11).setValues([[
        jabatan, kategori, namaPemegang, refRole, refId, kontak, periode, urutan, keterangan, status, now
      ]]);
      logActivityInternal_(user.user_id, 'UPDATE_STRUKTUR', 'STRUKTUR_ORGANISASI', params.struktur_id, 'Memperbarui jabatan ' + jabatan);
      return { struktur_id: params.struktur_id, jabatan: jabatan, nama_pemegang: namaPemegang };
    }

    var strukturId = generateId_('STR');
    sheet.appendRow([
      strukturId, jabatan, kategori, namaPemegang, refRole, refId, kontak, periode, urutan, keterangan, status, now
    ]);
    logActivityInternal_(user.user_id, 'ADD_STRUKTUR', 'STRUKTUR_ORGANISASI', strukturId, 'Menambahkan jabatan ' + jabatan + ': ' + namaPemegang);
    return { struktur_id: strukturId, jabatan: jabatan, nama_pemegang: namaPemegang };
  } finally {
    lock.releaseLock();
  }
}

function deleteStrukturOrganisasi(token, strukturId) {
  var user = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet_('STRUKTUR_ORGANISASI');
    var rows = sheetToObjects_(sheet);
    var target = rows.filter(function (r) {
      return r.struktur_id === strukturId;
    })[0];
    if (!target) throw new Error('Jabatan tidak ditemukan.');
    sheet.deleteRow(target._rowIndex);
    logActivityInternal_(user.user_id, 'DELETE_STRUKTUR', 'STRUKTUR_ORGANISASI', strukturId, 'Menghapus jabatan ' + target.jabatan);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function getPrintableBarcodeCards(token) {
  requireAuth_(token, ['ADMIN', 'PEMBINA', 'SISWA']);
  var users = sheetToObjects_(getSheet_('USERS'));
  var pembina = sheetToObjects_(getSheet_('PEMBINA'));
  var siswa = sheetToObjects_(getSheet_('SISWA'));
  var cards = [];

  users.filter(function (u) { return u.role === 'ADMIN'; }).forEach(function (u) {
    cards.push({
      card_id: u.user_id,
      kategori: 'ADMIN',
      kode_barcode: 'PASKIB-ADM-' + String(u.username || '').toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
      nama: u.nama,
      sublabel: 'Administrator · @' + u.username,
      status: u.status
    });
  });

  pembina.forEach(function (p) {
    var suffix = p.nip ? String(p.nip).replace(/[^A-Za-z0-9]/g, '').slice(-8) : String(p.pembina_id).slice(-6);
    cards.push({
      card_id: p.pembina_id,
      kategori: 'PEMBINA',
      kode_barcode: 'PASKIB-PMB-' + suffix.toUpperCase(),
      nama: p.nama,
      sublabel: p.nip ? 'NIP ' + p.nip : 'Pembina Ekstrakurikuler',
      status: p.status
    });
  });

  siswa.forEach(function (s) {
    cards.push({
      card_id: s.siswa_id,
      kategori: 'SISWA',
      kode_barcode: 'PASKIB-' + String(s.nis || '').trim().toUpperCase(),
      nama: s.nama,
      sublabel: 'Kelas ' + s.kelas + ' · NIS ' + s.nis,
      status: s.status
    });
  });

  return cards;
}
