import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Printer,
  QrCode,
  ScanBarcode,
  Settings,
  UserCheck,
  X,
} from 'lucide-react';
import type { SafeUser, SystemStatus } from '../types';
import { AppLogo } from './AppLogo';

export type NavRouteId =
  | 'dashboard'
  | 'siswa'
  | 'pembina'
  | 'jadwal'
  | 'sesi'
  | 'absensi-manual'
  | 'absensi-qr'
  | 'scan-barcode-paskib'
  | 'cetak-barcode'
  | 'struktur-organisasi'
  | 'rekap'
  | 'laporan'
  | 'pengaturan';

interface NavItem {
  id: NavRouteId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  roles: SafeUser['role'][];
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Beranda',
    icon: LayoutDashboard,
    roles: ['ADMIN', 'PEMBINA', 'SISWA'],
  },
  {
    id: 'sesi',
    label: 'Sesi Absensi',
    shortLabel: 'Sesi',
    icon: ClipboardList,
    roles: ['ADMIN', 'PEMBINA'],
  },
  {
    id: 'absensi-manual',
    label: 'Absensi Manual',
    shortLabel: 'Manual',
    icon: CheckSquare,
    roles: ['ADMIN', 'PEMBINA'],
  },
  {
    id: 'absensi-qr',
    label: 'Scan QR Code',
    shortLabel: 'Scan QR',
    icon: QrCode,
    roles: ['ADMIN', 'PEMBINA'],
  },
  {
    id: 'scan-barcode-paskib',
    label: 'Scan Barcode Paskib',
    shortLabel: 'Barcode',
    icon: ScanBarcode,
    roles: ['ADMIN', 'PEMBINA'],
  },
  {
    id: 'cetak-barcode',
    label: 'Cetak Barcode',
    shortLabel: 'Cetak',
    icon: Printer,
    roles: ['ADMIN', 'PEMBINA', 'SISWA'],
  },
  {
    id: 'struktur-organisasi',
    label: 'Struktur Organisasi',
    shortLabel: 'Struktur',
    icon: Network,
    roles: ['ADMIN', 'PEMBINA', 'SISWA'],
  },
  {
    id: 'siswa',
    label: 'Data Siswa',
    shortLabel: 'Siswa',
    icon: GraduationCap,
    roles: ['ADMIN', 'PEMBINA'],
  },
  {
    id: 'pembina',
    label: 'Data Pembina',
    shortLabel: 'Pembina',
    icon: UserCheck,
    roles: ['ADMIN'],
  },
  {
    id: 'jadwal',
    label: 'Jadwal Latihan',
    shortLabel: 'Jadwal',
    icon: CalendarDays,
    roles: ['ADMIN', 'PEMBINA', 'SISWA'],
  },
  {
    id: 'rekap',
    label: 'Rekap Absensi',
    shortLabel: 'Rekap',
    icon: BarChart3,
    roles: ['ADMIN', 'PEMBINA', 'SISWA'],
  },
  {
    id: 'laporan',
    label: 'Laporan & Ekspor',
    shortLabel: 'Laporan',
    icon: FileSpreadsheet,
    roles: ['ADMIN', 'PEMBINA'],
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    shortLabel: 'Akun',
    icon: Settings,
    roles: ['ADMIN', 'PEMBINA', 'SISWA'],
  },
];

interface LayoutShellProps {
  user: SafeUser;
  systemSettings: SystemStatus['settings'];
  activeRoute: NavRouteId;
  onNavigate: (route: NavRouteId) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function LayoutShell({
  user,
  systemSettings,
  activeRoute,
  onNavigate,
  onLogout,
  children,
}: LayoutShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentItem = visibleItems.find((i) => i.id === activeRoute) || visibleItems[0];

  // Thumb-zone quick mobile tabs: include Barcode Paskib & QR directly for Pembina/Admin
  const mobileQuickIds: NavRouteId[] =
    user.role === 'SISWA'
      ? ['dashboard', 'cetak-barcode', 'struktur-organisasi', 'rekap', 'pengaturan']
      : ['dashboard', 'sesi', 'scan-barcode-paskib', 'cetak-barcode', 'struktur-organisasi'];
  const mobileQuickItems = mobileQuickIds
    .map((id) => visibleItems.find((i) => i.id === id))
    .filter((i): i is NavItem => Boolean(i));

  const roleLabel =
    user.role === 'ADMIN'
      ? 'Administrator'
      : user.role === 'PEMBINA'
      ? 'Pembina Ekskul'
      : 'Siswa Anggota';

  function handleSelect(id: NavRouteId) {
    onNavigate(id);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#0A1830] to-[#0E2244] text-white border-r border-white/10 no-print">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-white/10">
          <AppLogo logoUrl={systemSettings.logo_url} size={36} />
          <div className="min-w-0">
            <p className="font-display font-bold text-base tracking-tight text-white truncate">
              EKS-ABSEN
            </p>
            <p className="text-xs text-blue-200/80 truncate">{systemSettings.nama_ekskul}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 text-left ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-950/40'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-blue-200/75'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 bg-black/15">
          <div className="mb-3 px-1">
            <p className="text-sm font-semibold text-white truncate">{user.nama}</p>
            <p className="text-xs text-emerald-300">
              {roleLabel} · {user.username}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-200 bg-white/10 hover:bg-rose-600 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-gradient-to-b from-[#0A1830] to-[#0E2244] text-white flex flex-col z-10 shadow-2xl">
            <div className="flex items-center justify-between px-5 h-14 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <AppLogo logoUrl={systemSettings.logo_url} size={32} />
                <div className="min-w-0">
                  <span className="font-display font-bold text-base block leading-tight">
                    EKS-ABSEN
                  </span>
                  <span className="text-[11px] text-blue-200/80 block truncate">
                    {systemSettings.nama_ekskul}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-white/10 bg-black/15">
              <p className="text-sm font-semibold text-white truncate">{user.nama}</p>
              <p className="text-xs text-emerald-300 mb-3">
                {roleLabel} · {user.username}
              </p>
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium bg-white/10 text-white hover:bg-rose-600 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Sticky Top Workspace Header (compact h-12 on mobile, h-16 on desktop) */}
        <header className="sticky top-0 z-30 h-12 sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
                <span className="truncate">{systemSettings.nama_sekolah}</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-700 font-medium truncate">
                  {currentItem?.label}
                </span>
              </div>
              <h1 className="font-display font-bold text-sm sm:text-lg text-slate-900 truncate">
                {currentItem?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-semibold text-slate-900 leading-tight">{user.nama}</p>
              <p className="text-xs text-slate-500 leading-tight">
                {roleLabel} · TA {systemSettings.tahun_ajaran}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              aria-label="Keluar dari akun"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 pb-20 lg:pb-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Smartphone Thumb-Zone Bottom Bar (compact h-14, keeps total sticky <= 14% viewport) */}
      <nav
        aria-label="Navigasi cepat smartphone"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid ${
          mobileQuickItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        } h-14 pb-safe no-print`}
      >
        {mobileQuickItems.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold tracking-tight transition-colors ${
                active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'stroke-[2.4]' : ''}`} />
              <span className="truncate max-w-[64px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
