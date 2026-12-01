import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import {
  Edit2,
  FileSpreadsheet,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import type { Gender, SafeUser, SiswaRecord, SystemStatus } from '../types';
import { QrCardModal } from '../components/QrCodeView';

export function SiswaPage({
  user,
  systemSettings,
}: {
  user: SafeUser;
  systemSettings: SystemStatus['settings'];
}) {
  const isAdmin = user.role === 'ADMIN';
  const [list, setList] = useState<SiswaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('AKTIF');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SiswaRecord | null>(null);
  const [nis, setNis] = useState('');
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('7A');
  const [jenisKelamin, setJenisKelamin] = useState<Gender>('L');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [qrModalSiswa, setQrModalSiswa] = useState<SiswaRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function loadSiswa() {
    setLoading(true);
    try {
      const rows = await apiRequest<SiswaRecord[]>('/siswa');
      setList(rows);
    } catch (err) {
      swalAlert.error('Gagal Memuat', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSiswa();
  }, []);

  const kelasOptions = useMemo(() => {
    return Array.from(new Set(list.map((s) => s.kelas))).sort();
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (kelasFilter && s.kelas !== kelasFilter) return false;
      if (q && !s.nama.toLowerCase().includes(q) && !s.nis.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [list, search, kelasFilter, statusFilter]);

  function openAddModal() {
    setEditing(null);
    setNis('');
    setNama('');
    setKelas('7A');
    setJenisKelamin('L');
    setPassword('');
    setModalOpen(true);
  }

  function openEditModal(s: SiswaRecord) {
    setEditing(s);
    setNis(s.nis);
    setNama(s.nama);
    setKelas(s.kelas);
    setJenisKelamin(s.jenis_kelamin);
    setPassword('');
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/siswa/${editing.siswa_id}`, {
          method: 'PUT',
          body: JSON.stringify({
            nis,
            nama,
            kelas,
            jenis_kelamin: jenisKelamin,
            status: editing.status,
          }),
        });
        await swalAlert.success('Berhasil', 'Data siswa berhasil diperbarui.');
      } else {
        await apiRequest('/siswa', {
          method: 'POST',
          body: JSON.stringify({
            nis,
            nama,
            kelas,
            jenis_kelamin: jenisKelamin,
            password,
            createAccount: true,
          }),
        });
        await swalAlert.success('Siswa Ditambahkan', 'Token QR unik dan akun siswa telah dibuat.');
      }
      setModalOpen(false);
      await loadSiswa();
    } catch (err) {
      swalAlert.error('Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(s: SiswaRecord) {
    const actionLabel = s.status === 'AKTIF' ? 'nonaktifkan' : 'aktifkan kembali';
    const confirmed = await swalAlert.confirm(
      `${s.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'} Siswa?`,
      `Apakah Anda yakin ingin me${actionLabel} ${s.nama} (${s.kelas})?`
    );
    if (!confirmed) return;

    try {
      await apiRequest(`/siswa/${s.siswa_id}/deactivate`, { method: 'POST' });
      await loadSiswa();
      swalAlert.success('Status Diperbarui', `Status ${s.nama} telah diubah.`);
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleRegenerateQr(s: SiswaRecord) {
    const confirmed = await swalAlert.confirm(
      'Buat Ulang Token QR?',
      `Token QR lama milik ${s.nama} tidak akan berlaku lagi setelah diperbarui.`
    );
    if (!confirmed) return;

    try {
      const updated = await apiRequest<SiswaRecord>(`/siswa/${s.siswa_id}/regenerate-qr`, {
        method: 'POST',
      });
      await loadSiswa();
      setQrModalSiswa(updated);
      swalAlert.success('Token QR Diperbarui', 'Kartu QR baru siap dicetak.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  function handleDownloadTemplate() {
    const ws = XLSX.utils.json_to_sheet([
      { nis: '20260710', nama: 'Contoh Nama Siswa', kelas: '7A', jenis_kelamin: 'L' },
      { nis: '20260711', nama: 'Contoh Siswi Kedua', kelas: '7B', jenis_kelamin: 'P' },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
    XLSX.writeFile(wb, 'Template_Impor_Siswa_EKS_ABSEN.xlsx');
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

      const normalized = rawRows.map((r) => ({
        nis: String(r.nis ?? r.NIS ?? '').trim(),
        nama: String(r.nama ?? r.Nama ?? r['Nama Siswa'] ?? '').trim(),
        kelas: String(r.kelas ?? r.Kelas ?? '').trim(),
        jenis_kelamin: String(r.jenis_kelamin ?? r.JK ?? r['Jenis Kelamin'] ?? 'L')
          .trim()
          .toUpperCase()
          .startsWith('P')
          ? 'P'
          : 'L',
      }));

      const res = await apiRequest<{ imported: number; skipped: number }>('/siswa/import', {
        method: 'POST',
        body: JSON.stringify({ rows: normalized }),
      });

      await loadSiswa();
      swalAlert.success(
        'Impor Selesai',
        `${res.imported} siswa berhasil diimpor, ${res.skipped} dilewati (duplikat/tidak lengkap).`
      );
    } catch (err) {
      swalAlert.error('Gagal Impor', err instanceof Error ? err.message : 'Format file tidak valid.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau NIS..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">Semua Kelas</option>
            {kelasOptions.map((k) => (
              <option key={k} value={k}>
                Kelas {k}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['AKTIF', 'NONAKTIF', 'ALL'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st === 'AKTIF' ? 'Aktif' : 'Nonaktif'}
              </button>
            ))}
          </div>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Template Excel
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Impor Siswa
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Siswa
            </button>
          </div>
        )}
      </div>

      {/* Student Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data siswa...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Belum ada data siswa sesuai filter.</p>
            {isAdmin && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Siswa Pertama
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="sm:hidden divide-y divide-slate-100">
              {filtered.map((s) => (
                <div key={s.siswa_id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">{s.nama}</p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        NIS {s.nis} · Kelas {s.kelas} ({s.jenis_kelamin})
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        s.status === 'AKTIF' ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQrModalSiswa(s)}
                      className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Kartu QR &amp; Barcode
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700"
                          aria-label="Edit Siswa"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(s)}
                          className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 ${
                            s.status === 'AKTIF' ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                          aria-label="Ubah Status"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">No</th>
                    <th className="text-left font-semibold px-4 py-3">NIS</th>
                    <th className="text-left font-semibold px-4 py-3">Nama Siswa</th>
                    <th className="text-left font-semibold px-4 py-3">Kelas</th>
                    <th className="text-left font-semibold px-4 py-3">L/P</th>
                    <th className="text-left font-semibold px-4 py-3">Token QR</th>
                    <th className="text-left font-semibold px-4 py-3">Status</th>
                    <th className="text-right font-semibold px-4 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((s, idx) => (
                    <tr key={s.siswa_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800 tabular-nums">
                        {s.nis}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{s.nama}</td>
                      <td className="px-4 py-3 text-slate-700">{s.kelas}</td>
                      <td className="px-4 py-3 text-slate-600">{s.jenis_kelamin}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{s.qr_token}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-semibold ${
                            s.status === 'AKTIF' ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQrModalSiswa(s)}
                            title="Lihat & Cetak Kartu QR / Barcode Paskib"
                            className="p-1.5 rounded-md text-blue-700 hover:bg-blue-50"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRegenerateQr(s)}
                                title="Buat Ulang Token QR"
                                className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                title="Edit Siswa"
                                className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(s)}
                                title={s.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                                className={`p-1.5 rounded-md ${
                                  s.status === 'AKTIF'
                                    ? 'text-rose-600 hover:bg-rose-50'
                                    : 'text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                <Power className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-semibold text-slate-900">
                {editing ? 'Edit Data Siswa' : 'Tambah Anggota Siswa'}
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
                <label className="block text-xs font-medium text-slate-700 mb-1">NIS</label>
                <input
                  type="text"
                  value={nis}
                  onChange={(e) => setNis(e.target.value)}
                  required
                  placeholder="Contoh: 20260715"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  required
                  placeholder="Nama lengkap siswa"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
                  <input
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    required
                    placeholder="Contoh: 7A, 8B"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jenis Kelamin
                  </label>
                  <select
                    value={jenisKelamin}
                    onChange={(e) => setJenisKelamin(e.target.value as Gender)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>

              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password Akun Login Siswa (opsional, default = NIS)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Kosongkan untuk menggunakan NIS"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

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
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrModalSiswa && (
        <QrCardModal
          siswa={qrModalSiswa}
          schoolName={systemSettings.nama_sekolah}
          ekskulName={systemSettings.nama_ekskul}
          onClose={() => setQrModalSiswa(null)}
        />
      )}
    </div>
  );
}
