import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  ClipboardList,
  GraduationCap,
  Network,
  Play,
  Printer,
  QrCode,
  ScanBarcode,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatIndonesianDate } from '../lib/formatters';
import type { PembinaDashboardData } from '../types';
import type { NavRouteId } from '../components/LayoutShell';
import {
  MonthlyTrendChart,
  StatusDistributionChart,
} from '../components/AttendanceCharts';

export function PembinaDashboard({
  onNavigate,
}: {
  onNavigate: (route: NavRouteId) => void;
}) {
  const [data, setData] = useState<PembinaDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest<PembinaDashboardData>('/dashboard/pembina')
      .then((res) => {
        if (active) setData(res);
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
        <div className="grid sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 rounded-xl bg-white border border-slate-200 text-sm text-slate-600">
        Gagal memuat ringkasan dashboard pembina.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quick Action Banner */}
      <div className="bg-[#0B1B36] text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-medium text-emerald-300">
            {data.sesiAktif
              ? `Sesi Terbuka: ${formatIndonesianDate(data.sesiAktif.tanggal)} · ${data.sesiAktif.sudah_absen || 0}/${data.sesiAktif.total_siswa_aktif || 0} siswa`
              : 'Belum ada sesi absensi yang sedang dibuka'}
          </p>
          <h2 className="font-display font-bold text-xl sm:text-2xl mt-1">
            Mulai Pencatatan Kehadiran Latihan
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Gunakan pemindaian QR Code untuk absensi cepat atau input manual per anggota.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('sesi')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Mulai / Kelola Sesi
          </button>
          <button
            type="button"
            onClick={() => onNavigate('absensi-manual')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <CheckSquare className="w-4 h-4" />
            Absensi Manual
          </button>
          <button
            type="button"
            onClick={() => onNavigate('absensi-qr')}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            Scan QR Code
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scan-barcode-paskib')}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#0B1B36] hover:bg-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <ScanBarcode className="w-4 h-4 text-emerald-700" />
            Scan Barcode Paskib
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cetak-barcode')}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Barcode
          </button>
          <button
            type="button"
            onClick={() => onNavigate('struktur-organisasi')}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Network className="w-4 h-4" />
            Struktur
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Anggota Aktif</span>
            <GraduationCap className="w-4 h-4 text-blue-700" />
          </div>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-3">
            {data.totalAnggotaAktif}
          </p>
          <p className="text-xs text-slate-500 mt-1">Siswa siap diabsen</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Jadwal Latihan Aktif</span>
            <CalendarDays className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-3">
            {data.jadwalLatihan.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {data.jadwalLatihan[0]
              ? `${data.jadwalLatihan[0].hari}, ${data.jadwalLatihan[0].jam_mulai}`
              : 'Belum ada jadwal'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Pertemuan Terakhir</span>
            <ClipboardList className="w-4 h-4 text-blue-700" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-3">
            {data.pertemuanTerakhir ? formatIndonesianDate(data.pertemuanTerakhir.tanggal) : '-'}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {data.pertemuanTerakhir
              ? `${data.pertemuanTerakhir.status} · ${data.pertemuanTerakhir.sudah_absen || 0} tercatat`
              : 'Belum ada pertemuan'}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
            Statistik Kehadiran Anggota per Bulan
          </h3>
          <MonthlyTrendChart data={data.monthlyTrend} />
        </div>
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
            Komposisi Status Kehadiran
          </h3>
          <StatusDistributionChart stats={data.statusCounts} />
        </div>
      </div>

      {/* Schedules & Recent Sessions */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900">
              Jadwal Latihan
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('jadwal')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Kelola
            </button>
          </div>
          {data.jadwalLatihan.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 text-center">Belum ada jadwal aktif.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.jadwalLatihan.map((j) => (
                <div key={j.jadwal_id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">{j.hari}</span>
                    <span className="font-mono text-xs text-blue-700 font-medium tabular-nums">
                      {j.jam_mulai} - {j.jam_selesai}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {j.lokasi} · {j.keterangan}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-slate-900">
              Riwayat Sesi Absensi
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('sesi')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Semua Sesi
            </button>
          </div>
          {data.riwayatSesi.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 text-center">Belum ada sesi absensi.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-2.5">Keterangan</th>
                    <th className="text-left font-semibold px-4 py-2.5">Status</th>
                    <th className="text-right font-semibold px-4 py-2.5">Diabsen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.riwayatSesi.map((s) => (
                    <tr key={s.sesi_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700 tabular-nums">
                        {formatIndonesianDate(s.tanggal)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-800">{s.keterangan}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`text-xs font-semibold ${
                            s.status === 'DIBUKA'
                              ? 'text-emerald-700'
                              : s.status === 'DITUTUP'
                              ? 'text-slate-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-slate-800">
                        {s.sudah_absen || 0}/{s.total_siswa_aktif || 0}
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
