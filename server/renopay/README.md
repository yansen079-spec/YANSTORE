# RenoPay ShopeePay — nonaktif

Uji lokal dengan node server/renopay/test.mjs. Tidak ada route publik, kredensial, koneksi database atau perubahan checkout.

Sebelum aktivasi, verifikasi contoh webhook ShopeePay asli yang sudah disensor. Konfirmasi field yang sesuai dengan order_sn. Test memakai pemetaan simulasi. Jangan cocokkan hanya dari nominal.

Implementasikan store di server. claim harus memvalidasi sesi pembeli, kepemilikan, harga, stok dan metode invoice khusus ShopeePay di database. Kunci atomik per invoice, gunakan kembali QR aktif, blokir percobaan ulang bila status tidak pasti. bind menyimpan serial unik, nominal, NMID dan waktu kedaluwarsa. resolveBoundSerial hanya menerima ID yang cocok secara pasti. lookup mengambil data tersimpan. settleOnce perlu mengunci baris, menolak nominal atau metode berbeda, menangani pembayaran terlambat dan memproses stok tepat sekali. Trigger saat ini hanya melayani manual_qris_v2 sehingga perlu migrasi teruji. Jangan aktifkan dua metode pada satu invoice.

Simpan API key hanya di server. Batasi request, teruskan raw body dan X-Signature, jangan catat token. Uji di lingkungan terpisah sebelum menghubungkan route atau merilis.

https://renopay.id/docs/shopeepay/qris
https://renopay.id/docs/shopeepay/qris-status
https://renopay.id/docs/webhook