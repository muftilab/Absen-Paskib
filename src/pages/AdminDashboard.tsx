import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  GraduationCap,
  Network,
  Percent,
  Printer,
  ScanBarcode,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatIndonesianDate, STATUS_META } from '../lib/formatters';
import type { AdminDashboardData } from '../types';
import {
  MonthlyTrendChart,
  StatusDistributionChart,
} from '../components/AttendanceCharts';
import type { NavRouteId } from '../components/LayoutShell';

export function AdminDashboard({
  onNavigate,
}: {
  onNavigate: (route: NavRouteId) => void;
}) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<AdminDashboardData>('/dashboard/admin')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
        {error || 'Data dashboard tidak tersedia.'}
      </div>
    );
  }

  const kpis = [
    {
      label: 'Siswa Aktif',
      value: data.totalSiswaAktif,
      sub: 'Anggota terdaftar',
      icon: GraduationCap,
      accent: 'text-blue-700',
    },
    {
      label: 'Pembina Aktif',
      value: data.totalPembinaAktif,
      sub: 'Pengampu kegiatan',
      icon: UserCheck,
      accent: 'text-slate-700',
    },
    {
      label: 'Total Pertemuan',
      value: data.totalPertemuan,
      sub: 'Sesi latihan tercatat',
      icon: CalendarCheck,
      accent: 'text-blue-700',
    },
    {
      label: 'Total Kehadiran',
      value: data.totalKehadiran,
      sub: `H (${data.statusCounts.H}) + T (${data.statusCounts.T})`,
      icon: CheckCircle2,
      accent: 'text-emerald-700',
    },
    {
      label: 'Persentase Hadir',
      value: `${data.persentaseKehadiran}%`,
      sub: `Dari ${data.statusCounts.total} catatan`,
      icon: Percent,
      accent: 'text-emerald-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{item.label}</span>
                <Icon className={`w-4 h-4 ${item.accent}`} />
              </div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-slate-900 mt-3">
                {item.value}
              </p>
              <p className="text-xs text-slate-500 mt-1">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Status Breakdown Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <span className="font-medium text-slate-700">Ringkasan Status:</span>
          {(['H', 'T', 'I', 'S', 'A'] as const).map((code) => (
            <span key={code} className="inline-flex items-center gap-1.5">
              <span className={`font-semibold ${STATUS_META[code].textClass}`}>
                {STATUS_META[code].label} ({code})
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {data.statusCounts[code]}
              </span>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('scan-barcode-paskib')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1B36] hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            Scan Barcode
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cetak-barcode')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-blue-700" />
            Cetak Barcode
          </button>
          <button
            type="button"
            onClick={() => onNavigate('struktur-organisasi')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Network className="w-3.5 h-3.5 text-emerald-700" />
            Struktur Organisasi
          </button>
          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className="min-h-[38px] px-2 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            Laporan →
          </button>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Grafik Kehadiran Bulanan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan jumlah hadir, izin/sakit, dan alpa per bulan
              </p>
            </div>
          </div>
          <MonthlyTrendChart data={data.monthlyTrend} />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Distribusi Status
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Proporsi keseluruhan status H, T, I, S, dan A
            </p>
          </div>
          <StatusDistributionChart stats={data.statusCounts} />
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recent Attendance Activity */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Aktivitas Absensi Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('rekap')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Lihat Semua
            </button>
          </div>

          {data.aktivitasTerbaru.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada aktivitas absensi yang tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Siswa</th>
                    <th className="text-left font-semibold px-4 py-2.5">Kelas</th>
                    <th className="text-left font-semibold px-4 py-2.5">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-2.5">Status</th>
                    <th className="text-left font-semibold px-4 py-2.5">Metode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.aktivitasTerbaru.map((row) => {
                    const meta = STATUS_META[row.status];
                    return (
                      <tr key={row.absensi_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {row.siswa_nama}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{row.siswa_kelas}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                          {formatIndonesianDate(row.tanggal)} · {row.waktu}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`font-semibold text-xs ${meta.textClass}`}>
                            {row.status} — {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                          {row.metode}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Low Attendance Warning List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="font-display font-semibold text-base text-slate-900">
                Siswa Kehadiran Rendah (&lt;75%)
              </h2>
            </div>
          </div>

          {data.siswaKehadiranRendah.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Semua siswa aktif memiliki tingkat kehadiran ≥ 75% atau belum ada riwayat pertemuan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Nama</th>
                    <th className="text-left font-semibold px-4 py-2.5">Kelas</th>
                    <th className="text-right font-semibold px-4 py-2.5">Alpa</th>
                    <th className="text-right font-semibold px-4 py-2.5">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.siswaKehadiranRendah.map((st) => (
                    <tr key={st.siswa_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{st.nama}</td>
                      <td className="px-4 py-2.5 text-slate-600">{st.kelas}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700 font-semibold">
                        {st.A}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-amber-700">
                        {st.persentase}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
