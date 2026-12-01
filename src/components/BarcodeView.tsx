import { useEffect, useState } from 'react';
import JsBarcode from 'jsbarcode';

export function getPaskibBarcodeCode(nis: string): string {
  return `PASKIB-${nis.trim().toUpperCase()}`;
}

export function BarcodeImage({
  value,
  height = 68,
  displayValue = true,
  className = '',
}: {
  value: string;
  height?: number;
  displayValue?: boolean;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    if (!value) return;
    try {
      const canvas = document.createElement('canvas');
      JsBarcode(canvas, value, {
        format: 'CODE128',
        lineColor: '#0B1B36',
        background: '#FFFFFF',
        width: 2.2,
        height,
        displayValue,
        font: 'JetBrains Mono',
        fontSize: 13,
        margin: 10,
      });
      setDataUrl(canvas.toDataURL('image/png'));
    } catch {
      setDataUrl('');
    }
  }, [value, height, displayValue]);

  if (!dataUrl) {
    return (
      <div
        style={{ height: height + 28 }}
        className={`w-full max-w-[260px] bg-slate-100 animate-pulse rounded-lg ${className}`}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`Barcode ${value}`}
      className={`max-w-full h-auto rounded-lg border border-slate-200 bg-white ${className}`}
    />
  );
}
