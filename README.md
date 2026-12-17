# Rifyan Aditya Studio: website portfolio

Website portfolio statis. Semua teks dan data project ada di folder `content/`, jadi menambah project **tidak perlu mengubah kode**.

## Struktur folder

```
content/
  site.json              Teks umum: hero, layanan, proses, paket harga, tentang, FAQ, kontak
  projects/
    tumpu.json           Data case study TUMPU (1 file = 1 project)
    tumpu/               Screenshot TUMPU (.webp) + og.jpg untuk preview link
src/
  styles.css             Desain (warna, huruf, tata letak)
  main.js                Interaksi kecil: menu mobile, showcase, validasi form
  favicon.svg, og.png    Ikon tab dan gambar preview link beranda
build.mjs                Script yang merakit halaman HTML ke folder dist/
netlify.toml             Pengaturan Netlify (build command dan publish folder)
```

`dist/` dibuat otomatis oleh build. Jangan diedit dan tidak perlu di-upload ke GitHub.

## Menambah project baru (sekitar 15 menit)

1. Salin `content/projects/tumpu.json`, beri nama baru, misalnya `content/projects/klinik-gigi.json`.
2. Di file baru, ganti `"slug"` menjadi `"klinik-gigi"` (huruf kecil, angka, tanda minus), lalu isi semua teks.
3. Isi `"type"`: `"concept"` untuk perusahaan/data fiktif, `"client"` untuk klien sungguhan. Label di website mengikuti isian ini.
4. Buat folder `content/projects/klinik-gigi/` dan taruh screenshot di sana. Nama file harus sama dengan yang ditulis di JSON (`cover`, `coverMobile`, `showcase`).
5. Atur `"order"` untuk urutan tampil. Project dengan `"featured": true` tampil besar di beranda (cukup satu).
6. Untuk menyembunyikan project sementara: `"published": false`.

Ukuran screenshot yang dipakai: desktop 1600x1000 px, mobile 780x1688 px, format WebP.

## Mengecek di komputer sendiri (opsional)

```
node build.mjs
```

Hasilnya muncul di `dist/`. Bila ada yang belum diisi (nomor WhatsApp, email, harga draft), muncul daftar **PERHATIAN** di layar. Bila ada salah ketik di file JSON, muncul pesan **GAGAL** beserta nama file-nya.

## Deploy

Setiap kali ada perubahan yang di-push ke branch `main` di GitHub, Netlify otomatis menjalankan `node build.mjs` dan memperbarui website. Tidak perlu `npm install`.

## Biaya

Netlify Free: Rp0, 300 credit per bulan (1 production deploy = 15 credit, bandwidth 20 credit/GB). Website ini sekitar 300 KB per kunjungan beranda, jauh di bawah batas untuk portfolio. Netlify Forms (form kontak) gratis.
