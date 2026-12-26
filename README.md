# TernakTrack Frontend (React + Vite + Tailwind + Supabase)

Aplikasi monitoring farm ayam petelur dengan pemisahan tampilan **Super Admin** dan **Pekerja** yang langsung terhubung ke database Supabase Anda.

## Struktur Folder

```text
.
├── docs/                       # Dokumentasi produk (PRD)
├── public/                     # Favicon dan aset statis
├── src/
│   ├── components/
│   │   ├── auth/               # Login dan route guard
│   │   ├── brand/              # Maskot/brand mark
│   │   ├── dashboard/          # Dashboard dan pengaturan harga telur
│   │   ├── forms/              # Form input data
│   │   ├── modals/             # Dialog dan modal
│   │   └── ui/                 # Komponen UI bersama
│   ├── context/                # State global farm
│   ├── layouts/                # Layout aplikasi
│   ├── lib/
│   │   ├── api/                # Integrasi Supabase
│   │   ├── domain/             # Logika domain (ayam, telur, pakan, metrik)
│   │   ├── export/             # Export Excel
│   │   └── utils/              # Format dan error helper
│   └── pages/                  # Halaman aplikasi
├── supabase/                   # Migrasi, seed, dan Edge Functions
└── ...
```

Dokumen kebutuhan produk tersedia di `docs/PRD-MVP1.md`.

## Cara Menjalankan di VS Code

1. Ekstrak file zip ini lalu buka foldernya di **VS Code**.
2. Buka Terminal di VS Code (`Ctrl + ~`) dan jalankan:
   ```bash
   npm install
   ```
3. Salin file `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
   Lalu isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (atau `VITE_SUPABASE_PUBLISHABLE_KEY`) dari **Project Settings > API** di dashboard Supabase.
4. Jalankan aplikasi secara lokal:
   ```bash
   npm run dev
   ```
5. Buka URL yang muncul di terminal (biasanya `http://localhost:5173`) dan login menggunakan akun **Super Admin** atau **Pekerja** yang sudah terdaftar di tabel `farm_members`.

## Membuat Akun Pertama & Data Awal

Aplikasi ini belum punya halaman daftar (signup). Akun dibuat manual lewat dashboard Supabase:

1. Buka **Supabase Dashboard > Authentication > Users**, klik **Add user**.
2. Isi email dan password, lalu centang **Auto Confirm User**.
   Project ini memakai `mailer_autoconfirm = false`, jadi user baru wajib dikonfirmasi (centang saat membuat, atau klik link konfirmasi di email).
3. Buka **SQL Editor**, salin isi `supabase/seed.sql`.
4. Ganti baris berikut dengan email akun yang baru dibuat:
   ```sql
   v_email text := 'ganti-dengan-email-anda@example.com';
   ```
5. Jalankan script. Script akan:
   - memakai farm pertama, atau membuat farm baru beserta harga default (dan harga acuan telur PIHPS bila migrasi 0007 sudah dijalankan),
   - mendaftarkan user sebagai `super_admin` di tabel `farm_members`,
   - menambahkan kandang contoh `"Kandang A"` jika farm belum punya kandang (plus 1000 ayam contoh bila migrasi 0002 sudah dijalankan).
6. Login kembali di aplikasi dengan email dan password tersebut.

Jika login gagal dengan pesan **Invalid login credentials**, berarti user belum ada di Supabase Auth atau password salah. Jika muncul layar **Akun Belum Terhubung ke Farm**, berarti langkah `seed.sql` belum dijalankan.

## Grade Telur & Harga PIHPS (Migrasi 0007)

Input telur memakai **Grade A, B, dan C dalam butir**; `Berat Total (kg)` tetap diisi untuk perhitungan FCR. Grade C mencakup telur retak/afkir dan tidak dihitung sebagai telur bagus pada HDP. Harga memakai konversi **16 butir = 1 kg**.

