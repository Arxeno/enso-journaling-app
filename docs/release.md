# Membuat dan memasang Ensō

Semua perintah dijalankan di PowerShell, dari folder proyek di laptop.

## Membuat APK

```powershell
npm ci
npm run release
```

Pertama kali, skrip membuat kunci tanda tangan di `C:\Users\<nama>\.enso\enso-release.jks`
dan meminta password untuknya. **Simpan salinan file dan password itu di tempat aman.**
Android hanya menerima pembaruan yang ditandatangani kunci yang sama. Tanpa kunci itu,
versi berikutnya mengharuskan Ensō dihapus dulu, dan jurnal di HP ikut terhapus.

Kalau build berhenti dengan `Cannot find a Java installation ... languageVersion=17`, pasang
JDK 17 lalu ulangi: `winget install Microsoft.OpenJDK.17`

Build pertama bisa belasan menit. Hasilnya `dist\enso-1.1.0.apk`. Skrip memeriksa APK jadi dan menolaknya kalau bisa memakai
internet, dicadangkan Google, di-debug, atau meminta izin di luar daftar.

## Memasang di HP

Nyalakan USB debugging, colokkan HP, lalu tekan Allow di HP.

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb install -r dist\enso-1.1.0.apk
```

Perintah yang sama dipakai untuk pembaruan; jurnal tetap ada. Buat arsip dulu sebelum
memperbarui. Untuk versi baru, naikkan `version` dan `versionCode` di `app.config.ts`.

"Ensō dev" adalah aplikasi terpisah dengan jurnal sendiri, jadi keduanya bisa terpasang
bersamaan.

Memeriksa izin langsung di HP (`INTERNET` tidak boleh muncul):

```powershell
& $adb shell dumpsys package app.enso.journal | Select-String "android.permission"
```

## Daftar tes manual

Kerjakan dengan tulisan percobaan. Pakai Ensō untuk tulisan sungguhan setelah bagian 1–4 lolos.

### 1. Tulisan tidak pernah hilang
- [ ] Ketik, tunggu 1 detik, lalu Force stop dari pengaturan Android. Buka lagi: teks masih ada.
- [ ] Ketik, langsung tekan Home, lalu hapus dari recent apps. Buka lagi: teks masih ada.
- [ ] Ketik, matikan layar, nyalakan lagi: teks dan posisi kursor tetap.
- [ ] Ganti tema atau ukuran huruf HP di tengah menulis: teks tetap.
- [ ] Tempel sekitar 10.000 kata lalu terus mengetik: tidak tersendat.

### 2. Arsip
- [ ] settings → make an archive → save to a folder. Catat lama "sealing".
- [ ] Pilih folder biasa, bukan Download langsung (Android melarangnya; subfolder boleh).
- [ ] Password salah: muncul pesan yang jelas dan tidak ada yang berubah.
- [ ] settings → erase everything, lalu bring back an archive: semua entri kembali, termasuk fallen leaves.
- [ ] send to an app: coba ke Drive atau aplikasi lain.

### 3. Kunci
- [ ] Nyalakan kunci, tutup aplikasi, buka lagi: prompt sidik jari muncul dan bisa membuka.
- [ ] Batalkan prompt: PIN bisa dipakai, dan prompt tidak langsung muncul lagi.
- [ ] Setelah terbuka, keyboard muncul di halaman hari ini.
- [ ] Tinggalkan lebih dari 1 menit lalu kembali: tulisan tidak terlihat sekilas pun sebelum terkunci.
- [ ] Salah PIN 5 kali: ada jeda 30 detik, tetap berlaku setelah aplikasi ditutup.
- [ ] Recent apps: isi halaman tidak terlihat. Tangkapan layar ditolak.

### 4. Ekspor untuk AI
- [ ] Ekspor 7 hari: cap merah muncul, lalu menu berbagi terbuka.
- [ ] Claude dan ChatGPT ada di menu berbagi, dan menerima file `.md`.
- [ ] copy the text, lalu tempel di aplikasi lain.

### 5. Halaman dan gerak
- [ ] Buka aplikasi: keyboard sudah siap dalam 2 detik.
- [ ] Baris terakhir tidak tertutup keyboard.
- [ ] Ketik beberapa baris di halaman kosong, lalu Force stop dan buka lagi: jarak barisnya tetap sama.
- [ ] Kontrol memudar setelah 3 detik mengetik, dan kembali saat tepi atas disentuh.
- [ ] done: lingkaran digambar 0,8 detik, ada satu getaran lembut, lalu halaman memudar.
- [ ] Remove animations di pengaturan Android: lingkaran langsung utuh, tanpa gerakan.
- [ ] Ikon di layar utama utuh dan tidak terpotong. Android 13 ke atas: coba juga ikon bertema.
- [ ] HP mode gelap: tidak ada kilatan putih saat aplikasi dibuka.
- [ ] Peluncuran pertama: lingkaran, tiga kartu yang bisa digeser, pilihan tema.
- [ ] TalkBack: semua tombol di halaman utama, PIN, dan pengaturan terbaca.

### 6. Tambahan versi 1.1
- [ ] Tinta: kata yang baru diketik sedikit lebih gelap lalu mengering dalam 3 detik. Coba juga saran kata, koreksi otomatis, dan emoji: teks dan kursor tidak pernah melompat.
- [ ] Tinta pada entri sekitar 10.000 kata: mengetik tetap lancar.
- [ ] Suara: nyalakan di settings, tekan done. Mode senyap membuatnya diam.
- [ ] Pengingat: nyalakan (Android 13 ke atas meminta izin), atur beberapa menit ke depan, tutup aplikasi. Muncul tanpa suara, bisa terlambat beberapa menit.
- [ ] Pengingat masih muncul esok harinya, dan setelah HP dinyalakan ulang.
- [ ] journal → search: kata, awalan kata, dan `#tag` ditemukan.
- [ ] journal → stones: batu terbaca di tema terang dan gelap, dan membuka hari yang benar.

### 7. Tanpa internet
- [ ] Semua di atas juga berjalan dalam mode pesawat.
