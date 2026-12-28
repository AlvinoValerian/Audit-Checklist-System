# Audit Pro — Panduan Identitas Logo (`HexVault AP`)

Panduan ringkas penggunaan resmi identitas visual **Audit Pro** (*HexVault AP* — Isometric 3D Lettermark) untuk tim produk, desain, dan operasional.

---

## 1. Konsep & Varian Resmi
- **Ide Utama:** Monogram 3D isometrik **AP** yang mengunci inisial *Audit Pro* ke dalam siluet heksagon/brankas arsitektural, melambangkan keamanan data terpusat, otoritas audit, dan ketegasan standar operasional cabang.
- **Varian Tata Letak (`Lockup`):**
  1. **Horizontal (`audit-pro-horizontal-*`)** — Utama untuk header web, navbar dashboard, tanda tangan dokumen, dan banner lebar.
  2. **Stacked / Vertikal (`audit-pro-stacked-*`)** — Untuk ruang kotak, poster, lencana acara, dan kartu nama belakang.
  3. **Simbol Saja (`audit-pro-symbol-*`)** — Untuk app icon, favicon browser, avatar profil, dan watermark.
  4. **Wordmark Saja (`audit-pro-wordmark-color`)** — Hanya bila ruang vertikal sangat sempit atau pendamping footer teks.

---

## 2. Pemilihan File (`digital/` vs `web/` vs `source/`)

| Kebutuhan | Lokasi & File yang Dipakai | Catatan |
|---|---|---|
| Header website / React UI | `digital/audit-pro-horizontal-color.svg` (terang) / `source/audit-pro-horizontal-on-dark.svg` (gelap `#143343`) | Selalu gunakan SVG untuk tampilan tajam di semua DPI. |
| Presentasi PPTX / Docs | `digital/audit-pro-horizontal-color-1200.png` atau `audit-pro-stacked-color-1200.png` | PNG transparan resolusi tinggi. |
| Favicon & PWA / Next.js | Seluruh isi folder `web/` + cuplikan `<head>` di `web/head-snippet.html` | Sudah termasuk `favicon.ico`, `16/32/48`, `180` Apple, `192/512` & `maskable`. |
| Ukuran sangat kecil (`≤ 24 px`) | `source/audit-pro-symbol-small.svg` / `web/favicon.svg` | Menggunakan potongan alur *bevel* agar bidang tetap terpisah tajam. |
| Cetak 1 tinta / sablon / bordir | `digital/audit-pro-symbol-black.svg`, `-white.svg`, atau `-mono-143343.svg` | Alur pemisah bidang mencegah monogram menyatu menjadi blok polos. |

---

## 3. Zona Aman (*Clear Space*) & Ukuran Minimum
- **Zona Aman:** Sisakan ruang kosong minimum sebesar **`1 × H` tinggi huruf kapital wordmark** (atau **`¼ × lebar simbol`** pada simbol berdiri sendiri) di keempat sisi logo. Tidak boleh ada teks, tombol, atau tepi kartu yang masuk ke area ini.
- **Ukuran Minimum Layar:**
  - Lockup Horizontal: minimum **120 px** lebar.
  - Lockup Stacked: minimum **80 px** lebar.
  - Simbol Saja: minimum **16 px** (wajib pakai varian `-favicon` / `-small`).
- **Ukuran Minimum Cetak:** Horizontal **30 mm** · Simbol **7 mm**.

---

## 4. Palet Warna Resmi

| Peran Warna | HEX | RGB | CMYK (Estimasi Proses) | Saran Pantone Coated |
|---|---|---|---|---|
| **Primary Deep Harbor** (Sisi kanan `P` & brand utama) | `#143343` | `20, 51, 67` | `70 / 24 / 0 / 74` | `PMS 3035 C` / `PMS 546 C` |
| **Steel Teal** (Sisi kiri `A` / midtone) | `#265D75` | `38, 93, 117` | `68 / 21 / 0 / 54` | `PMS 7699 C` |
| **Sky Highlight** (Atap chevron / highlight) | `#4FA3B8` | `79, 163, 184` | `57 / 11 / 0 / 28` | `PMS 7703 C` |
| **Deep Slate Ink** (Wordmark terang) | `#0E232E` | `14, 35, 46` | `70 / 24 / 0 / 82` | `PMS 433 C` |
| **Luminous Highlight (Dark BG)** | `#7AD3E6` | `122, 211, 230` | *(Layar/Dark Mode saja)* | — |

**Pasangan Latar yang Disetujui:**
- Di atas putih (`#FFFFFF`) atau abu sangat muda (`#F7F9FA`): gunakan **Full Colour (`-color`)**, **Hitam (`-black`)**, atau **Mono (`-mono-143343`)**.
- Di atas brand `#143343` atau gelap (`#0B1B24`): gunakan **`audit-pro-horizontal-on-dark.svg`** atau **Putih Reversed (`-white`)**.

---

## 5. Tipografi & Larangan Penggunaan
- **Wordmark Logo:** Huruf `AUDIT PRO` digambar khusus sebagai *vector outlined paths* geometris (bukan elemen `<text>` aktif dan tidak bergantung pada lisensi font eksternal).
- **Tipografi UI / Dokumen Pendukung:** Gunakan **Inter / Plus Jakarta Sans** (atau font antarmuka sistem Audit Pro).
- **Yang Harus Dihindari (Don'ts):**
  - Jangan menarik/memipihkan proporsi logo secara tidak simetris.
  - Jangan memutar sudut isometrik `30°` atau mengubah susunan posisi simbol vs wordmark.
  - Jangan menambahkan efek *drop shadow*, *glow*, *outline*, atau gradasi warna di luar palet resmi.
  - Jangan mengetik ulang kata `AUDIT PRO` memakai font standar untuk menggantikan wordmark resmi.

---

## 6. Catatan Serah Terima (*Handover Notes*)
- **Hasil Audit Teknis (`svg_audit.py`):** Seluruh master simbol (`color`, `small`) dan lockup (`horizontal`, `stacked`, `wordmark`) menggunakan koordinat vektor murni tanpa elemen `<text>`, gambar raster, filter CSS/SVG, maupun gradasi.
- **Keterbatasan:** Pastikan melakukan pemeriksaan merek dagang (*trademark clearance*) resmi apabila logo akan didaftarkan secara hukum, dan lakukan uji cetak (*Pantone color proof*) sebelum produksi massal seragam atau kemasan cabang.
