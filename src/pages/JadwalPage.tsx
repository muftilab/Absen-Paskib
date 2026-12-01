import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Clock, Edit2, MapPin, Plus, Power, X } from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import type { JadwalRecord, SafeUser } from '../types';

const HARI_OPTIONS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export function JadwalPage({ user }: { user: SafeUser }) {
  const canManage = user.role === 'ADMIN' || user.role === 'PEMBINA';
  const [list, setList] = useState<JadwalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JadwalRecord | null>(null);

  const [hari, setHari] = useState('Jumat');
  const [jamMulai, setJamMulai] = useState('14:30');
  const [jamSelesai, setJamSelesai] = useState('16:30');
  const [lokasi, setLokasi] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadJadwal() {
    setLoading(true);
    try {
      const rows = await apiRequest<JadwalRecord[]>('/jadwal');
      setList(rows);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadJadwal();
  }, []);

  function openAdd() {
    setEditing(null);
    setHari('Jumat');
    setJamMulai('14:30');
    setJamSelesai('16:30');
    setLokasi('Lapangan Utama SMP');
    setKeterangan('Latihan Rutin Ekstrakurikuler');
    setModalOpen(true);
  }

  function openEdit(j: JadwalRecord) {
    setEditing(j);
    setHari(j.hari);
    setJamMulai(j.jam_mulai);
    setJamSelesai(j.jam_selesai);
    setLokasi(j.lokasi);
    setKeterangan(j.keterangan);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/jadwal', {
        method: 'POST',
        body: JSON.stringify({
          jadwal_id: editing?.jadwal_id,
          hari,
          jam_mulai: jamMulai,
          jam_selesai: jamSelesai,
          lokasi,
          keterangan,
          status: editing?.status || 'AKTIF',
        }),
      });
      setModalOpen(false);
      await loadJadwal();
      swalAlert.success('Berhasil', 'Jadwal latihan berhasil disimpan.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(j: JadwalRecord) {
    const confirmed = await swalAlert.confirm(
      'Ubah Status Jadwal?',
      `Ubah status jadwal hari ${j.hari} menjadi ${j.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF'}?`
    );
    if (!confirmed) return;

    try {
      await apiRequest(`/jadwal/${j.jadwal_id}`, { method: 'DELETE' });
      await loadJadwal();
      swalAlert.success('Diperbarui', 'Status jadwal telah diubah.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900">
            Jadwal Latihan Ekstrakurikuler
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Atur hari, jam latihan, lokasi, serta agenda kegiatan rutin.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Jadwal
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          Memuat jadwal latihan...
        </div>
      ) : list.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          Belum ada jadwal latihan yang ditetapkan.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((j) => (
            <div
              key={j.jadwal_id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display font-bold text-base text-slate-900">
                    <CalendarDays className="w-4 h-4 text-blue-700" />
                    {j.hari}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      j.status === 'AKTIF' ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {j.status}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                  <p className="flex items-center gap-2 font-mono text-xs text-slate-800 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {j.jam_mulai} – {j.jam_selesai} WIB
                  </p>
                  <p className="flex items-center gap-2 text-xs text-slate-700">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {j.lokasi}
                  </p>
                </div>

                <p className="mt-3 text-sm text-slate-700">{j.keterangan || '-'}</p>
              </div>

              {canManage && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(j)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 hover:bg-slate-100"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  {user.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => handleToggle(j)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:bg-slate-100"
                    >
                      <Power className="w-3.5 h-3.5" />
                      {j.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-semibold text-slate-900">
                {editing ? 'Edit Jadwal Latihan' : 'Tambah Jadwal Latihan'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hari Latihan
                </label>
                <select
                  value={hari}
                  onChange={(e) => setHari(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {HARI_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    value={jamMulai}
                    onChange={(e) => setJamMulai(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jam Selesai
                  </label>
                  <input
                    type="time"
                    value={jamSelesai}
                    onChange={(e) => setJamSelesai(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  required
                  placeholder="Contoh: Lapangan Utama SMP"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keterangan Kegiatan
                </label>
                <textarea
                  rows={2}
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Agenda kegiatan latihan"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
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
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
