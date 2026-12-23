# Menghubungkan Kebun Kas ke Supabase

Dokumen ini menyiapkan database bersama untuk owner dan admin. Proyek cloud tetap berada di akun Supabase milik Anda.

## 1. Jalankan skema database

1. Buka proyek Supabase → **SQL Editor** → **New query**.
2. Buka `supabase/schema.sql` di repository, salin seluruh isinya, lalu jalankan di SQL Editor.
3. Buka **Authentication → Users** dan buat akun login owner serta admin menggunakan email masing-masing. Di **Authentication → Settings**, matikan public sign-ups agar pengunjung tidak dapat membuat akun sendiri.
4. Salin UUID tiap akun dari daftar pengguna.
5. Di SQL Editor jalankan perintah berikut untuk setiap pengguna. Ganti nilai contoh dengan UUID dan nama yang benar:

   ```sql
   insert into public.profiles (id, display_name, email, role)
   values ('UUID-AKUN', 'Nama Pengguna', 'email-yang-dipakai-login', 'owner');
   ```

   Untuk akun admin, ubah `role` menjadi `'admin'`. Pastikan hanya akun owner tepercaya yang mendapat role `owner`.

## 2. Konfigurasi lokal

1. Salin `.env.example` menjadi `.env.local` di folder proyek.
2. Di Supabase, buka **Connect** dan salin **Project URL** serta **publishable key** ke `.env.local`:

   ```dotenv
   VITE_SUPABASE_URL=https://project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

3. Jalankan ulang `npm run dev` setelah mengubah `.env.local`.

Publishable key memang digunakan browser. Jangan pernah menambahkan `sb_secret_...`, `service_role`, atau password database ke file `VITE_*`, source code, GitHub, maupun chat.

## 3. Konfigurasi GitHub Pages

Sebelum deploy, tambahkan GitHub Actions repository variables `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` melalui **Settings → Secrets and variables → Actions → Variables**. Build GitHub Pages kemudian menggunakan dua nilai tersebut.

## 4. Persetujuan kas awal oleh owner

Setelah versi aplikasi yang mendukung pengajuan perubahan kas dipasang, jalankan `supabase/admin-cash-edit-owner-approval.sql` satu kali melalui **SQL Editor → New query**. SQL ini mencegah akun admin mengubah nominal kas awal secara langsung, tetapi tetap mengizinkan admin menutup atau membuka status harian. Pengajuan kas awal maupun perubahan nominal baru berlaku setelah owner menyetujuinya di menu **Kontrol Transaksi**.

Form pembelian menyediakan tanggal hari ini atau tanggal sebelumnya. Jika kas untuk tanggal pilihan belum ada, admin mengajukan kas awal untuk tanggal itu dan menunggu persetujuan owner; jika kasnya ditutup, admin mengajukan pembukaan kas. Transaksi baru yang dicatat dengan tanggal lampau tetap disimpan sebagai data baru.

## 5. Edit catatan pembelian hanya oleh owner

Untuk proyek yang sudah menjalankan skema sebelumnya, jalankan `supabase/owner-only-transaction-edits.sql` satu kali melalui **SQL Editor → New query**. Ini menambahkan pengamanan database agar admin tidak dapat mengubah transaksi yang sudah tersimpan. Admin tetap dapat mencatat transaksi baru dan mengajukan pembatalan melalui alur yang tersedia. Owner dapat mengedit catatan dari tabel **Laporan**; total dihitung ulang dari berat bersih dan harga per kg.

## 6. Fitur stok dan penjualan batu

Setelah versi aplikasi dengan menu **Stok Batu** dan **Catat Batu** diterbitkan, jalankan `supabase/stone-feature.sql` satu kali di **SQL Editor → New query**. Owner dapat menambah stok batu. Admin dapat mencatat penjualan dan pemakaian batu untuk kebutuhan kantor, termasuk tanggal, jenis, jumlah, dan catatan. Keduanya mengurangi stok tersedia; riwayat pemakaian terlihat pada halaman admin dan owner.

## 7. Login menggunakan nama pengguna

Untuk proyek cloud yang sudah berjalan:

1. Push dan deploy perubahan aplikasi.
2. Buka Supabase → **SQL Editor → New query**, lalu jalankan seluruh isi `supabase/username-login.sql`. Skrip membuat username awal dari nama profil dan menampilkan daftar username yang dihasilkan.
3. Jika ingin username yang lebih mudah diingat, jalankan contoh `UPDATE` di bagian bawah file SQL dengan UUID akun yang sesuai. Setiap username harus unik.
4. Buka terminal di folder proyek, lalu jalankan:

   ```bash
   npx supabase login
   npx supabase link --project-ref REF_PROYEK
   npx supabase functions deploy login-with-username --no-verify-jwt
   ```

   Ganti `REF_PROYEK` dengan bagian sebelum `.supabase.co` pada URL proyek Supabase.
5. Setelah fungsi selesai diterbitkan, login memakai username dan kata sandi. Email tetap disimpan di Supabase Auth, tetapi tidak perlu dimasukkan di halaman login.

Jangan pernah menaruh kunci `service_role` di `.env.local`, GitHub, atau source aplikasi browser. Edge Function menggunakan kunci tersebut hanya di sisi server.

## 8. Pengamanan Tahap 1: data owner dan kas tertutup

Setelah versi aplikasi yang sesuai diterbitkan, tinjau lalu jalankan `supabase/stage1-cash-lock-security.sql` satu kali melalui **SQL Editor → New query**. Skrip membatasi pembacaan admin dari log aktivitas owner, membuat edit transaksi hanya oleh owner, dan menolak transaksi baru pada tanggal yang kasnya sudah ditutup. Admin tetap dapat menutup kas terbuka; hanya owner yang dapat membuka kembali kas. Skrip juga mengizinkan catatan rekonsiliasi kas awal; catatan ini menyimpan nominal, arah, sumber, dan keterangan tanpa ikut mengubah saldo. Skrip tidak mengubah atau menghapus baris data.

## Catatan

### Undang admin lewat aplikasi

Fitur Kelola Admin cloud memanggil `supabase/functions/invite-admin`. Fungsi memvalidasi access token pengguna, membaca role dari `profiles`, dan hanya menerima role `owner` sebelum mengirim undangan Auth serta membuat profil admin. Fungsi membutuhkan secret `SUPABASE_SERVICE_ROLE_KEY` di environment Edge Functions Supabase; jangan pernah membuat variabel `VITE_` untuk secret tersebut. Deploy fungsi secara manual setelah memeriksa domain redirect undangan pada pengaturan Auth proyek. Perubahan ini belum dijalankan ke proyek Supabase.

- Saat owner pertama kali login, data lama dari localStorage pada perangkat itu digabungkan sekali ke cloud. Baris cloud dengan ID yang sama akan dipertahankan. Lakukan login pertama di perangkat yang menyimpan data lama yang ingin dipindahkan; jangan hapus data browser sebelum proses ini selesai.
- Supabase Auth menyimpan email dan password. Setelah Edge Function username login diterbitkan, pengguna tidak perlu mengetik email di halaman login. Akun demo lokal bukan akun cloud; buat kredensial baru untuk owner dan admin.
- RLS di `schema.sql` membatasi pembacaan ke anggota aktif dan membatasi koleksi yang bisa ditulis admin. Jangan menonaktifkan RLS.
