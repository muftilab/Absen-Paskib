export type UserRole = 'ADMIN' | 'PEMBINA' | 'SISWA';
export type RecordStatus = 'AKTIF' | 'NONAKTIF';
export type Gender = 'L' | 'P';
export type AttendanceCode = 'H' | 'I' | 'S' | 'A' | 'T';
export type AttendanceMethod = 'MANUAL' | 'QR' | 'BARCODE';
export type SessionStatus = 'DRAFT' | 'DIBUKA' | 'DITUTUP';

export interface UserRecord {
  user_id: string;
  username: string;
  password_hash?: string;
  role: UserRole;
  ref_id: string;
  nama: string;
  status: RecordStatus;
  created_at: string;
}

export interface SafeUser {
  user_id: string;
  username: string;
  role: UserRole;
  ref_id: string;
  nama: string;
  status: RecordStatus;
  created_at: string;
}

export interface SiswaRecord {
  siswa_id: string;
  nis: string;
  nama: string;
  kelas: string;
  jenis_kelamin: Gender;
  qr_token: string;
  status: RecordStatus;
}

export interface PembinaRecord {
  pembina_id: string;
  nama: string;
  nip: string;
  email: string;
  no_hp: string;
  status: RecordStatus;
  username?: string;
  has_account?: boolean;
}

export interface EkskulRecord {
  ekskul_id: string;
  nama_ekskul: string;
  deskripsi: string;
  pembina_id: string;
  lokasi: string;
  status: RecordStatus;
}

export interface JadwalRecord {
  jadwal_id: string;
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
  lokasi: string;
  keterangan: string;
  status: RecordStatus;
}

export interface SesiAbsensiRecord {
  sesi_id: string;
  tanggal: string; // yyyy-MM-dd
  jadwal_id: string;
  pembina_id: string;
  waktu_buka: string;
  waktu_tutup: string;
  status: SessionStatus;
  keterangan: string;
  // Enriched UI fields
  pembina_nama?: string;
  jadwal_label?: string;
  sudah_absen?: number;
  belum_absen?: number;
  total_siswa_aktif?: number;
}

export interface AbsensiRecord {
  absensi_id: string;
  sesi_id: string;
  siswa_id: string;
  tanggal: string; // yyyy-MM-dd
  waktu: string; // HH:mm:ss
  status: AttendanceCode;
  metode: AttendanceMethod;
  keterangan: string;
  dicatat_oleh: string;
  updated_at: string;
  // Enriched UI fields
  siswa_nama?: string;
  siswa_nis?: string;
  siswa_kelas?: string;
  dicatat_oleh_nama?: string;
}

export interface LogAktivitasRecord {
  log_id: string;
  user_id: string;
  aktivitas: string;
  tabel: string;
  record_id: string;
  waktu: string;
  keterangan: string;
  user_nama?: string;
}

export interface AppSettings {
  nama_sekolah: string;
  alamat_sekolah: string;
  tahun_ajaran: string;
  nama_ekskul: string;
  deskripsi_ekskul: string;
  lokasi_default: string;
  logo_url: string;
  spreadsheet_id: string;
  gas_web_app_url: string;
  connection_mode: 'LOCAL_SYNC' | 'GAS_BRIDGE';
}

export interface SystemStatus {
  initialized: boolean;
  hasAdmin: boolean;
  requiresEnvPasscode: boolean;
  settings: Pick<
    AppSettings,
    'nama_sekolah' | 'nama_ekskul' | 'tahun_ajaran' | 'logo_url' | 'connection_mode'
  >;
}

export interface AttendanceStats {
  H: number;
  I: number;
  S: number;
  A: number;
  T: number;
  total: number;
  persentase: number;
}

export interface MonthlyChartPoint {
  bulan: string;
  label: string;
  H: number;
  I: number;
  S: number;
  A: number;
  T: number;
  persentase: number;
}

export interface StudentSummaryRow {
  siswa_id: string;
  nis: string;
  nama: string;
  kelas: string;
  jenis_kelamin: Gender;
  status: RecordStatus;
  H: number;
  I: number;
  S: number;
  A: number;
  T: number;
  total: number;
  persentase: number;
}

export interface AdminDashboardData {
  totalSiswaAktif: number;
  totalPembinaAktif: number;
  totalPertemuan: number;
  totalKehadiran: number;
  persentaseKehadiran: number;
  statusCounts: AttendanceStats;
  monthlyTrend: MonthlyChartPoint[];
  aktivitasTerbaru: AbsensiRecord[];
  siswaKehadiranRendah: StudentSummaryRow[];
}

export interface PembinaDashboardData {
  totalAnggotaAktif: number;
  jadwalLatihan: JadwalRecord[];
  pertemuanTerakhir: SesiAbsensiRecord | null;
  sesiAktif: SesiAbsensiRecord | null;
  riwayatSesi: SesiAbsensiRecord[];
  statusCounts: AttendanceStats;
  monthlyTrend: MonthlyChartPoint[];
}

export interface SiswaDashboardData {
  siswa: SiswaRecord;
  totalPertemuan: number;
  statusCounts: AttendanceStats;
  riwayatAbsensi: AbsensiRecord[];
  jadwalLatihan: JadwalRecord[];
  monthlyTrend: MonthlyChartPoint[];
}

export type OrgCategory = 'PEMBINA_PELATIH' | 'INTI' | 'BIDANG' | 'ANGGOTA';

export interface StrukturOrganisasiRecord {
  struktur_id: string;
  jabatan: string;
  kategori: OrgCategory;
  nama_pemegang: string;
  ref_role: 'ADMIN' | 'PEMBINA' | 'SISWA' | 'EKSTERNAL';
  ref_id: string;
  kontak: string;
  periode: string;
  urutan: number;
  keterangan: string;
  status: RecordStatus;
  updated_at: string;
}

export interface StrukturCandidate {
  id: string;
  role: 'ADMIN' | 'PEMBINA' | 'SISWA';
  nama: string;
  sublabel: string;
}

export interface StrukturResponse {
  items: StrukturOrganisasiRecord[];
  candidates: StrukturCandidate[];
}

export interface PrintableBarcodeCard {
  card_id: string;
  kategori: UserRole;
  kode_barcode: string;
  nama: string;
  sublabel: string;
  jabatan: string;
  kelas: string;
  identifier: string;
  status: RecordStatus;
}

