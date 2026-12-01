import { useEffect, useMemo, useState } from 'react';
import { apiRequest, swalAlert } from '../lib/api';
import {
  formatIndonesianDate,
  getTodayJakartaYmd,
  STATUS_META,
} from '../lib/formatters';
import type {
  AbsensiRecord,
  AttendanceStats,
  MonthlyChartPoint,
  SafeUser,
  SiswaRecord,
  StudentSummaryRow,
} from '../types';
import { MonthlyTrendChart } from '../components/AttendanceCharts';

type RekapMode = 'HARIAN' | 'MINGGUAN' | 'BULANAN' | 'PER_SISWA' | 'SEMUA';

interface SummaryResponse {
  stats: AttendanceStats;
  monthlyTrend: MonthlyChartPoint[];
  studentSummaries: StudentSummaryRow[];
  records: AbsensiRecord[];
}

function getRelativeDate(offsetDays: number): string {
  const dt = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

export function RekapPage({ user }: { user: SafeUser }) {
  const isSiswa = user.role === 'SISWA';
  const [mode, setMode] = useState<RekapMode>(isSiswa ? 'PER_SISWA' : 'SEMUA');
  const [selectedDate, setSelectedDate] = useState(getTodayJakartaYmd());
  const [selectedMonth, setSelectedMonth] = useState(getTodayJakartaYmd().slice(0, 7));
  const [kelasFilter, setKelasFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedSiswaId, setSelectedSiswaId] = useState('');

  const [siswaOptions, setSiswaOptions] = useState<SiswaRecord[]>([]);
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSiswa) {
      apiRequest<SiswaRecord[]>('/siswa')
        .then((list) => {
          setSiswaOptions(list);
          if (list[0]) setSelectedSiswaId(list[0].siswa_id);
        })
        .catch(() => {});
    }
  }, [isSiswa]);

  const dateRange = useMemo(() => {
    if (mode === 'HARIAN') {
      return { startDate: selectedDate, endDate: selectedDate };
    }
    if (mode === 'MINGGUAN') {
      return { startDate: getRelativeDate(-6), endDate: getTodayJakartaYmd() };
    }
    if (mode === 'BULANAN' && selectedMonth) {
      return {
        startDate: `${selectedMonth}-01`,
        endDate: `${selectedMonth}-31`,
      };
    }
    return { startDate: '', endDate: '' };
  }, [mode, selectedDate, selectedMonth]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (dateRange.startDate) params.set('startDate', dateRange.startDate);
    if (dateRange.endDate) params.set('endDate', dateRange.endDate);
    if (!isSiswa && kelasFilter) params.set('kelas', kelasFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (!isSiswa && mode === 'PER_SISWA' && selectedSiswaId) {
      params.set('siswa_id', selectedSiswaId);
    }

    apiRequest<SummaryResponse>(`/laporan/summary?${params.toString()}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dateRange, kelasFilter, statusFilter, mode, selectedSiswaId, isSiswa]);

  const kelasList = useMemo(
    () => Array.from(new Set(siswaOptions.map((s) => s.kelas))).sort(),
    [siswaOptions]
  );

  const tabs: Array<{ id: RekapMode; label: string }> = isSiswa
    ? [
        { id: 'PER_SISWA', label: 'Semua Riwayat' },
        { id: 'BULANAN', label: 'Rekap Bulanan' },
        { id: 'MINGGUAN', label: 'Mingguan' },
        { id: 'HARIAN', label: 'Harian' },
      ]
    : [
        { id: 'SEMUA', label: 'Seluruh Anggota' },
        { id: 'HARIAN', label: 'Rekap Harian' },
        { id: 'MINGGUAN', label: 'Rekap Mingguan' },
        { id: 'BULANAN', label: 'Rekap Bulanan' },
        { id: 'PER_SISWA', label: 'Per Siswa' },
      ];

  return (
    <div className="space-y-5">
      {/* Mode Tabs & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {mode === 'HARIAN' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
              />
            </div>
          )}

          {mode === 'BULANAN' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bulan</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
              />
            </div>
          )}

          {!isSiswa && mode === 'PER_SISWA' && (
            <div className="min-w-[220px]">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Pilih Siswa
              </label>
              <select
                value={selectedSiswaId}
                onChange={(e) => setSelectedSiswaId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                {siswaOptions.map((s) => (
                  <option key={s.siswa_id} value={s.siswa_id}>
                    {s.nama} ({s.kelas})
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isSiswa && mode !== 'PER_SISWA' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Kelas</label>
              <select
                value={kelasFilter}
                onChange={(e) => setKelasFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Semua Kelas</option>
                {kelasList.map((k) => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Semua Status</option>
              <option value="H">H — Hadir</option>
              <option value="T">T — Terlambat</option>
              <option value="I">I — Izin</option>
              <option value="S">S — Sakit</option>
              <option value="A">A — Alpa</option>
            </select>
          </div>
        </div>
      </div>

      {loading || !data ? (
        <div className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          Menghitung rekapitulasi kehadiran...
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {(['H', 'T', 'I', 'S', 'A'] as const).map((code) => (
              <div
                key={code}
                className="bg-white border border-slate-200 rounded-xl p-4"
              >
                <span className={`text-xs font-semibold ${STATUS_META[code].textClass}`}>
                  {STATUS_META[code].label} ({code})
                </span>
                <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
                  {data.stats[code]}
                </p>
              </div>
            ))}
            <div className="bg-[#0B1B36] text-white rounded-xl p-4">
              <span className="text-xs text-blue-200 font-medium">Persentase Hadir</span>
              <p className="font-mono tabular-nums text-2xl font-bold text-emerald-300 mt-2">
                {data.stats.persentase}%
              </p>
            </div>
          </div>

          {!isSiswa && mode !== 'HARIAN' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
                Tren Kehadiran
              </h3>
              <MonthlyTrendChart data={data.monthlyTrend} />
            </div>
          )}

          {/* Student Summary Table */}
          {!isSiswa && mode !== 'HARIAN' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display font-semibold text-base text-slate-900">
                  Rekapitulasi Persentase per Anggota
                </h3>
                <span className="text-xs text-slate-500">
                  Rumus: (H + T) / (H + I + S + A + T) × 100%
                </span>
              </div>
              {data.studentSummaries.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Tidak ada data siswa.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left font-semibold px-4 py-3">NIS</th>
                        <th className="text-left font-semibold px-4 py-3">Nama Siswa</th>
                        <th className="text-left font-semibold px-4 py-3">Kelas</th>
                        <th className="text-right font-semibold px-3 py-3">H</th>
                        <th className="text-right font-semibold px-3 py-3">T</th>
                        <th className="text-right font-semibold px-3 py-3">I</th>
                        <th className="text-right font-semibold px-3 py-3">S</th>
                        <th className="text-right font-semibold px-3 py-3">A</th>
                        <th className="text-right font-semibold px-4 py-3">Total</th>
                        <th className="text-right font-semibold px-4 py-3">% Hadir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.studentSummaries.map((s) => (
                        <tr key={s.siswa_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                            {s.nis}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{s.nama}</td>
                          <td className="px-4 py-2.5 text-slate-600">{s.kelas}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                            {s.H}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                            {s.T}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-blue-700">
                            {s.I}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-700">
                            {s.S}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-700 font-semibold">
                            {s.A}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                            {s.total}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                            {s.persentase}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Detailed Attendance Log */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-slate-900">
                Rincian Catatan Kehadiran ({data.records.length})
              </h3>
            </div>
            {data.records.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada catatan absensi pada filter periode ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left font-semibold px-4 py-2.5">Tanggal</th>
                      <th className="text-left font-semibold px-4 py-2.5">Waktu</th>
                      <th className="text-left font-semibold px-4 py-2.5">Nama Siswa</th>
                      <th className="text-left font-semibold px-4 py-2.5">Kelas</th>
                      <th className="text-left font-semibold px-4 py-2.5">Status</th>
                      <th className="text-left font-semibold px-4 py-2.5">Metode</th>
                      <th className="text-left font-semibold px-4 py-2.5">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.records.map((r) => (
                      <tr key={r.absensi_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-800">
                          {formatIndonesianDate(r.tanggal)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                          {r.waktu}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {r.siswa_nama}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{r.siswa_kelas}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`text-xs font-semibold ${
                              STATUS_META[r.status].textClass
                            }`}
                          >
                            {r.status} — {STATUS_META[r.status].label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                          {r.metode}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {r.keterangan || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
