import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  CreditCard,
  ScanBarcode,
  Send,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import { formatIndonesianDate, STATUS_META } from '../lib/formatters';
import type { AbsensiRecord, SesiAbsensiRecord, SiswaRecord } from '../types';
import { BarcodeImage, getPaskibBarcodeCode } from '../components/BarcodeView';

const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.QR_CODE,
];

function playBeep(success: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 880 : 240, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.14 : 0.24));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.15 : 0.25));
  } catch {
    // Abaikan jika browser memblokir audio
  }
}

export function ScanBarcodePaskibPage({
  preselectedSessionId,
}: {
  preselectedSessionId?: string;
}) {
  const [sessions, setSessions] = useState<SesiAbsensiRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(preselectedSessionId || '');
  const [students, setStudents] = useState<SiswaRecord[]>([]);
  const [scannedList, setScannedList] = useState<AbsensiRecord[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [apelStatus, setApelStatus] = useState<'H' | 'T'>('H');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [showMemberBarcodes, setShowMemberBarcodes] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const cooldownRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const sessionIdRef = useRef(selectedSessionId);
  const statusRef = useRef(apelStatus);
  const soundRef = useRef(soundEnabled);
  const usbInputRef = useRef<HTMLInputElement | null>(null);

  sessionIdRef.current = selectedSessionId;
  statusRef.current = apelStatus;
  soundRef.current = soundEnabled;

  useEffect(() => {
    Promise.all([
      apiRequest<SesiAbsensiRecord[]>('/sesi'),
      apiRequest<SiswaRecord[]>('/siswa'),
    ])
      .then(([sesiList, siswaList]) => {
        setSessions(sesiList);
        setStudents(siswaList.filter((s) => s.status === 'AKTIF'));
        if (preselectedSessionId && sesiList.some((s) => s.sesi_id === preselectedSessionId)) {
          setSelectedSessionId(preselectedSessionId);
        } else {
          const open = sesiList.find((s) => s.status === 'DIBUKA') || sesiList[0];
          if (open) setSelectedSessionId(open.sesi_id);
        }
      })
      .catch(() => {});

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

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return students.filter(
      (s) =>
        !q ||
        s.nama.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q)
    );
  }, [students, memberSearch]);

  async function submitBarcode(rawCode: string) {
    const clean = rawCode.trim();
    const activeSessionId = sessionIdRef.current;
    if (!clean || !activeSessionId) return;

    const now = Date.now();
    if (cooldownRef.current.code === clean && now - cooldownRef.current.time < 2200) {
      return;
    }
    cooldownRef.current = { code: clean, time: now };

    try {
      const rec = await apiRequest<AbsensiRecord>('/absensi/scan-barcode', {
        method: 'POST',
        body: JSON.stringify({
          barcode: clean,
          sesi_id: activeSessionId,
          status: statusRef.current,
        }),
      });

      if (soundRef.current) playBeep(true);
      if (navigator.vibrate) navigator.vibrate(90);

      const label = rec.status === 'T' ? 'TERLAMBAT (T)' : 'HADIR (H)';
      setLastFeedback({
        type: 'success',
        title: `${rec.siswa_nama} (${rec.siswa_kelas})`,
        message: `Tercatat ${label} via Barcode Paskib · ${rec.waktu}`,
      });
      await loadScanned(activeSessionId);
      swalAlert.success(
        'Barcode Anggota Paskib Valid',
        `${rec.siswa_nama} — Kelas ${rec.siswa_kelas} tercatat ${label}.`
      );
    } catch (err) {
      if (soundRef.current) playBeep(false);
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      const msg = err instanceof Error ? err.message : 'Barcode gagal diproses.';
      setLastFeedback({
        type: 'error',
        title: 'Pemindaian Ditolak',
        message: msg,
      });
      swalAlert.error('Pemindaian Ditolak', msg);
    }
  }

  async function startScanner() {
    if (!currentSession || currentSession.status !== 'DIBUKA') {
      swalAlert.warning(
        'Sesi Belum Dibuka',
        'Buka sesi absensi terlebih dahulu sebelum memindai barcode anggota Paskib.'
      );
      return;
    }

    try {
      const scanner = new Html5Qrcode('paskib-barcode-reader', {
        formatsToSupport: BARCODE_FORMATS,
        verbose: false,
      });
      scannerRef.current = scanner;
      const cameraConfig = selectedCameraId
        ? selectedCameraId
        : { facingMode: 'environment' };

      await scanner.start(
        cameraConfig,
        {
          fps: 12,
          qrbox: { width: 290, height: 130 },
          aspectRatio: 1.5,
        },
        (decodedText) => {
          submitBarcode(decodedText);
        },
        () => {}
      );
      setScanning(true);
    } catch (err) {
      swalAlert.error(
        'Kamera Tidak Dapat Diakses',
        err instanceof Error
          ? err.message
          : 'Pastikan izin kamera diberikan pada smartphone atau laptop Anda.'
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

  async function handleBarcodeFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    await submitBarcode(barcodeInput);
    setBarcodeInput('');
    usbInputRef.current?.focus();
  }

  const totalAktif = students.length;
  const totalTercatat = scannedList.length;
  const progressPct = totalAktif === 0 ? 0 : Math.min(100, Math.round((totalTercatat / totalAktif) * 100));

  return (
    <div className="space-y-5">
      {/* Executive Header Strip */}
      <div className="saas-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0B1B36] text-white flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                Scan Barcode Anggota Paskibra
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Mendukung barcode 1D (<span className="font-mono">PASKIB-NIS</span> /{' '}
                <span className="font-mono">NIS</span>) melalui kamera smartphone maupun scanner
                barcode USB.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              title="Aktifkan/Matikan Bunyi Bip"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span>{soundEnabled ? 'Suara Bip Aktif' : 'Suara Bisu'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMemberBarcodes(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4 text-blue-700" />
              Daftar Barcode Anggota
            </button>
          </div>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-100 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Sesi Apel / Latihan Paskib
            </label>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {sessions.length === 0 && <option value="">Belum ada sesi latihan</option>}
              {sessions.map((s) => (
                <option key={s.sesi_id} value={s.sesi_id}>
                  [{s.status}] {formatIndonesianDate(s.tanggal)} — {s.keterangan}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Mode Status Pencatatan Apel
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg min-h-[44px]">
              <button
                type="button"
                onClick={() => setApelStatus('H')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  apelStatus === 'H'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tepat Waktu (H)
              </button>
              <button
                type="button"
                onClick={() => setApelStatus('T')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  apelStatus === 'T'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Terlambat (T)
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            {!scanning ? (
              <button
                type="button"
                onClick={startScanner}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Mulai Kamera Barcode
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <CameraOff className="w-4 h-4" />
                Hentikan Kamera
              </button>
            )}
          </div>
        </div>

        {/* Live Session Progress Bar */}
        <div className="pt-2">
          <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
            <span>Progres Kehadiran Sesi</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {totalTercatat} / {totalAktif} Anggota ({progressPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {currentSession && currentSession.status !== 'DIBUKA' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-800">
          Sesi yang dipilih berstatus <strong>{currentSession.status}</strong>. Pemindaian barcode
          akan ditolak oleh server sampai sesi dibuka.
        </div>
      )}

      {/* Main Split: Scanner & Scanned Feed */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="saas-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-semibold text-base text-slate-900">
                Area Bidik Barcode
              </h3>
              {cameras.length > 1 && (
                <select
                  value={selectedCameraId}
                  onChange={(e) => setSelectedCameraId(e.target.value)}
                  disabled={scanning}
                  className="max-w-[180px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white disabled:opacity-60"
                >
                  {cameras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="rounded-xl overflow-hidden bg-slate-950 min-h-[250px] flex items-center justify-center relative">
              <div id="paskib-barcode-reader" className="w-full" />
              {!scanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-300">
                  <ScanBarcode className="w-12 h-12 text-emerald-400 mb-3" />
                  <p className="text-sm font-medium text-white">
                    Scanner Barcode Paskib Siap
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    Arahkan garis horizontal kamera ke barcode kartu anggota Paskib, atau gunakan
                    input scanner USB di bawah.
                  </p>
                </div>
              )}
            </div>

            {lastFeedback && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  lastFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {lastFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">{lastFeedback.title}</p>
                  <p className="mt-0.5 opacity-90">{lastFeedback.message}</p>
                </div>
              </div>
            )}

            {/* USB Barcode Scanner / Manual Entry */}
            <form onSubmit={handleBarcodeFormSubmit} className="pt-3 border-t border-slate-200">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Scanner Barcode USB / Input Manual Kode Paskib
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  ref={usbInputRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Contoh: PASKIB-20260701 atau 20260701"
                  className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Catat Hadir
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Scanned Members List (Mobile Cards + Desktop Table) */}
        <div className="lg:col-span-7 saas-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900">
                Anggota Paskib Tercatat ({scannedList.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Diperbarui otomatis setelah barcode dipindai
              </p>
            </div>
          </div>

          {scannedList.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada anggota Paskib yang dipindai pada sesi ini.
            </div>
          ) : (
            <>
              {/* Smartphone List */}
              <div className="sm:hidden divide-y divide-slate-100">
                {scannedList.map((r) => (
                  <div key={r.absensi_id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-slate-900 truncate">
                        {r.siswa_nama}
                      </p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {r.siswa_nis} · {r.siswa_kelas} · {r.waktu}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-semibold block ${
                          STATUS_META[r.status].textClass
                        }`}
                      >
                        {r.status} — {STATUS_META[r.status].label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">{r.metode}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left font-semibold px-4 py-2.5">Waktu</th>
                      <th className="text-left font-semibold px-4 py-2.5">NIS</th>
                      <th className="text-left font-semibold px-4 py-2.5">Nama Anggota</th>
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
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                          {r.siswa_nis}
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
                        <td className="px-4 py-2.5 font-mono text-xs text-blue-700">
                          {r.metode}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Member Barcode Directory Modal */}
      {showMemberBarcodes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display font-semibold text-slate-900">
                  Daftar Barcode Anggota Paskib
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik &ldquo;Uji Catat&rdquo; atau pindai langsung barcode di bawah ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMemberBarcodes(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100">
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Cari nama, NIS, atau kelas anggota..."
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid sm:grid-cols-2 gap-3">
              {filteredMembers.length === 0 ? (
                <p className="col-span-2 text-center text-sm text-slate-500 py-8">
                  Tidak ada anggota ditemukan.
                </p>
              ) : (
                filteredMembers.map((st) => {
                  const code = getPaskibBarcodeCode(st.nis);
                  return (
                    <div
                      key={st.siswa_id}
                      className="border border-slate-200 rounded-xl p-4 flex flex-col items-center text-center bg-slate-50/40"
                    >
                      <p className="font-semibold text-sm text-slate-900">{st.nama}</p>
                      <p className="text-xs text-slate-500 mb-3">
                        Kelas {st.kelas} · NIS {st.nis}
                      </p>
                      <BarcodeImage value={code} height={52} />
                      <button
                        type="button"
                        onClick={() => {
                          setShowMemberBarcodes(false);
                          submitBarcode(code);
                        }}
                        className="mt-3 w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
                      >
                        Catat Kehadiran Anggota Ini
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
