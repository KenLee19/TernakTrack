# PRD TernakTrack
## MVP v1 — Aplikasi Web Monitoring Operasional & Keuangan Farm Ayam Petelur

---

## 1. Ringkasan & Masalah yang Diselesaikan

**TernakTrack** adalah aplikasi web monitoring operasional dan keuangan yang dirancang khusus untuk peternakan ayam petelur (*layer farm*) skala kecil hingga menengah.

Banyak peternakan saat ini masih mengandalkan pencatatan manual menggunakan buku tulis, dokumen Excel terpisah, atau pelaporan berbasis foto melalui WhatsApp. Pola kerja tersebut menimbulkan sejumlah kendala mendasar:

- Pemilik terlambat mendeteksi penurunan produktivitas telur secara dini.
- Tingginya risiko pemborosan dan ketidakefisienan penggunaan pakan.
- Sering terjadi selisih antara pencatatan stok telur fisik dan hasil penjualan.

TernakTrack menjawab permasalahan ini dengan memisahkan antarmuka pencatatan lapangan yang cepat dan terarah bagi **Pekerja Kandang**, sekaligus menyediakan dashboard terpadu bagi **Super Admin** untuk menganalisis margin profitabilitas, efisiensi operasional, serta performa kawanan ayam secara berkala.

---

## 2. Peran Pengguna & Hak Akses Sistem

Sistem menggunakan kontrol akses berbasis peran (*Role-Based Access Control / RBAC*) untuk menjaga integritas data.

### 2.1 Super Admin (Pemilik / Pengelola Utama)

Super Admin memiliki kendali penuh terhadap sistem dengan hak akses sebagai berikut:

- Memantau ringkasan performa farm, grafik tren produksi telur, dan arus kas keuangan secara komprehensif.
- Menerima notifikasi indikator peringatan dini (*Early Warning System*).
- Mengelola konfigurasi daftar kandang, populasi awal, dan akses akun anggota tim.
- Memiliki kendali penuh (*Read, Create, Update, Delete*) terhadap seluruh riwayat log harian dan mutasi keuangan.

### 2.2 Pekerja (Operasional Kandang)

Pekerja bertanggung jawab melakukan pencatatan aktivitas operasional kandang melalui perangkat ponsel pintar.

Hak akses dan tanggung jawab:

- Melakukan pencatatan laporan harian kandang, meliputi:
  - Total panen telur.
  - Jumlah pakan keluar.
  - Mortalitas (kematian) dan afkir ayam.
  - Pengeluaran operasional mendesak.
- Mencatat transaksi pemasukan dan pengeluaran baru di tingkat kandang.
- Dibatasi hanya dapat menyunting laporan miliknya pada tanggal berjalan (hari yang sama).
- Tidak memiliki izin untuk menghapus atau mengubah data historis maupun catatan keuangan yang telah dikonfirmasi.

---

## 3. Ruang Lingkup Fitur (MVP v1 vs v2)

Pengembangan TernakTrack dibagi menjadi dua tahap untuk memastikan fitur utama dapat divalidasi terlebih dahulu sebelum pengembangan lanjutan.

| Kategori | Masuk MVP (v1 — Siap Pilot) | Ditunda ke v2 (Setelah Validasi) |
|---|---|---|
| Autentikasi & Tim | Login email/password via Supabase Auth dan isolasi data per `farm_id` dengan Row Level Security (RLS). | Undangan anggota lewat link otomatis dan pengelolaan multicabang farm dalam satu akun. |
| Operasional Kandang | Form input harian cepat (< 1 menit), konversi sak ke kg otomatis, pemotongan otomatis populasi ayam dan inventaris pakan. | Input laporan operasional dan pencatatan langsung via bot WhatsApp. |
| Monitoring & Keuangan | Kalkulasi KPI utama (HDP, FCR, HPP/kg, Margin), visualisasi tren 7–30 hari, dan indikator peringatan dini otomatis. | Ekspor dan cetak invoice PDF untuk agen/pengepul, sistem absensi dan penggajian anak kandang. |

