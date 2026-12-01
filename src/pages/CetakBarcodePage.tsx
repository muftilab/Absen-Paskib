import { useEffect, useMemo, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import {
  CheckSquare,
  Download,
  FileDown,
  Printer,
  ScanBarcode,
  Search,
  Square,
  Users,
} from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import type { PrintableBarcodeCard, SafeUser, SystemStatus, UserRole } from '../types';
import { BarcodeImage } from '../components/BarcodeView';

const CATEGORY_LABEL: Record<UserRole, string> = {
  ADMIN: 'Admin',
  PEMBINA: 'Pembina',
  SISWA: 'Siswa',
};

function renderBarcodeDataUrl(code: string): string {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, code, {
    format: 'CODE128',
    lineColor: '#0B1B36',
    background: '#FFFFFF',
    width: 2.5,
    height: 76,
    displayValue: true,
    font: 'JetBrains Mono',
    fontSize: 13,
    margin: 10,
  });
  return canvas.toDataURL('image/png');
}

export function CetakBarcodePage({
  user,
  systemSettings,
}: {
  user: SafeUser;
  systemSettings: SystemStatus['settings'];
}) {
  const [cards, setCards] = useState<PrintableBarcodeCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | UserRole>('ALL');
  const [kelasFilter, setKelasFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'AKTIF' | 'ALL'>('AKTIF');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<PrintableBarcodeCard[]>('/barcode-cards')
      .then((res) => {
        if (active) setCards(res);
      })
      .catch((err) => {
        if (active) {
          swalAlert.error('Gagal Memuat Kartu Barcode', err instanceof Error ? err.message : undefined);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const kelasOptions = useMemo(() => {
    const set = new Set(
      cards.filter((c) => c.kategori === 'SISWA' && c.kelas).map((c) => c.kelas)
    );
    return Array.from(set).sort();
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (categoryFilter !== 'ALL' && c.kategori !== categoryFilter) return false;
      if (statusFilter === 'AKTIF' && c.status !== 'AKTIF') return false;
      if (kelasFilter !== 'ALL' && c.kategori === 'SISWA' && c.kelas !== kelasFilter) return false;
      if (kelasFilter !== 'ALL' && c.kategori !== 'SISWA') return false;
      if (!q) return true;
      return (
        c.nama.toLowerCase().includes(q) ||
        c.kode_barcode.toLowerCase().includes(q) ||
        c.jabatan.toLowerCase().includes(q) ||
        c.sublabel.toLowerCase().includes(q)
      );
    });
  }, [cards, categoryFilter, statusFilter, kelasFilter, search]);

  const cardsToPrint = useMemo(() => {
    if (selectedIds.size === 0) return filteredCards;
    return filteredCards.filter((c) => selectedIds.has(c.card_id));
  }, [filteredCards, selectedIds]);

  const ownCard = useMemo(() => {
    return cards.find((c) => c.card_id === user.ref_id || c.card_id === user.user_id) || null;
  }, [cards, user]);

  const counts = useMemo(() => {
    const active = cards.filter((c) => c.status === 'AKTIF');
    return {
      total: active.length,
      siswa: active.filter((c) => c.kategori === 'SISWA').length,
      pembina: active.filter((c) => c.kategori === 'PEMBINA').length,
      admin: active.filter((c) => c.kategori === 'ADMIN').length,
    };
  }, [cards]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelectedIds(new Set(filteredCards.map((c) => c.card_id)));
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function handleDownloadPng(card: PrintableBarcodeCard) {
    try {
      const url = renderBarcodeDataUrl(card.kode_barcode);
      const link = document.createElement('a');
      link.href = url;
      link.download = `BARCODE_${card.kategori}_${card.nama.replace(/\s+/g, '_')}.png`;
      link.click();
    } catch {
      swalAlert.error('Gagal Mengunduh', 'Tidak dapat merender gambar barcode.');
    }
  }

  function handleDownloadPdf() {
    if (cardsToPrint.length === 0) {
      swalAlert.warning('Tidak Ada Kartu', 'Pilih atau tampilkan minimal satu anggota untuk dicetak.');
      return;
    }

    setExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = 210;
      const pageH = 297;
      const marginX = 12;
      const marginY = 14;
      const cols = 2;
      const gapX = 8;
      const gapY = 8;
      const cardW = (pageW - marginX * 2 - gapX) / cols;
      const cardH = 56;

      const drawHeader = (pageNum: number) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(11, 27, 54);
        doc.text(
          `KARTU BARCODE ANGGOTA — ${systemSettings.nama_ekskul.toUpperCase()}`,
          marginX,
          10
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`${systemSettings.nama_sekolah} · TA ${systemSettings.tahun_ajaran}`, marginX, 14);
        doc.text(`Hal. ${pageNum}`, pageW - marginX, 10, { align: 'right' });
      };

      let pageNum = 1;
      drawHeader(pageNum);
      let curX = marginX;
      let curY = marginY + 5;

      cardsToPrint.forEach((card, idx) => {
        if (idx > 0 && idx % cols === 0) {
          curX = marginX;
          curY += cardH + gapY;
        }
        if (curY + cardH > pageH - 12) {
          doc.addPage();
          pageNum += 1;
          drawHeader(pageNum);
          curX = marginX;
          curY = marginY + 5;
        }

        // Card outer border
        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(curX, curY, cardW, cardH, 2.5, 2.5, 'FD');

        // Navy header band
        doc.setFillColor(11, 27, 54);
        doc.rect(curX, curY, cardW, 11.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(255, 255, 255);
        doc.text(
          `${CATEGORY_LABEL[card.kategori].toUpperCase()} · ${card.jabatan}`.slice(0, 38),
          curX + 3.5,
          curY + 5
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(191, 219, 254);
        doc.text(systemSettings.nama_sekolah.slice(0, 42), curX + 3.5, curY + 9.2);

        // Name & sublabel
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(card.nama.slice(0, 34), curX + 3.5, curY + 17.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text(card.sublabel.slice(0, 44), curX + 3.5, curY + 22);

        // Barcode PNG image
        const barcodeUrl = renderBarcodeDataUrl(card.kode_barcode);
        doc.addImage(barcodeUrl, 'PNG', curX + 6, curY + 24.5, cardW - 12, 26);

        curX += cardW + gapX;
      });

      doc.save(`Kartu_Barcode_${systemSettings.nama_ekskul.replace(/\s+/g, '_')}.pdf`);
      swalAlert.success(
        'PDF Kartu Barcode Siap',
        `${cardsToPrint.length} kartu barcode berhasil diekspor ke PDF.`
      );
    } catch {
      swalAlert.error('Gagal Membuat PDF', 'Terjadi kesalahan saat merender lembar PDF kartu barcode.');
    } finally {
      setExportingPdf(false);
    }
  }

  function handlePrint() {
    if (cardsToPrint.length === 0) {
      swalAlert.warning('Tidak Ada Kartu', 'Pilih atau tampilkan minimal satu kartu untuk dicetak.');
      return;
    }
    window.print();
  }

  return (
    <div className="space-y-5">
      {/* Header & Primary Print/PDF Controls */}
      <div className="saas-card p-4 sm:p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
              <ScanBarcode className="w-4 h-4" />
              <span>Kartu Identitas &amp; Absensi Paskibra · {systemSettings.nama_ekskul}</span>
            </div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 mt-1">
              Cetak Barcode Semua Anggota
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Unduh atau cetak kartu barcode Code-128 untuk Admin, Pembina, dan seluruh Siswa anggota.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf || cardsToPrint.length === 0}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-blue-700" />
              {exportingPdf
                ? 'Membuat PDF...'
                : `Unduh PDF (${cardsToPrint.length})`}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={cardsToPrint.length === 0}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak Kartu ({cardsToPrint.length})
            </button>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div>
            <span className="text-xs text-slate-500">Total Anggota Aktif</span>
            <p className="font-mono tabular-nums text-xl font-bold text-slate-900 mt-0.5">
              {counts.total}
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Siswa / Anggota</span>
            <p className="font-mono tabular-nums text-xl font-bold text-blue-700 mt-0.5">
              {counts.siswa}
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Pembina</span>
            <p className="font-mono tabular-nums text-xl font-bold text-emerald-700 mt-0.5">
              {counts.pembina}
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Admin</span>
            <p className="font-mono tabular-nums text-xl font-bold text-slate-800 mt-0.5">
              {counts.admin}
            </p>
          </div>
        </div>
      </div>

      {/* Logged-in User's Own Card Highlight */}
      {ownCard && (
        <div className="saas-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-700">
              Kartu Barcode Pribadi Anda · {CATEGORY_LABEL[ownCard.kategori]}
            </p>
            <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 mt-0.5 truncate">
              {ownCard.nama}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {ownCard.jabatan} · <span className="font-mono">{ownCard.kode_barcode}</span>
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="bg-white p-1.5 rounded-lg border border-slate-200">
              <BarcodeImage value={ownCard.kode_barcode} height={46} displayValue={true} />
            </div>
            <button
              type="button"
              onClick={() => handleDownloadPng(ownCard)}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0B1B36] hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Unduh PNG Saya
            </button>
          </div>
        </div>
      )}

      {/* Filters & Selection Controls */}
      <div className="saas-card p-4 space-y-3 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Category Segmented Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl w-full md:w-auto">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'SISWA', label: 'Siswa' },
                { id: 'PEMBINA', label: 'Pembina' },
                { id: 'ADMIN', label: 'Admin' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(tab.id);
                  if (tab.id !== 'SISWA' && tab.id !== 'ALL') setKelasFilter('ALL');
                }}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  categoryFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, jabatan, kode..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {(categoryFilter === 'ALL' || categoryFilter === 'SISWA') && kelasOptions.length > 0 && (
              <select
                value={kelasFilter}
                onChange={(e) => setKelasFilter(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-blue-600"
                aria-label="Filter kelas"
              >
                <option value="ALL">Semua Kelas</option>
                {kelasOptions.map((k) => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'AKTIF' | 'ALL')}
              className="min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-blue-600"
              aria-label="Filter status"
            >
              <option value="AKTIF">Aktif Saja</option>
              <option value="ALL">Semua Status</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <p className="text-slate-600">
            Menampilkan <span className="font-mono font-semibold text-slate-900">{filteredCards.length}</span> kartu
            {selectedIds.size > 0 && (
              <span>
                {' '}· <span className="font-mono font-semibold text-blue-700">{selectedIds.size}</span> dipilih untuk cetak
              </span>
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectAllFiltered}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
            >
              Pilih Semua ({filteredCards.length})
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium transition-colors"
              >
                Reset Pilihan
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Loading / Empty / Cards Grid (Screen + Print Ready) */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="saas-card p-10 text-center">
          <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="font-display font-semibold text-slate-800">Tidak ada kartu barcode ditemukan</p>
          <p className="text-sm text-slate-500 mt-1">
            Ubah kata kunci pencarian atau filter kategori Admin, Pembina, dan Siswa.
          </p>
        </div>
      ) : (
        <>
          {/* Interactive Screen Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 no-print">
            {filteredCards.map((card) => {
              const isSelected = selectedIds.has(card.card_id);
              return (
                <div
                  key={card.card_id}
                  className={`rounded-2xl border bg-white overflow-hidden transition-all ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-600/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Card Top Navy Header */}
                  <div className="bg-[#0B1B36] text-white px-4 py-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-blue-200 truncate">{systemSettings.nama_sekolah}</p>
                      <p className="font-display font-bold text-sm truncate mt-0.5">
                        {CATEGORY_LABEL[card.kategori]} · {card.jabatan}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSelect(card.card_id)}
                      className="min-h-[40px] min-w-[40px] -mr-1.5 -mt-1 flex items-center justify-center rounded-lg text-blue-100 hover:bg-white/10"
                      aria-label={`Pilih kartu ${card.nama}`}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-emerald-300" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-300" />
                      )}
                    </button>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex flex-col items-center text-center">
                    <h3 className="font-display font-bold text-base text-slate-900 line-clamp-1">
                      {card.nama}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                      {card.sublabel}
                      {card.status === 'NONAKTIF' ? ' · Nonaktif' : ''}
                    </p>

                    <div className="mt-3 w-full flex justify-center">
                      <BarcodeImage value={card.kode_barcode} height={60} />
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 w-full flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500 truncate">
                        {card.kode_barcode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadPng(card)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PNG
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Dedicated A4 Print Layout (Visible only when printing) */}
          <div className="hidden print:block">
            <div className="mb-4 pb-2 border-b border-slate-300 flex items-center justify-between">
              <div>
                <h1 className="font-display font-bold text-base text-slate-900">
                  KARTU BARCODE ANGGOTA — {systemSettings.nama_ekskul}
                </h1>
                <p className="text-xs text-slate-600">
                  {systemSettings.nama_sekolah} · Tahun Ajaran {systemSettings.tahun_ajaran}
                </p>
              </div>
              <p className="text-xs font-mono text-slate-600">
                Total Kartu: {cardsToPrint.length}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {cardsToPrint.map((card) => (
                <div
                  key={`print-${card.card_id}`}
                  className="border border-slate-400 rounded-lg overflow-hidden break-inside-avoid bg-white"
                >
                  <div className="bg-[#0B1B36] text-white px-3.5 py-2">
                    <p className="text-[10px] text-blue-200">{systemSettings.nama_sekolah}</p>
                    <p className="font-display font-bold text-xs">
                      {CATEGORY_LABEL[card.kategori].toUpperCase()} · {card.jabatan}
                    </p>
                  </div>
                  <div className="p-3 text-center flex flex-col items-center">
                    <p className="font-display font-bold text-sm text-slate-900">{card.nama}</p>
                    <p className="text-[11px] text-slate-600 mb-2">{card.sublabel}</p>
                    <BarcodeImage value={card.kode_barcode} height={52} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
