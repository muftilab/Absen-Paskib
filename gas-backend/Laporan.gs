/**
 * Laporan.gs — Rekapitulasi, perhitungan persentase kehadiran, dan ekspor laporan
 * Rumus persentase: (H + T) / (H + I + S + A + T) * 100%
 */

function calculateStats_(records) {
  var c = { H: 0, I: 0, S: 0, A: 0, T: 0, total: 0, persentase: 0 };
  records.forEach(function (r) {
    if (c[r.status] !== undefined) c[r.status]++;
  });
  c.total = c.H + c.I + c.S + c.A + c.T;
  c.persentase = c.total === 0 ? 0 : Number((((c.H + c.T) / c.total) * 100).toFixed(1));
  return c;
}

function getAttendanceSummary(token, filter) {
  var actor = requireAuth_(token);
  var absensi = sheetToObjects_(getSheet_('ABSENSI'));
  var siswaList = sheetToObjects_(getSheet_('SISWA'));

  if (actor.role === 'SISWA') {
    return getAttendanceByStudent(token, actor.ref_id);
  }

  var filtered = absensi.filter(function (a) {
    if (filter && filter.startDate && a.tanggal < filter.startDate) return false;
    if (filter && filter.endDate && a.tanggal > filter.endDate) return false;
    if (filter && filter.status && a.status !== filter.status) return false;
    return true;
  });

  if (filter && filter.kelas) {
    var siswaKelasSet = {};
    siswaList.forEach(function (s) {
      if (s.kelas === filter.kelas) siswaKelasSet[s.siswa_id] = true;
    });
    filtered = filtered.filter(function (a) {
      return Boolean(siswaKelasSet[a.siswa_id]);
    });
  }

  return {
    stats: calculateStats_(filtered),
    records: filtered,
  };
}

function getAttendanceByStudent(token, studentId) {
  var actor = requireAuth_(token);
  var targetId = actor.role === 'SISWA' ? actor.ref_id : studentId;
  var absensi = sheetToObjects_(getSheet_('ABSENSI')).filter(function (a) {
    return a.siswa_id === targetId;
  });
  return {
    siswa_id: targetId,
    stats: calculateStats_(absensi),
    records: absensi.reverse(),
  };
}

function getMonthlyReport(token, month, year) {
  requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var ym = year + '-' + (String(month).length === 1 ? '0' + month : String(month));
  var absensi = sheetToObjects_(getSheet_('ABSENSI')).filter(function (a) {
    return a.tanggal.indexOf(ym) === 0;
  });
  var siswaList = sheetToObjects_(getSheet_('SISWA'));

  var rows = siswaList.map(function (s) {
    var list = absensi.filter(function (a) {
      return a.siswa_id === s.siswa_id;
    });
    var st = calculateStats_(list);
    return {
      siswa_id: s.siswa_id,
      nis: s.nis,
      nama: s.nama,
      kelas: s.kelas,
      H: st.H,
      I: st.I,
      S: st.S,
      A: st.A,
      T: st.T,
      total: st.total,
      persentase: st.persentase,
    };
  });

  return {
    periode: ym,
    overall: calculateStats_(absensi),
    students: rows,
  };
}

function exportReport(token, filter) {
  var actor = requireAuth_(token, ['ADMIN', 'PEMBINA']);
  var summary = getAttendanceSummary(token, filter || {});
  logActivityInternal_(actor.user_id, 'EXPORT_REPORT', 'ABSENSI', '-', 'Ekspor laporan kehadiran');
  return summary;
}