1. Pastikan migrasi `0004_worker_rls.sql` sudah dijalankan (RPC harga memakai helper role farm), lalu jalankan `supabase/migrations/0007_egg_grades.sql` di **SQL Editor** (aman dijalankan ulang). Migrasi menambah kolom harga acuan dan persentase grade di `farms`, kolom grade serta snapshot harga di `daily_logs`, mengisi data laporan lama (Grade A = telur bagus lama, Grade C = telur retak lama), dan membuat RPC `tt_update_farm_egg_pricing` khusus Super Admin.
2. Deploy Edge Function `sync-egg-price` dengan isi `supabase/functions/sync-egg-price/index.ts` melalui **Dashboard > Edge Functions > sync-egg-price** (tempel lalu Deploy), atau jalankan `supabase functions deploy sync-egg-price` jika memakai Supabase CLI. Fungsi memakai secret `SUPABASE_SERVICE_ROLE_KEY` yang sudah ada.
3. Di **Dashboard Super Admin**, klik tombol **Harga Telur**. Tekan **Ambil Harga Resmi (PIHPS)** untuk mengambil harga `Telur Ayam Ras` pasar tradisional tingkat konsumen dari PIHPS Bank Indonesia, atau isi harga manual jika endpoint resmi sedang tidak dapat diakses.
4. Harga Grade A adalah harga acuan PIHPS; Grade B dan Grade C dihitung otomatis dari persentase (default **95%** dan **85%**) dan dapat diubah Super Admin. Setiap laporan menyimpan snapshot harga saat dibuat sehingga nilai historis tidak berubah ketika harga acuan diperbarui.
5. Harga dan nilai telur per grade tampil di form input, riwayat produksi, riwayat pekerja, dashboard, serta export Excel. Jika endpoint PIHPS gagal diakses, modal menampilkan pesan kesalahan dan pengguna tetap dapat menyimpan harga secara manual.

## Menjalankan Migrasi Modul Ayam (0002)

Setelah `seed.sql` berhasil, jalankan migrasi modul ayam per ekor:

1. Buka **SQL Editor** di Supabase Dashboard.
2. Salin seluruh isi `supabase/migrations/0002_ayam.sql`, tempel, lalu klik **Run**.
3. Script ini akan:
   - membuat tabel `ayam` (satu baris per ekor) dengan kode otomatis `AYM-00001`, RLS, dan index,
   - menghitung ulang `kandangs.current_population` dan `kandangs.age_weeks` dari ayam berstatus `aktif`,
   - mengisi data ayam awal di setiap kandang sesuai `current_population` yang sudah ada,
   - menandai ayam `mati`/`afkir` otomatis dari laporan harian pekerja, dan mengembalikan ayam yang tertaut saat laporan dikoreksi atau dihapus admin.
4. Buka menu **Ayam** di aplikasi (khusus Super Admin) untuk mengelola data per ekor.
5. Jika muncul NOTICE tentang trigger lama yang juga mengubah `current_population`, catat nama trigger tersebut dan pastikan tidak bentrok dengan sinkronisasi baru.

Pekerja tidak mengubah data ayam secara langsung. Status ayam berubah otomatis saat pekerja mengisi laporan harian yang berisi jumlah mati atau afkir. Admin tetap dapat mengoreksi status secara manual melalui menu **Ayam**.

## Menjalankan Migrasi Kapasitas Kandang (0003)

Setelah migrasi 0002 berhasil, atur batas maksimal ayam per kandang:

1. Buka **SQL Editor** di Supabase Dashboard.
2. Salin seluruh isi `supabase/migrations/0003_kandang_capacity.sql`, tempel, lalu klik **Run**.
3. Script ini akan:
   - menambah kolom `kandangs.max_population` (default 1000) dan `kandangs.total_population`,
   - menghitung `total_population` dari seluruh ayam yang tercatat di kandang dan mengisi kapasitas awal kandang lama sebesar `maksimal(total ayam tercatat, 1000)`,
   - memblokir penambahan atau pemindahan ayam yang melebihi kapasitas kandang, baik di frontend maupun melalui trigger database,
   - menolak perubahan kapasitas maksimal yang lebih kecil dari jumlah ayam yang sudah tercatat.
