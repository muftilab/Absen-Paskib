import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckSquare,
  Lock,
  Play,
  Plus,
  QrCode,
  ScanBarcode,
  Unlock,
  X,
} from 'lucide-react';
import Swal from 'sweetalert2';
import { apiRequest, swalAlert } from '../lib/api';
import { formatIndonesianDate, getTodayJakartaYmd } from '../lib/formatters';
import type {
  JadwalRecord,
  PembinaRecord,
  SafeUser,
  SesiAbsensiRecord,
} from '../types';
import type { NavRouteId } from '../components/LayoutShell';

export function SesiPage({
  user,
  onSelectSessionAndNavigate,
}: {
  user: SafeUser;
  onSelectSessionAndNavigate: (sesiId: string, route: NavRouteId) => void;
}) {
  const [sessions, setSessions] = useState<SesiAbsensiRecord[]>([]);
  const [jadwalList, setJadwalList] = useState<JadwalRecord[]>([]);
  const [pembinaList, setPembinaList] = useState<PembinaRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [tanggal, setTanggal] = useState(getTodayJakartaYmd());
  const [jadwalId, setJadwalId] = useState('');
  const [pembinaId, setPembinaId] = useState(user.ref_id || '');
  const [keterangan, setKeterangan] = useState('');
  const [openImmediately, setOpenImmediately] = useState(true);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [sesiRows, jadwalRows, pembinaRows] = await Promise.all([
        apiRequest<SesiAbsensiRecord[]>('/sesi'),
        apiRequest<JadwalRecord[]>('/jadwal'),
        apiRequest<PembinaRecord[]>('/pembina'),
      ]);
      setSessions(sesiRows);
      setJadwalList(jadwalRows.filter((j) => j.status === 'AKTIF'));
      setPembinaList(pembinaRows.filter((p) => p.status === 'AKTIF'));
      if (!jadwalId && jadwalRows[0]) setJadwalId(jadwalRows[0].jadwal_id);
      if (!pembinaId && pembinaRows[0]) setPembinaId(pembinaRows[0].pembina_id);
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateSession(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/sesi', {
        method: 'POST',
        body: JSON.stringify({
          tanggal,
          jadwal_id: jadwalId,
          pembina_id: pembinaId,
          keterangan,
          openImmediately,
        }),
      });
      setModalOpen(false);
      setKeterangan('');
      await loadAll();
      swalAlert.success(
        'Sesi Dibuat',
        openImmediately ? 'Sesi latihan telah dibuka dan siap menerima absensi.' : 'Sesi tersimpan sebagai DRAFT.'
      );
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenSession(s: SesiAbsensiRecord) {
    const confirmed = await swalAlert.confirm(
      'Buka Sesi Absensi?',
      `Sesi tanggal ${formatIndonesianDate(s.tanggal)} akan dibuka untuk absensi manual dan QR Code.`
    );
    if (!confirmed) return;

    try {
      await apiRequest(`/sesi/${s.sesi_id}/open`, { method: 'POST' });
      await loadAll();
      swalAlert.success('Sesi Dibuka', 'Pembina kini dapat mencatat kehadiran.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleCloseSession(s: SesiAbsensiRecord) {
    const res = await Swal.fire({
      icon: 'question',
      title: 'Tutup Sesi Absensi?',
      text: `Masih ada ${s.belum_absen || 0} siswa aktif yang belum tercatat pada sesi ${formatIndonesianDate(s.tanggal)}.`,
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Tutup & Tandai Alpa Otomatis',
      denyButtonText: 'Tutup Tanpa Auto-Alpa',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#1D4ED8',
      denyButtonColor: '#475569',
    });

    if (res.isDismissed) return;
    const autoAlpa = res.isConfirmed;

    try {
      const result = await apiRequest<{ autoAlpaCount: number }>(`/sesi/${s.sesi_id}/close`, {
        method: 'POST',
        body: JSON.stringify({ autoAlpa }),
      });
      await loadAll();
      swalAlert.success(
        'Sesi Ditutup',
        autoAlpa
          ? `Sesi ditutup. ${result.autoAlpaCount} siswa yang belum absen ditandai Alpa (A).`
          : 'Sesi absensi resmi ditutup.'
      );
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900">
            Manajemen Sesi Pertemuan &amp; Absensi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Buat sesi latihan, buka/tutup pencatatan absensi, dan pantau siswa yang belum diabsen.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Sesi Latihan
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          Memuat daftar sesi absensi...
        </div>
      ) : sessions.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-xl border border-slate-200">
          <p className="text-sm text-slate-600">Belum ada sesi latihan yang dibuat.</p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Sesi Pertama
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div
              key={s.sesi_id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-900">
                    {formatIndonesianDate(s.tanggal)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold ${
                      s.status === 'DIBUKA'
                        ? 'text-emerald-700'
                        : s.status === 'DITUTUP'
                        ? 'text-slate-600'
                        : 'text-amber-700'
                    }`}
                  >
                    {s.status === 'DIBUKA'
                      ? 'SESI DIBUKA'
                      : s.status === 'DITUTUP'
                      ? 'SESI DITUTUP'
                      : 'DRAFT'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500">{s.jadwal_label}</span>
                </div>

                <h3 className="font-display font-semibold text-base text-slate-900">
                  {s.keterangan}
                </h3>
                <p className="text-xs text-slate-600">
                  Pembina: <span className="font-medium text-slate-800">{s.pembina_nama}</span>
                  {s.waktu_buka && (
                    <>
                      {' '}
                      · Dibuka <span className="font-mono">{s.waktu_buka.slice(11)}</span>
                    </>
                  )}
                  {s.waktu_tutup && (
                    <>
                      {' '}
                      · Ditutup <span className="font-mono">{s.waktu_tutup.slice(11)}</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-5 px-4 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 block">Sudah Diabsen</span>
                    <span className="font-mono tabular-nums font-bold text-base text-emerald-700">
                      {s.sudah_absen || 0}
                    </span>
                  </div>
                  <div className="w-px h-7 bg-slate-200" />
                  <div>
                    <span className="text-slate-500 block">Belum Diabsen</span>
                    <span className="font-mono tabular-nums font-bold text-base text-amber-700">
                      {s.belum_absen || 0}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {s.status === 'DIBUKA' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectSessionAndNavigate(s.sesi_id, 'absensi-manual')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        Manual
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSessionAndNavigate(s.sesi_id, 'absensi-qr')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Scan QR
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSessionAndNavigate(s.sesi_id, 'scan-barcode-paskib')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1B36] hover:bg-slate-800 text-white whitespace-nowrap"
                      >
                        <ScanBarcode className="w-3.5 h-3.5 text-emerald-400" />
                        Barcode Paskib
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloseSession(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Tutup Sesi
                      </button>
                    </>
                  ) : s.status === 'DRAFT' ? (
                    <button
                      type="button"
                      onClick={() => handleOpenSession(s)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Buka Sesi
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectSessionAndNavigate(s.sesi_id, 'absensi-manual')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Lihat / Koreksi
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenSession(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Buka Ulang
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-semibold text-slate-900">
                Buat Sesi Latihan Baru
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSession} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal Latihan (yyyy-MM-dd)
                </label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jadwal Latihan
                </label>
                <select
                  value={jadwalId}
                  onChange={(e) => setJadwalId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">-- Jadwal Khusus / Tambahan --</option>
                  {jadwalList.map((j) => (
                    <option key={j.jadwal_id} value={j.jadwal_id}>
                      {j.hari} ({j.jam_mulai}-{j.jam_selesai}) · {j.lokasi}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pembina Penanggung Jawab
                </label>
                <select
                  value={pembinaId}
                  onChange={(e) => setPembinaId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value={user.ref_id || 'ADMIN'}>
                    {user.nama} (Pengguna Aktif)
                  </option>
                  {pembinaList.map((p) => (
                    <option key={p.pembina_id} value={p.pembina_id}>
                      {p.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keterangan Pertemuan
                </label>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Contoh: Pertemuan Mingguan Materi PBB"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={openImmediately}
                  onChange={(e) => setOpenImmediately(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Langsung buka sesi agar bisa langsung mencatat absensi</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Buat Sesi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
