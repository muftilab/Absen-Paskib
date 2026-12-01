import { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import type { AttendanceStats, MonthlyChartPoint } from '../types';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

export function MonthlyTrendChart({ data }: { data: MonthlyChartPoint[] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: data.map((d) => d.label),
        datasets: [
          {
            label: 'Hadir + Terlambat',
            data: data.map((d) => d.H + d.T),
            backgroundColor: '#1D4ED8',
            borderRadius: 6,
            maxBarThickness: 32,
          },
          {
            label: 'Izin + Sakit',
            data: data.map((d) => d.I + d.S),
            backgroundColor: '#0EA5E9',
            borderRadius: 6,
            maxBarThickness: 32,
          },
          {
            label: 'Alpa',
            data: data.map((d) => d.A),
            backgroundColor: '#E11D48',
            borderRadius: 6,
            maxBarThickness: 32,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 12,
              usePointStyle: true,
              font: { family: 'DM Sans', size: 12 },
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, font: { family: 'JetBrains Mono', size: 11 } },
            grid: { color: '#F1F5F9' },
          },
          x: {
            grid: { display: false },
            ticks: { font: { family: 'DM Sans', size: 12 } },
          },
        },
      },
    });

    return () => chart.destroy();
  }, [data]);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-500">
        Belum ada data absensi bulanan untuk ditampilkan.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

export function StatusDistributionChart({ stats }: { stats: AttendanceStats }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Hadir (H)', 'Terlambat (T)', 'Izin (I)', 'Sakit (S)', 'Alpa (A)'],
        datasets: [
          {
            data: [stats.H, stats.T, stats.I, stats.S, stats.A],
            backgroundColor: ['#059669', '#D97706', '#2563EB', '#0284C7', '#E11D48'],
            borderWidth: 2,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 10,
              usePointStyle: true,
              font: { family: 'DM Sans', size: 12 },
            },
          },
        },
      },
    });

    return () => chart.destroy();
  }, [stats]);

  if (stats.total === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-500">
        Belum ada catatan kehadiran.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