---

## 4. Rumus Metrik & Aturan Peringatan Dini

Sistem melakukan kalkulasi otomatis terhadap indikator performa utama berdasarkan entri tabel `daily_logs` dan `financial_transactions`.

### 4.1 Hen-Day Production (HDP)

Menghitung rasio produktivitas harian kawanan ayam aktif.

**Rumus:**

```text
HDP (%) = (Telur Bagus (butir) / Populasi Aktif (ekor)) × 100%
```

### 4.2 Feed Conversion Ratio (FCR)

Mengukur efisiensi konversi konsumsi pakan terhadap bobot telur yang dihasilkan.

**Rumus:**

```text
FCR = Pakan Keluar (kg) / Berat Telur (kg)
```

### 4.3 Harga Pokok Produksi (HPP per kg)

Mengidentifikasi batas impas biaya produksi setiap kilogram telur.

**Rumus:**

```text
HPP = (Biaya Pakan + Biaya Operasional) / Berat Telur (kg)
```

### 4.4 Aturan Peringatan Dini (Early Warning System)

Indikator peringatan visual akan langsung aktif pada dashboard Super Admin apabila ditemukan kondisi berikut:

| Indikator | Kondisi Peringatan | Keterangan |
|---|---|---|
| HDP | HDP < 76% | Produktivitas telur berada di bawah ambang batas. |
| FCR | FCR > 2,35 | Rasio konversi pakan membengkak atau tidak efisien. |
| Stok Pakan | Sisa stok < 3,5 hari | Proyeksi ketahanan stok pakan di gudang menipis. |

---

## 5. Arsitektur Teknis & Target Sukses Pilot

### 5.1 Arsitektur Teknologi

TernakTrack menggunakan arsitektur berbasis React SPA dengan Supabase sebagai backend dan database terintegrasi.

| Komponen | Teknologi | Fungsi |
|---|---|---|
| Frontend | React SPA | Membangun antarmuka aplikasi web. |
| Build Tool | Vite | Proses build dan pengembangan aplikasi. |
| Styling | Tailwind CSS | Membangun antarmuka responsif dengan pendekatan mobile-first. |
| Visualisasi | Chart.js | Menampilkan grafik dan tren metrik operasional. |
| Hosting | Vercel | Hosting dan deployment aplikasi frontend. |
| Backend | Supabase | Menyediakan layanan backend terintegrasi. |
| Database | PostgreSQL | Basis data relasional untuk penyimpanan informasi. |
| Authentication | Supabase Auth | Manajemen autentikasi dan sesi pengguna. |
| Database Automation | PostgreSQL Triggers | Menjalankan kalkulasi dan pembaruan stok secara otomatis. |
| Database Security | Row Level Security (RLS) | Mengisolasi data antar-tenant berdasarkan `farm_id`. |

### 5.2 Kriteria Sukses Pilot Farm (Evaluasi 30 Hari)

Keberhasilan implementasi TernakTrack akan dievaluasi melalui tiga indikator utama selama masa uji coba 30 hari.

**1. Adopsi Operasional**

Pekerja kandang mengisi laporan harian secara konsisten minimal 6 hari per minggu selama masa uji coba.

**2. Efisiensi Penggunaan**

Durasi rata-rata pengisian formulir harian melalui ponsel pintar tercatat di bawah 1 menit per sesi.

**3. Validasi Nilai Bisnis**

Super Admin memperoleh kejelasan data produksi dan menyatakan komitmen untuk beralih ke paket berbayar setelah siklus pilot selesai.

---

**Dokumen:** Product Requirements Document (PRD)  
**Produk:** TernakTrack  
**Versi:** MVP v1  
**Fokus:** Monitoring Operasional & Keuangan Peternakan Ayam Petelur