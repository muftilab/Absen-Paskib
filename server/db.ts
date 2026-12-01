import fs from 'node:fs';
import path from 'node:path';
import type {
  AbsensiRecord,
  AppSettings,
  AttendanceStats,
  EkskulRecord,
  JadwalRecord,
  LogAktivitasRecord,
  MonthlyChartPoint,
  PembinaRecord,
  SesiAbsensiRecord,
  SiswaRecord,
  StrukturOrganisasiRecord,
  StudentSummaryRow,
  UserRecord,
} from '../src/types';
import {
  generateQrToken,
  generateUniqueId,
  getJakartaDate,
  getJakartaDateTime,
  hashPassword,
} from './security';

export interface DatabaseSchema {
  initialized: boolean;
  strukturInitialized: boolean;
  settings: AppSettings;
  USERS: UserRecord[];
  SISWA: SiswaRecord[];
  PEMBINA: PembinaRecord[];
  EKSKUL: EkskulRecord[];
  JADWAL: JadwalRecord[];
  SESI_ABSENSI: SesiAbsensiRecord[];
  ABSENSI: AbsensiRecord[];
  STRUKTUR_ORGANISASI: StrukturOrganisasiRecord[];
  LOG_AKTIVITAS: LogAktivitasRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database_eks_absen.json');

const DEFAULT_SETTINGS: AppSettings = {
  nama_sekolah: 'SMP Negeri 1 Nusantara',
  alamat_sekolah: 'Jl. Pendidikan No. 12, Jakarta',
  tahun_ajaran: '2026/2027',
  nama_ekskul: 'Pramuka & Kepemimpinan',
  deskripsi_ekskul: 'Kegiatan ekstrakurikuler pengembangan karakter, kedisiplinan, dan kepramukaan tingkat SMP.',
  lokasi_default: 'Lapangan Utama & Aula Sekolah',
  logo_url: '',
  spreadsheet_id: '',
  gas_web_app_url: process.env.GAS_WEB_APP_URL || '',
  connection_mode: 'LOCAL_SYNC',
};

function createEmptyDb(): DatabaseSchema {
  return {
    initialized: false,
    strukturInitialized: false,
    settings: { ...DEFAULT_SETTINGS },
    USERS: [],
    SISWA: [],
    PEMBINA: [],
    EKSKUL: [],
    JADWAL: [],
    SESI_ABSENSI: [],
    ABSENSI: [],
    STRUKTUR_ORGANISASI: [],
    LOG_AKTIVITAS: [],
  };
}

let writeMutex: Promise<void> = Promise.resolve();

export async function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const prev = writeMutex;
  let release!: () => void;
  writeMutex = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function readDb(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const empty = createEmptyDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      initialized: Boolean(parsed.initialized),
      strukturInitialized: Boolean(parsed.strukturInitialized),
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      USERS: Array.isArray(parsed.USERS) ? parsed.USERS : [],
      SISWA: Array.isArray(parsed.SISWA) ? parsed.SISWA : [],
      PEMBINA: Array.isArray(parsed.PEMBINA) ? parsed.PEMBINA : [],
      EKSKUL: Array.isArray(parsed.EKSKUL) ? parsed.EKSKUL : [],
      JADWAL: Array.isArray(parsed.JADWAL) ? parsed.JADWAL : [],
      SESI_ABSENSI: Array.isArray(parsed.SESI_ABSENSI) ? parsed.SESI_ABSENSI : [],
      ABSENSI: Array.isArray(parsed.ABSENSI) ? parsed.ABSENSI : [],
      STRUKTUR_ORGANISASI: Array.isArray(parsed.STRUKTUR_ORGANISASI)
        ? parsed.STRUKTUR_ORGANISASI
        : [],
      LOG_AKTIVITAS: Array.isArray(parsed.LOG_AKTIVITAS) ? parsed.LOG_AKTIVITAS : [],
    };
  } catch {
    const empty = createEmptyDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
}