4. Atur kapasitas lewat menu **Kandang** → ikon **Sunting**. Kapasitas terpakai menghitung semua ayam yang tercatat di kandang (aktif, mati, afkir, dijual), sedangkan populasi aktif, umur kandang, HDP, dan ketahanan pakan tetap memakai ayam berstatus aktif.
5. Jika kandang contoh sudah berisi 1000 ayam, kapasitas awalnya 1000 ekor (penuh). Naikkan kapasitas lewat **Sunting** sebelum menambah atau memindahkan ayam ke kandang tersebut.

Migrasi 0003 wajib dijalankan setelah 0002. Jika `seed.sql` dijalankan setelah migrasi 0003, kandang contoh baru otomatis memakai kapasitas default 1000 ekor.

## Mengurangi Ayam Massal dari Halaman Kandang

Setiap kartu kandang memiliki tombol **Kurangi** untuk memproses banyak ayam sekaligus tanpa memilih satu per satu:

- Jumlah default 100 ekor dan bisa diubah hingga 1000 ekor per proses.
- Pilih **status sumber** (aktif, mati, afkir, dijual, atau semua status) dan **urutan pengambilan** (kode/DOC terlama atau terbaru).
- Pilih aksi **Hapus**, **Tandai Status**, atau **Pindahkan** ke kandang lain.
- **Hapus** mengurangi pemakaian kapasitas kandang. **Tandai Status** tetap menyimpan data ayam sehingga kapasitas tidak berkurang. **Pindahkan** mengurangi pemakaian kapasitas kandang asal dan mengisi kapasitas kandang tujuan.
- Perpindahan diblokir jika kapasitas kandang tujuan tidak cukup. Laporan harian tetap tersimpan saat ayam dihapus atau statusnya diubah.

## Menjalankan Migrasi Hak Akses Pekerja (0004)

Setelah migrasi 0003 berhasil, kunci hak akses pekerja langsung di database:

1. Buka **SQL Editor** di Supabase Dashboard.
2. Salin seluruh isi `supabase/migrations/0004_worker_rls.sql`, tempel, lalu klik **Run**.
3. Script ini akan:
   - menambah helper role farm, tanggal WIB, dan validasi kandang untuk policy RLS,
   - memastikan trigger lama pada laporan/transaksi tetap berjalan sebagai `security definer`,
   - mengatur `daily_logs`: pekerja boleh membaca semua laporan farm, membuat laporan miliknya sendiri, dan menyunting laporan miliknya hanya pada hari ini (zona waktu `Asia/Jakarta`); pekerja tidak dapat menghapus laporan,
   - mengatur `financial_transactions`: pekerja hanya membaca dan membuat transaksi miliknya sendiri; pekerja tidak dapat mengubah atau menghapus transaksi,
   - mengatur `kandangs`: pekerja hanya dapat membaca; tambah, ubah, dan hapus tetap khusus Super Admin,
   - mempertahankan akses penuh Super Admin terhadap laporan, transaksi, kandang, dan data ayam.
4. Jika sebelumnya ada policy lama yang terlalu longgar, policy `restrictive` pada migrasi ini tetap membatasi akses pekerja. Super Admin tidak terpengaruh.
5. Jika muncul error pada trigger stok pakan setelah migrasi, periksa kembali fungsi trigger yang mengubah `kandangs.feed_stock_kg` di Supabase.

### Hak Akses Pekerja

- Pekerja dapat mengisi laporan harian dan mencatat transaksi baru.
- Pekerja hanya dapat menyunting laporan miliknya pada tanggal hari ini; laporan tanggal sebelumnya terkunci.
- Pekerja tidak dapat menghapus laporan, mengubah/menghapus transaksi, atau mengubah data kandang dan ayam.
- Pekerja dapat membaca laporan seluruh farm untuk kebutuhan rekap pakan.

## Rekap Total Pakan Pekerja

Menu **Rekap Pakan** di navigasi pekerja menampilkan total pakan keluar dari seluruh laporan harian farm:

