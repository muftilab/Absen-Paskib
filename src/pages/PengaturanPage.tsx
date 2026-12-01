import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Database,
  FileCode2,
  History,
  KeyRound,
  Save,
  School,
  Upload,
} from 'lucide-react';
import { apiRequest, swalAlert } from '../lib/api';
import type { AppSettings, LogAktivitasRecord, SafeUser } from '../types';
import { AppLogo } from '../components/AppLogo';

type SettingsTab = 'PROFIL' | 'SEKOLAH' | 'AUDIT' | 'GAS';

export function PengaturanPage({
  user,
  onUserUpdated,
  onSettingsUpdated,
}: {
  user: SafeUser;
  onUserUpdated: (u: SafeUser) => void;
  onSettingsUpdated: () => Promise<void>;
}) {
  const isAdmin = user.role === 'ADMIN';
  const [tab, setTab] = useState<SettingsTab>(isAdmin ? 'SEKOLAH' : 'PROFIL');

  // Account & Password state
  const [namaAkun, setNamaAkun] = useState(user.nama);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // School & Ekskul settings state (Admin)
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingGas, setTestingGas] = useState(false);

  // Audit logs (Admin)
  const [logs, setLogs] = useState<LogAktivitasRecord[]>([]);
  const [logFilter, setLogFilter] = useState('');

  // GAS Files (Admin)
  const [gasFiles, setGasFiles] = useState<Array<{ name: string; content: string }>>([]);
  const [selectedGasFile, setSelectedGasFile] = useState('Code.gs');
  const [copiedName, setCopiedName] = useState('');

  useEffect(() => {
    if (isAdmin) {
      apiRequest<AppSettings>('/settings')
        .then(setSettings)
        .catch(() => {});
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && tab === 'AUDIT') {
      const q = logFilter ? `?tabel=${encodeURIComponent(logFilter)}` : '';
      apiRequest<LogAktivitasRecord[]>(`/audit-logs${q}`)
        .then(setLogs)
        .catch(() => {});
    }
    if (isAdmin && tab === 'GAS' && gasFiles.length === 0) {
      apiRequest<{ files: Array<{ name: string; content: string }> }>('/gas/files')
        .then((res) => setGasFiles(res.files))
        .catch(() => {});
    }
  }, [isAdmin, tab, logFilter, gasFiles.length]);

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const res = await apiRequest<{ user: SafeUser }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          nama: namaAkun,
          oldPassword,
          newPassword,
        }),
      });
      onUserUpdated(res.user);
      setOldPassword('');
      setNewPassword('');
      swalAlert.success('Akun Diperbarui', 'Profil dan/atau password berhasil disimpan.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingAccount(false);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const updated = await apiRequest<AppSettings>('/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      await onSettingsUpdated();
      swalAlert.success('Pengaturan Disimpan', 'Identitas sekolah & ekstrakurikuler diperbarui.');
    } catch (err) {
      swalAlert.error('Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingSettings(false);
    }
  }

  function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    if (file.size > 400_000) {
      swalAlert.warning('Ukuran Terlalu Besar', 'Maksimal ukuran file logo adalah 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettings({ ...settings, logo_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleTestGasConnection() {
    if (!settings?.gas_web_app_url) {
      swalAlert.warning('URL Kosong', 'Masukkan URL Web App Google Apps Script terlebih dahulu.');
      return;
    }
    setTestingGas(true);
    try {
      const res = await apiRequest<{ ok: boolean; remote?: { time?: string } }>(
        '/settings/test-gas',
        {
          method: 'POST',
          body: JSON.stringify({ gas_web_app_url: settings.gas_web_app_url }),
        }
      );
      swalAlert.success(
        'Koneksi GAS Berhasil',
        `Web App Google Apps Script merespons aktif (${res.remote?.time || 'OK'}).`
      );
    } catch (err) {
      swalAlert.error('Koneksi Gagal', err instanceof Error ? err.message : 'Error');
    } finally {
      setTestingGas(false);
    }
  }

  async function handleCopyGasFile(name: string, content: string) {
    await navigator.clipboard.writeText(content);
    setCopiedName(name);
    setTimeout(() => setCopiedName(''), 1800);
  }

  const activeGasFile = gasFiles.find((f) => f.name === selectedGasFile) || gasFiles[0];

  return (
    <div className="space-y-5">
      {/* Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1 w-fit">
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('SEKOLAH')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
              tab === 'SEKOLAH'
                ? 'bg-[#0B1B36] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <School className="w-3.5 h-3.5" />
            Identitas Sekolah &amp; Ekskul
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('PROFIL')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
            tab === 'PROFIL' ? 'bg-[#0B1B36] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Profil &amp; Password Akun
        </button>
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setTab('AUDIT')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
                tab === 'AUDIT' ? 'bg-[#0B1B36] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Log Aktivitas
            </button>
            <button
              type="button"
              onClick={() => setTab('GAS')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
                tab === 'GAS' ? 'bg-[#0B1B36] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Google Spreadsheet &amp; GAS
            </button>
          </>
        )}
      </div>

      {/* Tab 1: School & Ekskul Identity */}
      {tab === 'SEKOLAH' && isAdmin && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Identitas Sekolah, Ekstrakurikuler &amp; Logo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tampil pada header aplikasi, kartu QR siswa, dan kop laporan PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
            <AppLogo logoUrl={settings.logo_url} size={56} />
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">Logo Aplikasi / Sekolah</p>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah Logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {settings.logo_url && (
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, logo_url: '' })}
                    className="px-3 py-1.5 text-xs text-rose-600 hover:underline"
                  >
                    Reset Default
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Sekolah
              </label>
              <input
                type="text"
                value={settings.nama_sekolah}
                onChange={(e) => setSettings({ ...settings, nama_sekolah: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tahun Ajaran
              </label>
              <input
                type="text"
                value={settings.tahun_ajaran}
                onChange={(e) => setSettings({ ...settings, tahun_ajaran: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Ekstrakurikuler
              </label>
              <input
                type="text"
                value={settings.nama_ekskul}
                onChange={(e) => setSettings({ ...settings, nama_ekskul: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Lokasi Latihan Default
              </label>
              <input
                type="text"
                value={settings.lokasi_default}
                onChange={(e) => setSettings({ ...settings, lokasi_default: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Alamat Sekolah
            </label>
            <input
              type="text"
              value={settings.alamat_sekolah}
              onChange={(e) => setSettings({ ...settings, alamat_sekolah: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Deskripsi Ekstrakurikuler
            </label>
            <textarea
              rows={2}
              value={settings.deskripsi_ekskul}
              onChange={(e) => setSettings({ ...settings, deskripsi_ekskul: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Profile & Change Password */}
      {tab === 'PROFIL' && (
        <form
          onSubmit={handleSaveAccount}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-lg"
        >
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Profil &amp; Keamanan Akun
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Username: <span className="font-mono font-semibold">{user.username}</span> · Role:{' '}
              {user.role}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Tampilan</label>
            <input
              type="text"
              value={namaAkun}
              onChange={(e) => setNamaAkun(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Password Lama (Wajib untuk konfirmasi)
            </label>
            <input
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Password Baru (opsional, min. 6 karakter)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Kosongkan jika hanya mengubah nama"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>

          <button
            type="submit"
            disabled={savingAccount}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {savingAccount ? 'Menyimpan...' : 'Perbarui Akun'}
          </button>
        </form>
      )}

      {/* Tab 3: Audit Logs */}
      {tab === 'AUDIT' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Jejak Audit Aktivitas (LOG_AKTIVITAS)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mencatat setiap login, perubahan data siswa/pembina, buka/tutup sesi, dan koreksi
                absensi.
              </p>
            </div>
            <select
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Semua Tabel</option>
              <option value="ABSENSI">ABSENSI</option>
              <option value="SESI_ABSENSI">SESI_ABSENSI</option>
              <option value="SISWA">SISWA</option>
              <option value="PEMBINA">PEMBINA</option>
              <option value="JADWAL">JADWAL</option>
              <option value="USERS">USERS</option>
            </select>
          </div>

          {logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Belum ada log aktivitas.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">Waktu (WIB)</th>
                    <th className="text-left font-semibold px-4 py-2.5">Pengguna</th>
                    <th className="text-left font-semibold px-4 py-2.5">Aktivitas</th>
                    <th className="text-left font-semibold px-4 py-2.5">Tabel</th>
                    <th className="text-left font-semibold px-4 py-2.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((l) => (
                    <tr key={l.log_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {l.waktu}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{l.user_nama}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-blue-700">
                        {l.aktivitas}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{l.tabel}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">{l.keterangan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Google Spreadsheet & Google Apps Script Export / Connection */}
      {tab === 'GAS' && isAdmin && settings && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Konfigurasi Spreadsheet &amp; Google Apps Script Web App
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Aplikasi berjalan langsung dengan database 8 tabel terstruktur dan menyediakan
                  seluruh kode backend Google Apps Script (11 modul `.gs` + panduan deployment)
                  untuk dihubungkan ke Google Spreadsheet <span className="font-mono">DATABASE_EKS_ABSEN</span>.
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Google Spreadsheet ID (DATABASE_EKS_ABSEN)
                </label>
                <input
                  type="text"
                  value={settings.spreadsheet_id}
                  onChange={(e) => setSettings({ ...settings, spreadsheet_id: e.target.value })}
                  placeholder="Contoh: 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  URL Web App Google Apps Script (https://script.google.com/...)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={settings.gas_web_app_url}
                    onChange={(e) =>
                      setSettings({ ...settings, gas_web_app_url: e.target.value })
                    }
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={handleTestGasConnection}
                    disabled={testingGas}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 whitespace-nowrap"
                  >
                    {testingGas ? 'Menguji...' : 'Uji Koneksi'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Konfigurasi GAS
              </button>
            </div>
          </div>

          {/* Code Viewer for the 11 .gs modules + Deployment Guide */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900">
                  Kode Sumber Backend Google Apps Script (.gs)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Salin setiap modul ke editor Google Apps Script pada spreadsheet{' '}
                  <span className="font-mono">DATABASE_EKS_ABSEN</span>.
                </p>
              </div>
              {activeGasFile && (
                <button
                  type="button"
                  onClick={() => handleCopyGasFile(activeGasFile.name, activeGasFile.content)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1B36] text-white hover:bg-slate-800"
                >
                  {copiedName === activeGasFile.name ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin {activeGasFile.name}
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid lg:grid-cols-12">
              <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 p-2 flex lg:flex-col gap-1 overflow-x-auto">
                {gasFiles.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => setSelectedGasFile(f.name)}
                    className={`px-3 py-2 text-left text-xs font-mono rounded-md whitespace-nowrap transition-colors ${
                      selectedGasFile === f.name
                        ? 'bg-blue-700 text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
              <div className="lg:col-span-9 p-4 bg-slate-950 text-slate-100 overflow-x-auto max-h-[480px]">
                <pre className="text-xs font-mono leading-relaxed whitespace-pre">
                  {activeGasFile?.content || 'Memuat kode sumber...'}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
