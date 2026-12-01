import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import {
  exportSummaryToExcel,
  exportSummaryToPdf,
  getTodayJakartaYmd,
} from '../lib/formatters';
import type {
  AbsensiRecord,
  AttendanceStats,
  SiswaRecord,
  StudentSummaryRow,
  SystemStatus,
} from '../types';

interface SummaryResponse {
  stats: AttendanceStats;
  studentSummaries: StudentSummaryRow[];
  records: AbsensiRecord[];
}

export function LaporanPage({
  systemSettings,
}: {
  systemSettings: SystemStatus['settings'];
}) {
  const today = getTodayJakartaYmd();
  const [reportScope, setReportScope] = useState<'ALL' | 'STUDENT'>('ALL');
  const [startDate, setStartDate] = useState(`${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(today);
  const [kelasFilter, setKelasFilter] = useState('');
  const [selectedSiswaId, setSelectedSiswaId] = useState('');

  const [siswaList, setSiswaList] = useState<SiswaRecord[]>([]);
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<SiswaRecord[]>('/siswa')
      .then((list) => {
        setSiswaList(list);
        if (list[0]) setSelectedSiswaId(list[0].siswa_id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (reportScope === 'ALL' && kelasFilter) params.set('kelas', kelasFilter);
    if (reportScope === 'STUDENT' && selectedSiswaId) {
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
  }, [startDate, endDate, kelasFilter, reportScope, selectedSiswaId]);

  const kelasOptions = useMemo(
    () => Array.from(new Set(siswaList.map((s) => s.kelas))).sort(),
    [siswaList]
  );

  const periodLabel = `${startDate || 'Awal'} s.d. ${endDate || 'Sekarang'}`;

  function handleExportPdf() {
    if (!data) return;
    exportSummaryToPdf({
      fileName: `Laporan_EKS_ABSEN_${startDate}_${endDate}`,
      schoolName: systemSettings.nama_sekolah,
      ekskulName: systemSettings.nama_ekskul,
      periodLabel,
      stats: data.stats,
      studentSummaries: data.studentSummaries,
      records: data.records,
      mode: reportScope,
    });
    swalAlert.success('PDF Dihasilkan', 'File laporan PDF berhasil diunduh.');
  }

  function handleExportExcel() {
    if (!data) return;
    exportSummaryToExcel({
      fileName: `Laporan_EKS_ABSEN_${startDate}_${endDate}`,
      schoolName: systemSettings.nama_sekolah,
      ekskulName: systemSettings.nama_ekskul,
      periodLabel,
      studentSummaries: data.studentSummaries,
      records: data.records,
    });
    swalAlert.success('Excel Dihasilkan', 'File laporan .xlsx berhasil diunduh.');
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Ekspor &amp; Cetak Laporan Kehadiran
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh laporan resmi dalam format PDF (siap cetak) atau Excel (.xlsx) berdasarkan
              periode dan anggota.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || !data}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Ekspor Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={loading || !data}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              Cetak PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Jenis Laporan
            </label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setReportScope('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  reportScope === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Seluruh Anggota
              </button>
              <button
                type="button"
                onClick={() => setReportScope('STUDENT')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  reportScope === 'STUDENT'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Per Siswa
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
            />
          </div>

          {reportScope === 'ALL' ? (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Filter Kelas
              </label>
              <select
                value={kelasFilter}
                onChange={(e) => setKelasFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Semua Kelas</option>
                {kelasOptions.map((k) => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="min-w-[220px]">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Pilih Siswa
              </label>
              <select
                value={selectedSiswaId}
                onChange={(e) => setSelectedSiswaId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
              >
                {siswaList.map((s) => (
                  <option key={s.siswa_id} value={s.siswa_id}>
                    {s.nama} ({s.kelas})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Preview Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900">
              Pratinjau Laporan ({periodLabel})
            </h3>
            {data && (
              <p className="text-xs text-slate-500 mt-0.5">
                Total Catatan: {data.stats.total} · Persentase Kehadiran Keseluruhan:{' '}
                <span className="font-mono font-semibold text-emerald-700">
                  {data.stats.persentase}%
                </span>
              </p>
            )}
          </div>
        </div>

        {loading || !data ? (
          <div className="p-8 text-center text-sm text-slate-500">Menyiapkan pratinjau...</div>
        ) : data.studentSummaries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada data pada rentang periode yang dipilih.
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
                  <tr key={s.siswa_id}>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                      {s.nis}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.nama}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.kelas}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">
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
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-700">
                      {s.A}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{s.total}</td>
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
    </div>
  );
}