- Filter berdasarkan kandang dan rentang tanggal (default 30 hari terakhir).
- Ringkasan total pakan (kg dan sak), rata-rata per hari, jumlah laporan, dan estimasi biaya pakan.
- Rincian kontribusi pakan per kandang dan tabel rincian pakan harian.
- Halaman ini hanya untuk membaca data; input dan koreksi laporan tetap melalui menu **Input Harian** dan **Riwayat**.

## Export Excel

Tombol **Export Semua** tersedia di sidebar desktop dan header mobile. Satu kali klik membuka modal pilihan rentang tanggal (default 30 hari terakhir), lalu mengunduh **satu file `.xlsx`** berisi seluruh modul sesuai role:

- **Super Admin**: ringkasan dan rincian Produksi, Keuangan, Rekap Pakan (pakan per kandang dan rincian), Ayam, serta Kandang.
- **Pekerja**: ringkasan dan rincian Rekap Pakan seluruh farm serta Riwayat Saya milik sendiri. Data keuangan, ayam, dan kandang tidak disertakan.

Tanggal berlaku untuk data laporan, produksi, keuangan, pakan, dan riwayat. Data Ayam dan Kandang memakai kondisi terkini. Export mengambil seluruh data pada periode terpilih langsung dari Supabase, bukan hanya halaman tabel yang sedang tampil. Library `xlsx` (SheetJS) dimuat dinamis saat export dijalankan sehingga tidak memperbesar bundle awal aplikasi. Hak akses data tetap mengikuti RLS yang berlaku.

## Deploy ke Cloudflare Workers

Deploy otomatis dari repo GitHub melalui **Cloudflare Workers Builds**, dengan kredensial Supabase disimpan sebagai build variables di dashboard Cloudflare — bukan sebagai file `.env` di repo.

1. Hubungkan repo GitHub (`KenLee19/TernakTrack`) ke Worker `ternaktrack` di **Cloudflare Dashboard → Workers & Pages → ternaktrack → Settings → Build**. Atur:
   - Branch produksi: `master`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: kosongkan
2. Masukkan environment variable Supabase di **Settings → Build → Build variables and secrets** (bukan **Settings → Variables and Secrets**):
   - `VITE_SUPABASE_URL` = URL project Supabase
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key (`sb_publishable_...`)

   Nama harus persis, tanpa tanda kutip atau spasi. Jika memakai preview builds, tambahkan juga di konfigurasi Preview. Menu **Settings → Variables and Secrets** adalah variabel runtime Worker dan tidak dibaca oleh Vite untuk static assets, jadi tidak perlu diisi (boleh dihapus jika sudah terlanjur).
3. Setelah **Save**, jalankan **Retry deployment** atau push commit baru. Perubahan build variables baru berlaku untuk build berikutnya, bukan deployment yang sudah berjalan. Jika build dijalankan sebelum variabel diisi, situs akan menampilkan layar "Konfigurasi Supabase Belum Diisi" — isi variabelnya lalu retry deployment.
4. File `.env` / `.env.production` di komputer lokal tetap dipakai untuk `npm run dev`/build lokal dan sudah masuk `.gitignore` sehingga tidak ikut ke GitHub. Salin dari `.env.example` jika belum ada. Isi env adalah URL dan publishable key yang memang tampil di bundle browser dan diamankan oleh RLS; jangan pernah menaruh `service_role` atau key `sb_secret_...` di repo, file env frontend, maupun build variables.
5. File `wrangler.jsonc` mengatur static assets dari folder `dist` dengan `not_found_handling: "single-page-application"`, sehingga routing SPA React Router tetap berfungsi saat halaman di-refresh. Jangan memakai `_redirects` berisi `/* /index.html 200` karena ditolak Workers sebagai infinite loop.
6. Script `postinstall` di `package.json` menjalankan `npm run build` otomatis setelah dependency ter-install, sebagai jaminan folder `dist` sudah ada sebelum `npx wrangler deploy` dijalankan. Untuk deploy manual dari lokal (opsional), pastikan `.env` atau `.env.production` lokal terisi lalu jalankan `npm run build && npx wrangler deploy`.

Jangan lupa atur **Site URL** dan **Redirect URLs** di Supabase Authentication ke domain Cloudflare.

