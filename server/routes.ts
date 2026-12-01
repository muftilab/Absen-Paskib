import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type {
  AbsensiRecord,
  AttendanceCode,
  OrgCategory,
  PrintableBarcodeCard,
  SafeUser,
  SesiAbsensiRecord,
  StrukturCandidate,
  StrukturOrganisasiRecord,
  UserRole,
} from '../src/types';
import {
  appendAuditLog,
  computeAttendanceStats,
  computeMonthlyTrend,
  computeStudentSummaries,
  ensureDefaultStruktur,
  readDb,
  seedSampleSchoolData,
  withLock,
  writeDb,
} from './db';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  generateQrToken,
  generateUniqueId,
  getJakartaDate,
  getJakartaDateTime,
  getJakartaTime,
  hashPassword,
  recordLoginFailure,
  revokeSessionToken,
  sanitizeImageDataUrl,
  sanitizeText,
  toSafeUser,
  validateGasWebAppUrl,
  verifyPassword,
  verifySessionToken,
} from './security';

interface AuthenticatedRequest extends Request {
  authUser?: SafeUser;
  authToken?: string;
}

const VALID_ATTENDANCE_CODES: AttendanceCode[] = ['H', 'I', 'S', 'A', 'T'];

const GAS_FILES_ALLOWLIST = [
  'Code.gs',
  'Security.gs',
  'Auth.gs',
  'User.gs',
  'Siswa.gs',
  'Pembina.gs',
  'Jadwal.gs',
  'Sesi.gs',
  'Absensi.gs',
  'Struktur.gs',
  'Laporan.gs',
  'Audit.gs',
  'Panduan_Deployment.md',
];

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
      return;
    }

    const db = readDb();
    const user = db.USERS.find((u) => u.user_id === payload.user_id);
    if (!user || user.status !== 'AKTIF') {
      res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
      return;
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      res.status(403).json({ error: 'Akses ditolak. Anda tidak memiliki hak akses untuk fitur ini.' });
      return;
    }

    req.authUser = toSafeUser(user);
    req.authToken = token;
    next();
  };
}

function enrichSessions(db: ReturnType<typeof readDb>, sessions: SesiAbsensiRecord[]): SesiAbsensiRecord[] {
  const pembinaMap = new Map(db.PEMBINA.map((p) => [p.pembina_id, p.nama]));
  const jadwalMap = new Map(db.JADWAL.map((j) => [j.jadwal_id, `${j.hari} (${j.jam_mulai}-${j.jam_selesai})`]));
  const totalSiswaAktif = db.SISWA.filter((s) => s.status === 'AKTIF').length;

  return sessions.map((s) => {
    const recorded = db.ABSENSI.filter((a) => a.sesi_id === s.sesi_id).length;
    return {
      ...s,
      pembina_nama: pembinaMap.get(s.pembina_id) || 'Admin / Pembina',
      jadwal_label: jadwalMap.get(s.jadwal_id) || 'Jadwal Khusus',
      sudah_absen: recorded,
      total_siswa_aktif: totalSiswaAktif,
      belum_absen: Math.max(0, totalSiswaAktif - recorded),
    };
  });
}

