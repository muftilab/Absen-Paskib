import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { apiRequest, setAuthToken, swalAlert } from '../lib/api';
import type { SafeUser, SystemStatus } from '../types';
import { AppLogo } from '../components/AppLogo';

interface LoginPageProps {
  systemStatus: SystemStatus;
  onAuthenticated: (user: SafeUser) => void;
  onSystemInitialized: () => Promise<void>;
}

export function LoginPage({
  systemStatus,
  onAuthenticated,
  onSystemInitialized,
}: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // First-run database initialization state
  const [initNama, setInitNama] = useState('Administrator Sekolah');
  const [initUsername, setInitUsername] = useState('admin');
  const [initPassword, setInitPassword] = useState('');
  const [initSekolah, setInitSekolah] = useState(systemStatus.settings.nama_sekolah);
  const [initEkskul, setInitEkskul] = useState(systemStatus.settings.nama_ekskul);
  const [initPasscode, setInitPasscode] = useState('');
  const [seedSample, setSeedSample] = useState(true);
  const [samplePassword, setSamplePassword] = useState('smpn1234');

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!username.trim() || !password) {
      setErrorMsg('Username dan password wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  async function handleInitDatabase(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (initUsername.trim().length < 3 || initPassword.length < 6) {
      setErrorMsg('Username admin minimal 3 karakter dan password minimal 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/system/init', {
        method: 'POST',
        body: JSON.stringify({
          username: initUsername.trim(),
          password: initPassword,
          nama: initNama.trim(),
          nama_sekolah: initSekolah.trim(),
          nama_ekskul: initEkskul.trim(),
          adminPasscode: initPasscode,
          seedSample,
          samplePassword,
        }),
      });
      setAuthToken(res.token);
      await onSystemInitialized();
      await swalAlert.success(
        'Database Siap Digunakan',
        'Delapan tabel DATABASE_EKS_ABSEN dan akun Admin pertama berhasil dibuat.'
      );
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menginisialisasi database.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      {/* Left Hero Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-[#0B1B36]">
        <img
          src="/src/assets/images/eks_absen_login_hero_1796087591478.jpg"
          alt="Lingkungan sekolah SMP"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B36] via-[#0B1B36]/65 to-[#0B1B36]/30" />

        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-3">
            <AppLogo logoUrl={systemStatus.settings.logo_url} size={42} />
            <div>
              <p className="font-display font-bold text-xl tracking-tight">EKS-ABSEN</p>
              <p className="text-xs text-blue-200">
                Sistem Informasi Kehadiran Ekstrakurikuler
              </p>
            </div>
          </div>

          <div className="max-w-xl">
            <h2 className="font-display font-bold text-3xl xl:text-4xl leading-tight text-balance">
              Pencatatan kehadiran ekstrakurikuler SMP yang cepat, akurat, dan teraudit.
            </h2>
            <p className="mt-4 text-base text-slate-200 leading-relaxed">
              Kelola jadwal latihan, sesi absensi harian, pemindaian QR Code anggota, serta
              rekapitulasi persentase kehadiran secara real-time dalam satu sistem terintegrasi.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <p className="font-mono text-lg font-semibold text-emerald-300">QR + Manual</p>
                <p className="text-xs text-slate-300 mt-0.5">Dua metode absensi</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-blue-300">8 Sheet DB</p>
                <p className="text-xs text-slate-300 mt-0.5">Struktur Google Sheets</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-white">PDF & Excel</p>
                <p className="text-xs text-slate-300 mt-0.5">Laporan siap cetak</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300">
            {systemStatus.settings.nama_sekolah} · Tahun Ajaran {systemStatus.settings.tahun_ajaran}
          </p>
        </div>
      </div>

      {/* Right Authentication / First-Run Setup Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-3 lg:hidden mb-8">
            <AppLogo logoUrl={systemStatus.settings.logo_url} size={40} />
            <div>
              <h1 className="font-display font-bold text-xl text-slate-900">EKS-ABSEN</h1>
              <p className="text-xs text-slate-500">
                Sistem Informasi Kehadiran Ekstrakurikuler
              </p>
            </div>
          </div>

          {!systemStatus.initialized ? (
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Inisialisasi Database Pertama</span>
              </div>
              <h2 className="font-display font-bold text-2xl text-slate-900">
                Konfigurasi Awal EKS-ABSEN
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Database belum diinisialisasi. Buat akun Administrator pertama untuk mengaktifkan
                delapan tabel <span className="font-mono text-xs">DATABASE_EKS_ABSEN</span>.
              </p>

              {errorMsg && (
                <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleInitDatabase} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Sekolah
                    </label>
                    <input
                      type="text"
                      value={initSekolah}
                      onChange={(e) => setInitSekolah(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Ekstrakurikuler
                    </label>
                    <input
                      type="text"
                      value={initEkskul}
                      onChange={(e) => setInitEkskul(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Administrator
                  </label>
                  <input
                    type="text"
                    value={initNama}
                    onChange={(e) => setInitNama(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Username Admin
                    </label>
                    <input
                      type="text"
                      value={initUsername}
                      onChange={(e) => setInitUsername(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password Admin (min. 6)
                    </label>
                    <input
                      type="password"
                      value={initPassword}
                      onChange={(e) => setInitPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="Buat password aman"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                {systemStatus.requiresEnvPasscode && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Passcode Server (ADMIN_PASSCODE)
                    </label>
                    <input
                      type="password"
                      value={initPasscode}
                      onChange={(e) => setInitPasscode(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={seedSample}
                      onChange={(e) => setSeedSample(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span className="text-xs text-slate-700 leading-relaxed">
                      Muat contoh data SMP (2 pembina, 10 siswa dengan token QR, 2 jadwal, dan
                      sesi latihan aktif untuk pengujian).
                    </span>
                  </label>
                  {seedSample && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Password Awal Akun Pembina & Siswa Simulasi
                      </label>
                      <input
                        type="text"
                        value={samplePassword}
                        onChange={(e) => setSamplePassword(e.target.value)}
                        minLength={6}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Inisialisasi Database & Masuk</span>
                </button>
              </form>
            </div>
          ) : (
            <div>
              <p className="text-xs font-medium text-blue-700 mb-1">
                {systemStatus.settings.nama_sekolah}
              </p>
              <h2 className="font-display font-bold text-2xl text-slate-900">
                Masuk ke EKS-ABSEN
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Gunakan username dan password akun Admin, Pembina, atau NIS Siswa Anda.
              </p>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Username / NIS
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username atau NIS"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Masuk</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
