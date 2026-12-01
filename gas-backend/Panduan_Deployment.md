# Panduan Pengaturan & Deployment EKS-ABSEN (Google Spreadsheet + Google Apps Script)

## 1. Persiapan Database Google Spreadsheet
1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru.
2. Ubah nama spreadsheet menjadi **`DATABASE_EKS_ABSEN`**.
3. Salin **Spreadsheet ID** dari URL browser:
   `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_ANDA/edit`

## 2. Pengaturan Google Apps Script
1. Di dalam spreadsheet `DATABASE_EKS_ABSEN`, klik menu **Ekstensi (Extensions) -> Apps Script**.
2. Atau buat proyek baru di [script.google.com](https://script.google.com) dan atur **Project Settings -> Script Properties**:
   - Tambahkan properti: `SPREADSHEET_ID` = `<ID Spreadsheet Anda>`
   - Pastikan **Time Zone** proyek di `appsscript.json` adalah **`Asia/Jakarta`**.
3. Buat file `.gs` berikut dan salin kode dari folder `/gas-backend/`:
   - `Code.gs`
   - `Security.gs`
   - `Auth.gs`
   - `User.gs`
   - `Siswa.gs`
   - `Pembina.gs`
   - `Jadwal.gs`
   - `Sesi.gs`
   - `Absensi.gs`
   - `Struktur.gs`
   - `Laporan.gs`
   - `Audit.gs`

## 3. Inisialisasi Database & Akun Admin Pertama
1. Pada editor Apps Script, pilih fungsi **`initializeDatabase`** lalu klik **Run** (Berikan izin akses Google Spreadsheet saat diminta).
2. Sembilan sheet (`USERS`, `SISWA`, `PEMBINA`, `EKSKUL`, `JADWAL`, `SESI_ABSENSI`, `ABSENSI`, `STRUKTUR_ORGANISASI`, `LOG_AKTIVITAS`) akan dibuat otomatis lengkap dengan header tanpa menimpa data yang sudah ada.
3. Untuk membuat akun admin pertama dari editor GAS, jalankan fungsi:
   ```javascript
   function setupAdminAwal() {
     createInitialAdmin('admin', 'PasswordKuat123', 'Administrator Ekskul');
   }
   ```
   *(Hapus atau jangan jalankan ulang fungsi ini setelah akun admin terbuat).*

## 4. Deployment Sebagai Web App
1. Klik **Deploy -> New deployment**.
2. Pilih tipe **Web app**.
3. Atur:
   - **Execute as**: `Me` (pemilik script agar spreadsheet terlindungi dari akses langsung pengguna).
   - **Who has access**: `Anyone` (autentikasi ditangani aman oleh `Auth.gs` & `Security.gs`).
4. Klik **Deploy** dan salin **Web App URL** (`https://script.google.com/macros/s/.../exec`).
5. Tempel URL tersebut di halaman **Pengaturan -> Integrasi Google Spreadsheet** pada aplikasi web EKS-ABSEN atau di environment variable `GAS_WEB_APP_URL`.

## 5. Skenario Pengujian Wajib
1. Login sebagai Admin, Pembina, dan Siswa; pastikan menu di luar hak akses ditolak.
2. Tambahkan data siswa baru dan verifikasi token QR unik (`EKS-...`) terbuat otomatis.
3. Buat jadwal latihan dan buka sesi absensi hari ini.
4. Uji **Absensi Manual** dan **Scan QR Code**: pastikan absensi ganda ditolak, QR tidak valid ditolak, dan sesi tertutup menolak pencatatan baru.
5. Tutup sesi dan uji opsi Auto-Alpa bagi siswa aktif yang belum tercatat.
6. Verifikasi rekap persentase `(H + T) / (H + I + S + A + T) × 100%`, ekspor PDF/Excel, serta jejak audit di `LOG_AKTIVITAS`.