function enrichAttendance(db: ReturnType<typeof readDb>, records: AbsensiRecord[]): AbsensiRecord[] {
  const siswaMap = new Map(db.SISWA.map((s) => [s.siswa_id, s]));
  const userMap = new Map(db.USERS.map((u) => [u.user_id, u.nama]));
  const pembinaMap = new Map(db.PEMBINA.map((p) => [p.pembina_id, p.nama]));

  return records.map((a) => {
    const siswa = siswaMap.get(a.siswa_id);
    return {
      ...a,
      siswa_nama: siswa?.nama || a.siswa_id,
      siswa_nis: siswa?.nis || '-',
      siswa_kelas: siswa?.kelas || '-',
      dicatat_oleh_nama:
        userMap.get(a.dicatat_oleh) || pembinaMap.get(a.dicatat_oleh) || a.dicatat_oleh,
    };
  });
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  /* ==================== SYSTEM INIT & STATUS ==================== */

  router.get('/system/status', (_req, res) => {
    const db = readDb();
    const hasAdmin = db.USERS.some((u) => u.role === 'ADMIN' && u.status === 'AKTIF');
    res.json({
      initialized: db.initialized && hasAdmin,
      hasAdmin,
      requiresEnvPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      settings: {
        nama_sekolah: db.settings.nama_sekolah,
        nama_ekskul: db.settings.nama_ekskul,
        tahun_ajaran: db.settings.tahun_ajaran,
        logo_url: db.settings.logo_url,
        connection_mode: db.settings.connection_mode,
      },
    });
  });

  router.post('/system/init', async (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const username = sanitizeText(req.body?.username, 50).toLowerCase();
    const password = String(req.body?.password || '');
    const nama = sanitizeText(req.body?.nama || 'Administrator EKS-ABSEN', 100);
    const namaSekolah = sanitizeText(req.body?.nama_sekolah || 'SMP Negeri 1 Nusantara', 120);
    const namaEkskul = sanitizeText(req.body?.nama_ekskul || 'Pramuka & Kepemimpinan', 120);
    const seedSample = Boolean(req.body?.seedSample);
    const samplePassword = String(req.body?.samplePassword || password);

    if (!username || username.length < 3) {
      res.status(400).json({ error: 'Username admin minimal 3 karakter.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
      return;
    }
    if (envPasscode && req.body?.adminPasscode !== envPasscode) {
      res.status(403).json({ error: 'Passcode inisialisasi server tidak sesuai.' });
      return;
    }

    try {
      const result = await withLock(() => {
        const db = readDb();
        const hasAdmin = db.USERS.some((u) => u.role === 'ADMIN' && u.status === 'AKTIF');
        if (db.initialized && hasAdmin) {
          throw new Error('ALREADY_INITIALIZED');
        }

        const adminId = generateUniqueId('USR');
        const now = getJakartaDateTime();
        db.initialized = true;
        db.settings.nama_sekolah = namaSekolah;
        db.settings.nama_ekskul = namaEkskul;

        db.USERS.push({
          user_id: adminId,
          username,
          password_hash: hashPassword(password),
          role: 'ADMIN',
          ref_id: 'ADMIN-01',
          nama,
          status: 'AKTIF',
          created_at: now,
        });

        appendAuditLog(db, {
          user_id: adminId,
          aktivitas: 'INIT_DATABASE',
          tabel: 'USERS',
          record_id: adminId,
          keterangan: `Inisialisasi 8 tabel DATABASE_EKS_ABSEN dan akun admin "${username}"`,
        });

        if (seedSample) {
          const effectiveSamplePwd = samplePassword.length >= 6 ? samplePassword : password;
          seedSampleSchoolData(db, adminId, effectiveSamplePwd);
        }

        writeDb(db);
        const createdUser = db.USERS.find((u) => u.user_id === adminId)!;
        const token = createSessionToken(createdUser);
        return { token, user: toSafeUser(createdUser) };
      });

      res.json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_INITIALIZED') {
        res.status(409).json({ error: 'Database sudah diinisialisasi. Silakan login.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menginisialisasi database.' });
    }
  });

  /* ==================== AUTH ==================== */

  router.post('/auth/login', (req, res) => {
    const username = sanitizeText(req.body?.username, 60).toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const limitKey = `${req.ip || 'local'}:${username}`;
    const limit = checkLoginRateLimit(limitKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${limit.waitSeconds} detik.`,
      });
      return;
    }

    const db = readDb();
    const user = db.USERS.find((u) => u.username.toLowerCase() === username);
    if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
      recordLoginFailure(limitKey);
      res.status(401).json({ error: 'Username atau password yang Anda masukkan salah.' });
      return;
    }

    if (user.status !== 'AKTIF') {
      res.status(403).json({ error: 'Akun Anda berstatus NONAKTIF. Hubungi Admin sekolah.' });
      return;
    }

    clearLoginFailures(limitKey);
    const token = createSessionToken(user);

    withLock(() => {
      const latest = readDb();
      appendAuditLog(latest, {
        user_id: user.user_id,
        aktivitas: 'LOGIN',
        tabel: 'USERS',
        record_id: user.user_id,
        keterangan: `Login berhasil sebagai ${user.role}`,
      });
      writeDb(latest);
    }).catch(() => {});

    res.json({ token, user: toSafeUser(user) });
  });

  router.post('/auth/logout', (req: AuthenticatedRequest, res) => {
    const token = extractBearerToken(req);
    const payload = verifySessionToken(token);
    if (token) {
      revokeSessionToken(token);
    }
    if (payload) {
      withLock(() => {
        const db = readDb();
        appendAuditLog(db, {
          user_id: payload.user_id,
          aktivitas: 'LOGOUT',
          tabel: 'USERS',
          record_id: payload.user_id,
          keterangan: 'Pengguna keluar dari sesi',
        });
        writeDb(db);
      }).catch(() => {});
    }
    res.json({ success: true });
  });

  router.get('/auth/me', requireAuth(), (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  router.post('/auth/change-password', requireAuth(), async (req: AuthenticatedRequest, res) => {
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const newNama = sanitizeText(req.body?.nama, 120);

    if (!oldPassword) {
      res.status(400).json({ error: 'Password lama wajib diisi.' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    try {
      const updated = await withLock(() => {
        const db = readDb();
        const user = db.USERS.find((u) => u.user_id === req.authUser!.user_id);
        if (!user || !user.password_hash || !verifyPassword(oldPassword, user.password_hash)) {
          throw new Error('INVALID_OLD_PASSWORD');
        }
        if (newPassword) {
          user.password_hash = hashPassword(newPassword);
        }
        if (newNama) {
          user.nama = newNama;
        }
        appendAuditLog(db, {
          user_id: user.user_id,
          aktivitas: 'UPDATE_AKUN',
          tabel: 'USERS',
          record_id: user.user_id,
          keterangan: newPassword ? 'Mengubah password dan profil akun' : 'Memperbarui nama profil akun',
        });
        writeDb(db);
        return toSafeUser(user);
      });

      res.json({ success: true, user: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_OLD_PASSWORD') {
        res.status(400).json({ error: 'Password lama tidak sesuai.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui akun.' });
    }
  });

  /* ==================== DASHBOARDS ==================== */

  router.get('/dashboard/admin', requireAuth(['ADMIN']), (_req, res) => {
    const db = readDb();
    const totalSiswaAktif = db.SISWA.filter((s) => s.status === 'AKTIF').length;
    const totalPembinaAktif = db.PEMBINA.filter((p) => p.status === 'AKTIF').length;
    const totalPertemuan = db.SESI_ABSENSI.length;
    const statusCounts = computeAttendanceStats(db.ABSENSI);
    const totalKehadiran = statusCounts.H + statusCounts.T;
    const monthlyTrend = computeMonthlyTrend(db.ABSENSI);
    const aktivitasTerbaru = enrichAttendance(
      db,
      [...db.ABSENSI]
        .sort((a, b) => `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`))
        .slice(0, 8)
    );
    const summaries = computeStudentSummaries(
      db.SISWA.filter((s) => s.status === 'AKTIF'),
      db.ABSENSI
    );
    const siswaKehadiranRendah = summaries
      .filter((s) => s.total > 0 && s.persentase < 75)
      .sort((a, b) => a.persentase - b.persentase)
      .slice(0, 8);

    res.json({
      totalSiswaAktif,
      totalPembinaAktif,
      totalPertemuan,
      totalKehadiran,
      persentaseKehadiran: statusCounts.persentase,
      statusCounts,
      monthlyTrend,
      aktivitasTerbaru,
      siswaKehadiranRendah,
    });
  });

  router.get('/dashboard/pembina', requireAuth(['ADMIN', 'PEMBINA']), (_req, res) => {
    const db = readDb();
    const totalAnggotaAktif = db.SISWA.filter((s) => s.status === 'AKTIF').length;
    const jadwalLatihan = db.JADWAL.filter((j) => j.status === 'AKTIF');
    const enrichedSessions = enrichSessions(
      db,
      [...db.SESI_ABSENSI].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    );
    const sesiAktif = enrichedSessions.find((s) => s.status === 'DIBUKA') || null;
    const pertemuanTerakhir = enrichedSessions[0] || null;
    const statusCounts = computeAttendanceStats(db.ABSENSI);
    const monthlyTrend = computeMonthlyTrend(db.ABSENSI);

    res.json({
      totalAnggotaAktif,
      jadwalLatihan,
      pertemuanTerakhir,
      sesiAktif,
      riwayatSesi: enrichedSessions.slice(0, 8),
      statusCounts,
      monthlyTrend,
    });
  });

  router.get('/dashboard/siswa', requireAuth(['SISWA']), (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const siswa = db.SISWA.find((s) => s.siswa_id === req.authUser!.ref_id);
    if (!siswa) {
      res.status(404).json({ error: 'Profil siswa tidak ditemukan.' });
      return;
    }

    const myRecords = db.ABSENSI.filter((a) => a.siswa_id === siswa.siswa_id).sort((a, b) =>
      `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`)
    );
    const statusCounts = computeAttendanceStats(myRecords);
    const monthlyTrend = computeMonthlyTrend(myRecords);
    const jadwalLatihan = db.JADWAL.filter((j) => j.status === 'AKTIF');

    res.json({
      siswa,
      totalPertemuan: db.SESI_ABSENSI.length,
      statusCounts,
      riwayatAbsensi: enrichAttendance(db, myRecords),
      jadwalLatihan,
      monthlyTrend,
    });
  });

  /* ==================== SISWA ==================== */

  router.get('/siswa', requireAuth(), (req: AuthenticatedRequest, res) => {
    const db = readDb();
    if (req.authUser!.role === 'SISWA') {
      res.json(db.SISWA.filter((s) => s.siswa_id === req.authUser!.ref_id));
      return;
    }
    res.json(db.SISWA);
  });

  router.post('/siswa', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const nis = sanitizeText(req.body?.nis, 30);
    const nama = sanitizeText(req.body?.nama, 120);
    const kelas = sanitizeText(req.body?.kelas, 20);
    const jenis_kelamin = req.body?.jenis_kelamin === 'P' ? 'P' : 'L';
    const createAccount = req.body?.createAccount !== false;
    const password = String(req.body?.password || '');

    if (!nis || !nama || !kelas) {
      res.status(400).json({ error: 'NIS, nama lengkap, dan kelas wajib diisi.' });
      return;
    }

    try {
      const created = await withLock(() => {
        const db = readDb();
        if (db.SISWA.some((s) => s.nis === nis)) {
          throw new Error('DUPLICATE_NIS');
        }
        const siswa_id = generateUniqueId('SIS');
        const qr_token = generateQrToken();
        const rec = {
          siswa_id,
          nis,
          nama,
          kelas,
          jenis_kelamin: jenis_kelamin as 'L' | 'P',
          qr_token,
          status: 'AKTIF' as const,
        };
        db.SISWA.push(rec);

        if (createAccount) {
          if (db.USERS.some((u) => u.username.toLowerCase() === nis.toLowerCase())) {
            throw new Error('DUPLICATE_USERNAME');
          }
          const initialPwd = password.length >= 6 ? password : nis;
          db.USERS.push({
            user_id: generateUniqueId('USR'),
            username: nis.toLowerCase(),
            password_hash: hashPassword(initialPwd),
            role: 'SISWA',
            ref_id: siswa_id,
            nama,
            status: 'AKTIF',
            created_at: getJakartaDateTime(),
          });
        }

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'ADD_SISWA',
          tabel: 'SISWA',
          record_id: siswa_id,
          keterangan: `Menambahkan siswa ${nama} (${kelas})`,
        });
        writeDb(db);
        return rec;
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_NIS') {
        res.status(409).json({ error: `NIS "${nis}" sudah terdaftar.` });
        return;
      }
      if (err instanceof Error && err.message === 'DUPLICATE_USERNAME') {
        res.status(409).json({ error: `Username akun "${nis}" sudah digunakan.` });
        return;
      }
      res.status(500).json({ error: 'Gagal menambahkan siswa.' });
    }
  });

  router.put('/siswa/:id', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    const nis = sanitizeText(req.body?.nis, 30);
    const nama = sanitizeText(req.body?.nama, 120);
    const kelas = sanitizeText(req.body?.kelas, 20);
    const jenis_kelamin = req.body?.jenis_kelamin === 'P' ? 'P' : 'L';
    const status = req.body?.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.SISWA.find((s) => s.siswa_id === id);
        if (!target) throw new Error('NOT_FOUND');

        if (nis && nis !== target.nis && db.SISWA.some((s) => s.nis === nis && s.siswa_id !== id)) {
          throw new Error('DUPLICATE_NIS');
        }

        target.nis = nis || target.nis;
        target.nama = nama || target.nama;
        target.kelas = kelas || target.kelas;
        target.jenis_kelamin = jenis_kelamin;
        target.status = status;

        const linkedUser = db.USERS.find((u) => u.ref_id === id && u.role === 'SISWA');
        if (linkedUser) {
          linkedUser.nama = target.nama;
          linkedUser.status = status;
        }

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'UPDATE_SISWA',
          tabel: 'SISWA',
          record_id: id,
          keterangan: `Memperbarui data siswa ${target.nama} (${target.status})`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Siswa tidak ditemukan.' });
        return;
      }
      if (err instanceof Error && err.message === 'DUPLICATE_NIS') {
        res.status(409).json({ error: 'NIS sudah digunakan siswa lain.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui data siswa.' });
    }
  });

  router.post('/siswa/:id/deactivate', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.SISWA.find((s) => s.siswa_id === id);
        if (!target) throw new Error('NOT_FOUND');
        target.status = target.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
        const linkedUser = db.USERS.find((u) => u.ref_id === id && u.role === 'SISWA');
        if (linkedUser) linkedUser.status = target.status;

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: target.status === 'NONAKTIF' ? 'DEACTIVATE_SISWA' : 'ACTIVATE_SISWA',
          tabel: 'SISWA',
          record_id: id,
          keterangan: `Mengubah status siswa ${target.nama} menjadi ${target.status}`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    }
  });

  router.post('/siswa/:id/regenerate-qr', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.SISWA.find((s) => s.siswa_id === id);
        if (!target) throw new Error('NOT_FOUND');
        target.qr_token = generateQrToken();

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'REGENERATE_QR',
          tabel: 'SISWA',
          record_id: id,
          keterangan: `Membuat ulang token QR unik untuk siswa ${target.nama}`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    }
  });

  router.post('/siswa/import', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'Data impor siswa kosong.' });
      return;
    }

    const result = await withLock(() => {
      const db = readDb();
      let imported = 0;
      let skipped = 0;
      const now = getJakartaDateTime();

      for (const raw of rows.slice(0, 300)) {
        const nis = sanitizeText(raw?.nis, 30);
        const nama = sanitizeText(raw?.nama, 120);
        const kelas = sanitizeText(raw?.kelas, 20);
        const jk = String(raw?.jenis_kelamin || 'L').toUpperCase() === 'P' ? 'P' : 'L';
        if (!nis || !nama || !kelas || db.SISWA.some((s) => s.nis === nis)) {
          skipped++;
          continue;
        }
        const siswa_id = generateUniqueId('SIS');
        db.SISWA.push({
          siswa_id,
          nis,
          nama,
          kelas,
          jenis_kelamin: jk,
          qr_token: generateQrToken(),
          status: 'AKTIF',
        });
        if (!db.USERS.some((u) => u.username.toLowerCase() === nis.toLowerCase())) {
          db.USERS.push({
            user_id: generateUniqueId('USR'),
            username: nis.toLowerCase(),
            password_hash: hashPassword(nis),
            role: 'SISWA',
            ref_id: siswa_id,
            nama,
            status: 'AKTIF',
            created_at: now,
          });
        }
        imported++;
      }

      appendAuditLog(db, {
        user_id: req.authUser!.user_id,
        aktivitas: 'IMPORT_SISWA',
        tabel: 'SISWA',
        record_id: 'BATCH',
        keterangan: `Impor massal siswa: ${imported} berhasil, ${skipped} dilewati`,
      });
      writeDb(db);
      return { imported, skipped };
    });

    res.json(result);
  });

  /* ==================== PEMBINA ==================== */

  router.get('/pembina', requireAuth(['ADMIN', 'PEMBINA']), (_req, res) => {
    const db = readDb();
    const userByRef = new Map(
      db.USERS.filter((u) => u.role === 'PEMBINA').map((u) => [u.ref_id, u])
    );
    const list = db.PEMBINA.map((p) => {
      const u = userByRef.get(p.pembina_id);
      return {
        ...p,
        username: u?.username || '',
        has_account: Boolean(u),
      };
    });
    res.json(list);
  });

  router.post('/pembina', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const nama = sanitizeText(req.body?.nama, 120);
    const nip = sanitizeText(req.body?.nip, 40);
    const email = sanitizeText(req.body?.email, 100);
    const no_hp = sanitizeText(req.body?.no_hp, 25);
    const username = sanitizeText(req.body?.username, 60).toLowerCase();
    const password = String(req.body?.password || '');

    if (!nama) {
      res.status(400).json({ error: 'Nama pembina wajib diisi.' });
      return;
    }
    if (username && password.length < 6) {
      res.status(400).json({ error: 'Password akun pembina minimal 6 karakter.' });
      return;
    }

    try {
      const created = await withLock(() => {
        const db = readDb();
        if (username && db.USERS.some((u) => u.username.toLowerCase() === username)) {
          throw new Error('DUPLICATE_USERNAME');
        }
        const pembina_id = generateUniqueId('PMB');
        const rec = {
          pembina_id,
          nama,
          nip,
          email,
          no_hp,
          status: 'AKTIF' as const,
        };
        db.PEMBINA.push(rec);

        if (username && password) {
          db.USERS.push({
            user_id: generateUniqueId('USR'),
            username,
            password_hash: hashPassword(password),
            role: 'PEMBINA',
            ref_id: pembina_id,
            nama,
            status: 'AKTIF',
            created_at: getJakartaDateTime(),
          });
        }

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'ADD_PEMBINA',
          tabel: 'PEMBINA',
          record_id: pembina_id,
          keterangan: `Menambahkan pembina ${nama}`,
        });
        writeDb(db);
        return { ...rec, username, has_account: Boolean(username) };
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_USERNAME') {
        res.status(409).json({ error: `Username "${username}" sudah dipakai.` });
        return;
      }
      res.status(500).json({ error: 'Gagal menambahkan pembina.' });
    }
  });

  router.put('/pembina/:id', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    const nama = sanitizeText(req.body?.nama, 120);
    const nip = sanitizeText(req.body?.nip, 40);
    const email = sanitizeText(req.body?.email, 100);
    const no_hp = sanitizeText(req.body?.no_hp, 25);
    const status = req.body?.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
    const username = sanitizeText(req.body?.username, 60).toLowerCase();
    const password = String(req.body?.password || '');

    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.PEMBINA.find((p) => p.pembina_id === id);
        if (!target) throw new Error('NOT_FOUND');

        target.nama = nama || target.nama;
        target.nip = nip;
        target.email = email;
        target.no_hp = no_hp;
        target.status = status;

        const existingUser = db.USERS.find((u) => u.ref_id === id && u.role === 'PEMBINA');
        if (existingUser) {
          existingUser.nama = target.nama;
          existingUser.status = status;
          if (username && username !== existingUser.username) {
            if (db.USERS.some((u) => u.username.toLowerCase() === username && u.user_id !== existingUser.user_id)) {
              throw new Error('DUPLICATE_USERNAME');
            }
            existingUser.username = username;
          }
          if (password) {
            if (password.length < 6) throw new Error('SHORT_PASSWORD');
            existingUser.password_hash = hashPassword(password);
          }
        } else if (username && password) {
          if (password.length < 6) throw new Error('SHORT_PASSWORD');
          if (db.USERS.some((u) => u.username.toLowerCase() === username)) {
            throw new Error('DUPLICATE_USERNAME');
          }
          db.USERS.push({
            user_id: generateUniqueId('USR'),
            username,
            password_hash: hashPassword(password),
            role: 'PEMBINA',
            ref_id: id,
            nama: target.nama,
            status,
            created_at: getJakartaDateTime(),
          });
        }

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'UPDATE_PEMBINA',
          tabel: 'PEMBINA',
          record_id: id,
          keterangan: `Memperbarui data pembina ${target.nama}`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Pembina tidak ditemukan.' });
        return;
      }
      if (err instanceof Error && err.message === 'DUPLICATE_USERNAME') {
        res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
        return;
      }
      if (err instanceof Error && err.message === 'SHORT_PASSWORD') {
        res.status(400).json({ error: 'Password minimal 6 karakter.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui data pembina.' });
    }
  });

  router.post('/pembina/:id/deactivate', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.PEMBINA.find((p) => p.pembina_id === id);
        if (!target) throw new Error('NOT_FOUND');
        target.status = target.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
        const linked = db.USERS.find((u) => u.ref_id === id && u.role === 'PEMBINA');
        if (linked) linked.status = target.status;

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: target.status === 'NONAKTIF' ? 'DEACTIVATE_PEMBINA' : 'ACTIVATE_PEMBINA',
          tabel: 'PEMBINA',
          record_id: id,
          keterangan: `Mengubah status pembina ${target.nama} menjadi ${target.status}`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Pembina tidak ditemukan.' });
    }
  });

  /* ==================== JADWAL ==================== */

  router.get('/jadwal', requireAuth(), (_req, res) => {
    const db = readDb();
    res.json(db.JADWAL);
  });

  router.post('/jadwal', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const hari = sanitizeText(req.body?.hari, 30);
    const jam_mulai = sanitizeText(req.body?.jam_mulai, 10);
    const jam_selesai = sanitizeText(req.body?.jam_selesai, 10);
    const lokasi = sanitizeText(req.body?.lokasi, 120);
    const keterangan = sanitizeText(req.body?.keterangan, 250);
    const status = req.body?.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';

    if (!hari || !jam_mulai || !jam_selesai || !lokasi) {
      res.status(400).json({ error: 'Hari, jam mulai, jam selesai, dan lokasi wajib diisi.' });
      return;
    }

    const saved = await withLock(() => {
      const db = readDb();
      const jadwal_id = sanitizeText(req.body?.jadwal_id, 40);
      if (jadwal_id) {
        const target = db.JADWAL.find((j) => j.jadwal_id === jadwal_id);
        if (target) {
          target.hari = hari;
          target.jam_mulai = jam_mulai;
          target.jam_selesai = jam_selesai;
          target.lokasi = lokasi;
          target.keterangan = keterangan;
          target.status = status;
          appendAuditLog(db, {
            user_id: req.authUser!.user_id,
            aktivitas: 'UPDATE_JADWAL',
            tabel: 'JADWAL',
            record_id: jadwal_id,
            keterangan: `Memperbarui jadwal ${hari} (${jam_mulai}-${jam_selesai})`,
          });
          writeDb(db);
          return target;
        }
      }

      const rec = {
        jadwal_id: generateUniqueId('JDW'),
        hari,
        jam_mulai,
        jam_selesai,
        lokasi,
        keterangan,
        status: status as 'AKTIF' | 'NONAKTIF',
      };
      db.JADWAL.push(rec);
      appendAuditLog(db, {
        user_id: req.authUser!.user_id,
        aktivitas: 'ADD_JADWAL',
        tabel: 'JADWAL',
        record_id: rec.jadwal_id,
        keterangan: `Menambahkan jadwal ${hari} (${jam_mulai}-${jam_selesai})`,
      });
      writeDb(db);
      return rec;
    });

    res.json(saved);
  });

  router.delete('/jadwal/:id', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.JADWAL.find((j) => j.jadwal_id === id);
        if (!target) throw new Error('NOT_FOUND');
        target.status = target.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'TOGGLE_JADWAL',
          tabel: 'JADWAL',
          record_id: id,
          keterangan: `Mengubah status jadwal ${target.hari} menjadi ${target.status}`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    }
  });

  /* ==================== SESI ABSENSI ==================== */

  router.get('/sesi', requireAuth(['ADMIN', 'PEMBINA']), (_req, res) => {
    const db = readDb();
    const sorted = [...db.SESI_ABSENSI].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    res.json(enrichSessions(db, sorted));
  });

  router.get('/sesi/:id', requireAuth(['ADMIN', 'PEMBINA']), (req, res) => {
    const id = sanitizeText(req.params.id, 40);
    const db = readDb();
    const found = db.SESI_ABSENSI.find((s) => s.sesi_id === id);
    if (!found) {
      res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
      return;
    }
    res.json(enrichSessions(db, [found])[0]);
  });

  router.post('/sesi', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const tanggal = sanitizeText(req.body?.tanggal || getJakartaDate(), 10);
    const jadwal_id = sanitizeText(req.body?.jadwal_id, 40);
    const pembina_id = sanitizeText(req.body?.pembina_id || req.authUser!.ref_id, 40);
    const keterangan = sanitizeText(req.body?.keterangan, 250);
    const openImmediately = Boolean(req.body?.openImmediately);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      res.status(400).json({ error: 'Format tanggal harus yyyy-MM-dd.' });
      return;
    }

    const created = await withLock(() => {
      const db = readDb();
      const sesi: SesiAbsensiRecord = {
        sesi_id: generateUniqueId('SES'),
        tanggal,
        jadwal_id,
        pembina_id,
        waktu_buka: openImmediately ? getJakartaDateTime() : '',
        waktu_tutup: '',
        status: openImmediately ? 'DIBUKA' : 'DRAFT',
        keterangan: keterangan || `Pertemuan Ekstrakurikuler ${tanggal}`,
      };
      db.SESI_ABSENSI.unshift(sesi);
      appendAuditLog(db, {
        user_id: req.authUser!.user_id,
        aktivitas: 'CREATE_SESI',
        tabel: 'SESI_ABSENSI',
        record_id: sesi.sesi_id,
        keterangan: `Membuat sesi latihan tanggal ${tanggal} (${sesi.status})`,
      });
      writeDb(db);
      return enrichSessions(db, [sesi])[0];
    });

    res.status(201).json(created);
  });

  router.post('/sesi/:id/open', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.SESI_ABSENSI.find((s) => s.sesi_id === id);
        if (!target) throw new Error('NOT_FOUND');
        target.status = 'DIBUKA';
        target.waktu_buka = target.waktu_buka || getJakartaDateTime();
        target.waktu_tutup = '';
        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'OPEN_SESI',
          tabel: 'SESI_ABSENSI',
          record_id: id,
          keterangan: `Membuka sesi absensi tanggal ${target.tanggal}`,
        });
        writeDb(db);
        return enrichSessions(db, [target])[0];
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
    }
  });

  router.post('/sesi/:id/close', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    const autoAlpa = Boolean(req.body?.autoAlpa);

    try {
      const result = await withLock(() => {
        const db = readDb();
        const target = db.SESI_ABSENSI.find((s) => s.sesi_id === id);
        if (!target) throw new Error('NOT_FOUND');

        const now = getJakartaDateTime();
        const waktu = getJakartaTime();
        target.status = 'DITUTUP';
        target.waktu_tutup = now;

        let autoAlpaCount = 0;
        if (autoAlpa) {
          const activeStudents = db.SISWA.filter((s) => s.status === 'AKTIF');
          const recordedIds = new Set(
            db.ABSENSI.filter((a) => a.sesi_id === id).map((a) => a.siswa_id)
          );
          for (const st of activeStudents) {
            if (!recordedIds.has(st.siswa_id)) {
              db.ABSENSI.push({
                absensi_id: generateUniqueId('ABS'),
                sesi_id: id,
                siswa_id: st.siswa_id,
                tanggal: target.tanggal,
                waktu,
                status: 'A',
                metode: 'MANUAL',
                keterangan: 'Otomatis Alpa saat sesi ditutup',
                dicatat_oleh: req.authUser!.user_id,
                updated_at: now,
              });
              autoAlpaCount++;
            }
          }
        }

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'CLOSE_SESI',
          tabel: 'SESI_ABSENSI',
          record_id: id,
          keterangan: `Menutup sesi absensi tanggal ${target.tanggal}${
            autoAlpaCount > 0 ? ` (Auto Alpa: ${autoAlpaCount} siswa)` : ''
          }`,
        });
        writeDb(db);
        return { session: enrichSessions(db, [target])[0], autoAlpaCount };
      });
      res.json(result);
    } catch {
      res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
    }
  });

  /* ==================== ABSENSI MANUAL & QR ==================== */

  router.get('/absensi/session/:sessionId', requireAuth(['ADMIN', 'PEMBINA']), (req, res) => {
    const sessionId = sanitizeText(req.params.sessionId, 40);
    const db = readDb();
    const list = db.ABSENSI.filter((a) => a.sesi_id === sessionId);
    res.json(enrichAttendance(db, list));
  });

  router.post('/absensi/manual', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const sesi_id = sanitizeText(req.body?.sesi_id, 40);
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

    if (!sesi_id || entries.length === 0) {
      res.status(400).json({ error: 'Sesi dan minimal satu status kehadiran siswa wajib dipilih.' });
      return;
    }

    try {
      const result = await withLock(() => {
        const db = readDb();
        const sesi = db.SESI_ABSENSI.find((s) => s.sesi_id === sesi_id);
        if (!sesi) throw new Error('SESSION_NOT_FOUND');
        if (sesi.status !== 'DIBUKA') throw new Error('SESSION_CLOSED');

        const existingIds = new Set(
          db.ABSENSI.filter((a) => a.sesi_id === sesi_id).map((a) => a.siswa_id)
        );
        const activeStudentIds = new Set(
          db.SISWA.filter((s) => s.status === 'AKTIF').map((s) => s.siswa_id)
        );

        const waktu = getJakartaTime();
        const now = getJakartaDateTime();
        let savedCount = 0;
        let skippedCount = 0;

        for (const item of entries) {
          const siswa_id = sanitizeText(item?.siswa_id, 40);
          const status = String(item?.status || '').toUpperCase() as AttendanceCode;
          if (!siswa_id || !activeStudentIds.has(siswa_id) || !VALID_ATTENDANCE_CODES.includes(status)) {
            continue;
          }
          if (existingIds.has(siswa_id)) {
            skippedCount++;
            continue;
          }
          db.ABSENSI.push({
            absensi_id: generateUniqueId('ABS'),
            sesi_id,
            siswa_id,
            tanggal: sesi.tanggal,
            waktu,
            status,
            metode: 'MANUAL',
            keterangan: sanitizeText(item?.keterangan, 200),
            dicatat_oleh: req.authUser!.user_id,
            updated_at: now,
          });
          existingIds.add(siswa_id);
          savedCount++;
        }

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'SAVE_MANUAL_ABSENSI',
          tabel: 'ABSENSI',
          record_id: sesi_id,
          keterangan: `Absensi manual disimpan: ${savedCount} baru, ${skippedCount} dilewati (sudah tercatat)`,
        });
        writeDb(db);
        return { savedCount, skippedCount };
      });
      res.json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'SESSION_NOT_FOUND') {
        res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
        return;
      }
      if (err instanceof Error && err.message === 'SESSION_CLOSED') {
        res.status(400).json({ error: 'Sesi belum dibuka atau sudah ditutup. Absensi baru ditolak.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menyimpan absensi manual.' });
    }
  });

  router.post('/absensi/scan-qr', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const qr_token = sanitizeText(req.body?.qr_token, 80);
    const sesi_id = sanitizeText(req.body?.sesi_id, 40);

    if (!qr_token || !sesi_id) {
      res.status(400).json({ error: 'Token QR dan sesi absensi wajib diisi.' });
      return;
    }

    try {
      const recorded = await withLock(() => {
        const db = readDb();
        const sesi = db.SESI_ABSENSI.find((s) => s.sesi_id === sesi_id);
        if (!sesi) throw new Error('SESSION_NOT_FOUND');
        if (sesi.status !== 'DIBUKA') throw new Error('SESSION_CLOSED');

        const student = db.SISWA.find((s) => s.qr_token === qr_token);
        if (!student) throw new Error('INVALID_QR');
        if (student.status !== 'AKTIF') throw new Error(`STUDENT_INACTIVE:${student.nama}`);

        const already = db.ABSENSI.find(
          (a) => a.sesi_id === sesi_id && a.siswa_id === student.siswa_id
        );
        if (already) {
          throw new Error(`DUPLICATE_ATTENDANCE:${student.nama} (${student.kelas})`);
        }

        const waktu = getJakartaTime();
        const now = getJakartaDateTime();
        const rec: AbsensiRecord = {
          absensi_id: generateUniqueId('ABS'),
          sesi_id,
          siswa_id: student.siswa_id,
          tanggal: sesi.tanggal,
          waktu,
          status: 'H',
          metode: 'QR',
          keterangan: 'Scan QR Code',
          dicatat_oleh: req.authUser!.user_id,
          updated_at: now,
        };
        db.ABSENSI.push(rec);

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'SCAN_QR_ABSENSI',
          tabel: 'ABSENSI',
          record_id: rec.absensi_id,
          keterangan: `Scan QR berhasil: ${student.nama} (${student.kelas})`,
        });
        writeDb(db);

        return {
          ...rec,
          siswa_nama: student.nama,
          siswa_kelas: student.kelas,
          siswa_nis: student.nis,
        };
      });
      res.json(recorded);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'SESSION_NOT_FOUND') {
        res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
        return;
      }
      if (msg === 'SESSION_CLOSED') {
        res.status(400).json({ error: 'Pemindaian ditolak: Sesi sudah ditutup atau belum dibuka.' });
        return;
      }
      if (msg === 'INVALID_QR') {
        res.status(404).json({ error: 'QR Code tidak valid atau tidak terdaftar dalam sistem.' });
        return;
      }
      if (msg.startsWith('STUDENT_INACTIVE:')) {
        res.status(403).json({ error: `Siswa ${msg.split(':')[1]} berstatus NONAKTIF.` });
        return;
      }
      if (msg.startsWith('DUPLICATE_ATTENDANCE:')) {
        res.status(409).json({
          error: `Siswa ${msg.split(':')[1]} sudah tercatat hadir pada sesi ini.`,
        });
        return;
      }
      res.status(500).json({ error: 'Gagal memproses QR Code.' });
    }
  });

  router.post('/absensi/scan-barcode', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const rawCode = sanitizeText(req.body?.barcode || req.body?.code, 80);
    const sesi_id = sanitizeText(req.body?.sesi_id, 40);
    const requestedStatus = String(req.body?.status || 'H').toUpperCase();
    const attendanceStatus: AttendanceCode = requestedStatus === 'T' ? 'T' : 'H';

    if (!rawCode || !sesi_id) {
      res.status(400).json({ error: 'Kode barcode anggota dan sesi absensi wajib diisi.' });
      return;
    }

    const normalized = rawCode.trim();
    const upper = normalized.toUpperCase();
    const extractedNis = upper.startsWith('PASKIB-') ? normalized.slice(7).trim() : normalized;

    try {
      const recorded = await withLock(() => {
        const db = readDb();
        const sesi = db.SESI_ABSENSI.find((s) => s.sesi_id === sesi_id);
        if (!sesi) throw new Error('SESSION_NOT_FOUND');
        if (sesi.status !== 'DIBUKA') throw new Error('SESSION_CLOSED');

        const student = db.SISWA.find(
          (s) =>
            s.qr_token.toUpperCase() === upper ||
            s.nis.toUpperCase() === upper ||
            s.nis.toUpperCase() === extractedNis.toUpperCase()
        );
        if (!student) {
          if (upper.startsWith('PASKIB-ADM-') || upper.startsWith('PASKIB-PMB-')) {
            throw new Error('NON_STUDENT_BARCODE');
          }
          throw new Error('INVALID_BARCODE');
        }
        if (student.status !== 'AKTIF') throw new Error(`STUDENT_INACTIVE:${student.nama}`);

        const already = db.ABSENSI.find(
          (a) => a.sesi_id === sesi_id && a.siswa_id === student.siswa_id
        );
        if (already) {
          throw new Error(`DUPLICATE_ATTENDANCE:${student.nama} (${student.kelas})`);
        }

        const waktu = getJakartaTime();
        const now = getJakartaDateTime();
        const rec: AbsensiRecord = {
          absensi_id: generateUniqueId('ABS'),
          sesi_id,
          siswa_id: student.siswa_id,
          tanggal: sesi.tanggal,
          waktu,
          status: attendanceStatus,
          metode: 'BARCODE',
          keterangan:
            attendanceStatus === 'T'
              ? 'Scan Barcode Paskib (Terlambat)'
              : 'Scan Barcode Anggota Paskib',
          dicatat_oleh: req.authUser!.user_id,
          updated_at: now,
        };
        db.ABSENSI.push(rec);

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'SCAN_BARCODE_PASKIB',
          tabel: 'ABSENSI',
          record_id: rec.absensi_id,
          keterangan: `Scan Barcode Paskib (${attendanceStatus}): ${student.nama} (${student.kelas})`,
        });
        writeDb(db);

        return {
          ...rec,
          siswa_nama: student.nama,
          siswa_kelas: student.kelas,
          siswa_nis: student.nis,
        };
      });
      res.json(recorded);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'SESSION_NOT_FOUND') {
        res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
        return;
      }
      if (msg === 'SESSION_CLOSED') {
        res.status(400).json({ error: 'Pemindaian ditolak: Sesi sudah ditutup atau belum dibuka.' });
        return;
      }
      if (msg === 'NON_STUDENT_BARCODE') {
        res.status(400).json({
          error: 'Kartu ini adalah barcode identitas Admin/Pembina. Pemindaian kehadiran sesi hanya untuk anggota siswa.',
        });
        return;
      }
      if (msg === 'INVALID_BARCODE') {
        res.status(404).json({ error: 'Barcode anggota Paskib tidak dikenali atau belum terdaftar.' });
        return;
      }
      if (msg.startsWith('STUDENT_INACTIVE:')) {
        res.status(403).json({ error: `Anggota ${msg.split(':')[1]} berstatus NONAKTIF.` });
        return;
      }
      if (msg.startsWith('DUPLICATE_ATTENDANCE:')) {
        res.status(409).json({
          error: `Anggota ${msg.split(':')[1]} sudah tercatat pada sesi ini.`,
        });
        return;
      }
      res.status(500).json({ error: 'Gagal memproses barcode anggota Paskib.' });
    }
  });

  router.put('/absensi/:id', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    const status = String(req.body?.status || '').toUpperCase() as AttendanceCode;
    const alasan = sanitizeText(req.body?.alasan || req.body?.keterangan, 250);

    if (!VALID_ATTENDANCE_CODES.includes(status)) {
      res.status(400).json({ error: 'Status kehadiran harus H, I, S, A, atau T.' });
      return;
    }
    if (!alasan || alasan.length < 3) {
      res.status(400).json({ error: 'Alasan perubahan absensi wajib diisi (minimal 3 karakter).' });
      return;
    }

    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.ABSENSI.find((a) => a.absensi_id === id);
        if (!target) throw new Error('NOT_FOUND');
        const oldStatus = target.status;
        target.status = status;
        target.keterangan = alasan;
        target.dicatat_oleh = req.authUser!.user_id;
        target.updated_at = getJakartaDateTime();

        const siswa = db.SISWA.find((s) => s.siswa_id === target.siswa_id);
        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'UPDATE_ABSENSI',
          tabel: 'ABSENSI',
          record_id: id,
          keterangan: `Koreksi absensi ${siswa?.nama || target.siswa_id} (${oldStatus} -> ${status}): ${alasan}`,
        });
        writeDb(db);
        return enrichAttendance(db, [target])[0];
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Catatan absensi tidak ditemukan.' });
    }
  });

  /* ==================== REKAP & LAPORAN ==================== */

  router.get('/laporan/summary', requireAuth(), (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const startDate = sanitizeText(req.query.startDate, 10);
    const endDate = sanitizeText(req.query.endDate, 10);
    const kelas = sanitizeText(req.query.kelas, 20);
    const status = sanitizeText(req.query.status, 5).toUpperCase();
    const siswaIdParam = sanitizeText(req.query.siswa_id, 40);

    const targetSiswaId =
      req.authUser!.role === 'SISWA' ? req.authUser!.ref_id : siswaIdParam;

    const studentById = new Map(db.SISWA.map((s) => [s.siswa_id, s]));
    const filteredRecords = db.ABSENSI.filter((a) => {
      if (targetSiswaId && a.siswa_id !== targetSiswaId) return false;
      if (startDate && a.tanggal < startDate) return false;
      if (endDate && a.tanggal > endDate) return false;
      if (status && a.status !== status) return false;
      if (kelas) {
        const st = studentById.get(a.siswa_id);
        if (!st || st.kelas !== kelas) return false;
      }
      return true;
    }).sort((a, b) => `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`));

    const targetStudents =
      req.authUser!.role === 'SISWA'
        ? db.SISWA.filter((s) => s.siswa_id === req.authUser!.ref_id)
        : db.SISWA.filter((s) => (!kelas || s.kelas === kelas) && (!targetSiswaId || s.siswa_id === targetSiswaId));

    const stats = computeAttendanceStats(filteredRecords);
    const monthlyTrend = computeMonthlyTrend(filteredRecords);
    const studentSummaries = computeStudentSummaries(targetStudents, filteredRecords);

    res.json({
      stats,
      monthlyTrend,
      studentSummaries,
      records: enrichAttendance(db, filteredRecords),
    });
  });

  router.get('/audit-logs', requireAuth(['ADMIN']), (req, res) => {
    const db = readDb();
    const tabel = sanitizeText(req.query.tabel, 40);
    const userMap = new Map(db.USERS.map((u) => [u.user_id, u.nama]));
    const logs = db.LOG_AKTIVITAS
      .filter((l) => !tabel || l.tabel === tabel)
      .slice(0, 200)
      .map((l) => ({
        ...l,
        user_nama: userMap.get(l.user_id) || l.user_id,
      }));
    res.json(logs);
  });

  /* ==================== PENGATURAN & GAS EXPORT ==================== */

  router.get('/settings', requireAuth(['ADMIN', 'PEMBINA']), (_req, res) => {
    const db = readDb();
    res.json(db.settings);
  });

  router.put('/settings', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const nama_sekolah = sanitizeText(req.body?.nama_sekolah, 120);
    const alamat_sekolah = sanitizeText(req.body?.alamat_sekolah, 200);
    const tahun_ajaran = sanitizeText(req.body?.tahun_ajaran, 30);
    const nama_ekskul = sanitizeText(req.body?.nama_ekskul, 120);
    const deskripsi_ekskul = sanitizeText(req.body?.deskripsi_ekskul, 300);
    const lokasi_default = sanitizeText(req.body?.lokasi_default, 120);
    const spreadsheet_id = sanitizeText(req.body?.spreadsheet_id, 120);
    const rawGasUrl = String(req.body?.gas_web_app_url || '');
    const validatedGasUrl = validateGasWebAppUrl(rawGasUrl);
    if (validatedGasUrl === null) {
      res.status(400).json({
        error: 'URL Web App Google Apps Script harus menggunakan HTTPS dan domain script.google.com.',
      });
      return;
    }

    const logo_url =
      req.body?.logo_url === '' ? '' : sanitizeImageDataUrl(req.body?.logo_url);
    const connection_mode =
      req.body?.connection_mode === 'GAS_BRIDGE' && validatedGasUrl
        ? 'GAS_BRIDGE'
        : 'LOCAL_SYNC';

    const updated = await withLock(() => {
      const db = readDb();
      if (nama_sekolah) db.settings.nama_sekolah = nama_sekolah;
      if (alamat_sekolah) db.settings.alamat_sekolah = alamat_sekolah;
      if (tahun_ajaran) db.settings.tahun_ajaran = tahun_ajaran;
      if (nama_ekskul) db.settings.nama_ekskul = nama_ekskul;
      if (deskripsi_ekskul) db.settings.deskripsi_ekskul = deskripsi_ekskul;
      if (lokasi_default) db.settings.lokasi_default = lokasi_default;
      if (req.body?.logo_url !== undefined) db.settings.logo_url = logo_url;
      db.settings.spreadsheet_id = spreadsheet_id;
      db.settings.gas_web_app_url = validatedGasUrl;
      db.settings.connection_mode = connection_mode;

      if (db.EKSKUL[0]) {
        db.EKSKUL[0].nama_ekskul = db.settings.nama_ekskul;
        db.EKSKUL[0].deskripsi = db.settings.deskripsi_ekskul;
        db.EKSKUL[0].lokasi = db.settings.lokasi_default;
      }

      appendAuditLog(db, {
        user_id: req.authUser!.user_id,
        aktivitas: 'UPDATE_SETTINGS',
        tabel: 'EKSKUL',
        record_id: 'SETTINGS',
        keterangan: `Memperbarui identitas sekolah/ekskul (${db.settings.nama_ekskul})`,
      });
      writeDb(db);
      return db.settings;
    });

    res.json(updated);
  });

  router.post('/settings/seed-sample', requireAuth(['ADMIN']), async (req: AuthenticatedRequest, res) => {
    const starterPassword = String(req.body?.starterPassword || 'smpn1234');
    if (starterPassword.length < 6) {
      res.status(400).json({ error: 'Password awal akun simulasi minimal 6 karakter.' });
      return;
    }

    const result = await withLock(() => {
      const db = readDb();
      if (db.SISWA.length > 0 || db.PEMBINA.length > 0) {
        return { seeded: false, message: 'Data siswa/pembina sudah tersedia di database.' };
      }
      seedSampleSchoolData(db, req.authUser!.user_id, starterPassword);
      writeDb(db);
      return { seeded: true, message: 'Data simulasi SMP berhasil dimuat.' };
    });
    res.json(result);
  });

  router.post('/settings/test-gas', requireAuth(['ADMIN']), async (req, res) => {
    const db = readDb();
    const rawUrl = String(req.body?.gas_web_app_url || db.settings.gas_web_app_url || '');
    const validUrl = validateGasWebAppUrl(rawUrl);
    if (!validUrl) {
      res.status(400).json({
        error: 'URL GAS tidak valid. Gunakan URL Web App https://script.google.com/macros/s/.../exec',
      });
      return;
    }

    try {
      const pingUrl = new URL(validUrl);
      pingUrl.searchParams.set('action', 'ping');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(pingUrl.toString(), {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) {
        res.status(502).json({ error: `GAS merespons dengan status HTTP ${response.status}.` });
        return;
      }
      const data = await response.json();
      res.json({ ok: true, remote: data });
    } catch {
      res.status(502).json({
        error: 'Gagal menghubungi Web App GAS. Pastikan deployment Web App diset "Anyone" dan URL benar.',
      });
    }
  });

  /* ==================== CETAK BARCODE SEMUA ANGGOTA ==================== */

  router.get('/barcode-cards', requireAuth(['ADMIN', 'PEMBINA', 'SISWA']), (_req, res) => {
    const db = readDb();
    const activeOrg = db.STRUKTUR_ORGANISASI.filter((s) => s.status === 'AKTIF');

    const findJabatan = (refId: string, nama: string): string => {
      const byRef = activeOrg.find((s) => s.ref_id && s.ref_id === refId);
      if (byRef) return byRef.jabatan;
      const byName = activeOrg.find(
        (s) => s.nama_pemegang.trim().toLowerCase() === nama.trim().toLowerCase()
      );
      return byName ? byName.jabatan : '';
    };

    const cards: PrintableBarcodeCard[] = [];

    // 1. Admin users
    db.USERS.filter((u) => u.role === 'ADMIN').forEach((u) => {
      const cleanCode = u.username.toUpperCase().replace(/[^A-Z0-9_-]/g, '') || u.user_id.slice(-6).toUpperCase();
      cards.push({
        card_id: u.user_id,
        kategori: 'ADMIN',
        kode_barcode: `PASKIB-ADM-${cleanCode}`,
        nama: u.nama,
        sublabel: `Administrator · @${u.username}`,
        jabatan: findJabatan(u.user_id, u.nama) || 'Administrator Sistem',
        kelas: 'Admin',
        identifier: u.username,
        status: u.status,
      });
    });

    // 2. Pembina
    const pembinaUsers = new Map(
      db.USERS.filter((u) => u.role === 'PEMBINA').map((u) => [u.ref_id, u.username])
    );
    db.PEMBINA.forEach((p) => {
      const suffix = p.nip
        ? p.nip.replace(/[^A-Za-z0-9]/g, '').slice(-8)
        : p.pembina_id.replace(/[^A-Za-z0-9]/g, '').slice(-6);
      const uname = pembinaUsers.get(p.pembina_id);
      cards.push({
        card_id: p.pembina_id,
        kategori: 'PEMBINA',
        kode_barcode: `PASKIB-PMB-${suffix.toUpperCase()}`,
        nama: p.nama,
        sublabel: p.nip ? `NIP ${p.nip}` : uname ? `Pembina · @${uname}` : 'Pembina Ekstrakurikuler',
        jabatan: findJabatan(p.pembina_id, p.nama) || 'Pembina',
        kelas: 'Pembina',
        identifier: p.nip || p.pembina_id,
        status: p.status,
      });
    });

    // 3. Siswa / Anggota (never expose qr_token here)
    db.SISWA.forEach((s) => {
      cards.push({
        card_id: s.siswa_id,
        kategori: 'SISWA',
        kode_barcode: `PASKIB-${s.nis.trim().toUpperCase()}`,
        nama: s.nama,
        sublabel: `Kelas ${s.kelas} · NIS ${s.nis}`,
        jabatan: findJabatan(s.siswa_id, s.nama) || 'Anggota Paskibra',
        kelas: s.kelas,
        identifier: s.nis,
        status: s.status,
      });
    });

    res.json(cards);
  });

  /* ==================== STRUKTUR ORGANISASI ==================== */

  function buildStrukturCandidates(db: ReturnType<typeof readDb>): StrukturCandidate[] {
    const candidates: StrukturCandidate[] = [];
    db.PEMBINA.filter((p) => p.status === 'AKTIF').forEach((p) => {
      candidates.push({
        id: p.pembina_id,
        role: 'PEMBINA',
        nama: p.nama,
        sublabel: p.nip ? `Pembina · NIP ${p.nip}` : 'Pembina Ekstrakurikuler',
      });
    });
    db.USERS.filter((u) => u.role === 'ADMIN' && u.status === 'AKTIF').forEach((u) => {
      candidates.push({
        id: u.user_id,
        role: 'ADMIN',
        nama: u.nama,
        sublabel: `Admin · @${u.username}`,
      });
    });
    db.SISWA.filter((s) => s.status === 'AKTIF').forEach((s) => {
      candidates.push({
        id: s.siswa_id,
        role: 'SISWA',
        nama: s.nama,
        sublabel: `Siswa · Kelas ${s.kelas} (${s.nis})`,
      });
    });
    return candidates;
  }

  router.get('/struktur', requireAuth(['ADMIN', 'PEMBINA', 'SISWA']), async (_req, res) => {
    const payload = await withLock(() => {
      const db = readDb();
      const added = ensureDefaultStruktur(db, false);
      if (added > 0 || !db.strukturInitialized) {
        db.strukturInitialized = true;
        writeDb(db);
      }
      const items = [...db.STRUKTUR_ORGANISASI].sort((a, b) => a.urutan - b.urutan);
      return {
        items,
        candidates: buildStrukturCandidates(db),
      };
    });
    res.json(payload);
  });

  router.post('/struktur/restore-defaults', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const result = await withLock(() => {
      const db = readDb();
      const added = ensureDefaultStruktur(db, true);
      appendAuditLog(db, {
        user_id: req.authUser!.user_id,
        aktivitas: 'RESTORE_STRUKTUR',
        tabel: 'STRUKTUR_ORGANISASI',
        record_id: 'DEFAULTS',
        keterangan: `Memuat posisi standar struktur organisasi (${added} posisi ditambahkan)`,
      });
      writeDb(db);
      return {
        added,
        items: [...db.STRUKTUR_ORGANISASI].sort((a, b) => a.urutan - b.urutan),
      };
    });
    res.json(result);
  });

  router.post('/struktur', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const jabatan = sanitizeText(req.body?.jabatan, 80);
    const nama_pemegang = sanitizeText(req.body?.nama_pemegang, 120) || 'Belum Ditentukan';
    const rawKategori = String(req.body?.kategori || 'BIDANG').toUpperCase();
    const validCategories: OrgCategory[] = ['PEMBINA_PELATIH', 'INTI', 'BIDANG', 'ANGGOTA'];
    const kategori: OrgCategory = validCategories.includes(rawKategori as OrgCategory)
      ? (rawKategori as OrgCategory)
      : 'BIDANG';
    const rawRefRole = String(req.body?.ref_role || 'EKSTERNAL').toUpperCase();
    const validRefRoles = ['ADMIN', 'PEMBINA', 'SISWA', 'EKSTERNAL'] as const;
    const ref_role = validRefRoles.includes(rawRefRole as (typeof validRefRoles)[number])
      ? (rawRefRole as (typeof validRefRoles)[number])
      : 'EKSTERNAL';
    const ref_id = sanitizeText(req.body?.ref_id, 40);
    const kontak = sanitizeText(req.body?.kontak, 40);
    const periode = sanitizeText(req.body?.periode, 30);
    const keterangan = sanitizeText(req.body?.keterangan, 250);
    const status = req.body?.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
    const requestedOrder = Number(req.body?.urutan);

    if (!jabatan) {
      res.status(400).json({ error: 'Nama jabatan struktur organisasi wajib diisi.' });
      return;
    }

    const created = await withLock(() => {
      const db = readDb();
      const maxOrder = db.STRUKTUR_ORGANISASI.reduce((max, item) => Math.max(max, item.urutan), 0);
      const rec: StrukturOrganisasiRecord = {
        struktur_id: generateUniqueId('STR'),
        jabatan,
        kategori,
        nama_pemegang,
        ref_role,
        ref_id,
        kontak,
        periode: periode || db.settings.tahun_ajaran || '2026/2027',
        urutan: Number.isFinite(requestedOrder) && requestedOrder > 0 ? Math.round(requestedOrder) : maxOrder + 1,
        keterangan,
        status,
        updated_at: getJakartaDateTime(),
      };
      db.STRUKTUR_ORGANISASI.push(rec);
      db.strukturInitialized = true;
      appendAuditLog(db, {
        user_id: req.authUser!.user_id,
        aktivitas: 'ADD_STRUKTUR',
        tabel: 'STRUKTUR_ORGANISASI',
        record_id: rec.struktur_id,
        keterangan: `Menambahkan jabatan ${jabatan}: ${nama_pemegang}`,
      });
      writeDb(db);
      return rec;
    });

    res.status(201).json(created);
  });

  router.put('/struktur/:id', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    const jabatan = sanitizeText(req.body?.jabatan, 80);
    const nama_pemegang = sanitizeText(req.body?.nama_pemegang, 120);
    const rawKategori = String(req.body?.kategori || '').toUpperCase();
    const validCategories: OrgCategory[] = ['PEMBINA_PELATIH', 'INTI', 'BIDANG', 'ANGGOTA'];
    const rawRefRole = String(req.body?.ref_role || '').toUpperCase();
    const validRefRoles = ['ADMIN', 'PEMBINA', 'SISWA', 'EKSTERNAL'] as const;

    if (!jabatan) {
      res.status(400).json({ error: 'Nama jabatan wajib diisi.' });
      return;
    }

    try {
      const updated = await withLock(() => {
        const db = readDb();
        const target = db.STRUKTUR_ORGANISASI.find((s) => s.struktur_id === id);
        if (!target) throw new Error('NOT_FOUND');

        target.jabatan = jabatan;
        if (nama_pemegang) target.nama_pemegang = nama_pemegang;
        if (validCategories.includes(rawKategori as OrgCategory)) {
          target.kategori = rawKategori as OrgCategory;
        }
        if (validRefRoles.includes(rawRefRole as (typeof validRefRoles)[number])) {
          target.ref_role = rawRefRole as (typeof validRefRoles)[number];
        }
        if (req.body?.ref_id !== undefined) target.ref_id = sanitizeText(req.body.ref_id, 40);
        if (req.body?.kontak !== undefined) target.kontak = sanitizeText(req.body.kontak, 40);
        if (req.body?.periode !== undefined) target.periode = sanitizeText(req.body.periode, 30) || target.periode;
        if (req.body?.keterangan !== undefined) target.keterangan = sanitizeText(req.body.keterangan, 250);
        if (req.body?.urutan !== undefined && Number.isFinite(Number(req.body.urutan))) {
          target.urutan = Math.max(1, Math.round(Number(req.body.urutan)));
        }
        if (req.body?.status === 'AKTIF' || req.body?.status === 'NONAKTIF') {
          target.status = req.body.status;
        }
        target.updated_at = getJakartaDateTime();

        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'UPDATE_STRUKTUR',
          tabel: 'STRUKTUR_ORGANISASI',
          record_id: id,
          keterangan: `Memperbarui struktur ${target.jabatan}: ${target.nama_pemegang}`,
        });
        writeDb(db);
        return target;
      });
      res.json(updated);
    } catch {
      res.status(404).json({ error: 'Data struktur organisasi tidak ditemukan.' });
    }
  });

  router.post('/struktur/reorder', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.body?.struktur_id, 40);
    const direction = req.body?.direction === 'up' ? 'up' : 'down';

    try {
      const items = await withLock(() => {
        const db = readDb();
        const sorted = [...db.STRUKTUR_ORGANISASI].sort((a, b) => a.urutan - b.urutan);
        const idx = sorted.findIndex((s) => s.struktur_id === id);
        if (idx === -1) throw new Error('NOT_FOUND');

        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx >= 0 && swapIdx < sorted.length) {
          const temp = sorted[idx];
          sorted[idx] = sorted[swapIdx];
          sorted[swapIdx] = temp;
        }
        sorted.forEach((item, index) => {
          item.urutan = index + 1;
        });
        db.STRUKTUR_ORGANISASI = sorted;
        writeDb(db);
        return sorted;
      });
      res.json(items);
    } catch {
      res.status(404).json({ error: 'Jabatan tidak ditemukan.' });
    }
  });

  router.delete('/struktur/:id', requireAuth(['ADMIN', 'PEMBINA']), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 40);
    try {
      await withLock(() => {
        const db = readDb();
        const idx = db.STRUKTUR_ORGANISASI.findIndex((s) => s.struktur_id === id);
        if (idx === -1) throw new Error('NOT_FOUND');
        const removed = db.STRUKTUR_ORGANISASI[idx];
        db.STRUKTUR_ORGANISASI.splice(idx, 1);
        db.STRUKTUR_ORGANISASI.sort((a, b) => a.urutan - b.urutan).forEach((item, index) => {
          item.urutan = index + 1;
        });
        appendAuditLog(db, {
          user_id: req.authUser!.user_id,
          aktivitas: 'DELETE_STRUKTUR',
          tabel: 'STRUKTUR_ORGANISASI',
          record_id: id,
          keterangan: `Menghapus jabatan ${removed.jabatan} (${removed.nama_pemegang})`,
        });
        writeDb(db);
      });
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'Jabatan struktur organisasi tidak ditemukan.' });
    }
  });

  router.get('/gas/files', requireAuth(['ADMIN']), (_req, res) => {
    const baseDir = path.resolve(process.cwd(), 'gas-backend');
    const files = GAS_FILES_ALLOWLIST.map((filename) => {
      const resolved = path.resolve(baseDir, filename);
      if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
        return { name: filename, content: '' };
      }
      return {
        name: filename,
        content: fs.readFileSync(resolved, 'utf8'),
      };
    });
    res.json({ files });
  });

  return router;
}
