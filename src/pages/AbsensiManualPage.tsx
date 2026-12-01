import { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Edit3, RotateCcw, Save, Search } from 'lucide-react';
import Swal from 'sweetalert2';
import { apiRequest, swalAlert } from '../lib/api';
import { formatIndonesianDate, STATUS_META } from '../lib/formatters';
import type {
  AbsensiRecord,
  AttendanceCode,
  SesiAbsensiRecord,
  SiswaRecord,
} from '../types';

const STATUS_CODES: AttendanceCode[] = ['H', 'I', 'S', 'A', 'T'];

export function AbsensiManualPage({
  preselectedSessionId,
}: {
  preselectedSessionId?: string;
}) {
  const [sessions, setSessions] = useState<SesiAbsensiRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(preselectedSessionId || '');
  const [students, setStudents] = useState<SiswaRecord[]>([]);
  const [existingRecords, setExistingRecords] = useState<AbsensiRecord[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceCode | ''>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function loadInitial() {
    setLoading(true);
    try {
      const [sesiList, siswaList] = await Promise.all([
        apiRequest<SesiAbsensiRecord[]>('/sesi'),
        apiRequest<SiswaRecord[]>('/siswa'),
      ]);
      setSessions(sesiList);
      setStudents(siswaList.filter((s) => s.status === 'AKTIF'));

      if (preselectedSessionId && sesiList.some((s) => s.sesi_id === preselectedSessionId)) {
        setSelectedSessionId(preselectedSessionId);
      } else if (!selectedSessionId) {
        const open = sesiList.find((s) => s.status === 'DIBUKA') || sesiList[0];
        if (open) setSelectedSessionId(open.sesi_id);
      }
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInitial();
  }, [preselectedSessionId]);

  async function loadSessionAttendance(sesiId: string) {
    if (!sesiId) {
      setExistingRecords([]);
      return;
    }
    try {
      const recs = await apiRequest<AbsensiRecord[]>(`/absensi/session/${sesiId}`);
      setExistingRecords(recs);
    } catch {
      setExistingRecords([]);
    }
  }

  useEffect(() => {
    if (selectedSessionId) {
      loadSessionAttendance(selectedSessionId);
      setDraftStatuses({});
      setDraftNotes({});
    }
  }, [selectedSessionId]);

  const currentSession = useMemo(
    () => sessions.find((s) => s.sesi_id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  const existingMap = useMemo(() => {
    return new Map(existingRecords.map((r) => [r.siswa_id, r]));
  }, [existingRecords]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q)
      );
    });
  }, [students, search]);

  function handleSelectAllHadir() {
    if (!currentSession || currentSession.status !== 'DIBUKA') return;
    const next: Record<string, AttendanceCode | ''> = { ...draftStatuses };
    for (const s of filteredStudents) {
      if (!existingMap.has(s.siswa_id)) {
        next[s.siswa_id] = 'H';
      }
    }
    setDraftStatuses(next);
  }

  function handleResetDrafts() {
    setDraftStatuses({});
    setDraftNotes({});
  }

  async function handleSaveManual() {
    if (!currentSession) return;
    if (currentSession.status !== 'DIBUKA') {
      swalAlert.warning('Sesi Tidak Terbuka', 'Buka sesi terlebih dahulu di menu Sesi Absensi.');
      return;
    }

    const entries = Object.entries(draftStatuses)
      .filter(([siswaId, status]) => Boolean(status) && !existingMap.has(siswaId))
      .map(([siswa_id, status]) => ({
        siswa_id,
        status,
        keterangan: draftNotes[siswa_id] || '',
      }));

    if (entries.length === 0) {
      swalAlert.warning('Belum Ada Pilihan', 'Pilih status kehadiran untuk siswa yang belum tercatat.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ savedCount: number; skippedCount: number }>(
        '/absensi/manual',
        {
          method: 'POST',
          body: JSON.stringify({
            sesi_id: currentSession.sesi_id,
            entries,
          }),
        }
      );
      await loadSessionAttendance(currentSession.sesi_id);
      setDraftStatuses({});
      setDraftNotes({});
      swalAlert.success(
        'Absensi Tersimpan',
        `${res.savedCount} catatan kehadiran baru berhasil disimpan.`
      );
    } catch (err) {
      swalAlert.error('Gagal Menyimpan', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function handleCorrectAttendance(rec: AbsensiRecord) {
    const { value: formValues } = await Swal.fire({
      title: `Koreksi Absensi · ${rec.siswa_nama}`,
      html: `
        <div style="text-align:left; font-size:14px;">
          <label style="display:block; margin-bottom:4px; font-weight:600;">Status Baru</label>
          <select id="swal-status" class="swal2-input" style="margin:0 0 12px 0; width:100%;">
            <option value="H" ${rec.status === 'H' ? 'selected' : ''}>H — Hadir</option>
            <option value="T" ${rec.status === 'T' ? 'selected' : ''}>T — Terlambat</option>
            <option value="I" ${rec.status === 'I' ? 'selected' : ''}>I — Izin</option>
            <option value="S" ${rec.status === 'S' ? 'selected' : ''}>S — Sakit</option>
            <option value="A" ${rec.status === 'A' ? 'selected' : ''}>A — Alpa</option>
          </select>
          <label style="display:block; margin-bottom:4px; font-weight:600;">Alasan Perubahan (Wajib)</label>
          <input id="swal-alasan" class="swal2-input" style="margin:0; width:100%;" placeholder="Contoh: Surat izin diterima terlambat" />
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Simpan Koreksi',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#1D4ED8',
      preConfirm: () => {
        const status = (document.getElementById('swal-status') as HTMLSelectElement).value;
        const alasan = (document.getElementById('swal-alasan') as HTMLInputElement).value.trim();
        if (alasan.length < 3) {
          Swal.showValidationMessage('Alasan perubahan wajib diisi minimal 3 karakter.');
          return false;
        }
        return { status, alasan };
      },
    });

    if (!formValues) return;
    try {
      await apiRequest(`/absensi/${rec.absensi_id}`, {
        method: 'PUT',
        body: JSON.stringify(formValues),
      });
      await loadSessionAttendance(rec.sesi_id);
      swalAlert.success('Koreksi Tersimpan', 'Perubahan tercatat di LOG_AKTIVITAS.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="space-y-5">
      {/* Session Selector & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 max-w-lg">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Pilih Sesi Pertemuan
            </label>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {sessions.length === 0 && <option value="">Belum ada sesi latihan</option>}
              {sessions.map((s) => (
                <option key={s.sesi_id} value={s.sesi_id}>
                  [{s.status}] {formatIndonesianDate(s.tanggal)} — {s.keterangan}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari siswa..."
                className="pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={handleSelectAllHadir}
              disabled={!currentSession || currentSession.status !== 'DIBUKA'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4" />
              Pilih Semua Hadir
            </button>
            <button
              type="button"
              onClick={handleResetDrafts}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Pilihan
            </button>
            <button
              type="button"
              onClick={handleSaveManual}
              disabled={saving || !currentSession || currentSession.status !== 'DIBUKA'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Absensi'}
            </button>
          </div>
        </div>

        {currentSession && currentSession.status !== 'DIBUKA' && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Sesi ini berstatus <strong>{currentSession.status}</strong>. Pencatatan absensi baru
            dinonaktifkan; Anda masih dapat melakukan koreksi pada catatan yang sudah ada dengan
            alasan audit.
          </div>
        )}
      </div>

      {/* Attendance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar siswa...</div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada siswa aktif yang sesuai pencarian.
          </div>
        ) : (
          <>
            {/* Smartphone Touch-Friendly Attendance Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredStudents.map((s, idx) => {
                const existing = existingMap.get(s.siswa_id);
                const draftStatus = draftStatuses[s.siswa_id] || '';
                const isSessionOpen = currentSession?.status === 'DIBUKA';

                return (
                  <div key={s.siswa_id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900">
                          {idx + 1}. {s.nama}
                        </p>
                        <p className="font-mono text-xs text-slate-500 mt-0.5">
                          {s.nis} · Kelas {s.kelas}
                        </p>
                      </div>
                      {existing && (
                        <button
                          type="button"
                          onClick={() => handleCorrectAttendance(existing)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-blue-200 bg-blue-50 text-blue-700 shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Koreksi
                        </button>
                      )}
                    </div>

                    {existing ? (
                      <div className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                        <span className={`font-semibold ${STATUS_META[existing.status].textClass}`}>
                          {existing.status} — {STATUS_META[existing.status].label}
                        </span>
                        <span className="font-mono text-slate-500">{existing.metode}</span>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-5 gap-1.5">
                          {STATUS_CODES.map((code) => {
                            const selected = draftStatus === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                disabled={!isSessionOpen}
                                onClick={() =>
                                  setDraftStatuses((prev) => ({
                                    ...prev,
                                    [s.siswa_id]: selected ? '' : code,
                                  }))
                                }
                                className={`min-h-[44px] rounded-lg text-xs font-bold border transition-colors ${
                                  selected
                                    ? `${STATUS_META[code].bgClass} ${STATUS_META[code].textClass}`
                                    : 'bg-white border-slate-200 text-slate-700'
                                } disabled:opacity-40`}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          disabled={!isSessionOpen}
                          value={draftNotes[s.siswa_id] || ''}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({
                              ...prev,
                              [s.siswa_id]: e.target.value,
                            }))
                          }
                          placeholder="Keterangan opsional..."
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Attendance Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-3">No</th>
                    <th className="text-left font-semibold px-4 py-3">Nama Siswa</th>
                    <th className="text-left font-semibold px-4 py-3">Kelas</th>
                    <th className="text-left font-semibold px-4 py-3">Status Kehadiran</th>
                    <th className="text-left font-semibold px-4 py-3">Keterangan</th>
                    <th className="text-right font-semibold px-4 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((s, idx) => {
                    const existing = existingMap.get(s.siswa_id);
                    const draftStatus = draftStatuses[s.siswa_id] || '';
                    const isSessionOpen = currentSession?.status === 'DIBUKA';

                    return (
                      <tr key={s.siswa_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{s.nama}</p>
                          <p className="font-mono text-xs text-slate-500">{s.nis}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{s.kelas}</td>
                        <td className="px-4 py-3">
                          {existing ? (
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold text-xs ${
                                  STATUS_META[existing.status].textClass
                                }`}
                              >
                                {existing.status} — {STATUS_META[existing.status].label}
                              </span>
                              <span className="text-xs font-mono text-slate-400">
                                ({existing.metode})
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1">
                              {STATUS_CODES.map((code) => {
                                const selected = draftStatus === code;
                                return (
                                  <button
                                    key={code}
                                    type="button"
                                    disabled={!isSessionOpen}
                                    onClick={() =>
                                      setDraftStatuses((prev) => ({
                                        ...prev,
                                        [s.siswa_id]: selected ? '' : code,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                                      selected
                                        ? `${STATUS_META[code].bgClass} ${STATUS_META[code].textClass}`
                                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                    } disabled:opacity-40`}
                                    title={STATUS_META[code].label}
                                  >
                                    {code}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {existing ? (
                            <span className="text-xs text-slate-600">
                              {existing.keterangan || '-'}
                            </span>
                          ) : (
                            <input
                              type="text"
                              disabled={!isSessionOpen}
                              value={draftNotes[s.siswa_id] || ''}
                              onChange={(e) =>
                                setDraftNotes((prev) => ({
                                  ...prev,
                                  [s.siswa_id]: e.target.value,
                                }))
                              }
                              placeholder="Catatan opsional..."
                              className="w-full min-w-[160px] px-2.5 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                            />
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {existing ? (
                            <button
                              type="button"
                              onClick={() => handleCorrectAttendance(existing)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Koreksi
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Belum tercatat</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
