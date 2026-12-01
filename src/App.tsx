import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiRequest, clearAuthToken, swalAlert } from './lib/api';
import type { SafeUser, SystemStatus } from './types';
import { LayoutShell, NAV_ITEMS, type NavRouteId } from './components/LayoutShell';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { PembinaDashboard } from './pages/PembinaDashboard';
import { SiswaDashboard } from './pages/SiswaDashboard';
import { SiswaPage } from './pages/SiswaPage';
import { PembinaPage } from './pages/PembinaPage';
import { JadwalPage } from './pages/JadwalPage';
import { SesiPage } from './pages/SesiPage';
import { AbsensiManualPage } from './pages/AbsensiManualPage';
import { AbsensiQrPage } from './pages/AbsensiQrPage';
import { ScanBarcodePaskibPage } from './pages/ScanBarcodePaskibPage';
import { CetakBarcodePage } from './pages/CetakBarcodePage';
import { StrukturOrganisasiPage } from './pages/StrukturOrganisasiPage';
import { RekapPage } from './pages/RekapPage';
import { LaporanPage } from './pages/LaporanPage';
import { PengaturanPage } from './pages/PengaturanPage';

export default function App() {
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [activeRoute, setActiveRoute] = useState<NavRouteId>('dashboard');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [booting, setBooting] = useState(true);

  async function refreshSystemStatus() {
    const status = await apiRequest<SystemStatus>('/system/status');
    setSystemStatus(status);
  }

  useEffect(() => {
    refreshSystemStatus()
      .catch(() => {})
      .finally(() => setBooting(false));
  }, []);

  function handleNavigate(route: NavRouteId) {
    if (!user) return;
    const item = NAV_ITEMS.find((i) => i.id === route);
    if (!item || !item.roles.includes(user.role)) {
      swalAlert.error('Akses Ditolak', 'Halaman ini tidak tersedia untuk peran akun Anda.');
      return;
    }
    setActiveRoute(route);
  }

  function handleSelectSessionAndNavigate(sesiId: string, route: NavRouteId) {
    setSelectedSessionId(sesiId);
    handleNavigate(route);
  }

  async function handleLogout() {
    const confirmed = await swalAlert.confirm(
      'Keluar dari EKS-ABSEN?',
      'Sesi login Anda akan diakhiri dengan aman.',
      'Ya, Keluar'
    );
    if (!confirmed) return;

    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Abaikan error jaringan saat logout
    }
    clearAuthToken();
    setUser(null);
    setActiveRoute('dashboard');
    setSelectedSessionId('');
  }

  if (booting || !systemStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-7 h-7 animate-spin text-blue-700" />
        <p className="text-sm font-medium">Memuat sistem EKS-ABSEN...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        systemStatus={systemStatus}
        onAuthenticated={(authUser) => {
          setUser(authUser);
          setActiveRoute('dashboard');
        }}
        onSystemInitialized={refreshSystemStatus}
      />
    );
  }

  function renderContent() {
    if (!user || !systemStatus) return null;
    switch (activeRoute) {
      case 'dashboard':
        if (user.role === 'ADMIN') return <AdminDashboard onNavigate={handleNavigate} />;
        if (user.role === 'PEMBINA') return <PembinaDashboard onNavigate={handleNavigate} />;
        return <SiswaDashboard systemSettings={systemStatus.settings} onNavigate={handleNavigate} />;
      case 'siswa':
        if (user.role === 'SISWA') return <SiswaDashboard systemSettings={systemStatus.settings} onNavigate={handleNavigate} />;
        return <SiswaPage user={user} systemSettings={systemStatus.settings} />;
      case 'pembina':
        if (user.role !== 'ADMIN') return <PembinaDashboard onNavigate={handleNavigate} />;
        return <PembinaPage />;
      case 'jadwal':
        return <JadwalPage user={user} />;
      case 'sesi':
        if (user.role === 'SISWA') return <SiswaDashboard systemSettings={systemStatus.settings} onNavigate={handleNavigate} />;
        return (
          <SesiPage
            user={user}
            onSelectSessionAndNavigate={handleSelectSessionAndNavigate}
          />
        );
      case 'absensi-manual':
        if (user.role === 'SISWA') return <SiswaDashboard systemSettings={systemStatus.settings} onNavigate={handleNavigate} />;
        return <AbsensiManualPage preselectedSessionId={selectedSessionId} />;
      case 'absensi-qr':
        if (user.role === 'SISWA') return <SiswaDashboard systemSettings={systemStatus.settings} onNavigate={handleNavigate} />;
        return <AbsensiQrPage preselectedSessionId={selectedSessionId} />;
      case 'scan-barcode-paskib':
        if (user.role === 'SISWA') return <SiswaDashboard systemSettings={systemStatus.settings} onNavigate={handleNavigate} />;
        return <ScanBarcodePaskibPage preselectedSessionId={selectedSessionId} />;
      case 'cetak-barcode':
        return <CetakBarcodePage user={user} systemSettings={systemStatus.settings} />;
      case 'struktur-organisasi':
        return <StrukturOrganisasiPage user={user} systemSettings={systemStatus.settings} />;
      case 'rekap':
        return <RekapPage user={user} />;
      case 'laporan':
        if (user.role === 'SISWA') return <RekapPage user={user} />;
        return <LaporanPage systemSettings={systemStatus.settings} />;
      case 'pengaturan':
        return (
          <PengaturanPage
            user={user}
            onUserUpdated={setUser}
            onSettingsUpdated={refreshSystemStatus}
          />
        );
      default:
        return null;
    }
  }

  return (
    <LayoutShell
      user={user}
      systemSettings={systemStatus.settings}
      activeRoute={activeRoute}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
    >
      {renderContent()}
    </LayoutShell>
  );
}
