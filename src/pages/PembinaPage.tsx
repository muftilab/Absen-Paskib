import { useEffect, useState, type FormEvent } from 'react';
import { Edit2, KeyRound, Plus, Power, X } from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import type { PembinaRecord } from '../types';

export function PembinaPage() {
  const [list, setList] = useState<PembinaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PembinaRecord | null>(null);

  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [email, setEmail] = useState('');
  const [noHp, setNoHp] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadPembina() {
    setLoading(true);
    try {
      const rows = await apiRequest<PembinaRecord[]>('/pembina');
      setList(rows);
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPembina();
  }, []);

  function openAdd() {
    setEditing(null);
    setNama('');
    setNip('');
    setEmail('');
    setNoHp('');
    setUsername('');
    setPassword('');
    setModalOpen(true);
  }

  function openEdit(p: PembinaRecord) {
    setEditing(p);
    setNama(p.nama);
    setNip(p.nip);
    setEmail(p.email);
    setNoHp(p.no_hp);
    setUsername(p.username || '');
    setPassword('');
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/pembina/${editing.pembina_id}`, {
          method: 'PUT',
          body: JSON.stringify({
            nama,
            nip,
            email,
            no_hp: noHp,
            status: editing.status,
            username,
            password,
          }),
        });
        await swalAlert.success('Berhasil', 'Data dan akun pembina diperbarui.');
      } else {
        await apiRequest('/pembina', {
          method: 'POST',
          body: JSON.stringify({
            nama,
            nip,
            email,
            no_hp: noHp,
            username,
            password,
          }),
        });
        await swalAlert.success('Berhasil', 'Pembina baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      await loadPembina();
    } catch (err) {
      swalAlert.error('Gagal Menyimpan', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(p: PembinaRecord) {
    const confirmed = await swalAlert.confirm(
      `${p.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'} Pembina?`,
      `Ubah status akun ${p.nama}?`
    );
    if (!confirmed) return;

    try {
      await apiRequest(`/pembina/${p.pembina_id}/deactivate`, { method: 'POST' });
      await loadPembina();
      swalAlert.success('Status Diperbarui', `Status ${p.nama} telah diperbarui.`);
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900">
            Daftar Pembina Ekstrakurikuler
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola data pembina serta pengaturan akun login pembina.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Tambah Pembina
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data pembina...</div>
        ) : list.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada pembina terdaftar. Klik &ldquo;Tambah Pembina&rdquo; untuk memulai.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">Nama Pembina</th>
                  <th className="text-left font-semibold px-4 py-3">NIP</th>
                  <th className="text-left font-semibold px-4 py-3">Email &amp; No. HP</th>
                  <th className="text-left font-semibold px-4 py-3">Akun Login</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  <th className="text-right font-semibold px-4 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((p) => (
                  <tr key={p.pembina_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{p.nama}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {p.nip || '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{p.email || '-'}</p>
                      <p className="font-mono text-slate-500">{p.no_hp || '-'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {p.has_account ? (
                        <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                          <KeyRound className="w-3.5 h-3.5" />
                          {p.username}
                        </span>
                      ) : (
                        <span className="text-slate-400">Belum ada akun</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          p.status === 'AKTIF' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          title="Edit & Atur Akun"
                          className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(p)}
                          title={p.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                          className={`p-1.5 rounded-md ${
                            p.status === 'AKTIF'
                              ? 'text-rose-600 hover:bg-rose-50'
                              : 'text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-semibold text-slate-900">
                {editing ? 'Edit Pembina & Akun Login' : 'Tambah Pembina Baru'}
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
                  Nama Pembina
                </label>
                <input
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">No. HP</label>
                  <input
                    type="text"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  Pengaturan Akun Login Pembina
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="pembina.nama"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {editing ? 'Password Baru (opsional)' : 'Password (min. 6)'}
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={editing ? 'Kosongkan jika tetap' : 'Min. 6 karakter'}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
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
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
