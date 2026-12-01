# ACD Wabak — Aplikasi Siasatan Wabak & Pengesanan Kes Aktif

Aplikasi telefon (PWA + APK Android) untuk pasukan **CDC, Vektor, Perubatan dan Kesihatan Persekitaran / FSQ** menjalankan siasatan wabak (cth: keracunan makanan, HFMD, ILI, cacar air, denggi) — dari borang ACD hingga **SPOTREP, SITREP dan laporan penuh** dengan **kadar serangan (AR)**, **risiko relatif (RR)**, **lengkung epidemik** dan **tempoh inkubasi** dikira automatik.

🔗 **Buka / pasang app:** https://syaifularis.github.io/acd-wabak/
📦 **APK Android:** https://github.com/SyaifulAris/acd-wabak/releases/latest/download/acd-wabak.apk

## Ciri utama
| Modul | Fungsi |
|---|---|
| **Wabak** | Cipta wabak: lokasi, notifikasi, populasi berisiko, definisi kes, gejala, menu/pendedahan. Templat borang Google Form *Keracunan Makanan SM Sains Segamat* tersedia. |
| **Responden (ACD)** | Borang ikut Google Form: demografi, status sakit, onset, gejala terawal & lain, rawatan, menu Ya/Tidak setiap hidangan, aduan. |
| **Lapangan** | Pemeriksaan premis (gred, pengendali, tifoid, Seksyen 11 Akta Makanan 1983), vektor, sampel & keputusan makmal, log tindakan. |
| **Analisis** | AR responden & populasi, AR mengikut jantina/umur/pekerjaan/tingkatan, lengkung epidemik, gejala, AR spesifik makanan + RR (95% CI) + ujian tepat Fisher, tempoh inkubasi (median, IQR, julat), petunjuk agen, jangkaan tarikh wabak tamat (2× inkubasi maksimum). |
| **Laporan** | SPOTREP & SITREP (bernombor, kes baharu sejak SITREP lepas) — salin / WhatsApp / kongsi. Laporan penuh — cetak/PDF atau Word (.doc dengan carta). Line listing CSV. |
| **Sync berbilang peranti** | Data pasukan disegerak melalui Google Sheet milik PKD (Google Apps Script). Berfungsi **offline** dan disegerak bila talian pulih. Sertai melalui **kod QR / pautan**. |
| **Import Google Form** | Tarik terus respons dari Sheet yang dipautkan ke Google Form, atau import CSV. Lajur & menu dipadankan automatik, tiada rekod berulang. |

## Pasang di telefon
- **Android:** buka pautan di Chrome → ⋮ → *Pasang aplikasi*. Atau pasang fail APK.
- **iPhone / iPad:** buka pautan di Safari → Kongsi ⬆ → *Tambah ke Skrin Utama*.

## Sediakan pelayan sync (sekali sahaja)
1. Pautkan Google Form ke Google Sheet (Form → Respons → *Pautkan ke Helaian*), atau cipta Sheet baharu.
2. Dalam Sheet: **Sambungan → Apps Script** → tampal [`apps-script/Code.gs`](apps-script/Code.gs) → tukar `TEAM_KEY` → Simpan.
3. **Deploy → New deployment → Web app** → *Execute as: Me*, *Who has access: Anyone* → Deploy → Authorize.
4. Dalam app: **Tetapan → Penyegerakan** → tampal URL `/exec` + kunci pasukan → *Simpan & uji*.
5. Kongsi ke ahli pasukan melalui kod QR di Tetapan.

Data disimpan dalam helaian `ACD_DATA`. Menu **ACD Wabak → Jana Line Listing** dalam Sheet menghasilkan helaian `LINE_LISTING` yang mudah dibaca.

## Kaedah statistik
- **AR** = kes / jumlah (responden atau populasi berisiko).
- **RR** = AR terdedah / AR tidak terdedah; 95% CI kaedah log (Katz); pembetulan Haldane (+0.5) jika ada sel kosong.
- **Nilai p**: ujian tepat Fisher dua hujung. Signifikan: p < 0.05 dan had bawah CI > 1.
- **Tempoh inkubasi**: masa hidangan disyaki → onset, bagi kes yang mengambil item disyaki.

## Privasi
Data peribadi (nama, No. KP) disimpan dalam peranti dan Google Sheet milik akaun PKD anda sahaja. Laporan & line listing lampiran tidak memaparkan nama. Kendalikan data mengikut Akta Perlindungan Data Peribadi 2010 dan garis panduan KKM. Kongsi URL pelayan & kunci pasukan dalam pasukan sahaja.

## Struktur
```
index.html, css/, js/          App PWA (tanpa pustaka luar, berfungsi offline)
sw.js, manifest.webmanifest    Pemasangan & cache offline
apps-script/Code.gs            Pelayan sync (Google Apps Script)
.github/workflows/apk.yml      Bina APK Android automatik (Capacitor) setiap push
```
