import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
import type { SiswaRecord } from '../types';

export function QrImage({
  token,
  size = 180,
  className = '',
}: {
  token: string;
  size?: number;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(token, {
      width: size * 2,
      margin: 2,
      color: { dark: '#0B1B36', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`bg-slate-100 animate-pulse rounded-lg ${className}`}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR Token ${token}`}
      width={size}
      height={size}
      className={`rounded-lg border border-slate-200 bg-white ${className}`}
    />
  );
}

export function QrCardModal({
  siswa,
  schoolName,
  ekskulName,
  onClose,
}: {
  siswa: SiswaRecord;
  schoolName: string;
  ekskulName: string;
  onClose: () => void;
}) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    QRCode.toDataURL(siswa.qr_token, {
      width: 360,
      margin: 2,
      color: { dark: '#0B1B36', light: '#FFFFFF' },
    }).then(setDataUrl);
  }, [siswa.qr_token]);

  function handleDownload() {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `QR_${siswa.nis}_${siswa.nama.replace(/\s+/g, '_')}.png`;
    link.click();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 no-print">
          <h3 className="font-display font-semibold text-slate-900">
            Kartu Identitas QR Anggota
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="rounded-xl border border-slate-300 overflow-hidden bg-white">
            <div className="bg-[#0B1B36] text-white px-5 py-4">
              <p className="text-xs text-blue-200 font-medium">{schoolName}</p>
              <p className="font-display font-bold text-base mt-0.5">
                KARTU ANGGOTA · {ekskulName}
              </p>
            </div>
            <div className="p-5 flex flex-col items-center text-center">
              <QrImage token={siswa.qr_token} size={184} />
              <h4 className="font-display font-bold text-lg text-slate-900 mt-4">
                {siswa.nama}
              </h4>
              <p className="text-sm text-slate-600 mt-0.5">
                NIS <span className="font-mono font-medium">{siswa.nis}</span> · Kelas{' '}
                <span className="font-semibold text-slate-900">{siswa.kelas}</span>
              </p>
              <p className="text-xs font-mono text-slate-500 mt-3 pt-3 border-t border-slate-100 w-full">
                Token: {siswa.qr_token}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-5 py-4 bg-slate-50 border-t border-slate-200 no-print">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh QR PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Kartu
          </button>
        </div>
      </div>
    </div>
  );
}
