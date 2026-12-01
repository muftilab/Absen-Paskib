import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, CreditCard, Percent } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatIndonesianDate, STATUS_META } from '../lib/formatters';
import type { SiswaDashboardData, SystemStatus } from '../types';
import { QrCardModal, QrImage } from '../components/QrCodeView';

export function SiswaDashboard({
  systemSettings,
}: {
  systemSettings: SystemStatus['settings'];
}) {
  const [data, setData] = useState<SiswaDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCardModal, setShowCardModal] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<SiswaDashboardData>('/dashboard/siswa')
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
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 rounded-xl bg-white border border-slate-200 text-sm text-slate-600">
        Profil siswa tidak ditemukan.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Split: Identity + QR Code */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-blue-700">
              Kartu Kehadiran Anggota · {systemSettings.nama_ekskul}
            </p>
            <h2 className="font-display font-bold text-2xl text-slate-900 mt-1">
              {data.siswa.nama}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              NIS <span className="font-mono font-medium">{data.siswa.nis}</span> · Kelas{' '}
              <span className="font-semibold text-slate-900">{data.siswa.kelas}</span> ·{' '}
              {data.siswa.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-slate-100">
            <div>
              <span className="text-xs text-slate-500">Total Pertemuan</span>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-900 mt-0.5">
                {data.totalPertemuan}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Hadir / Terlambat</span>
              <p className="font-mono tabular-nums text-xl font-bold text-emerald-700 mt-0.5">
                {data.statusCounts.H} / {data.statusCounts.T}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Izin / Sakit / Alpa</span>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-800 mt-0.5">
                {data.statusCounts.I} / {data.statusCounts.S} / {data.statusCounts.A}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Percent className="w-3.5 h-3.5 text-blue-700" />
                Kehadiran
              </span>
              <p className="font-mono tabular-nums text-xl font-bold text-blue-700 mt-0.5">
                {data.statusCounts.persentase}%
              </p>
            </div>
          </div>
        </div>

        {/* Personal QR Code Box */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center text-center">
          <QrImage token={data.siswa.qr_token} size={156} />
          <p className="text-xs font-mono text-slate-500 mt-3">{data.siswa.qr_token}</p>
          <p className="text-xs text-slate-600 mt-1">
            Tunjukkan QR ini ke pembina saat sesi latihan dibuka.
          </p>
          <button
            type="button"
            onClick={() => setShowCardModal(true)}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" />
            Lihat & Cetak Kartu QR
          </button>
        </div>
      </div>

      {/* History & Schedule */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <h3 className="font-display font-semibold text-base text-slate-900">
              Riwayat Kehadiran Pribadi
            </h3>
          </div>
          {data.riwayatAbsensi.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada riwayat kehadiran Anda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Tanggal</th>
                    <th className="text-left font-semibold px-4 py-2.5">Waktu</th>
                    <th className="text-left font-semibold px-4 py-2.5">Status</th>
                    <th className="text-left font-semibold px-4 py-2.5">Metode</th>
                    <th className="text-left font-semibold px-4 py-2.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.riwayatAbsensi.map((r) => {
                    const meta = STATUS_META[r.status];
                    return (
                      <tr key={r.absensi_id}>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-800">
                          {formatIndonesianDate(r.tanggal)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                          {r.waktu}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`font-semibold text-xs ${meta.textClass}`}>
                            {r.status} — {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                          {r.metode}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{r.keterangan || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-blue-700" />
            <h3 className="font-display font-semibold text-base text-slate-900">
              Jadwal Latihan
            </h3>
          </div>
          {data.jadwalLatihan.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Belum ada jadwal latihan aktif.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.jadwalLatihan.map((j) => (
                <div key={j.jadwal_id} className="px-5 py-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">{j.hari}</span>
                    <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                      {j.jam_mulai} - {j.jam_selesai}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{j.lokasi}</p>
                  {j.keterangan && (
                    <p className="text-xs text-slate-500 mt-1">{j.keterangan}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showCardModal && (
        <QrCardModal
          siswa={data.siswa}
          schoolName={systemSettings.nama_sekolah}
          ekskulName={systemSettings.nama_ekskul}
          onClose={() => setShowCardModal(false)}
        />
      )}
    </div>
  );
}
