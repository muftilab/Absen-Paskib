import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Network,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import type {
  OrgCategory,
  SafeUser,
  StrukturCandidate,
  StrukturOrganisasiRecord,
  StrukturResponse,
  SystemStatus,
} from '../types';

const KATEGORI_LABEL: Record<OrgCategory, string> = {
  PEMBINA_PELATIH: 'Pembina & Pelatih',
  INTI: 'Pengurus Inti',
  BIDANG: 'Bidang & Seksi',
  ANGGOTA: 'Koordinator & Anggota',
};

const PRESET_POSITIONS: Array<{
  jabatan: string;
  kategori: OrgCategory;
  keterangan: string;
}> = [
  { jabatan: 'Pembina', kategori: 'PEMBINA_PELATIH', keterangan: 'Penanggung jawab dan pembimbing ekstrakurikuler' },
  { jabatan: 'Pelatih', kategori: 'PEMBINA_PELATIH', keterangan: 'Pelatih teknis baris-berbaris dan tata upacara' },
  { jabatan: 'Ketua', kategori: 'INTI', keterangan: 'Pemimpin umum organisasi dan komando anggota' },
  { jabatan: 'Wakil Ketua', kategori: 'INTI', keterangan: 'Pendamping ketua dan koordinator lapangan' },
  { jabatan: 'Sekretaris', kategori: 'INTI', keterangan: 'Administrasi persuratan dan arsip absensi' },
  { jabatan: 'Bendahara', kategori: 'INTI', keterangan: 'Pengelolaan kas dan keuangan kegiatan' },
  { jabatan: 'Komandan Pleton', kategori: 'BIDANG', keterangan: 'Pemimpin pasukan saat latihan dan upacara' },
  { jabatan: 'Seksi Perlengkapan', kategori: 'BIDANG', keterangan: 'Pengelola atribut, bendera, dan sarana latihan' },
  { jabatan: 'Seksi Upacara & PBB', kategori: 'BIDANG', keterangan: 'Koordinator formasi pengibaran dan latihan PBB' },
  { jabatan: 'Seksi Humas & Dokumentasi', kategori: 'BIDANG', keterangan: 'Publikasi kegiatan dan dokumentasi latihan' },
];

const CORE_DEFAULTS = ['pembina', 'pelatih', 'ketua', 'wakil ketua', 'sekretaris', 'bendahara'];

interface StrukturFormState {
  struktur_id?: string;
  jabatan: string;
  kategori: OrgCategory;
  sourceMode: 'CANDIDATE' | 'MANUAL';
  candidateKey: string; // "<role>:<id>"
  nama_pemegang: string;
  ref_role: 'ADMIN' | 'PEMBINA' | 'SISWA' | 'EKSTERNAL';
  ref_id: string;
  kontak: string;
  periode: string;
  urutan: number;
  keterangan: string;
  status: 'AKTIF' | 'NONAKTIF';
}