export function writeDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function appendAuditLog(
  db: DatabaseSchema,
  params: {
    user_id: string;
    aktivitas: string;
    tabel: string;
    record_id: string;
    keterangan: string;
  }
): void {
  const entry: LogAktivitasRecord = {
    log_id: generateUniqueId('LOG'),
    user_id: params.user_id,
    aktivitas: params.aktivitas,
    tabel: params.tabel,
    record_id: params.record_id,
    waktu: getJakartaDateTime(),
    keterangan: params.keterangan,
  };
  db.LOG_AKTIVITAS.unshift(entry);
  // Keep latest 1000 entries for responsive reads
  if (db.LOG_AKTIVITAS.length > 1000) {
    db.LOG_AKTIVITAS.length = 1000;
  }
}

export function computeAttendanceStats(records: AbsensiRecord[]): AttendanceStats {
  let H = 0;
  let I = 0;
  let S = 0;
  let A = 0;
  let T = 0;

  for (const r of records) {
    if (r.status === 'H') H++;
    else if (r.status === 'I') I++;
    else if (r.status === 'S') S++;
    else if (r.status === 'A') A++;
    else if (r.status === 'T') T++;
  }

  const total = H + I + S + A + T;
  const persentase = total === 0 ? 0 : Number((((H + T) / total) * 100).toFixed(1));
  return { H, I, S, A, T, total, persentase };
}

const BULAN_INDO = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function computeMonthlyTrend(records: AbsensiRecord[]): MonthlyChartPoint[] {
  const byMonth = new Map<string, AbsensiRecord[]>();
  for (const r of records) {
    const ym = r.tanggal.slice(0, 7); // yyyy-MM
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const list = byMonth.get(ym) || [];
    list.push(r);
    byMonth.set(ym, list);
  }

  // Ensure at least current year/recent months are nicely sorted
  const sortedMonths = Array.from(byMonth.keys()).sort();
  return sortedMonths.map((ym) => {
    const [year, monthStr] = ym.split('-');
    const monthIdx = Math.max(0, Math.min(11, parseInt(monthStr, 10) - 1));
    const stats = computeAttendanceStats(byMonth.get(ym) || []);
    return {
      bulan: ym,
      label: `${BULAN_INDO[monthIdx]} ${year}`,
      H: stats.H,
      I: stats.I,
      S: stats.S,
      A: stats.A,
      T: stats.T,
      persentase: stats.persentase,
    };
  });
}

export function computeStudentSummaries(
  siswaList: SiswaRecord[],
  absensiList: AbsensiRecord[]
): StudentSummaryRow[] {
  const byStudent = new Map<string, AbsensiRecord[]>();
  for (const a of absensiList) {
    const list = byStudent.get(a.siswa_id) || [];
    list.push(a);
    byStudent.set(a.siswa_id, list);
  }

  return siswaList.map((s) => {
    const stats = computeAttendanceStats(byStudent.get(s.siswa_id) || []);
    return {
      siswa_id: s.siswa_id,
      nis: s.nis,
      nama: s.nama,
      kelas: s.kelas,
      jenis_kelamin: s.jenis_kelamin,
      status: s.status,
      H: stats.H,
      I: stats.I,
      S: stats.S,
      A: stats.A,
      T: stats.T,
      total: stats.total,
      persentase: stats.persentase,
    };
  });
}

