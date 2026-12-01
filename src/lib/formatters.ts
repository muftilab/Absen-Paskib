import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  AbsensiRecord,
  AttendanceCode,
  AttendanceStats,
  StudentSummaryRow,
} from '../types';

export const STATUS_META: Record<
  AttendanceCode,
  { label: string; short: string; textClass: string; bgClass: string }
> = {
  H: {
    label: 'Hadir',
    short: 'H',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50 border-emerald-200',
  },
  T: {
    label: 'Terlambat',
    short: 'T',
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50 border-amber-200',
  },
  I: {
    label: 'Izin',
    short: 'I',
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50 border-blue-200',
  },
  S: {
    label: 'Sakit',
    short: 'S',
    textClass: 'text-sky-700',
    bgClass: 'bg-sky-50 border-sky-200',
  },
  A: {
    label: 'Alpa',
    short: 'A',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50 border-rose-200',
  },
};

export function formatIndonesianDate(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function getTodayJakartaYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function exportSummaryToExcel(params: {
  fileName: string;
  schoolName: string;
  ekskulName: string;
  periodLabel: string;
  studentSummaries: StudentSummaryRow[];
  records: AbsensiRecord[];
}): void {
  const wb = XLSX.utils.book_new();

  const summaryRows = params.studentSummaries.map((s, idx) => ({
    No: idx + 1,
    NIS: s.nis,
    'Nama Siswa': s.nama,
    Kelas: s.kelas,
    Status: s.status,
    'Hadir (H)': s.H,
    'Terlambat (T)': s.T,
    'Izin (I)': s.I,
    'Sakit (S)': s.S,
    'Alpa (A)': s.A,
    'Total Pertemuan': s.total,
    'Persentase (%)': s.persentase,
  }));

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 13 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap Persentase');

  const detailRows = params.records.map((r, idx) => ({
    No: idx + 1,
    Tanggal: r.tanggal,
    Waktu: r.waktu,
    NIS: r.siswa_nis || '-',
    'Nama Siswa': r.siswa_nama || r.siswa_id,
    Kelas: r.siswa_kelas || '-',
    Status: `${r.status} (${STATUS_META[r.status]?.label || r.status})`,
    Metode: r.metode,
    Keterangan: r.keterangan || '-',
  }));

  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 28 },
    { wch: 10 },
    { wch: 16 },
    { wch: 10 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Log Kehadiran');

  XLSX.writeFile(wb, `${params.fileName}.xlsx`);
}

export function exportSummaryToPdf(params: {
  fileName: string;
  schoolName: string;
  ekskulName: string;
  periodLabel: string;
  stats: AttendanceStats;
  studentSummaries: StudentSummaryRow[];
  records?: AbsensiRecord[];
  mode: 'ALL' | 'STUDENT';
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(11, 27, 54);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('EKS-ABSEN — LAPORAN KEHADIRAN EKSTRAKURIKULER', 14, 12);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${params.schoolName} · ${params.ekskulName}`, 14, 19);
  doc.text(`Periode: ${params.periodLabel}`, 14, 24);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(
    `Ringkasan: Hadir ${params.stats.H} | Terlambat ${params.stats.T} | Izin ${params.stats.I} | Sakit ${params.stats.S} | Alpa ${params.stats.A} | Kehadiran ${params.stats.persentase}%`,
    14,
    36
  );

  if (params.mode === 'STUDENT' && params.records) {
    const student = params.studentSummaries[0];
    if (student) {
      doc.setFont('helvetica', 'bold');
      doc.text(`Siswa: ${student.nama} (${student.nis}) — Kelas ${student.kelas}`, 14, 43);
    }

    autoTable(doc, {
      startY: 48,
      head: [['No', 'Tanggal', 'Waktu', 'Status', 'Metode', 'Keterangan']],
      body: params.records.map((r, i) => [
        i + 1,
        r.tanggal,
        r.waktu,
        `${r.status} - ${STATUS_META[r.status]?.label || r.status}`,
        r.metode,
        r.keterangan || '-',
      ]),
      headStyles: { fillColor: [11, 27, 54] },
      styles: { fontSize: 8.5 },
    });
  } else {
    autoTable(doc, {
      startY: 42,
      head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'H', 'T', 'I', 'S', 'A', 'Total', '% Hadir']],
      body: params.studentSummaries.map((s, i) => [
        i + 1,
        s.nis,
        s.nama,
        s.kelas,
        s.H,
        s.T,
        s.I,
        s.S,
        s.A,
        s.total,
        `${s.persentase}%`,
      ]),
      headStyles: { fillColor: [11, 27, 54] },
      styles: { fontSize: 8.5 },
    });
  }

  doc.save(`${params.fileName}.pdf`);
}
