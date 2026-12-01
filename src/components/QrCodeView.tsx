import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { Download, Printer, X } from 'lucide-react';
import type { SiswaRecord } from '../types';
import { BarcodeImage, getPaskibBarcodeCode } from './BarcodeView';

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
  initialMode = 'QR',
  onClose,
}: {
  siswa: SiswaRecord;
  schoolName: string;
  ekskulName: string;
  initialMode?: 'QR' | 'BARCODE';
  onClose: () => void;
}) {
  const [cardMode, setCardMode] = useState<'QR' | 'BARCODE'>(initialMode);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [barcodeDataUrl, setBarcodeDataUrl] = useState('');

  const paskibCode = getPaskibBarcodeCode(siswa.nis);

  useEffect(() => {
    QRCode.toDataURL(siswa.qr_token, {
      width: 360,
      margin: 2,
      color: { dark: '#0B1B36', light: '#FFFFFF' },
    }).then(setQrDataUrl);

    try {
      const canvas = document.createElement('canvas');
      JsBarcode(canvas, paskibCode, {
        format: 'CODE128',
        lineColor: '#0B1B36',
        background: '#FFFFFF',
        width: 2.6,
        height: 82,
        displayValue: true,
        font: 'JetBrains Mono',
        fontSize: 14,
        margin: 12,
      });
      setBarcodeDataUrl(canvas.toDataURL('image/png'));
    } catch {
      setBarcodeDataUrl('');
    }
  }, [siswa.qr_token, paskibCode]);

  function handleDownload() {
    const href = cardMode === 'QR' ? qrDataUrl : barcodeDataUrl;
    if (!href) return;
    const link = document.createElement('a');
    link.href = href;
    link.download = `${cardMode === 'QR' ? 'QR' : 'BARCODE_PASKIB'}_${siswa.nis}_${siswa.nama.replace(/\s+/g, '_')}.png`;
    link.click();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 no-print">
          <h3 className="font-display font-semibold text-slate-900">
            Kartu Identitas Anggota
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 no-print">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setCardMode('QR')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                cardMode === 'QR'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kartu QR Code
            </button>
            <button
              type="button"
              onClick={() => setCardMode('BARCODE')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                cardMode === 'BARCODE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Barcode Paskib (1D)
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="rounded-xl border border-slate-300 overflow-hidden bg-white">
            <div className="bg-[#0B1B36] text-white px-5 py-4">
              <p className="text-xs text-blue-200 font-medium">{schoolName}</p>
              <p className="font-display font-bold text-base mt-0.5">
                {cardMode === 'BARCODE'
                  ? `KARTU BARCODE PASKIB · ${ekskulName}`
                  : `KARTU ANGGOTA · ${ekskulName}`}
              </p>
            </div>
            <div className="p-5 flex flex-col items-center text-center">
              {cardMode === 'QR' ? (
                <QrImage token={siswa.qr_token} size={184} />
              ) : (
                <div className="py-4 w-full flex justify-center">
                  <BarcodeImage value={paskibCode} height={76} />
                </div>
              )}
              <h4 className="font-display font-bold text-lg text-slate-900 mt-4">
                {siswa.nama}
              </h4>
              <p className="text-sm text-slate-600 mt-0.5">
                NIS <span className="font-mono font-medium">{siswa.nis}</span> · Kelas{' '}
                <span className="font-semibold text-slate-900">{siswa.kelas}</span>
              </p>
              <p className="text-xs font-mono text-slate-500 mt-3 pt-3 border-t border-slate-100 w-full">
                {cardMode === 'QR' ? `Token QR: ${siswa.qr_token}` : `Kode Barcode: ${paskibCode}`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-5 py-4 bg-slate-50 border-t border-slate-200 no-print">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Kartu
          </button>
        </div>
      </div>
    </div>
  );
}
