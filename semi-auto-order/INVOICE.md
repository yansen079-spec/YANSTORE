# Uji invoice QRIS Yanstore

Gunakan proyek Supabase uji dengan skema katalog dan fungsi yanstore_is_chat_admin yang sama. Periksa URL Supabase di halaman toko, checkout dan admin sebelum uji. Preview Vercel masih mengacu pada konfigurasi lama. Jangan uji dengan transaksi asli.

1. Pastikan anonymous sign-in aktif dan RLS membatasi pelanggan ke pesanan sendiri. Cek hak tulis katalog hanya untuk admin. Jika belum ada, pasang schema.sql lalu manual-qris.sql sekali. Untuk instalasi lama cek kecocokan struktur dahulu.
2. Jalankan invoice-v2.sql. RPC baru menggunakan harga rupiah bulat atau format Rp10.000. Paket nonstandar perlu lewat WhatsApp. Tidak ada reservasi stok. Cek stok lagi sebelum memenuhi pesanan.
3. Jalankan node semi-auto-order/test-invoice.cjs untuk simulasi. Uji dua sesi pelanggan terpisah, harga palsu, stok habis, klik ganda, refresh dan akses invoice milik sesi lain. Pastikan QRIS statis DANA lama benar milik toko dan kategori usaha diizinkan sebelum rilis.
4. Dari keranjang pilih paket READY, bayar QRIS dan buat invoice. Riwayat menampilkan 50 invoice v2 terakhir dalam sesi browser tersebut. Batas 15 menit hanya menyembunyikan QR, bukan pembatalan pembayaran. Setelah batas waktu cek mutasi sebelum membuat invoice baru.
5. Login admin di toko lalu buka /semi-auto-order/admin.html. Cocokkan transaksi unik di aplikasi merchant, nominal, waktu dan bukti. Satu transaksi hanya untuk satu invoice. Admin menandai Lunas lalu Selesai. Daftar admin mencakup 100 pesanan terakhir termasuk versi lama. Status pelanggan diperbarui tiap 12 detik selama halaman aktif. Tidak ada webhook atau notifikasi WA otomatis.
6. Jangan gunakan RPC lama untuk pembayaran otomatis karena menerima total dari klien. Integrasi berikutnya memerlukan verifikasi backend dan pencatatan referensi provider unik terpisah dari kunci idempotensi manual.

Rollback dengan kembali ke versi web lama. RPC baru bisa dinonaktifkan dengan REVOKE EXECUTE ON FUNCTION public.ys_checkout_v2(text[],text,bigint,uuid) FROM authenticated. Jangan hapus data pesanan.