export function StrukturOrganisasiPage({
  user,
  systemSettings,
}: {
  user: SafeUser;
  systemSettings: SystemStatus['settings'];
}) {
  const canManage = user.role === 'ADMIN' || user.role === 'PEMBINA';

  const [items, setItems] = useState<StrukturOrganisasiRecord[]>([]);
  const [candidates, setCandidates] = useState<StrukturCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'CHART' | 'LIST'>('CHART');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<StrukturFormState>({
    jabatan: '',
    kategori: 'BIDANG',
    sourceMode: 'CANDIDATE',
    candidateKey: '',
    nama_pemegang: '',
    ref_role: 'SISWA',
    ref_id: '',
    kontak: '',
    periode: systemSettings.tahun_ajaran || '2026/2027',
    urutan: 1,
    keterangan: '',
    status: 'AKTIF',
  });

  async function loadData() {
    setLoading(true);
    try {
      const res = await apiRequest<StrukturResponse>('/struktur');
      setItems(res.items);
      setCandidates(res.candidates);
    } catch (err) {
      swalAlert.error('Gagal Memuat Struktur', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const hasMissingCore = useMemo(() => {
    const existing = new Set(items.map((i) => i.jabatan.trim().toLowerCase()));
    return CORE_DEFAULTS.some((name) => !existing.has(name));
  }, [items]);

  const activeItems = useMemo(
    () => items.filter((i) => i.status === 'AKTIF').sort((a, b) => a.urutan - b.urutan),
    [items]
  );

  const tierPembina = useMemo(
    () => activeItems.filter((i) => i.kategori === 'PEMBINA_PELATIH'),
    [activeItems]
  );

  const tierIntiTop = useMemo(() => {
    const inti = activeItems.filter((i) => i.kategori === 'INTI');
    const leadership = inti.filter((i) => {
      const j = i.jabatan.toLowerCase();
      return j.includes('ketua');
    });
    return leadership.length > 0 ? leadership : inti.slice(0, 2);
  }, [activeItems]);

  const tierIntiSupport = useMemo(() => {
    const topIds = new Set(tierIntiTop.map((t) => t.struktur_id));
    return activeItems.filter((i) => i.kategori === 'INTI' && !topIds.has(i.struktur_id));
  }, [activeItems, tierIntiTop]);

  const tierBidang = useMemo(
    () => activeItems.filter((i) => i.kategori === 'BIDANG' || i.kategori === 'ANGGOTA'),
    [activeItems]
  );

  function openAddModal() {
    const maxOrder = items.reduce((m, i) => Math.max(m, i.urutan), 0);
    setForm({
      jabatan: '',
      kategori: 'BIDANG',
      sourceMode: candidates.length > 0 ? 'CANDIDATE' : 'MANUAL',
      candidateKey: '',
      nama_pemegang: '',
      ref_role: 'SISWA',
      ref_id: '',
      kontak: '',
      periode: systemSettings.tahun_ajaran || '2026/2027',
      urutan: maxOrder + 1,
      keterangan: '',
      status: 'AKTIF',
    });
    setShowModal(true);
  }

  function openEditModal(item: StrukturOrganisasiRecord) {
    const matchedCandidate = candidates.find(
      (c) => c.id === item.ref_id && c.role === item.ref_role
    );
    setForm({
      struktur_id: item.struktur_id,
      jabatan: item.jabatan,
      kategori: item.kategori,
      sourceMode: matchedCandidate ? 'CANDIDATE' : 'MANUAL',
      candidateKey: matchedCandidate ? `${matchedCandidate.role}:${matchedCandidate.id}` : '',
      nama_pemegang: item.nama_pemegang,
      ref_role: item.ref_role,
      ref_id: item.ref_id,
      kontak: item.kontak,
      periode: item.periode,
      urutan: item.urutan,
      keterangan: item.keterangan,
      status: item.status,
    });
    setShowModal(true);
  }

  function handleSelectCandidate(key: string) {
    const [role, id] = key.split(':');
    const found = candidates.find((c) => c.role === role && c.id === id);
    if (found) {
      setForm((prev) => ({
        ...prev,
        candidateKey: key,
        nama_pemegang: found.nama,
        ref_role: found.role,
        ref_id: found.id,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        candidateKey: '',
        ref_role: 'EKSTERNAL',
        ref_id: '',
      }));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.jabatan.trim()) {
      swalAlert.warning('Jabatan Wajib Diisi', 'Masukkan nama jabatan struktur organisasi.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        jabatan: form.jabatan.trim(),
        kategori: form.kategori,
        nama_pemegang: form.nama_pemegang.trim() || 'Belum Ditentukan',
        ref_role: form.sourceMode === 'CANDIDATE' ? form.ref_role : 'EKSTERNAL',
        ref_id: form.sourceMode === 'CANDIDATE' ? form.ref_id : '',
        kontak: form.kontak.trim(),
        periode: form.periode.trim() || systemSettings.tahun_ajaran || '2026/2027',
        urutan: Number(form.urutan) || 1,
        keterangan: form.keterangan.trim(),
        status: form.status,
      };

      if (form.struktur_id) {
        await apiRequest(`/struktur/${form.struktur_id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        swalAlert.success('Struktur Diperbarui', `Jabatan ${payload.jabatan} berhasil disimpan.`);
      } else {
        await apiRequest('/struktur', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        swalAlert.success('Struktur Ditambahkan', `Jabatan ${payload.jabatan} berhasil ditambahkan.`);
      }

      setShowModal(false);
      await loadData();
    } catch (err) {
      swalAlert.error('Gagal Menyimpan', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function handleReorder(id: string, direction: 'up' | 'down') {
    try {
      const updated = await apiRequest<StrukturOrganisasiRecord[]>('/struktur/reorder', {
        method: 'POST',
        body: JSON.stringify({ struktur_id: id, direction }),
      });
      setItems(updated);
    } catch (err) {
      swalAlert.error('Gagal Mengubah Urutan', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleDelete(item: StrukturOrganisasiRecord) {
    const ok = await swalAlert.confirm(
      `Hapus Jabatan ${item.jabatan}?`,
      `Posisi "${item.jabatan}" (${item.nama_pemegang}) akan dihapus dari bagan struktur organisasi.`,
      'Ya, Hapus'
    );
    if (!ok) return;

    try {
      await apiRequest(`/struktur/${item.struktur_id}`, { method: 'DELETE' });
      swalAlert.success('Jabatan Dihapus', `Posisi ${item.jabatan} telah dihapus.`);
      await loadData();
    } catch (err) {
      swalAlert.error('Gagal Menghapus', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleRestoreDefaults() {
    try {
      const res = await apiRequest<{ added: number }>('/struktur/restore-defaults', {
        method: 'POST',
      });
      swalAlert.success(
        'Struktur Standar Dimuat',
        res.added > 0
          ? `${res.added} jabatan standar yang belum ada telah ditambahkan.`
          : 'Semua jabatan standar sudah tersedia.'
      );
      await loadData();
    } catch (err) {
      swalAlert.error('Gagal Memuat Standar', err instanceof Error ? err.message : undefined);
    }
  }

  function renderOrgNodeCard(item: StrukturOrganisasiRecord, highlight = false) {
    return (
      <div
        key={item.struktur_id}
        className={`rounded-2xl border bg-white p-4 transition-colors ${
          highlight
            ? 'border-blue-600/40 shadow-sm'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-700 truncate">
              {item.jabatan}
            </p>
            <h4 className="font-display font-bold text-base text-slate-900 mt-0.5 truncate">
              {item.nama_pemegang}
            </h4>
          </div>
          {canManage && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openEditModal(item)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors"
                aria-label={`Edit ${item.jabatan}`}
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(item)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                aria-label={`Hapus ${item.jabatan}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-2 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
          <span>{KATEGORI_LABEL[item.kategori]}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">Periode {item.periode}</span>
          {item.kontak && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{item.kontak}</span>
            </>
          )}
        </div>

        {item.keterangan && (
          <p className="text-xs text-slate-600 mt-2.5 pt-2.5 border-t border-slate-100 leading-relaxed">
            {item.keterangan}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="saas-card p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
              <Network className="w-4 h-4" />
              <span>Kepengurusan Resmi · {systemSettings.nama_ekskul}</span>
            </div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 mt-1">
              Struktur Organisasi
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Susunan Pembina, Pelatih, Ketua, Wakil Ketua, Sekretaris, Bendahara, serta seksi tambahan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('CHART')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  viewMode === 'CHART'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bagan Hierarki
              </button>
              <button
                type="button"
                onClick={() => setViewMode('LIST')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  viewMode === 'LIST'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar &amp; Kelola
              </button>
            </div>

            {canManage && hasMissingCore && (
              <button
                type="button"
                onClick={handleRestoreDefaults}
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Lengkapi Standar
              </button>
            )}

            {canManage && (
              <button
                type="button"
                onClick={openAddModal}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Tambah Struktur
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="saas-card p-10 text-center">
          <Users className="w-9 h-9 text-slate-400 mx-auto mb-2" />
          <p className="font-display font-semibold text-slate-900">
            Struktur organisasi belum tersedia
          </p>
          <p className="text-sm text-slate-500 mt-1">
            Tambahkan jabatan mulai dari Pembina, Pelatih, Ketua, Wakil Ketua, Sekretaris, dan Bendahara.
          </p>
          {canManage && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleRestoreDefaults}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800"
              >
                <RotateCcw className="w-4 h-4" />
                Muat 6 Jabatan Standar
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-sm font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                Tambah Jabatan Baru
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'CHART' ? (
        <div className="space-y-6">
          {/* Tier 1: Pembina & Pelatih */}
          {tierPembina.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Shield className="w-4 h-4 text-[#0B1B36]" />
                <span>Tingkat Pembina &amp; Pelatih</span>
              </div>
              <div
                className={`grid gap-4 ${
                  tierPembina.length === 1
                    ? 'max-w-md mx-auto grid-cols-1'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 max-w-4xl mx-auto'
                }`}
              >
                {tierPembina.map((item) => renderOrgNodeCard(item, true))}
              </div>
              <div className="flex justify-center" aria-hidden="true">
                <div className="w-px h-6 bg-slate-300" />
              </div>
            </section>
          )}

          {/* Tier 2: Pengurus Inti — Ketua & Wakil Ketua */}
          {tierIntiTop.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <UserCheck className="w-4 h-4 text-blue-700" />
                <span>Pimpinan Pengurus Inti</span>
              </div>
              <div
                className={`grid gap-4 ${
                  tierIntiTop.length === 1
                    ? 'max-w-md mx-auto grid-cols-1'
                    : 'grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto'
                }`}
              >
                {tierIntiTop.map((item) => renderOrgNodeCard(item, true))}
              </div>
              {(tierIntiSupport.length > 0 || tierBidang.length > 0) && (
                <div className="flex justify-center" aria-hidden="true">
                  <div className="w-px h-6 bg-slate-300" />
                </div>
              )}
            </section>
          )}

          {/* Tier 3: Sekretaris & Bendahara */}
          {tierIntiSupport.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>Administrasi &amp; Keuangan (Sekretaris &amp; Bendahara)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {tierIntiSupport.map((item) => renderOrgNodeCard(item))}
              </div>
              {tierBidang.length > 0 && (
                <div className="flex justify-center" aria-hidden="true">
                  <div className="w-px h-6 bg-slate-300" />
                </div>
              )}
            </section>
          )}

          {/* Tier 4: Bidang / Seksi & Jabatan Tambahan */}
          {tierBidang.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <Network className="w-4 h-4 text-blue-700" />
                  <span>Bidang, Seksi &amp; Jabatan Tambahan</span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    + Tambah Jabatan Lainnya
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {tierBidang.map((item) => renderOrgNodeCard(item))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* List & Manage View: Cards on HP, Table on Laptop */
        <div className="saas-card overflow-hidden">
          {/* Mobile List Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {items.map((item, idx) => (
              <div key={item.struktur_id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-blue-700">
                      #{item.urutan} · {item.jabatan}
                    </p>
                    <p className="font-display font-bold text-base text-slate-900">
                      {item.nama_pemegang}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {KATEGORI_LABEL[item.kategori]} · Periode {item.periode} ·{' '}
                      <span className={item.status === 'AKTIF' ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                        {item.status}
                      </span>
                    </p>
                  </div>
                </div>
                {item.keterangan && (
                  <p className="text-xs text-slate-600">{item.keterangan}</p>
                )}
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleReorder(item.struktur_id, 'up')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 disabled:opacity-40"
                    >
                      Naik
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => handleReorder(item.struktur_id, 'down')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 disabled:opacity-40"
                    >
                      Turun
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-4 py-3">Urutan</th>
                  <th className="text-left font-semibold px-4 py-3">Jabatan</th>
                  <th className="text-left font-semibold px-4 py-3">Tingkatan</th>
                  <th className="text-left font-semibold px-4 py-3">Pemegang Jabatan</th>
                  <th className="text-left font-semibold px-4 py-3">Periode</th>
                  <th className="text-left font-semibold px-4 py-3">Status</th>
                  {canManage && <th className="text-right font-semibold px-4 py-3">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={item.struktur_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                      {item.urutan}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{item.jabatan}</p>
                      {item.keterangan && (
                        <p className="text-xs text-slate-500 line-clamp-1">{item.keterangan}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs">
                      {KATEGORI_LABEL[item.kategori]}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.nama_pemegang}</p>
                      {item.kontak && (
                        <p className="font-mono text-xs text-slate-500">{item.kontak}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {item.periode}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold ${
                          item.status === 'AKTIF' ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleReorder(item.struktur_id, 'up')}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            aria-label="Naikkan urutan"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => handleReorder(item.struktur_id, 'down')}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            aria-label="Turunkan urutan"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-blue-700 hover:bg-blue-50"
                            aria-label="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                            aria-label="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl">
            <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                {form.struktur_id ? 'Edit Struktur Organisasi' : 'Tambah Struktur Organisasi'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Tutup modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {/* Quick Preset Jabatan Buttons */}
              {!form.struktur_id && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Pilih Cepat Jabatan (atau ketik manual di bawah):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_POSITIONS.map((preset) => (
                      <button
                        key={preset.jabatan}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            jabatan: preset.jabatan,
                            kategori: preset.kategori,
                            keterangan: prev.keterangan || preset.keterangan,
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          form.jabatan.toLowerCase() === preset.jabatan.toLowerCase()
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset.jabatan}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Jabatan *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.jabatan}
                    onChange={(e) => setForm((p) => ({ ...p, jabatan: e.target.value }))}
                    placeholder="Contoh: Komandan Pleton / Seksi Alat"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tingkatan / Kategori
                  </label>
                  <select
                    value={form.kategori}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, kategori: e.target.value as OrgCategory }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="PEMBINA_PELATIH">Pembina &amp; Pelatih</option>
                    <option value="INTI">Pengurus Inti</option>
                    <option value="BIDANG">Bidang &amp; Seksi</option>
                    <option value="ANGGOTA">Koordinator &amp; Anggota</option>
                  </select>
                </div>
              </div>

              {/* Holder Source Toggle */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pemegang Jabatan
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-2.5">
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, sourceMode: 'CANDIDATE' }))}
                    className={`min-h-[36px] text-xs font-semibold rounded-lg transition-colors ${
                      form.sourceMode === 'CANDIDATE'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Pilih Anggota / Pembina
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        sourceMode: 'MANUAL',
                        ref_role: 'EKSTERNAL',
                        ref_id: '',
                      }))
                    }
                    className={`min-h-[36px] text-xs font-semibold rounded-lg transition-colors ${
                      form.sourceMode === 'MANUAL'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Ketik Nama Manual
                  </button>
                </div>

                {form.sourceMode === 'CANDIDATE' ? (
                  <select
                    value={form.candidateKey}
                    onChange={(e) => handleSelectCandidate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="">-- Pilih dari Pembina / Siswa / Admin --</option>
                    {candidates.map((c) => (
                      <option key={`${c.role}:${c.id}`} value={`${c.role}:${c.id}`}>
                        {c.nama} ({c.sublabel})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={form.nama_pemegang}
                    onChange={(e) => setForm((p) => ({ ...p, nama_pemegang: e.target.value }))}
                    placeholder="Nama lengkap pemegang jabatan / pelatih eksternal"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Periode
                  </label>
                  <input
                    type="text"
                    value={form.periode}
                    onChange={(e) => setForm((p) => ({ ...p, periode: e.target.value }))}
                    placeholder="2026/2027"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.urutan}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, urutan: Math.max(1, Number(e.target.value) || 1) }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value as 'AKTIF' | 'NONAKTIF' }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="AKTIF">AKTIF</option>
                    <option value="NONAKTIF">NONAKTIF</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kontak / No. HP (Opsional)
                </label>
                <input
                  type="text"
                  value={form.kontak}
                  onChange={(e) => setForm((p) => ({ ...p, kontak: e.target.value }))}
                  placeholder="08xxxxxxxxxx"
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tugas Pokok / Keterangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={form.keterangan}
                  onChange={(e) => setForm((p) => ({ ...p, keterangan: e.target.value }))}
                  placeholder="Deskripsi singkat tanggung jawab jabatan..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Struktur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