export function seedSampleSchoolData(
  db: DatabaseSchema,
  actorUserId: string,
  defaultStarterPassword: string
): void {
  if (db.PEMBINA.length > 0 || db.SISWA.length > 0) return;

  const now = getJakartaDateTime();
  const today = getJakartaDate();

  // 1. Pembina
  const p1Id = generateUniqueId('PMB');
  const p2Id = generateUniqueId('PMB');
  db.PEMBINA.push(
    {
      pembina_id: p1Id,
      nama: 'Budi Santoso, S.Pd.',
      nip: '198504122010011008',
      email: 'budi.santoso@smpn1.sch.id',
      no_hp: '081234567801',
      status: 'AKTIF',
    },
    {
      pembina_id: p2Id,
      nama: 'Siti Rahmawati, S.Pd.',
      nip: '198908212015022004',
      email: 'siti.rahma@smpn1.sch.id',
      no_hp: '081234567802',
      status: 'AKTIF',
    }
  );

  // User account for Pembina 1 & 2
  const starterHash = hashPassword(defaultStarterPassword);
  db.USERS.push(
    {
      user_id: generateUniqueId('USR'),
      username: 'pembina.budi',
      password_hash: starterHash,
      role: 'PEMBINA',
      ref_id: p1Id,
      nama: 'Budi Santoso, S.Pd.',
      status: 'AKTIF',
      created_at: now,
    },
    {
      user_id: generateUniqueId('USR'),
      username: 'pembina.siti',
      password_hash: starterHash,
      role: 'PEMBINA',
      ref_id: p2Id,
      nama: 'Siti Rahmawati, S.Pd.',
      status: 'AKTIF',
      created_at: now,
    }
  );

  // 2. Ekskul
  db.EKSKUL.push({
    ekskul_id: generateUniqueId('EKS'),
    nama_ekskul: db.settings.nama_ekskul,
    deskripsi: db.settings.deskripsi_ekskul,
    pembina_id: p1Id,
    lokasi: db.settings.lokasi_default,
    status: 'AKTIF',
  });

  // 3. Jadwal
  const j1Id = generateUniqueId('JDW');
  const j2Id = generateUniqueId('JDW');
  db.JADWAL.push(
    {
      jadwal_id: j1Id,
      hari: 'Jumat',
      jam_mulai: '14:30',
      jam_selesai: '16:30',
      lokasi: 'Lapangan Utama SMP',
      keterangan: 'Latihan Rutin Mingguan & Baris-Berbaris',
      status: 'AKTIF',
    },
    {
      jadwal_id: j2Id,
      hari: 'Sabtu',
      jam_mulai: '08:00',
      jam_selesai: '10:30',
      lokasi: 'Aula Serbaguna',
      keterangan: 'Materi Kepemimpinan, Tali-Temali & Evaluasi',
      status: 'AKTIF',
    }
  );

  // 4. Siswa
  const sampleStudents: Array<{
    nis: string;
    nama: string;
    kelas: string;
    jk: 'L' | 'P';
  }> = [
    { nis: '20260701', nama: 'Ahmad Fauzan Pratama', kelas: '7A', jk: 'L' },
    { nis: '20260702', nama: 'Aisyah Putri Maharani', kelas: '7A', jk: 'P' },
    { nis: '20260703', nama: 'Bagas Aditya Nugraha', kelas: '7B', jk: 'L' },
    { nis: '20260704', nama: 'Citra Lestari Wijaya', kelas: '7B', jk: 'P' },
    { nis: '20260801', nama: 'Dimas Rizky Ramadhan', kelas: '8A', jk: 'L' },
    { nis: '20260802', nama: 'Fitri Handayani', kelas: '8A', jk: 'P' },
    { nis: '20260803', nama: 'Galih Permana Putra', kelas: '8B', jk: 'L' },
    { nis: '20260804', nama: 'Hana Salsabila', kelas: '8C', jk: 'P' },
    { nis: '20260901', nama: 'Irfan Hakim Maulana', kelas: '9A', jk: 'L' },
    { nis: '20260902', nama: 'Nadia Kusuma Wardani', kelas: '9B', jk: 'P' },
  ];

  const createdStudents: SiswaRecord[] = [];
  for (const st of sampleStudents) {
    const siswaId = generateUniqueId('SIS');
    const rec: SiswaRecord = {
      siswa_id: siswaId,
      nis: st.nis,
      nama: st.nama,
      kelas: st.kelas,
      jenis_kelamin: st.jk,
      qr_token: generateQrToken(),
      status: 'AKTIF',
    };
    db.SISWA.push(rec);
    createdStudents.push(rec);

    db.USERS.push({
      user_id: generateUniqueId('USR'),
      username: st.nis,
      password_hash: starterHash,
      role: 'SISWA',
      ref_id: siswaId,
      nama: st.nama,
      status: 'AKTIF',
      created_at: now,
    });
  }

  // 5. Historical closed sessions + 1 open session today
  const pastDates = [
    getRelativeJakartaDate(-28),
    getRelativeJakartaDate(-21),
    getRelativeJakartaDate(-14),
    getRelativeJakartaDate(-7),
  ];

  const statusPatterns: Array<Array<'H' | 'I' | 'S' | 'A' | 'T'>> = [
    ['H', 'H', 'H', 'T', 'H', 'H', 'A', 'H', 'H', 'I'],
    ['H', 'H', 'S', 'H', 'H', 'T', 'A', 'H', 'H', 'H'],
    ['H', 'I', 'H', 'H', 'T', 'H', 'A', 'A', 'H', 'H'],
    ['H', 'H', 'H', 'H', 'H', 'H', 'T', 'S', 'H', 'H'],
  ];

  pastDates.forEach((tgl, idx) => {
    const sesiId = generateUniqueId('SES');
    db.SESI_ABSENSI.push({
      sesi_id: sesiId,
      tanggal: tgl,
      jadwal_id: idx % 2 === 0 ? j1Id : j2Id,
      pembina_id: idx % 2 === 0 ? p1Id : p2Id,
      waktu_buka: `${tgl} 14:30:00`,
      waktu_tutup: `${tgl} 16:30:00`,
      status: 'DITUTUP',
      keterangan: `Pertemuan Ke-${idx + 1} — Latihan Terjadwal`,
    });

    const pattern = statusPatterns[idx];
    createdStudents.forEach((st, sIdx) => {
      const code = pattern[sIdx] || 'H';
      db.ABSENSI.push({
        absensi_id: generateUniqueId('ABS'),
        sesi_id: sesiId,
        siswa_id: st.siswa_id,
        tanggal: tgl,
        waktu: code === 'T' ? '14:48:12' : '14:32:05',
        status: code,
        metode: sIdx % 2 === 0 ? 'QR' : 'MANUAL',
        keterangan: code === 'I' ? 'Izin kegiatan keluarga' : code === 'S' ? 'Surat keterangan sakit' : '',
        dicatat_oleh: p1Id,
        updated_at: `${tgl} 14:35:00`,
      });
    });
  });

  // Open session for today so Pembina can test manual & QR immediately
  const openSessionId = generateUniqueId('SES');
  db.SESI_ABSENSI.push({
    sesi_id: openSessionId,
    tanggal: today,
    jadwal_id: j1Id,
    pembina_id: p1Id,
    waktu_buka: now,
    waktu_tutup: '',
    status: 'DIBUKA',
    keterangan: 'Sesi Latihan Aktif Hari Ini',
  });

  ensureDefaultStruktur(db, true);

  appendAuditLog(db, {
    user_id: actorUserId,
    aktivitas: 'SEED_DATA',
    tabel: 'ALL',
    record_id: 'DATABASE_EKS_ABSEN',
    keterangan: 'Inisialisasi data contoh SMP (2 pembina, 10 siswa, 2 jadwal, 5 sesi absensi, struktur organisasi)',
  });
}

