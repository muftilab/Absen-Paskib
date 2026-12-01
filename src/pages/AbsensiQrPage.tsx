import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle2, QrCode, Send, XCircle } from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import { formatIndonesianDate } from '../lib/formatters';
import type { AbsensiRecord, SesiAbsensiRecord } from '../types';

export function AbsensiQrPage({
  preselectedSessionId,
}: {
  preselectedSessionId?: string;
}) {
  const [sessions, setSessions] = useState<SesiAbsensiRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(preselectedSessionId || '');
  const [scannedList, setScannedList] = useState<AbsensiRecord[]>([]);
  const [manualToken, setManualToken] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const cooldownRef = useRef<{ token: string; time: number }>({ token: '', time: 0 });
  const sessionIdRef = useRef(selectedSessionId);
  sessionIdRef.current = selectedSessionId;

  useEffect(() => {
    apiRequest<SesiAbsensiRecord[]>('/sesi').then((list) => {
      setSessions(list);
      if (preselectedSessionId && list.some((s) => s.sesi_id === preselectedSessionId)) {
        setSelectedSessionId(preselectedSessionId);
      } else {
        const open = list.find((s) => s.status === 'DIBUKA') || list[0];
        if (open) setSelectedSessionId(open.sesi_id);
      }
    });

    Html5Qrcode.getCameras()
      .then((devices) => {
        const mapped = devices.map((d) => ({
          id: d.id,
          label: d.label || `Kamera ${d.id.slice(0, 6)}`,
        }));
        setCameras(mapped);
        const back = mapped.find((c) => /back|rear|belakang|environment/i.test(c.label));
        if (back) setSelectedCameraId(back.id);
        else if (mapped[0]) setSelectedCameraId(mapped[0].id);
      })
      .catch(() => {});

    return () => {
      stopScanner();
    };
  }, [preselectedSessionId]);

  async function loadScanned(sesiId: string) {
    if (!sesiId) {
      setScannedList([]);
      return;
    }
    try {
      const list = await apiRequest<AbsensiRecord[]>(`/absensi/session/${sesiId}`);
      setScannedList(list.slice().reverse());
    } catch {
      setScannedList([]);
    }
  }

  useEffect(() => {
    if (selectedSessionId) {
      loadScanned(selectedSessionId);
    }
  }, [selectedSessionId]);

  const currentSession = useMemo(
    () => sessions.find((s) => s.sesi_id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  async function submitQrToken(token: string) {
    const clean = token.trim();
    const activeSessionId = sessionIdRef.current;
    if (!clean || !activeSessionId) return;

    const now = Date.now();
    if (cooldownRef.current.token === clean && now - cooldownRef.current.time < 2500) {
      return;
    }
    cooldownRef.current = { token: clean, time: now };

    try {
      const rec = await apiRequest<AbsensiRecord>('/absensi/scan-qr', {
        method: 'POST',
        body: JSON.stringify({
          qr_token: clean,
          sesi_id: activeSessionId,
        }),
      });
      setLastFeedback({
        type: 'success',
        message: `Hadir tercatat: ${rec.siswa_nama} (${rec.siswa_kelas}) · ${rec.waktu}`,
      });
      await loadScanned(activeSessionId);
      swalAlert.success(
        'Absensi QR Berhasil',
        `${rec.siswa_nama} — Kelas ${rec.siswa_kelas} tercatat HADIR.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'QR Code gagal diproses.';
      setLastFeedback({ type: 'error', message: msg });
      swalAlert.error('Pemindaian Ditolak', msg);
    }
  }

  async function startScanner() {
    if (!currentSession || currentSession.status !== 'DIBUKA') {
      swalAlert.warning('Sesi Belum Dibuka', 'Buka sesi absensi terlebih dahulu sebelum memindai QR.');
      return;
    }

    try {
      const qr = new Html5Qrcode('eks-qr-reader');
      scannerRef.current = qr;
      const cameraConfig = selectedCameraId
        ? selectedCameraId
        : { facingMode: 'environment' };

      await qr.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          submitQrToken(decodedText);
        },
        () => {}
      );
      setScanning(true);
    } catch (err) {
      swalAlert.error(
        'Kamera Tidak Dapat Diakses',
        err instanceof Error
          ? err.message
          : 'Pastikan izin kamera diberikan pada browser Anda.'
      );
      setScanning(false);
    }
  }

  async function stopScanner() {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Abaikan error saat cleanup
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  async function handleManualTokenSubmit(e: FormEvent) {
    e.preventDefault();
    if (!manualToken.trim()) return;
    await submitQrToken(manualToken);
    setManualToken('');
  }

  return (
    <div className="space-y-6">
      {/* Top Session Control */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex-1 max-w-lg">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Sesi Absensi Aktif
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

        {cameras.length > 1 && (
          <div className="min-w-[200px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Pilih Kamera
            </label>
            <select
              value={selectedCameraId}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              disabled={scanning}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
            >
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          {!scanning ? (
            <button
              type="button"
              onClick={startScanner}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Aktifkan Kamera Scanner
            </button>
          ) : (
            <button
              type="button"
              onClick={stopScanner}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold whitespace-nowrap"
            >
              <CameraOff className="w-4 h-4" />
              Matikan Kamera
            </button>
          )}
        </div>
      </div>

      {currentSession && currentSession.status !== 'DIBUKA' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          Sesi yang dipilih berstatus <strong>{currentSession.status}</strong>. Pemindaian QR
          Code akan otomatis ditolak oleh server sampai sesi dibuka.
        </div>
      )}

      {/* Scanner + Live Scanned List */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Pemindai QR Anggota
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {scanning ? 'Kamera Aktif' : 'Siap Memindai'}
              </span>
            </div>

            <div className="rounded-xl overflow-hidden bg-slate-950 min-h-[280px] flex items-center justify-center relative">
              <div id="eks-qr-reader" className="w-full" />
              {!scanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-300">
                  <QrCode className="w-12 h-12 text-blue-400 mb-3" />
                  <p className="text-sm font-medium text-white">
                    Kamera Scanner Belum Aktif
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Klik &ldquo;Aktifkan Kamera Scanner&rdquo; untuk memindai kartu QR siswa.
                  </p>
                </div>
              )}
            </div>

            {lastFeedback && (
              <div
                className={`mt-4 p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  lastFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {lastFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{lastFeedback.message}</span>
              </div>
            )}

            {/* Handheld Scanner / Manual Token Input Fallback */}
            <form
              onSubmit={handleManualTokenSubmit}
              className="mt-4 pt-4 border-t border-slate-200"
            >
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Input Token QR Langsung (Scanner USB / Uji Token)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Tempel kode token EKS-..."
                  className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Validasi
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Scanned Students List */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900">
                Daftar Siswa Tercatat Pada Sesi Ini
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pembaruan real-time setelah QR atau manual berhasil divalidasi
              </p>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
              {scannedList.length} Siswa
            </span>
          </div>

          {scannedList.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada siswa yang tercatat hadir pada sesi ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Waktu</th>
                    <th className="text-left font-semibold px-4 py-2.5">Nama Siswa</th>
                    <th className="text-left font-semibold px-4 py-2.5">Kelas</th>
                    <th className="text-left font-semibold px-4 py-2.5">Status</th>
                    <th className="text-left font-semibold px-4 py-2.5">Metode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scannedList.map((r) => (
                    <tr key={r.absensi_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                        {r.waktu}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {r.siswa_nama}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{r.siswa_kelas}</td>
                      <td className="px-4 py-2.5 font-semibold text-xs text-emerald-700">
                        {r.status}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-blue-700">
                        {r.metode}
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