export function ensureDefaultStruktur(db: DatabaseSchema, forceRestoreMissing = false): number {
  if (!forceRestoreMissing && db.strukturInitialized) {
    return 0;
  }

  const now = getJakartaDateTime();
  const periode = db.settings.tahun_ajaran || '2026/2027';
  const pembina1 = db.PEMBINA.find((p) => p.status === 'AKTIF') || db.PEMBINA[0];
  const pembina2 = db.PEMBINA.filter((p) => p.status === 'AKTIF')[1] || db.PEMBINA[1];
  const activeSiswa = db.SISWA.filter((s) => s.status === 'AKTIF');

  const defaults: Array<{
    jabatan: string;
    kategori: StrukturOrganisasiRecord['kategori'];
    urutan: number;
    nama_pemegang: string;
    ref_role: StrukturOrganisasiRecord['ref_role'];
    ref_id: string;
    kontak: string;
    keterangan: string;
  }> = [
    {
      jabatan: 'Pembina',
      kategori: 'PEMBINA_PELATIH',
      urutan: 1,
      nama_pemegang: pembina1 ? pembina1.nama : 'Belum Ditentukan',
      ref_role: pembina1 ? 'PEMBINA' : 'EKSTERNAL',
      ref_id: pembina1 ? pembina1.pembina_id : '',
      kontak: pembina1?.no_hp || '',
      keterangan: 'Penanggung jawab dan pembimbing utama kegiatan ekstrakurikuler',
    },
    {
      jabatan: 'Pelatih',
      kategori: 'PEMBINA_PELATIH',
      urutan: 2,
      nama_pemegang: pembina2 ? pembina2.nama : 'Belum Ditentukan',
      ref_role: pembina2 ? 'PEMBINA' : 'EKSTERNAL',
      ref_id: pembina2 ? pembina2.pembina_id : '',
      kontak: pembina2?.no_hp || '',
      keterangan: 'Pelatih teknis PBB, tata upacara, dan kedisiplinan pasukan',
    },
    {
      jabatan: 'Ketua',
      kategori: 'INTI',
      urutan: 3,
      nama_pemegang: activeSiswa[8]?.nama || activeSiswa[0]?.nama || 'Belum Ditentukan',
      ref_role: activeSiswa[8] || activeSiswa[0] ? 'SISWA' : 'EKSTERNAL',
      ref_id: (activeSiswa[8] || activeSiswa[0])?.siswa_id || '',
      kontak: '',
      keterangan: 'Pemimpin umum organisasi dan komando anggota',
    },
    {
      jabatan: 'Wakil Ketua',
      kategori: 'INTI',
      urutan: 4,
      nama_pemegang: activeSiswa[9]?.nama || activeSiswa[1]?.nama || 'Belum Ditentukan',
      ref_role: activeSiswa[9] || activeSiswa[1] ? 'SISWA' : 'EKSTERNAL',
      ref_id: (activeSiswa[9] || activeSiswa[1])?.siswa_id || '',
      kontak: '',
      keterangan: 'Pendamping ketua dan koordinator operasional latihan',
    },
    {
      jabatan: 'Sekretaris',
      kategori: 'INTI',
      urutan: 5,
      nama_pemegang: activeSiswa[5]?.nama || activeSiswa[2]?.nama || 'Belum Ditentukan',
      ref_role: activeSiswa[5] || activeSiswa[2] ? 'SISWA' : 'EKSTERNAL',
      ref_id: (activeSiswa[5] || activeSiswa[2])?.siswa_id || '',
      kontak: '',
      keterangan: 'Administrasi persuratan, notulensi rapat, dan arsip absensi',
    },
    {
      jabatan: 'Bendahara',
      kategori: 'INTI',
      urutan: 6,
      nama_pemegang: activeSiswa[7]?.nama || activeSiswa[3]?.nama || 'Belum Ditentukan',
      ref_role: activeSiswa[7] || activeSiswa[3] ? 'SISWA' : 'EKSTERNAL',
      ref_id: (activeSiswa[7] || activeSiswa[3])?.siswa_id || '',
      kontak: '',
      keterangan: 'Pengelolaan kas, iuran, dan pelaporan keuangan organisasi',
    },
  ];

  let added = 0;
  for (const item of defaults) {
    const exists = db.STRUKTUR_ORGANISASI.some(
      (s) => s.jabatan.trim().toLowerCase() === item.jabatan.toLowerCase()
    );
    if (!exists) {
      db.STRUKTUR_ORGANISASI.push({
        struktur_id: generateUniqueId('STR'),
        jabatan: item.jabatan,
        kategori: item.kategori,
        nama_pemegang: item.nama_pemegang,
        ref_role: item.ref_role,
        ref_id: item.ref_id,
        kontak: item.kontak,
        periode,
        urutan: item.urutan,
        keterangan: item.keterangan,
        status: 'AKTIF',
        updated_at: now,
      });
      added++;
    }
  }

  db.strukturInitialized = true;
  return added;
}

function getRelativeJakartaDate(offsetDays: number): string {
  const dt = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}
