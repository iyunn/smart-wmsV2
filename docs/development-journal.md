# Smart Warehouse Management System
# Development Journal

---

# Minggu, 10 Mei 2026

## Aktivitas Hari Ini

Melanjutkan pengembangan **Smart Warehouse Management System** dengan fokus utama pada:

- Modern dashboard UI
- Implementasi Excel upload pipeline
- Parsing DAT Oracle
- Batch processing
- Integrasi Supabase
- Debugging ETL parser

Hari ini menjadi milestone penting karena sistem berhasil melakukan upload dan parsing file DAT Oracle asli hingga data berhasil masuk ke database Supabase.

> **Catatan retrospektif (7 Juni 2026):** Pipeline Excel sudah di-deprecate pada sesi 6 Juni 2026. Lihat entry tersebut.

---

## Tujuan Pengembangan Hari Ini

Membangun sistem upload DAT otomatis yang mampu:

- Membaca file Excel hasil export Oracle
- Melakukan parsing data aset
- Memproses data dalam batch
- Melakukan klasifikasi otomatis
- Menyimpan data ke database Supabase

### Tujuan Utama

Menggantikan proses manual menggunakan:

- Microsoft Excel
- Sorting manual
- VLOOKUP
- Klasifikasi manual

---

## Teknologi yang Digunakan

### Frontend
- Next.js 16
- TypeScript
- Tailwind CSS

### Backend / API
- Next.js Route Handler API

### Database
- Supabase PostgreSQL

### Library
- XLSX (deprecated per 6 Juni 2026)

### Tools
- GitHub
- Vercel
- VS Code

---

## Arsitektur yang Digunakan

### ETL Pipeline Architecture

```text
Excel Upload
    ↓
Excel Parsing
    ↓
Header Validation
    ↓
Data Normalization
    ↓
Batch Processing
    ↓
API Route
    ↓
Supabase Insert
    ↓
Classification Engine
    ↓
Dashboard Analytics
```

> **Catatan retrospektif (7 Juni 2026):** Pipeline diatas adalah versi awal. Sudah diganti dengan TXT bulk-upsert pipeline.

---

## Implementasi Sistem

### Batch Processing

Digunakan untuk:

- Menghindari browser freeze
- Menjaga stabilitas upload data besar

#### Konfigurasi
- 500 row per batch

---

### Raw & Clean Data Architecture

Menggunakan tabel:

- `assets_raw`
- `assets_clean`

#### Tujuan
- Memisahkan data mentah
- Memisahkan data hasil klasifikasi

---

### Keyword-Based Classification

Digunakan untuk:

- Identifikasi jenis barang
- Identifikasi merk
- Normalisasi deskripsi aset

---

## Fitur yang Sudah Berhasil

- Dashboard UI
- Sidebar & Topbar
- Upload DAT Excel
- XLSX Parser
- Batch Upload Processing
- Supabase Integration
- Asset Classification
- DAT Oracle Parsing

---

## Struktur Database Saat Ini

### assets_raw

Menyimpan data mentah hasil upload Oracle.

#### Field Utama
- `kode_asset`
- `toko`
- `kategori_oracle`
- `deskripsi`
- `status`

---

### assets_clean

Menyimpan data hasil klasifikasi.

#### Field Utama
- `jenis`
- `merk`
- `kategori`
- `confidence_score`

---

## Hasil Pengujian

- Upload DAT berhasil diproses
- Data berhasil masuk ke database Supabase
- Sistem berhasil membaca file DAT Oracle asli
- Classifier berhasil mengenali beberapa aset seperti:
  - Printer
  - Scanner
  - Komputer

---

## Catatan Pengembangan Selanjutnya

- Dynamic keyword classifier
- Dashboard analytics realtime
- Monitoring mismatch DAT & Web Tracking
- Reporting system
- AI classification enhancement

---

# Rabu, 13 Mei 2026

## Fitur yang Dikerjakan

- Implementasi halaman Review Assets (`/review`)
- Implementasi sistem keyword rule untuk klasifikasi aset
- Integrasi modal tambah rule dengan Supabase
- Implementasi hook `useKeywordRule`
- Sinkronisasi arsitektur form modal dengan centralized hook state
- Implementasi filter dan review workflow aset unknown
- Perbaikan parsing dan workflow review assets
- Integrasi tabel `keyword_rules`

## Teknologi / Library

- Next.js App Router
- React Hooks
- TypeScript
- Supabase
- Tailwind CSS

## Pendekatan / Metode

- Centralized form state management menggunakan custom hook
- Rule-based classification system
- Adaptive keyword learning
- Client-side review workflow
- Modular component architecture

## Progress

- Sistem review asset berhasil berjalan
- Rule berhasil tersimpan ke Supabase
- Dashboard review berhasil diintegrasikan dengan UI utama
- Persiapan integrasi dashboard utama dengan live Supabase statistics

---

# Minggu, 17 Mei 2026

## Pengembangan Classification System

- Merevisi arsitektur keyword classification menjadi database-driven
- Menghapus seluruh hardcoded keyword rule pada classifier
- Mengimplementasikan dynamic keyword matching menggunakan tabel `keyword_rules`
- Menjadikan `keyword_rules` sebagai single source of truth untuk klasifikasi aset
- Menambahkan dukungan rule terpisah berdasarkan `rule_type`: merk, jenis

## Pengembangan Review Workflow

- Merevisi Add Rule modal agar lebih sederhana dan modular
- Menghapus field kategori dan catatan dari rule system
- Mengimplementasikan form rule berbasis: keyword, rule_type, value

## Pengembangan Navigation & UI

- Menghubungkan halaman Dashboard dan Classification
- Menghapus menu sidebar "Review Assets"
- Menjadikan halaman Review sebagai referensi utama design system

## Arsitektur Sistem

- Mempertahankan arsitektur modular existing
- Memastikan classifier tetap sebagai pure utility function
- Implementasi fetch `keyword_rules` dilakukan di API layer untuk menghindari N+1 query

---

# Sabtu, 6 Juni 2026

## Ringkasan Sesi Pengembangan

Sesi pengembangan intensif dengan fokus pada:

1. Live dashboard Classification dari Supabase
2. Optimasi upload pipeline (bulk upsert)
3. Migrasi parser dari Excel ke TXT Oracle asli
4. Penambahan kolom finansial
5. Keyword rule management (edit, delete, revert)
6. No-merk classification support
7. Word boundary matching fix
8. Warehouse filter (CGA only)
9. PDF Report generation
10. Font consistency fix

---

## 1. Live Classification Dashboard

### Masalah Sebelumnya
- Summary cards masih dummy/hardcoded
- Data tidak terhubung ke Supabase

### Solusi
- Implementasi `useReviewAssets` hook dengan fetch langsung ke `assets_clean`
- Query menggunakan join `assets_raw!inner(toko)` untuk filter warehouse
- Fetch semua data dengan pagination loop (bypass Supabase 1000 row limit)
- Fix kolom `confidence` vs `confidence_score` mismatch antara DB dan TypeScript type

### Hasil
- Summary cards menampilkan data live: Total Unknown, Unknown Merk, Unknown Jenis, Completion %
- Completion % dihitung dari total aset gudang (bukan hanya unknown)

> **Catatan retrospektif (7 Juni 2026):** Join `assets_raw!inner(toko)` dihapus di sesi 7 Juni karena arsitektur CGA-only refactor.

---

## 2. Reclassification Engine

### Implementasi
- API route `/api/reclassify` dengan dua mode:
  - Normal mode: reclassify semua aset Unknown dengan keyword rules aktif
  - Revert mode: targeted revert setelah rule dihapus (`revert_merk` / `revert_jenis`)
- Tombol Reclassify di header Classification page
- Auto-trigger reclassify setelah Add Rule modal berhasil simpan
- Success banner menampilkan jumlah aset yang berhasil diklasifikasi ulang

---

## 3. Keyword Rule Management

### Fitur Baru
- Tab **Keyword Rules** di halaman Classification (dua tab: Review Aset & Keyword Rules)
- Edit rule via modal (inline update ke Supabase)
- Delete rule dengan confirm modal + **auto revert aset terdampak**
- Search/filter di tabel keyword rules
- Badge tipe rule: Merk (violet) / Jenis (blue)

### Targeted Revert Engine
- Saat rule dihapus, API reclassify dipanggil dengan parameter `revert_merk` atau `revert_jenis`
- Hanya aset yang nilainya cocok dengan rule yang dihapus yang di-revert
- Jauh lebih efisien dari full reclassify (misalnya hanya 50 aset terdampak vs 4000+)

---

## 4. No-Merk Classification Support

### Latar Belakang
- Beberapa aset memang tidak memiliki merk (barang generic/non-branded)
- Sebelumnya aset seperti ini akan selalu Unknown merk selamanya

### Implementasi
- Rule type baru: `no_merk`
- Classifier: kalau rule type `no_merk` match dan merk masih Unknown → set `merk = 'Non-Merk'`
- AddRuleModal: tambah opsi "No Merk" di dropdown, sembunyikan field value, tampilkan info hint amber
- UnknownBadge: badge slate dengan icon minus untuk Non-Merk (berbeda dari amber Unknown)
- Priority: rule `merk` spesifik selalu menang atas rule `no_merk` (guard `merk === 'Unknown'`)

---

## 5. Word Boundary Matching Fix

### Masalah
- Keyword pendek seperti "GEA" bisa false positive match ke kata "OMEGA", "EGAL", dll
- Keyword multi-kata seperti "AC SPLIT WALL" tidak match karena regex agresif mengubah "WALL 1" → "WALL1"

### Fix
- Hapus regex `replace(/(\w)\s+(\d)/g, '$1$2')` dari `normalizeText()`
- Implementasi word boundary matching: wrap description dan keyword dengan spasi
  ```ts
  const toSearch = ` ${normalized} `
  const toFind = ` ${normalizedKeyword} `
  ```
- "GEA" hanya match kalau ada sebagai kata utuh: " gea " ✅, "omega" ❌

---

## 6. Upload Pipeline Optimization

### Masalah Sebelumnya
- Sequential insert: 1 row per query → 8,310 queries untuk 4,155 baris → 20 menit

### Solusi: Bulk Upsert
- Semua data di-classify di memory terlebih dahulu
- Satu bulk upsert untuk `assets_raw`, satu bulk upsert untuk `assets_clean`
- Total: 2 queries vs 8,310 queries sebelumnya

### Hasil
- 51,459 baris (ALL DAT) selesai dalam **85.6 detik**
- 0 batch gagal, 0 baris dilewati

### Upsert Strategy
- Unique constraint di `kode_asset` pada `assets_raw`
- `ON CONFLICT (kode_asset) DO UPDATE` → upload DAT terbaru otomatis update data lama
- Tidak ada duplikat, database tidak bengkak

> **Catatan retrospektif (7 Juni 2026):** Performance numbers "51,459 baris (ALL DAT)" itu pengujian dengan dataset ALL DAT. Per 7 Juni 2026 sudah CGA-only, jadi dataset sekarang ~4,145 baris dan upload bahkan lebih cepat lagi.

---

## 7. Migrasi dari Excel Parser ke TXT Parser

### Latar Belakang
- File DAT Oracle asli berformat `.txt` (tab-delimited)
- Export ke Excel menyebabkan angka finansial tidak konsisten:
  - `944.000` (Rp 944 ribu) di TXT → Excel baca sebagai integer `944`
  - Sulit dibedakan antara nilai Rp 944 vs Rp 944.000

### Implementasi
- Buat `txtParser.ts` untuk parse file `.txt` Oracle langsung
- Tab-delimited, angka format Indonesia: `' 6.190.000 '` → `6190000`
- Hapus dependency XLSX untuk upload (lebih ringan)
- Update `UploadSection.tsx`: accept `.txt`, reject `.xlsx`
- Update `types.ts`: tambah kolom finansial `kuantitas`, `biaya_perolehan`, `jumlah_tercatat`

---

## 8. Penambahan Kolom Finansial

### Database Migration
```sql
ALTER TABLE assets_raw
ADD COLUMN IF NOT EXISTS kuantitas integer DEFAULT 1,
ADD COLUMN IF NOT EXISTS biaya_perolehan bigint DEFAULT 0,
ADD COLUMN IF NOT EXISTS jumlah_tercatat bigint DEFAULT 0;
```

### Performance Indexes
```sql
CREATE INDEX IF NOT EXISTS idx_assets_raw_toko ON assets_raw(toko);
CREATE INDEX IF NOT EXISTS idx_assets_clean_jenis ON assets_clean(jenis);
CREATE INDEX IF NOT EXISTS idx_assets_clean_merk ON assets_clean(merk);
```

---

## 9. Warehouse Filter (CGA Only)

### Latar Belakang
- DAT Oracle ALL berisi 51,459 baris (semua cost center: toko, departemen, gudang)
- Sistem ini fokus monitoring gudang: CGA1, CGA2, CGA3
- Non-gudang tetap tersimpan sebagai background data untuk reconciliation

### Definisi Gudang
| Kode | Nama | Fungsi |
|------|------|--------|
| CGA1 | Cadangan General Affairs 1 | Barang baru dari supplier |
| CGA2 | Cadangan General Affairs 2 | Barang bekas layak pakai |
| CGA3 | Cadangan General Affairs 3 | Barang calon pemusnahan |

### Implementasi
- Konstanta `WAREHOUSE_COST_CENTERS = ['CGA1', 'CGA2', 'CGA3']` di `types.ts`
- Fungsi `buildWarehouseFilter()` menghasilkan Supabase filter string
- Filter diterapkan di: `useReviewAssets`, `/api/reclassify`, `/api/reports/dat-summary`
- Performance: query hanya menyentuh 4,145 dari 51,459 total aset

> **Catatan retrospektif (7 Juni 2026):** Strategi ini berubah total. Per 7 Juni 2026 sistem **CGA-only sejak upload** — non-CGA tidak disimpan sama sekali. `buildWarehouseFilter()` dihapus. Lihat entry 7 Juni 2026 untuk detail.

---

## 10. PDF Report Generation

### Implementasi
- Library: `@react-pdf/renderer`
- API route: `GET /api/reports/dat-summary?cost_center=ALL|CGA1|CGA2|CGA3`
- Halaman Reports di sidebar

### Struktur Report
```
Per Cost Center (CGA1/CGA2/CGA3)
  └── Per Kategori Oracle
        └── Per Jenis Barang (dari assets_clean classifier)
              ├── Item (jumlah kode_asset unik)
              ├── Qty (sum kuantitas)
              ├── Perolehan (sum biaya_perolehan)
              └── Tercatat (sum jumlah_tercatat)
```

### Validasi
- Item count dan Qty 100% match dengan Excel manual Oracle
- CGA1: 2,234 item, 2,553 qty ✅
- CGA2: 1,126 item, 1,710 qty ✅
- CGA3: 785 item, 2,059 qty ✅

---

## 11. Sidebar Active State Fix

### Masalah
- Sidebar menggunakan `useState` untuk tracking active item
- Selalu default ke "dashboard" saat halaman di-load ulang

### Fix
- Ganti dengan `usePathname()` dari Next.js
- Fungsi `getActiveId(pathname)` mapping URL → nav item ID
- Active state selalu akurat berdasarkan URL

---

## 12. Font Consistency Fix

### Masalah
- `layout.tsx` menggunakan Geist font (Next.js default)
- `globals.css` mendefinisikan DM Sans
- Konflik menyebabkan font tidak konsisten antar halaman

### Fix
- Ganti Geist → DM Sans + JetBrains Mono di `layout.tsx`
- Gunakan CSS variable `--font-dm-sans` dari `next/font/google`
- Unifikasi `--color-bg` ke `#080e18` di semua halaman

---

## Status Akhir Sesi (6 Juni 2026)

### Fitur Selesai Hari Ini
- ✅ Live Classification Dashboard (Supabase)
- ✅ Reclassification Engine
- ✅ Targeted Revert Engine
- ✅ Keyword Rule Management (Edit + Delete)
- ✅ No-Merk Classification
- ✅ Word Boundary Matching Fix
- ✅ Bulk Upsert Upload Pipeline
- ✅ TXT Parser (Oracle native format)
- ✅ Kolom Finansial (biaya_perolehan, jumlah_tercatat)
- ✅ Warehouse Filter CGA1/CGA2/CGA3
- ✅ PDF Report Export
- ✅ Sidebar Active State Fix
- ✅ Font Consistency

### Next Priority
- Live Dashboard Statistics (summary cards dummy → Supabase)
- Warehouse Analytics (distribusi aset, nilai per kategori)
- Reconciliation Engine (DAT vs Web Tracking)
- Reporting Module Excel export
- Authentication & Role Management

---

# Minggu, 7 Juni 2026

## Ringkasan Sesi Pengembangan

Sesi paling produktif sejauh ini. Major refactor arsitektur + 3 fitur besar:

1. **Performance optimization** halaman Classification (eksplorasi server-side, finalisasi client-side)
2. **CGA-only architecture refactor** — DB tidak lagi simpan non-CGA
3. **TXT parser auto-detect delimiter** — support TAB dan PIPE
4. **Live Dashboard** dengan layout 6 baris (mix live + placeholder)
5. **Monitoring page** dengan 2 tab (DAT live, LPP placeholder)
6. **Upload Data restructure** — page tersendiri dengan 4 panel
7. **Classification bug fixes** — hide kolom Kategori, fix NaN, fix hydration
8. **TypeScript build fix** untuk Vercel
9. **Closing storage architecture** — keputusan desain (belum implementasi)
10. **Surat Jalan Manual Sesi 1** — schema + sidebar dropdown + Buat SJ + Master Tujuan

---

## 1. Performance Optimization Classification Page

### Masalah Awal
- Halaman Classification load 4.52 detik dengan transfer 268 KB
- Beban berat di koneksi internet kantor yang lambat

### Iterasi Solusi

**Iterasi 1: Server-side via API route**
- Bikin `/api/classification/route.ts` yang handle 5 query parallel di server
- Browser cukup 1 request → 1.47 detik / 7.3 KB
- Trade-off: setiap ganti halaman = network request

**Iterasi 2 (Final): Client-side pagination dengan CGA-only**
- Kombinasi dengan refactor CGA-only (data jauh lebih kecil)
- Fetch semua data sekali, manipulate di JS
- Filter/search/pagination instant tanpa network
- `/api/classification/route.ts` **dihapus** karena tidak diperlukan lagi

---

## 2. CGA-Only Architecture Refactor

### Keputusan Strategis
User memutuskan upload DAT CGA-only saja, bukan ALL DAT. Alasan:
- LPP Web Tracking memang hanya support CGA filter (tidak ada export ALL)
- Tidak ada manfaat menyimpan DAT non-CGA karena reconciliation engine fokus CGA
- DB jauh lebih ringan: 51,459 rows → 4,145 rows

### Perubahan Code
- Hapus `buildWarehouseFilter()` dan semua join `assets_raw!inner(toko)` dari query
- Hapus `/api/classification/route.ts`
- Update `useReviewAssets` ke pure client-side dengan fetch DISTINCT
- Update `/api/reclassify/route.ts` — tanpa warehouse filter
- Update `/api/reports/dat-summary/route.ts` — tanpa join warehouse

### File yang Dihapus
- `src/lib/xlsxParser.ts` (sudah deprecated sejak migrasi TXT)
- `src/app/api/classification/` (seluruh folder)
- `src/components/dashboard/DistribusiCostCenter.tsx` (replaced dengan PlaceholderCards)
- `src/components/dashboard/TopJenisChart.tsx` (replaced dengan PlaceholderCards)

---

## 3. TXT Parser Auto-Detect Delimiter

### Masalah
File DAT Oracle baru dari user pakai delimiter PIPE `|` sedangkan file sebelumnya TAB `\t`. Parser sebelumnya hanya support TAB.

### Solusi
Tambah fungsi `detectDelimiter()` di `txtParser.ts`:
- Hitung jumlah `|` vs `\t` di baris pertama header
- Pakai yang lebih banyak
- Sekarang support kedua format secara otomatis

---

## 4. Live Dashboard - 6 Baris Layout

User minta dashboard yang sesuai dengan core thesis (reconciliation). Layout final:

| Baris | Konten | Status |
|---|---|---|
| 1 | Status Data: DAT Update, DAT Closing, LPP Update, LPP Closing | DAT Update LIVE, lainnya placeholder |
| 2 | DAT vs LPP Comparison (3 cards: CGA1, CGA2, CGA3) | Placeholder |
| 3 | Trend Closing Bulanan (chart 12 bulan) | Placeholder |
| 4 | CGA Summary (3 cards: CGA1 hijau, CGA2 kuning, CGA3 merah) | LIVE |
| 5 | Closing vs Update Comparison (per CGA, naik/turun) | Placeholder |
| 6 | Rekap Pengiriman per Kategori | Placeholder |

### CGA Summary Cards (Baris 4)
Parameter per card: Total Barang, Total Qty, Biaya Perolehan, Jumlah Tercatat.

### Keputusan Teknis
- DAT Update terakhir → `MAX(uploaded_at)` dari `assets_raw` (kolom sudah ada index)
- Index baru: `CREATE INDEX idx_assets_raw_uploaded_at ON assets_raw(uploaded_at DESC)`
- LPP & Closing semuanya null → tampil "Belum ada data"
- Welcome banner dynamic (count unknown asset)
- UploadSection **dihapus dari Dashboard**, dipindah ke `/upload`

### File Baru
- `src/app/api/dashboard/stats/route.ts`
- `src/hooks/useDashboardStats.ts`
- `src/components/dashboard/DataStatusCards.tsx` (Baris 1)
- `src/components/dashboard/CGASummaryCards.tsx` (Baris 4)
- `src/components/dashboard/PlaceholderCards.tsx` (Baris 2, 3, 5, 6 — 4 components)

---

## 5. Monitoring Page - 2 Tab

### Konsep
Halaman monitoring untuk awareness reconciliation status. Dua tab terpisah seperti Classification.

**Tab DAT Monitoring:**
- List semua aset DAT yang belum punya SJ di Web Tracking
- Indikasi: aset sudah dikirim fisik tapi belum di-tracking di WT
- Live data dengan tag dummy "Pending" (LPP belum ada)

**Tab LPP Monitoring:**
- List aset LPP yang belum dimutasi secara Oracle DAT
- Empty state (data LPP belum ada)

### Kolom Tabel
Kategori | Jenis | Merk | Cost Center (badge warna) | Kode Aset | Deskripsi | Status

### Cost Center Badge
- CGA1 = hijau (emerald)
- CGA2 = kuning (amber)
- CGA3 = merah (rose)

### Filter & Search
- Filter Cost Center: ALL / CGA1 / CGA2 / CGA3
- Search by kode atau deskripsi
- Pagination client-side

### Summary Cards Per Tab
- **Tab DAT:** Total DAT Aset | Pending SJ WT | Sinkron
- **Tab LPP:** Total LPP | Belum Mutasi DAT | Sinkron (semua "—" karena belum ada data)

### File Baru
- `src/app/api/monitoring/route.ts`
- `src/hooks/useMonitoring.ts`
- `src/app/monitoring/page.tsx`

---

## 6. Upload Data Restructure

### Sebelumnya
Upload DAT di Dashboard (UploadSection component).

### Sekarang
Halaman terpisah `/upload` dengan **4 panel**:
- DAT Update (LIVE — fungsional, pakai UploadSection existing)
- DAT Closing (placeholder)
- LPP Update (placeholder)
- LPP Closing (placeholder)

### Sidebar Rename
"Upload DAT" → "Upload Data"

---

## 7. Classification Page Bug Fixes

- **Hilangkan kolom "Kategori"** dari tabel review (semua Unknown, tidak berguna)
- **Fix "Menampilkan 1–NaN"** karena field `totalCount` undefined → ubah pakai `filtered.length`
- **Hydration warning** dari input search yang di-inject `fdprocessedid` oleh browser extension → fix dengan `suppressHydrationWarning`
- **Toolbar count format:** `a / b aset` dimana a = hasil filter, b = total semua unknown

---

## 8. TypeScript Build Fix (Vercel)

Build error: `'no_merk' is not assignable to type '"jenis" | "merk"'`

### Fix
Di `KeywordRulesTab.tsx`:
- State type include `"no_merk"` di union: `"jenis" | "merk" | "no_merk"`
- `RuleTypeBadge` handle 3 case (jenis/merk/no_merk) dengan warna berbeda (Jenis biru, Merk violet, No Merk slate)

---

## 9. Closing Storage Architecture (KEPUTUSAN, BELUM IMPLEMENTASI)

Diskusi mendalam tentang bagaimana menyimpan data DAT/LPP Closing. **Keputusan strategis:** Tidak simpan row-level data closing, hanya aggregate metrics.

### Schema yang Direncanakan
```sql
CREATE TABLE closing_snapshots (
  id uuid PRIMARY KEY,
  data_type text,           -- 'DAT' | 'LPP'
  period text,              -- '2026-05' (YYYY-MM)
  uploaded_at timestamptz,
  total_items integer,
  total_qty integer,
  total_biaya_perolehan bigint,
  total_jumlah_tercatat bigint,
  breakdown_by_toko jsonb,
  breakdown_by_kategori jsonb,
  breakdown_by_jenis jsonb,
  kode_assets text[]        -- array untuk diff comparison
);
```

### Alasan
- Storage efisien (puluhan ribu rows × N bulan = bengkak kalau row-level)
- Comparison cukup butuh aggregate
- Closing memang sifatnya statis (cuma butuh angka final)

### Mekanisme Upload Closing (Direncanakan)
- User pilih period manual (12 bulan dropdown)
- Parser hitung aggregate in-memory
- Simpan ke `closing_snapshots`
- Data mentah di-discard (tidak masuk `assets_raw`)

### Format Period
- Closing: `2026-05` → display "Mei 2026"
- Update: tanggal upload → display "8 Juni 2026"

---

## 10. Surat Jalan Manual - Sesi 1

### Konteks Bisnis
SJ existing tidak punya autorecap, user harus rekap manual. Kita gantikan dengan sistem yang autorecap.

### Roadmap Multi-Sesi
- **Sesi 1 (selesai):** Schema + Sidebar dropdown + Buat SJ + Master Tujuan
- Sesi 2: List SJ + edit/delete/reschedule
- Sesi 3: Report dashboard + Excel export
- Sesi 4: Monitoring alokasi (checkbox mutasi Oracle)

### Database (3 Tabel Baru)

```sql
-- Master tujuan / cost center penerima
sj_tujuan (id, kode UNIQUE, nama, created_at)

-- Header SJ
surat_jalan (id, no_sj UNIQUE, tanggal, tujuan_id FK,
             pembawa, penerima, status, created_by, approved_by,
             created_at, updated_at)

-- Detail items
surat_jalan_items (id, sj_id FK ON DELETE CASCADE, urutan,
                   jenis, merk, serial_number, qty, satuan,
                   is_baru, is_aktiva, keterangan,
                   mutasi_oracle_status, mutasi_oracle_at, kode_asset)
```

Plus 7 indexes untuk query cepat. RLS allow-all (konsisten dengan pattern existing).

### Sidebar Dropdown
- Parent "Surat Jalan Manual" dengan icon document
- 4 sub-menu: Buat SJ | List SJ | Master Tujuan | Report
- Auto-expand kalau child aktif
- Collapsed mode: klik parent → ke child pertama

### Format No SJ
`SJ-Manual/CGA/YYYY/MM/XXXX`
- Sequence 4 digit, reset per bulan, global unique
- Generated server-side via helper `generateNoSJ()`

### Form Buat SJ — Keputusan UX Final
- Header: Tanggal, Tujuan (searchable dropdown dari `sj_tujuan`), Pembawa
- **Penerima OTOMATIS** = label tujuan (kode + nama), tidak ada input field
- **Approved By HARDCODED** = "SPV/Manager", tidak ada input field
- Items table dengan kolom: No(40) | Jenis(min160) | Merk(min160) | SN(140) | Qty(60) | Satuan(85) | Baru(50) | AT(50) | Keterangan(min150) | Aksi(70)
- Aksi per row: duplicate row (icon arrow down) + delete row (icon trash)
- 2 button submit: "Simpan Draft" (status draft) atau "Submit" (status submitted, redirect `/sj/list`)

### Source Data Dropdown Jenis & Merk
Keputusan setelah analisis trade-off (**tidak buat tabel master baru**):
- Query DISTINCT dari `assets_clean` WHERE jenis/merk != 'Unknown'
- Cache server-side 5 menit TTL (in-memory Node.js)
- Auto-invalidate akan ditambah saat reclassify selesai (Sesi berikutnya)
- Alasan: zero maintenance, always fresh, tidak ada duplikasi data

### Validasi Form
- **Wajib:** Tanggal + Tujuan + minimal 1 baris Jenis terisi
- **Optional:** Pembawa, SN, Merk, Keterangan

### SearchableDropdown Component
- Reusable component dengan search built-in
- Implementasi awal: dropdown clipped oleh `overflow:hidden` parent
- **Fix: pakai React Portal + `position: fixed`** → dropdown render di `document.body`, bebas dari clipping
- Auto-close on scroll/resize/outside-click
- Mode `allowCustom`: izinkan value yang tidak ada di options (untuk jenis/merk baru)

### SatuanSelect Custom
- Native `<select>` di-replace karena styling tidak konsisten dengan tema (font putih di background gelap, tampilan mentah)
- Custom dropdown dengan 5 options (Unit, Set, Pcs, Koli, Pack)
- Styling konsisten dengan SearchableDropdown

### Qty Input
- Awal: `<input type="number">` dengan spinner
- Final: `<input type="text" inputMode="numeric">` + sanitize digit only
- Plus CSS global untuk hilangkan spinner WebKit/Mozilla

### CRUD Master Tujuan
- Halaman `/sj/tujuan` dengan tabel + modals
- Create/Edit modal dengan validasi kode + nama
- Delete modal dengan konfirmasi
- Search by kode atau nama
- Kode auto-uppercase saat save

### Testing Tervalidasi
- Created: 1 master tujuan (XXXX - Toko XXXX)
- Created: 1 surat jalan (SJ-Manual/CGA/2026/06/0001) dengan 4 items
- Validasi: No SJ format benar, penerima otomatis terisi, approved_by hardcoded, items tersimpan dengan urutan benar, mutasi_oracle_status default false

### File Baru
**Backend:**
- `src/app/api/sj/route.ts` (POST create SJ)
- `src/app/api/sj/tujuan/route.ts` (CRUD)
- `src/app/api/sj/master/jenis/route.ts` (5-min cache)
- `src/app/api/sj/master/merk/route.ts` (5-min cache)

**Frontend:**
- `src/app/sj/buat/page.tsx`
- `src/app/sj/tujuan/page.tsx`
- `src/components/sj/SearchableDropdown.tsx`
- `src/components/sj/SJItemsTable.tsx`
- `src/hooks/useSJMaster.ts` (3 hooks)
- `src/lib/sjTypes.ts`

---

## Status Akhir Sesi (7 Juni 2026)

### Major Refactor
- ✅ CGA-only architecture (DB tidak simpan non-CGA)
- ✅ Hapus `buildWarehouseFilter()` dan semua join warehouse
- ✅ Client-side pagination untuk Classification

### Fitur Selesai Hari Ini
- ✅ Live Dashboard 6 baris (DAT Update + CGA Summary live, lainnya placeholder)
- ✅ Monitoring 2-tab page (DAT live, LPP placeholder)
- ✅ Upload Data page (4 panel, DAT Update fungsional)
- ✅ Sidebar dropdown support
- ✅ TXT Parser auto-detect delimiter (pipe/tab)
- ✅ Classification UX polish
- ✅ TypeScript build fix
- ✅ Surat Jalan Manual Sesi 1 (database + Buat SJ + Master Tujuan)

### Next Priority
- Sesi 2 SJ Manual: List SJ + edit/delete/reschedule
- Sesi 3 SJ Manual: Report dashboard + Excel export
- Sesi 4 SJ Manual: Monitoring alokasi (checkbox mutasi Oracle)
- Implementasi Closing snapshots architecture
- LPP Web Tracking integration
- Authentication & Role Management (Supabase Auth)
- DB optimization (materialized view, PostgreSQL function) — deferred sampai semua fitur selesai

---

# Senin, 8 Juni 2026 (Sesi Sore)

## Ringkasan Sesi Pengembangan

Lanjutan sesi Senin pagi. Fokus pada **Surat Jalan Manual Sesi 3** (Report + Excel Export) dan **Fitur Print/PDF SJ** (kritikal karena tanpa print, sistem SJ Manual tidak fungsional end-to-end untuk operasional).

---

## 1. Surat Jalan Manual - Sesi 3 (Report + Excel Export)

### Halaman `/sj/report`

**Filter Panel (4 baris):**
1. Period preset chips: Semua / Hari Ini / Kemarin / 7 Hari / Bulan Ini / Custom
2. Custom date range (muncul saat preset = Custom): Dari - Sampai
3. Multi filter: Tujuan (searchable) | Jenis (searchable) | Status (styled select)
4. Search: Field selector (Semua / No SJ / SN / Pembawa) + input + Reset Filter button

**Hasil info bar:**
> Menampilkan 156 item dari 32 Surat Jalan ke 15 tujuan — Total Qty: 200
> Periode: 1-8 Juni 2026

**Tabel flat (1 row = 1 item barang):**
Tanggal | No SJ | Tujuan | Pembawa | Jenis | Merk | SN | Qty | Satuan | Keterangan | Status

**Layout final tabel** (setelah tweak):
- SN dipersempit 120px → 80px (cuma 6 digit pertama yang relevan)
- Keterangan diperluas 180px → 220px
- min-w table 1280px → 1380px (fix Status column overflow)
- Horizontal scroll otomatis kalau layar sempit

### Excel Export

**Library:** `xlsx` (SheetJS) — ~200KB, paling ringan dan zero server load (generate client-side).

**Format output (single sheet flat, 17 kolom):**
No | Tanggal | No. SJ | Kode Tujuan | Nama Tujuan | Pembawa | Penerima | Jenis | Merk | Serial Number | Qty | Satuan | Baru | AT | Keterangan | Status | Disetujui

**Behavior:**
- Tombol "Export Excel" auto-pakai filter yang sedang aktif
- Filename otomatis: `Laporan-Surat-Jalan-YYYY-MM-DD.xlsx`
- Disabled saat hasil filter kosong
- Column widths auto-set agar readable

### StyledSelect Component

Native `<select>` di Status SJ dan Search Field tidak konsisten dengan tema (font putih di bg gelap, tampilan mentah). Dibuat `StyledSelect` component custom — pattern yang sama dengan `SatuanSelect` di SJItemsTable. Sekarang semua dropdown konsisten.

### Reset Filter Button

Diganti dari text link plain ke button styled amber/jingga (mirip Export Excel button tapi warna amber) + icon refresh. Disabled state (opacity 40%) saat tidak ada filter aktif.

### File Baru
- `src/app/api/sj/report/route.ts` — GET endpoint untuk flat items
- `src/hooks/useSJReport.ts` — fetch wrapper
- `src/lib/excelExporter.ts` — utility export pakai SheetJS
- `src/app/sj/report/page.tsx` — halaman report
- Library `xlsx` ditambahkan ke dependencies

---

## 2. Fitur Print / PDF Surat Jalan

### Konteks
Tanpa print, sistem SJ Manual tidak fungsional secara operasional — user tidak bisa cetak fisik untuk minta TTD. Fitur ini dijadikan prerequisite sebelum Sesi 4.

### PDF Layout — Modern tapi Formal

**Header:** Logo Indomaret + "PT. Indomarco Prismatama / General Affairs Division" + judul "SURAT JALAN" (fresh dengan accent cyan, 2pt border bottom)

**Meta box:** No SJ + Tanggal Pengiriman dalam container slate background

**Tujuan section:** Border-left 3px cyan thick (modern accent style)

**Items table:**
- Header dengan accent biru muda
- Alternating row colors (zebra striping)
- Tag badges inline: hijau "BARU" + biru "AT"
- Kolom: No | Jenis | Merk | Serial No | Qty | Satuan | Tag | Keterangan
- SN pakai font monospace (Courier)

**Total row:** Total Item + Total Qty di bagian bawah tabel

**4 kolom TTD:**
- Dibuat: hardcoded "Admin GA"
- Disetujui: hardcoded "SPV/Manager"
- Pembawa: dari input form
- Penerima: dari label tujuan (auto)

**Footer:**
- Branding "SmartWMS"
- Page number "Halaman X / N" (auto pagination kalau items banyak melebihi 1 halaman A4)

### Library
- `@react-pdf/renderer` — sudah ada di project (sebelumnya dipakai untuk DAT Summary report)
- Tidak perlu library tambahan, sesuai prinsip "tidak menambah dependency tidak perlu"

### Logo Strategy

**Path:** `public/logo-idm.png` (BUKAN `src/assets/` karena Next.js tidak serve dari src ke browser)

**Loading:**
- Logo di-fetch sebagai blob → convert ke base64
- Di-cache di module-level variable (load sekali per session, bukan per generate)
- Fallback ke text "INDOMARET" dengan background cyan kalau file gagal load
- Console.warn kalau gagal (untuk debugging) tapi tidak block proses

**Concern legal:** Logo Indomaret adalah trademark. Untuk demo skripsi (educational) aman. Kalau di-deploy publik atau komersial, perlu ganti.

### Modal Preview (SJPreviewModal)

Modal dengan iframe yang menampilkan PDF preview real-time:
- Generate PDF blob → create object URL → tampilkan di iframe
- 2 button utama: Download PDF (cyan) + Print (emerald)
- Print button buka PDF di tab baru → user tinggal Ctrl+P
- Download button save dengan filename auto: `SJ-Manual-CGA-2026-06-0001.pdf` (slash di-replace dash)
- Loading state dengan spinner saat generate
- Error state dengan retry hint
- Object URL otomatis di-revoke saat modal ditutup (no memory leak)

### Auto-Trigger Modal

Modal preview muncul otomatis di 4 skenario:
1. **Submit Buat SJ baru** → preview → tutup → form reset
2. **Update Edit SJ** → preview → tutup → redirect ke `/sj/list`
3. **Reschedule berhasil** → preview → tutup → refresh list
4. **Klik icon printer hijau** di `/sj/list` row → instant preview anytime

Modal preview SELALU muncul setelah ada perubahan data SJ — user pasti dapat kesempatan print setelah create/edit/reschedule.

### Helper Functions (sjPdfHelpers.ts)

3 utility functions:
- `generateSJPdfBlob(data)` — return Blob untuk preview iframe
- `downloadSJPdf(data)` — trigger browser download
- `openSJPdfForPrint(data)` — buka di tab baru

Semua share logo loader yang sama (cache module-level).

### PreviewWrapper Component

Di list page, ada wrapper component yang handle fetch detail SJ via `useSJDetail`. Saat user klik printer icon, wrapper fetch full data (header + items) lalu pass ke `SJPreviewModal`. Pakai loading state minimalist sambil tunggu fetch.

### File Baru / Diubah
- **NEW** `src/components/sj/SuratJalanPDF.tsx` — PDF document template
- **NEW** `src/lib/sjPdfHelpers.ts` — utility functions
- **NEW** `src/components/sj/SJPreviewModal.tsx` — modal dengan iframe preview
- **UPDATED** `src/app/sj/buat/page.tsx` — replace success state dengan modal trigger
- **UPDATED** `src/app/sj/list/page.tsx` — add print button + auto-preview after reschedule

### Performance Considerations

Sesuai prinsip optimal/enteng:
- Logo cache di memory (1x load per session)
- PDF generate client-side (zero server/DB load)
- Iframe blob URL di-revoke saat tutup modal
- `@react-pdf/renderer` sudah ada di bundle, tidak nambah berat

---

## Status Akhir Sesi (8 Juni 2026, Sore)

### Fitur Selesai
- ✅ Surat Jalan Manual Sesi 3 (Report + Excel Export)
- ✅ Print/PDF feature dengan preview modal
- ✅ Logo Indomaret integration dengan cache strategy

### Next Priority
- Sesi 4 SJ Manual: Monitoring alokasi (checkbox mutasi Oracle)
- Implementasi Closing snapshots architecture
- LPP Web Tracking integration
- Authentication & Role Management

---

# Selasa, 9 Juni 2026

## Ringkasan Sesi Pengembangan

Sesi ini fokus pada 4 hal: Keyword Rule Consistency, SJ Rekap Alokasi refactor, rename sidebar, dan Monitoring DAT overhaul.

---

## 1. Keyword Rule Consistency

### Masalah
Data `keyword_rules` inconsistent — ada value yang sama tapi berbeda casing (misal "CPU" dan "Cpu" dianggap 2 jenis berbeda). Ini menyebabkan Report DAT menampilkan data terfragmentasi padahal merujuk ke jenis yang sama.

### Solusi
Pendekatan UI-level: autocomplete suggestion + disable submit saat terdeteksi casing mismatch. Lebih ringan dari server-side duplicate check (tidak ada network round-trip tambahan).

### Autocomplete Suggestion (AddRuleModal + EditRuleModal)
- Field "Value" (Jenis/Merk) sekarang pakai `AutocompleteInput` component
- Suggestion di-fetch dari `/api/keyword-rules/values?type=jenis|merk`
- Matching case-insensitive saat mengetik — user langsung lihat value yang sudah ada
- Source: `keyword_rules` saja (bukan `assets_clean`) sesuai prinsip "dasar dari keyword rule itu sendiri"

### Disable Submit Saat Mismatch
- Kalau user ketik value yang case-insensitive match dengan existing tapi casing beda (mis. ada "CPU", user ketik "cpu"):
  - Warning hint amber muncul: *Sudah ada value "CPU" — klik untuk pakai casing yang sudah ada*
  - Tombol Simpan **otomatis disabled** (opacity 40%, cursor not-allowed, tooltip on hover)
  - Klik suggestion → value auto-replace ke casing existing → tombol aktif lagi
- Tidak ada server-side check saat submit → hemat 1 Supabase query per save

### Mismatch Detection via Callback
`AutocompleteInput` expose `onMismatchChange` callback:
```ts
onMismatchChange?: (mismatch: { hasMismatch: boolean; existingValue: string | null }) => void
```
Parent (`AddRuleModal` / `EditRuleModal`) track state `valueMismatch` → disable button.

### SQL Migration (One-time)
SQL script `migration-keyword-rules-cleanup.sql` untuk cleanup data existing:
- STEP 1: SELECT duplikat (read-only, aman)
- STEP 2: DELETE duplikat, keep yang `created_at` paling awal
- STEP 3: Verifikasi 0 rows duplikat tersisa
- Setelah cleanup: jalankan Reclassify di `/review`

### File Baru / Diubah
- **NEW** `src/components/review/AutocompleteInput.tsx`
- **NEW** `src/hooks/useKeywordRuleValues.ts`
- **NEW** `src/app/api/keyword-rules/values/route.ts`
- **UPDATED** `src/components/review/AddRuleModal.tsx`
- **UPDATED** `src/components/review/KeywordRulesTab.tsx`
- **UPDATED** `src/hooks/useKeywordRule.ts` (simplified, hapus server-side duplicate check)

---

## 2. SJ Rekap Alokasi — Filter Refactor

### Sebelumnya
Halaman `/sj/report` punya 3 dropdown terpisah: Tujuan (searchable), Jenis Barang (searchable), Status SJ. Terlalu banyak komponen di filter panel, tidak efisien.

### Sesudahnya
Semua filter kolom digabung ke 1 **dropdown CARI** dengan 7 pilihan:
1. Semua Field
2. Tujuan (cari kode/nama)
3. Jenis Barang
4. Status SJ (ketik: Draft / Submitted / Completed)
5. No. SJ
6. Serial Number
7. Pembawa
8. Keterangan ← tambahan baru

Placeholder input dinamis sesuai field yang dipilih (mis. pilih Status → placeholder "Draft / Submitted / Completed").

### Rename Periode
"7 Hari" → **"Minggu Ini"** (lebih natural). Update di label chip + slug untuk filename Excel.

### Dynamic Excel Filename
Nama file Excel sekarang mencerminkan filter aktif:

| Filter Aktif | Nama File |
|---|---|
| Tanpa filter | `Report-Alokasi-Semua-Periode-YYYY-MM-DD.xlsx` |
| Minggu Ini | `Report-Alokasi-Minggu-Ini-YYYY-MM-DD.xlsx` |
| Minggu Ini + Jenis=CPU | `Report-Alokasi-Minggu-Ini-sort-by-Jenis-CPU-YYYY-MM-DD.xlsx` |
| Custom + SN=50185 | `Report-Alokasi-2026-06-01-sd-2026-06-08-sort-by-SN-50185-YYYY-MM-DD.xlsx` |

### File Diubah
- **UPDATED** `src/app/sj/report/page.tsx` — filter refactor + dynamic filename

---

## 3. Rename Sidebar & Headings

Perubahan naming di dropdown "Surat Jalan Manual":
- **"List Surat Jalan"** → **"Daftar Surat Jalan"** (+ heading halaman `/sj/list`)
- **"Report"** → **"Rekap Alokasi"** (+ heading halaman `/sj/report`)

---

## 4. Monitoring DAT — Major Overhaul

### Filter System Baru: Multi-Field Tag Filter

Sebelumnya monitoring hanya punya filter CGA chip + 1 search box sederhana.

Sekarang pakai **multi-field tag filter** dengan AND logic antar tag:
1. Pilih field dari dropdown (Jenis/Merk/Kode Aset/Kategori Oracle/Deskripsi)
2. Ketik value → tekan Enter → jadi tag berwarna
3. Ganti field → ketik lagi → tag baru ditambahkan
4. Logic: AND antar semua tag (Jenis:CPU **AND** Merk:Zyrex)

**Warna tag per field:**
- Jenis → cyan
- Merk → violet
- Kode Aset → blue
- Kategori Oracle → amber
- Deskripsi → slate

**Cost Center chips** tetap single-select (ALL/CGA1/CGA2/CGA3), AND dengan tag filter.

### Fix Cost Center Badge di Tabel

**Masalah:** Data `toko` di DB berisi nama panjang "CGA1 – CADANGAN GENERAL AFFAIRS 1", bukan kode singkat "CGA1". Badge tampil panjang dan merusak layout.

**Fix:** Fungsi `extractCGACode()` dengan regex `/CGA\d/i` — parse nama panjang → kode singkat. Dipakai di CGABadge, filter chip comparison, dan Excel exporter.

```ts
function extractCGACode(toko: string): string {
  const match = toko.match(/CGA\d/i);
  return match ? match[0].toUpperCase() : toko;
}
```

**CGABadge** sekarang tampil kode singkat dengan warna signature:
- CGA1 → emerald
- CGA2 → amber
- CGA3 → rose

### Kolom Tabel Reorder

**Sebelum:** Jenis | Merk | Cost Center | Kategori Oracle | Kode Aset | Qty | Deskripsi | Perolehan

**Sesudah:** Kategori Oracle | Jenis | Merk | Cost Center | Kode Aset | Deskripsi | Qty | Perolehan | **Tercatat** ← tambahan

Data auto-sorted by 5 kolom pertama: Kategori Oracle → Jenis → Merk → Cost Center → Kode Aset.

### Horizontal Scroll
Tabel dibungkus `overflow-x-auto` + `min-w-[1380px]` untuk accommodate 9 kolom.

### Export Excel 2 Sheet

**Sheet 1 — Summary:**
Group per Jenis × Cost Center dengan subtotal per Jenis + Grand Total.
Kolom: Jenis | Cost Center | Total Item | Total Qty | Biaya Perolehan | Jumlah Tercatat

**Sheet 2 — Detail DAT:**
1 row = 1 aset, sorted Jenis → Cost Center.
Kolom: No | Jenis | Merk | Cost Center | Kategori Oracle | Kode Aset | Deskripsi | Qty | Biaya Perolehan | Jumlah Tercatat

**Nama file dinamis:**
- `Monitoring-DAT-Semua-CGA-sort-by-Jenis-CPU-Super-Blender-2026-06-09.xlsx`

### File Baru / Diubah
- **NEW** `src/components/monitoring/TagInput.tsx`
- **NEW** `src/lib/monitoringExporter.ts`
- **UPDATED** `src/app/monitoring/page.tsx`
- **UPDATED** `src/app/api/monitoring/route.ts`
- **UPDATED** `src/hooks/useMonitoring.ts`

---

## Status Akhir Sesi (9 Juni 2026)

### Selesai Hari Ini
- ✅ Keyword Rule Consistency (autocomplete + disable submit on mismatch)
- ✅ SQL migration cleanup duplikat existing
- ✅ SJ Rekap Alokasi filter refactor (7-field unified search)
- ✅ Dynamic Excel filename
- ✅ Rename sidebar: Daftar SJ + Rekap Alokasi
- ✅ Monitoring DAT overhaul (multi-field tag filter + Excel export 2 sheet)
- ✅ extractCGACode fix untuk data DB nama panjang
- ✅ Kolom tabel reorder + sort + Tercatat column

### Next Priority
- Sesi 4 SJ Manual: Monitoring alokasi (checkbox mutasi Oracle)
- Closing snapshots architecture (DAT/LPP Closing upload)
- LPP Web Tracking integration
- Authentication & Role Management

---

# Selasa, 9 Juni 2026 (Sesi Sore — Bug Fixes)

## Ringkasan

Sesi fokus pada berbagai bug fix yang ditemukan saat testing operasional.

---

## 1. SearchableDropdown — Keyboard Navigation & Tab Support

### Masalah
- Arrow Up/Down tidak berfungsi di dropdown Jenis/Merk pada form Buat SJ
- Tidak bisa scroll dropdown list (dropdown hilang saat scroll)
- Setelah pilih item, Tab tidak pindah ke kolom berikutnya

### Root Cause
- Tidak ada handler ArrowUp/ArrowDown di search input
- Event listener `scroll` dengan `capture: true` intercept semua scroll event termasuk scroll di dalam dropdown list sendiri
- Setelah pilih item, fokus kembali ke `document.body` bukan ke trigger button

### Fix
- Tambah keyboard navigation: ArrowUp/Down navigasi highlight, Enter/Tab pilih item
- Mouse hover sync dengan highlight state
- `onMouseDown preventDefault` fix click-before-blur bug
- Auto-focus search input saat dropdown buka
- Auto-scroll highlighted item ke viewport
- Tab: pilih item ter-highlight → fokus ke trigger → Tab natural browser ke elemen berikutnya
- Scroll close guard: cek apakah scroll terjadi di dalam `dropdownRef` sebelum close
- `forwardRef` support untuk external focus control
- Hapus `memo()` wrapper dari `forwardRef` (React 19 compatibility)

### File Diubah
- **UPDATED** `src/components/sj/SearchableDropdown.tsx`

---

## 2. Cache Invalidation Setelah Edit/Delete Keyword Rule

### Masalah
Setelah edit atau delete keyword rule, dropdown Jenis/Merk di form Buat SJ dan suggestion di AddRuleModal masih menampilkan data lama — harus tunggu 5 menit TTL atau refresh manual.

### Root Cause
`KeywordRulesTab.tsx` tidak memanggil invalidate cache setelah `UPDATE` (edit) atau `DELETE` rule. Hanya `useKeywordRule` (add rule) yang sudah invalidate cache.

### Fix
Tambah fungsi `invalidateAllCaches()` di `KeywordRulesTab.tsx` yang dipanggil setelah:
- Edit rule berhasil (setelah `onSaved()`)
- Delete rule berhasil (setelah revert + `onDeleted()`)

```ts
function invalidateAllCaches() {
  fetch("/api/keyword-rules/values", { method: "DELETE" }).catch(() => {});
  fetch("/api/sj/master/jenis",      { method: "DELETE" }).catch(() => {});
  fetch("/api/sj/master/merk",       { method: "DELETE" }).catch(() => {});
}
```

Sekarang semua aksi rule (add/edit/delete) → cache langsung bersih → UI langsung fresh.

### File Diubah
- **UPDATED** `src/components/review/KeywordRulesTab.tsx`

---

## 3. Fix Revert no_merk Rule Saat Delete

### Masalah
Saat rule `no_merk` dihapus via UI, aset yang ter-klasifikasi "Non-Merk" tidak otomatis revert ke Unknown.

### Root Cause
`DeleteConfirmModal` di `KeywordRulesTab` salah kirim body ke `/api/reclassify`:
```ts
// SALAH — no_merk masuk ke else branch
if (rule.rule_type === "merk") body.revert_merk = rule.value;
else body.revert_jenis = rule.value;  // kirim revert_jenis = "Non-Merk" — tidak ada aset dengan jenis "Non-Merk"
```

### Fix
```ts
if (rule.rule_type === "merk")          body.revert_merk  = rule.value;
else if (rule.rule_type === "no_merk")  body.revert_merk  = "Non-Merk";
else                                    body.revert_jenis = rule.value;
```

---

## 4. Classifier 2-Pass Logic

### Masalah
Aset dengan deskripsi mengandung keyword `no_merk` sekaligus keyword `merk` spesifik (mis. "DVR 16 CH Dahua") bisa ter-klasifikasi sebagai Non-Merk kalau rule `no_merk` "DVR" diproses sebelum rule `merk` "DAHUA" di loop.

### Fix
Ganti 1 loop menjadi 2 pass:

**Pass 1:** Loop semua rules, skip `no_merk`, proses jenis + merk spesifik dulu.

**Pass 2:** Hanya dijalankan kalau merk **masih Unknown** setelah Pass 1 — baru cek `no_merk` rules sebagai fallback.

Dengan ini, merk spesifik **selalu menang** atas `no_merk` regardless urutan rules di DB.

### File Diubah
- **UPDATED** `src/lib/classifier.ts`

---

## 5. Fix cellToNumber — Oracle DAT Desimal Format

### Masalah
Nilai `jumlah_tercatat` di DB jauh lebih besar dari yang seharusnya. Contoh: `10164583.33` di file TXT tersimpan sebagai `1016458333` di DB (100x lebih besar).

### Root Cause
Fungsi `cellToNumber` di `txtParser.ts` menggunakan:
```ts
const cleaned = str.replace(/\./g, "").replace(/,/g, ".");
```
Ini hapus **semua titik** tanpa melihat konteks. Padahal Oracle export kadang menggunakan titik sebagai desimal (`10164583.33`) bukan sebagai ribuan — sehingga titik desimal ikut terhapus.

### Fix: Smart dot detection
```ts
if (str.includes(",")) {
  // Format Indonesia: titik=ribuan, koma=desimal
  cleaned = str.replace(/\./g, "").replace(",", ".");
} else {
  const dotParts = str.split(".");
  if (dotParts.length > 2) {
    // Lebih dari 1 titik → semua titik adalah ribuan
    cleaned = str.replace(/\./g, "");
  } else if (dotParts.length === 2 && dotParts[1].length <= 2) {
    // Tepat 1 titik + ≤2 digit → titik adalah desimal
    cleaned = str;
  } else {
    // Tepat 1 titik + 3 digit → titik adalah ribuan
    cleaned = str.replace(/\./g, "");
  }
}
```

Format yang di-handle:
| Input | Output | Konteks |
|---|---|---|
| `2.383.000` | `2383000` | Titik ribuan |
| `10.164.583,33` | `10164583` | Format Indonesia |
| `10164583.33` | `10164583` | Titik desimal |
| `2383000` | `2383000` | Plain integer |

### Tindakan Lanjutan
Setelah deploy fix ini, **upload ulang file DAT** agar data di DB ter-parse ulang dengan benar.

### File Diubah
- **UPDATED** `src/lib/txtParser.ts`

---

## Status Akhir Sesi (9 Juni 2026, Sore)

### Selesai
- ✅ SearchableDropdown keyboard navigation + Tab support + scroll fix
- ✅ Cache invalidation setelah edit/delete keyword rule
- ✅ Fix revert no_merk rule saat delete
- ✅ Classifier 2-pass logic (merk spesifik > no_merk)
- ✅ cellToNumber fix untuk Oracle DAT desimal format

### Action Required
- ⚠ Upload ulang file DAT TXT setelah deploy — data `jumlah_tercatat` di DB perlu di-refresh dengan parser baru

---

# Selasa, 9 Juni 2026 (Sesi Malam)

## Ringkasan Sesi

Sesi fokus pada: bulk insert master tujuan, keputusan arsitektur upload DAT, implementasi delete-then-insert pipeline, perencanaan fitur "Changed" di Classification, dan berbagai bug fix minor.

---

## 1. Bulk Insert 928 Master Tujuan

928 data tujuan di-import dari file Excel (`list-tujuan.xlsx`) via SQL INSERT yang di-generate otomatis dari Python script. Query pakai `ON CONFLICT (kode) DO UPDATE SET nama = EXCLUDED.nama` supaya aman kalau ada kode yang sudah exist (tidak error duplikat).

---

## 2. Rekap Alokasi — Sort by No. SJ Desc

Tabel di halaman `/sj/report` (Rekap Alokasi) sekarang di-sort by **No. SJ descending** (terbaru di atas), lalu urutan item dalam SJ yang sama ascending.

Sort by No. SJ string sudah otomatis sort by tanggal juga karena format `SJ-Manual/CGA/YYYY/MM/XXXX` embed tahun dan bulan di dalam string.

**File Diubah:**
- **UPDATED** `src/app/sj/report/page.tsx`

---

## 3. Keputusan Arsitektur Upload DAT — Full Replace Strategy

### Konteks
Diskusi tentang bagaimana sistem menyikapi 3 skenario saat upload DAT terbaru:
1. Nomor DAT yang masih ada → overwrite dengan data terbaru
2. Nomor DAT yang sudah dimutasi Oracle (hilang dari file) → harus hilang dari DB
3. Nomor DAT baru (mutasi masuk ke CGA) → harus masuk DB

### Keputusan: Delete-then-Insert (Full Replace)

Alasan:
- DAT Oracle adalah **full snapshot** — isinya seluruh DAT di CGA pada hari request
- Aset yang tidak ada di file terbaru = sudah dimutasi keluar CGA
- Upsert lama tidak bisa deteksi aset yang hilang → DB lama-lama nyampah dengan aset stale
- Full replace = DB selalu cermin kondisi gudang hari ini, tidak lebih tidak kurang

History aset yang keluar CGA **tidak disimpan di DB** — akan ditangani nanti via fitur Rekap Alokasi (target fitur masa depan).

### Implementasi
Upload DAT baru
→ DELETE semua assets_raw (assets_clean ikut terhapus via CASCADE)
→ INSERT fresh dari file (batch 500 rows)
→ Classifier jalan otomatis

Keyword rules **tidak tersentuh** — di tabel terpisah, tidak ikut cascade.

**File Diubah:**
- **UPDATED** `src/app/api/process/route.ts` — dari upsert ke delete-then-insert

### Bug Aktif
Setelah implementasi, INSERT hanya masuk **27 dari 4527 rows**. DELETE sudah benar (verified: `COUNT(*) = 0` setelah delete). Berarti masalah di sisi **client** — data yang dikirim dari frontend ke `/api/process` kemungkinan hanya 27 rows bukan 4527. File yang perlu dicek: `UploadSection.tsx` dan `batchProcessor.ts`. Belum resolved saat akhir sesi.

---

## 4. Perencanaan Fitur "Changed" di Classification

### Konsep
Filter baru di halaman Classification (sejajar dengan Semua/Unknown Jenis/Unknown Merk) untuk menampilkan aset yang **Jenis atau Merk berubah** setelah upload DAT terbaru. Filter "Keduanya" akan dihapus karena tidak berguna.

### Keputusan Desain
- Trigger: **hanya** perubahan saat upload DAT baru (bukan karena edit keyword rule)
- Aksi per aset: **ACC** (accept perubahan baru) atau **Revert** (kembalikan ke nilai lama)
- Storage: tambah kolom `prev_jenis` + `prev_merk` di `assets_clean`

### Constraint dengan Delete-then-Insert
Delete-then-insert menghapus `assets_clean` via CASCADE sebelum insert baru → nilai lama hilang sebelum bisa dibandingkan. Solusi: **backup nilai lama ke Map di memory** sebelum DELETE, compare setelah classify ulang.

### Status: BELUM DIKERJAKAN
Dikerjakan setelah delete-then-insert pipeline bug selesai di-fix.

---

## 5. Fix Minor Lainnya

### cellToNumber & Upload Ulang DAT
Setelah fix `cellToNumber` (sesi 9 Juni sore), user perlu upload ulang DAT TXT agar data `jumlah_tercatat` yang salah di DB ter-overwrite dengan nilai yang benar.

### SearchableDropdown — Tab ke Kolom Berikutnya
Setelah pilih item di dropdown (Enter atau klik), Tab key sekarang bisa pindah fokus ke kolom berikutnya di form Buat SJ. Flow: Jenis → Tab → Merk → Tab → SN → Tab → Qty → dst.

---

## Rabu, 10 Juni 2026 (Status Akhir Sesi)

### Selesai
- ✅ Bulk insert 928 master tujuan dari Excel
- ✅ Rekap Alokasi sort by No. SJ desc
- ✅ Keputusan arsitektur: full replace strategy untuk upload DAT
- ✅ Delete-then-insert implemented di `/api/process/route.ts`

### Bug Aktif
- ⚠ **Delete-then-insert: hanya 27/4527 rows masuk DB** — DELETE benar, INSERT bermasalah. Suspect di `UploadSection.tsx` / `batchProcessor.ts`. Belum resolved.

### Next Priority
1. **Fix bug delete-then-insert** (27 rows issue) — PRIORITAS
2. Fitur "Changed" di Classification (prev_jenis/prev_merk + ACC/Revert)
3. Sesi 4 SJ Manual: Monitoring alokasi (checkbox mutasi Oracle)
4. Closing snapshots architecture
5. LPP Web Tracking integration
6. Authentication & Role Management

# Kamis, 11 Juni 2026 (SJ Sesi 4: Alokasi Aset & Mutasi Oracle)

### 1. Latar Belakang & Kebutuhan

Setelah fitur Surat Jalan Manual (Sesi 1–3) selesai, sistem bisa mencatat pengiriman
aset keluar CGA secara digital. Namun tidak ada mekanisme untuk memverifikasi apakah
aset yang sudah dikirim fisik juga sudah diproses mutasi di sistem Oracle ERP perusahaan.
Gap ini menyebabkan potensi discrepancy antara data fisik (sudah dikirim) dan data
Oracle (belum dimutasi), yang berdampak pada akurasi laporan aset CGA.

Kebutuhan bisnis yang melatarbelakangi:
- User perlu tahu barang mana yang sudah dikirim tapi belum dimutasi Oracle
- Aset yang sudah dialokasikan keluar perlu ditandai di database DAT agar monitoring
  akurat (tidak dihitung sebagai aset aktif CGA)
- Dashboard perlu menampilkan warning actionable, bukan sekadar info statis

### 2. Pendekatan Teknis

**A. Penyimpanan tag "Allocated"**
Dipilih kolom `tag TEXT DEFAULT NULL` di `assets_clean` (Opsi persist di DB) dibanding
virtual/computed via JOIN. Alasan: tag harus tetap ada walau data SJ diedit atau dihapus
di masa depan, dan query monitoring tidak perlu JOIN tambahan ke `surat_jalan_items`
setiap fetch — cukup baca kolom `tag` yang sudah ada.

Trade-off: ada risiko orphan tag kalau aset di-upload ulang (DAT full replace akan
hapus assets_clean via CASCADE, otomatis reset tag). Ini diterima karena upload DAT
memang berarti data fresh — alokasi perlu diinput ulang.

**B. Save alokasi onBlur, bukan auto-save per keystroke**
Mengurangi jumlah PATCH request secara signifikan. User mengetik kode aset → blur
(pindah kolom/klik lain) → baru tersimpan. Typo bisa dikoreksi dengan reinput langsung
di kolom yang sama.

**C. Local override state (allocOverride)**
Setelah PATCH berhasil, state lokal diupdate via `allocOverride` Map tanpa refetch
seluruh data dari server. Penting untuk performa di koneksi rendah — data rekap alokasi
bisa ribuan row, refetch setiap save sangat tidak efisien.

**D. Warning count via `count: exact, head: true`**
Supabase mendukung query yang hanya mengembalikan COUNT tanpa transfer row data.
Dipakai untuk 2 warning count di dashboard stats API — jauh lebih ringan dibanding
fetch rows lalu hitung di server/client.

**E. Partial index di assets_clean**
```sql
CREATE INDEX IF NOT EXISTS idx_assets_clean_tag
ON assets_clean (tag) WHERE tag IS NOT NULL;
```
Mayoritas row `tag`-nya NULL (belum dialokasikan). Full index akan menyimpan ~4500
entry NULL yang tidak berguna. Partial index hanya mengindex baris ber-tag, hemat
storage dan lebih cepat untuk filter `WHERE tag = 'Allocated'`.

### 3. Implementasi

**Flow data alokasi (end-to-end):**
```
User input kode aset di Rekap Alokasi (onBlur)
→ AllocationCell.persist() → PATCH /api/sj/report
→ route: fetch kode lama dari DB
→ UPDATE surat_jalan_items SET kode_asset, mutasi_oracle_status, mutasi_oracle_at
→ SELECT assets_raw WHERE kode_asset = newKode (lookup raw_id)
→ UPDATE assets_clean SET tag = 'Allocated' WHERE raw_id = rawId
→ Kalau kode berubah: cek apakah kode lama masih dipakai SJ lain
  → Kalau tidak dipakai: UPDATE assets_clean SET tag = NULL (bersihkan)
→ Response: { success: true, tagged: boolean }
→ Client: setAllocOverride(itemId, next) — update lokal tanpa refetch
```

**File yang dibuat/diubah:**
| File | Jenis | Keterangan |
|------|-------|------------|
| `src/app/api/sj/report/route.ts` | Ubah | Tambah PATCH handler |
| `src/app/api/monitoring/route.ts` | Ubah | Tambah field `tag` di SELECT |
| `src/app/api/dashboard/stats/route.ts` | Ubah | Tambah warning counts |
| `src/app/sj/report/page.tsx` | Ubah | AllocationCell + 2 kolom baru |
| `src/app/monitoring/page.tsx` | Ubah | Badge "Allocated" |
| `src/app/page.tsx` | Ubah | Ganti welcome banner → DashboardWarningCards |
| `src/components/dashboard/DashboardWarningCards.tsx` | Baru | 3 warning card |
| `src/hooks/useSJReport.ts` | Ubah | Tambah `kode_asset` di SJReportItem |
| `src/hooks/useMonitoring.ts` | Ubah | Tambah `tag` di MonitoringAsset |
| `src/lib/monitoringExporter.ts` | Ubah | Kolom "Status Alokasi" di Excel |
| `src/lib/sjTypes.ts` | Ubah | Rapikan komentar field alokasi |

**SQL migration:**
```sql
ALTER TABLE assets_clean ADD COLUMN IF NOT EXISTS tag TEXT DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_assets_clean_tag ON assets_clean (tag) WHERE tag IS NOT NULL;
```

### 4. Hasil dan Validasi

- Input kode aset di Rekap Alokasi → badge "Allocated" muncul di Monitoring DAT
  (dikonfirmasi langsung saat testing sesi ini)
- Tag tersimpan di DB (`assets_clean.tag = 'Allocated'`) — bukan state lokal
- Warning card di dashboard menampilkan count real-time dari DB
- Export Excel Monitoring: kolom "Status Alokasi" muncul di sheet "Detail DAT"
- Checkbox dan input disabled untuk barang non-AT (is_aktiva = false)
- `npx tsc --noEmit` bersih tanpa error setelah fix import path

### 5. Trade-off dan Keterbatasan

| Aspek | Kelebihan | Keterbatasan |
|-------|-----------|--------------|
| Tag persist di DB | Tidak perlu JOIN saat query monitoring | Reset saat DAT di-upload ulang (by design) |
| Save onBlur | Hemat request, UX natural | Tidak ada indikator "unsaved changes" eksplisit |
| Local override | Tidak perlu refetch ribuan row | State hilang kalau user refresh halaman |
| Warning count head:true | Sangat ringan, tidak transfer data | Tidak bisa tahu detail row mana yang bermasalah dari dashboard |
| 2-step tag query | Bersih, tidak ada subquery kompleks | 2 round-trip ke DB per save (masih ringan untuk skala ini) |

## Sesi — 10 Juni 2026 (SJ Sesi 4 Lanjutan: Lock Alokasi + Fix Stale Closure)

### Fitur: Lock Alokasi saat Mutasi Confirmed

**Latar belakang:** Setelah kode aset diinput di Rekap Alokasi, perlu ada mekanisme
yang mencegah data diubah kalau mutasi sudah benar-benar terjadi — agar konsistensi
data terjaga.

**Dua kondisi lock:**
- K1 (Lock by DAT): kode aset diinput tapi hilang dari assets_raw setelah upload DAT
  baru → lock permanen, tidak bisa dibatalkan. DAT adalah sumber kebenaran.
- K2 (Lock manual): checkbox mutasi dicentang tanpa kode aset (skenario user konfirmasi
  tanpa tahu kode) → lock tapi ada tombol "batalkan" untuk koreksi false positive.

**Tampilan locked:** teks statis + badge "✓ Dimutasi" (bukan input disabled).
Lebih ringan dan intent lebih tegas sesuai prinsip optimal.

**Guard berlapis:** UI render teks statis (tidak ada input), server tolak PATCH 409
untuk lock by DAT (cegah bypass request langsung).

### Bug Fix: Stale Closure di handleKodeBlur

**Root cause:** `handleKodeBlur` capture `mutasi` dari closure lama. User ketik kode
(mutasi auto-true) → hapus kode → blur → closure baca mutasi=true → persist
`{kode:"", mutasi:true}` → K2 lock aktif tidak sengaja.

**Fix:** Tambah `mutasiRef` yang selalu sync dengan nilai mutasi terkini. Semua handler
baca dari ref, bukan closure. Kode dikosongkan → mutasi selalu reset false.

### File yang Diubah
| File | Perubahan |
|------|-----------|
| `src/app/api/sj/report/route.ts` | Tambah is_mutated di GET, lock guard di PATCH |
| `src/app/sj/report/page.tsx` | Render kondisional locked/unlocked, fix stale closure |
| `src/hooks/useSJReport.ts` | Tambah field is_mutated di type |

## Sesi — 11 Juni 2026 (SJ Sesi 4 Lanjutan: Mutasi WT + Berbagai Fix)

### Fitur & Fix

**1. Kolom Mutasi WT di Rekap Alokasi**
Checkbox independen per item untuk konfirmasi mutasi Web Tracking. Tidak ada relasi
dengan kode_asset atau mutasi Oracle. Behavior: belum dicentang → checkbox normal;
sudah dicentang → badge ungu "✓ WT" + tombol "batalkan" yang hanya muncul saat hover
(hover-reveal pattern). Dipisah sebagai komponen `MutasiWTCell` terpisah dari
`AllocationCell` agar tidak ada coupling antar kolom.

SQL migration:
```sql
ALTER TABLE surat_jalan_items
ADD COLUMN IF NOT EXISTS mutasi_wt_status BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS mutasi_wt_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
```

**2. Fix PATCH overwrite bug**
PATCH handler sebelumnya selalu update semua field (`kode_asset`, `mutasi_oracle_status`,
`mutasi_wt_status`) sekaligus. Akibatnya saat `MutasiWTCell` centang WT tanpa kirim
`kode_asset`, field `kode_asset` ter-overwrite jadi NULL. Fix: conditional update —
hanya update field yang ada di request body.

**3. Hover-reveal "batalkan" di Oracle & WT**
Tombol "batalkan" untuk lock manual Oracle dan WT sebelumnya selalu tampil (jelek secara
UX). Diganti dengan hover-reveal pattern: `opacity-0 group-hover:opacity-100` —
tombol hanya muncul saat user hover di cell. Clean, tidak berantakan.

**4. Rekap Pengiriman Dashboard (dari sesi sebelumnya)**
3 card baru di dashboard menggantikan placeholder:
- Card 1: Progres Mutasi Oracle (progress bar + 3 angka + terlama belum mutasi)
- Card 2: Top 5 Jenis Barang Keluar bulan berjalan (2-step query karena PostgREST
  join filter tidak reliable)
- Card 3: Trend harian item keluar bulan berjalan (bar chart recharts)

**5. Berbagai bugfix Rekap Alokasi**
- Fix stale closure `mutasiRef` di `handleKodeBlur`
- Fix lock bypass reset: izinkan reset `{kode:"", mutasi:false}` bypass K1 lock
- Fix Rules of Hooks: `useMemo` tidak boleh di dalam `.map()`
- Validasi duplikat kode aset client-side (border merah + pesan "kode sudah dipakai")
- Kolom "Baru" (is_baru) ditambah antara SN dan Qty
- Tanggal 2 baris: tanggal + nama hari (derive client-side)

### File yang Diubah
| File | Perubahan |
|------|-----------|
| `src/app/api/sj/report/route.ts` | Fix PATCH conditional update, tambah mutasi_wt |
| `src/app/sj/report/page.tsx` | MutasiWTCell, hover-reveal, kolom Baru, tanggal+hari, duplikat validation |
| `src/hooks/useSJReport.ts` | Tambah `mutasi_wt`, `is_mutated` di type |
| `src/lib/sjTypes.ts` | Tambah `mutasi_wt_status`, `mutasi_wt_at` |
| `src/app/api/dashboard/stats/route.ts` | 3 query rekap pengiriman |
| `src/hooks/useDashboardStats.ts` | Type RekapPengiriman + turunannya |
| `src/components/dashboard/RekapPengirimanCards.tsx` | Baru — 3 card rekap pengiriman |
| `src/app/page.tsx` | Ganti RekapPengirimanPlaceholder → live |
| `src/app/api/process/route.ts` | Re-apply tag Allocated setelah upload DAT |
| `src/lib/excelExporter.ts` | Tambah kolom Kode Aset di export SJ |
| `src/lib/monitoringExporter.ts` | Tambah kolom Status Alokasi di export Monitoring |

# Senin, 15 Juni 2026 (Monitoring v2 + Daftar SJ Arsip)

### Fitur

**1. Daftar SJ — Kolom Arsip**
Checkbox `is_archived` per dokumen SJ (bukan per-item) untuk menandai fisik
kertas sudah diarsipkan. Independen, save via PATCH mode `archive_only`.
Tanggal SJ ditambah baris hari (sama pattern Rekap Alokasi).
Local override (`archiveOverride`) agar state tidak hilang saat pindah pagination.

**2. Monitoring v2 — 3 kolom baru + sortable header**
- **Invoice Number** & **Tanggal Dokumen** — parsed dari DAT TXT (kolom
  "Invoice Number" dan "Tanggal Dokumen"). Tanggal dinormalisasi ke format
  "DD-Mmm-YYYY" dengan heuristic DD vs MM (kalau salah satu bagian >12,
  itu pasti hari; kalau ambigu, default DD/MM standar Indonesia).
- **Catatan** — input bebas per kode_asset, disimpan di tabel baru
  `asset_notes (kode_asset PK, catatan, updated_at)`. Independen dari
  lifecycle DAT — auto-clear hanya saat kode_asset keluar dari CGA (re-evaluasi
  setiap upload DAT, dibandingkan dengan rawIdMap).
- **Kategori Oracle disingkat** — "C - PERALATAN KOMPUTER" → "C" (extract
  sebelum " - " pertama), hemat ruang horizontal untuk 3 kolom baru.
- **Sortable header** — klik kolom: asc → desc → kembali ke default
  (multi-sort Kategori→Jenis→Merk→CGA→Kode). Reset filter juga reset sort.
- **Filter tambahan** — Invoice Number dan Catatan ditambahkan ke filter
  multi-kolom (AND logic), filter Catatan pakai `catatanOverride` sebagai
  source of truth.

### Fix
- RLS policy `asset_notes` belum ada (tabel baru) — replikasi pola
  "Allow all on <table>" (PERMISSIVE, public, ALL, true/true) dari
  `surat_jalan_items`.
- `AssetRecord` type (di `types.ts` dan `xlsxParser.ts`) belum punya
  `invoice_number`/`tanggal_dokumen` — menyebabkan build Vercel gagal
  type-check di 2 file berbeda (`txtParser.ts`, `xlsxParser.ts`).

### Data
- Bulk import 560 baris catatan historis dari Excel ke `asset_notes`
  (filter otomatis: hanya kode_asset yang masih aktif di `assets_raw`).

### File yang Diubah
| File | Perubahan |
|------|-----------|
| `src/app/sj/list/page.tsx` | Kolom Arsip (ArchiveCell) + tanggal+hari |
| `src/app/api/sj/route.ts` | GET tambah is_archived, PATCH mode archive_only |
| `src/hooks/useSJList.ts` | Tambah is_archived di SJListItem |
| `src/lib/txtParser.ts` | parseTanggalDokumen heuristic, mapping invoice_number/tanggal_dokumen |
| `src/lib/types.ts` | AssetRecord +invoice_number +tanggal_dokumen |
| `src/lib/xlsxParser.ts` | Default invoice_number/tanggal_dokumen (legacy parser) |
| `src/app/api/process/route.ts` | Insert field baru + auto-clear asset_notes |
| `src/app/api/monitoring/route.ts` | SELECT field baru, fetch+merge asset_notes, PATCH catatan |
| `src/hooks/useMonitoring.ts` | MonitoringAsset +invoice_number +tanggal_dokumen +catatan |
| `src/app/monitoring/page.tsx` | 3 kolom baru, kategori singkat, sortable header, filter baru |

### Branch
Dikerjakan di branch `fitur-percobaan`, sudah di-merge ke `main`.

# Selasa, 16 Juni 2026 — Fix PDF Signature, Redesign Excel Monitoring & PDF Rekap DAT

### Fix
- **Label & warna signature SJ** — label "Dibawa"/"Diterima" dikonfirmasi
  sudah benar di kode (sempat dikira salah karena versi lama). Warna font
  label signature (Dibuat/Disetujui/Dibawa/Diterima) diubah dari abu-abu
  muted jadi hitam pekat (`#0a0a0a`) + bold — alasan: rawan tertimbun tinta
  stempel/bolpen di kertas fisik. File: `SuratJalanPDF.tsx`.

### Redesign — Excel Export Monitoring (Sheet "Summary")
Diubah total dari flat list (grouping jenis × toko) jadi **3 tabel
side-by-side per CGA** (CGA1 kolom B-G, gap, CGA2 kolom I-N, gap, CGA3
kolom P-U). Masing-masing di-group Kategori Oracle → Jenis dengan kolom
Kategori/Jenis/Item/Qty/Perolehan/Tercatat, ada subtotal per kategori dan
Grand Total per CGA. Kategori tampil lengkap ("C - Peralatan Komputer")
hanya di baris pertama grup. Sheet "Detail DAT" tidak disentuh sama sekali.

Catatan teknis penting: SheetJS community edition (`xlsx` npm package)
TIDAK mendukung cell styling (fill warna, border warna, bold) saat menulis
file — itu eksklusif SheetJS Pro. Keputusan diambil: tetap pakai `xlsx`
tanpa warna (struktur/grouping/merge cell tetap jalan, visual polos).
Sempat ada bug subtotal/grand total label tampil sebagai cell kosong —
root cause: kode baca `row.jenis` (kosong) padahal label disimpan di
`row.kategori`, fixed.

File: `monitoringExporter.ts`.

### Redesign — Export PDF Rekap DAT
- Trigger dipindah dari halaman `/reports` (dihapus) ke tombol baru
  "Export PDF" di halaman Monitoring (sebelah kiri tombol "Export Excel")
- Menu "Reports" dihapus dari Sidebar
- **Page-break per CGA** — setiap CGA render di `<Page>` `@react-pdf/renderer`
  tersendiri (sebelumnya semua CGA digabung jadi 1 halaman panjang)
- **Styling warna per CGA** — header & total toko solid sesuai badge UI
  (CGA1=emerald, CGA2=amber, CGA3=rose), kategori header & subtotal pakai
  versi pudar, row alternate sangat pudar
- API `dat-summary/route.ts` tidak diubah (sudah summary-only by design)

File: `DATSummaryDocument.tsx`, `Sidebar.tsx`, `monitoring/page.tsx`.
Branch: dikerjakan & di-commit mandiri oleh user.

---

# Rabu, 17 Juni 2026 — Fix Kritis asset_notes, Fix Pagination PDF SJ, Fitur Template Item

### Fix Kritis — Auto-clear `asset_notes` menghapus SEMUA catatan
**Laporan bug:** setelah reupload DAT terbaru, seluruh catatan di tabel
Monitoring hilang dan `asset_notes` di DB jadi kosong total.

**Root cause:** `UploadSection.tsx` mengirim `POST /api/process` **per
batch** (500 rows/batch via `batchProcessor.ts`, konfirmasi: 10 batch untuk
4563 row dari Network tab). Step auto-clear `asset_notes` & re-apply tag
"Allocated" di `api/process/route.ts` berjalan **di setiap batch**,
membandingkan terhadap `rawIdMap` yang cuma berisi kode_asset dari batch
itu sendiri (~456 row), bukan keseluruhan upload. Batch pertama datang →
hampir semua `asset_notes` salah dianggap "stale" (aset sudah keluar CGA)
→ terhapus. Berulang tiap batch sampai semua catatan habis.

**Fix:**
- `batchProcessor.ts` — kirim `batchIndex`, `totalBatches`, `isLastBatch`
  di payload setiap request batch
- `api/process/route.ts` — step re-apply tag Allocated & auto-clear
  `asset_notes` **hanya jalan saat `isLastBatch === true`**, dan di titik
  itu query ulang **seluruh** `assets_raw.kode_asset` dari DB (bukan
  `rawIdMap` parsial) — perbandingan "stale" jadi akurat karena semua
  batch sebelumnya sudah commit ke DB
- Bonus: re-apply tag Allocated jadi lebih efisien (1x di akhir dengan
  data lengkap, bukan 10x dengan data parsial yang sebagian besar sia-sia)

**Verifikasi:** user re-import 560 catatan historis (SQL `import-catatan.sql`
lama), lalu reupload DAT — catatan tetap ada, fix dikonfirmasi berhasil.

**Data loss:** semua `asset_notes` (560 bulk import + catatan manual)
terhapus akibat bug ini sebelum fix diterapkan. Bulk import sudah direstore
manual oleh user; catatan manual yang ditambah setelah bulk import dan
sebelum bug terjadi tidak bisa direstore.

### Fix — PDF Surat Jalan Pagination
**Laporan bug:** SJ dengan 23 item, hasil PDF rusak — header & info
pengiriman muncul sendirian di halaman 1, seluruh tabel (23 baris) pindah
ke halaman 2.

**Root cause:** react-pdf gagal melakukan page-break otomatis di tengah
tabel besar — alih-alih memecah tabel di titik yang tepat, seluruh block
tabel "all-or-nothing" dipindah ke halaman berikutnya kalau tidak cukup
ruang di halaman saat ini.

**Fix:** manual pagination — items di-chunk maksimal **15 item per
halaman** (`ITEMS_PER_PAGE = 15`). Tiap chunk di-render sebagai `<Page>`
tersendiri dengan header surat lengkap (logo, No SJ, Tanggal, Kepada Yth,
intro text) dan header tabel diulang di setiap halaman. Total Item/Qty dan
signature (Dibuat/Disetujui/Dibawa/Diterima) hanya dirender di **halaman
terakhir**. Kalau total item ≤15, tetap 1 halaman seperti sebelumnya.

File: `SuratJalanPDF.tsx`.

### Fitur Baru — Template Item Surat Jalan
User bisa menyimpan kombinasi item yang sering berulang (contoh: template
"SDN" isi CPU Zyrex + Printer Thermal Epson + Gun Scanner Honeywell) dan
menerapkannya saat membuat/edit SJ. Item template ditambahkan ke bawah
item yang sudah diisi user (baris kosong di-skip), urutan auto-renumber.

**Skema DB:** single table + JSONB (bukan relasional) — `sj_item_templates
(id, nama UNIQUE, items jsonb, created_at)`. Alasan: template selalu
dipakai utuh, tidak pernah query item individual, jadi 1 baris = 1 query
tanpa join, sesuai prinsip arsitektur (DB ringan, minimize join).
`serial_number` TIDAK disimpan di template (unik per unit fisik),
dikosongkan saat template diterapkan untuk diisi manual. Template bersifat
**shared** — semua user lihat & pakai sama, sesuai konfirmasi user.

**Implementasi:**
- `sjTypes.ts` — tipe `SJTemplateItem`, `SJItemTemplate`, helper
  `toTemplateItem`/`fromTemplateItem`
- `api/sj/templates/route.ts` — GET (list)/POST (create)/DELETE (by id)
- `useSJMaster.ts` — hook baru `useSJTemplates` (pola sama `useMasterTujuan`)
- `sj/templates/page.tsx` — halaman baru kelola template: buat (reuse
  `SJItemsTable` untuk editor item, SN diabaikan saat simpan) + hapus,
  daftar template tampil sebagai cards dengan preview item
- `Sidebar.tsx` — menu baru "Template Item" di dropdown "Surat Jalan Manual"
- `sj/buat/page.tsx` — komponen `TemplatePicker` (dropdown ungu) di header
  "Detail Barang", handler `handleApplyTemplate` (filter baris kosong →
  append item template → renumber urutan)

**Pending (next session):** posisi tombol "Pakai Template" dipindah ke
sebelahan tombol "Tambah Baris" (saat ini di header section, bukan di
footer tabel bersama "Tambah Baris").

### Lain-lain
- Fix environment: error `Cannot find native binding` (`@tailwindcss/oxide`)
  di Codespace baru — resolved via `rm -rf node_modules package-lock.json
  && npm install`. Bug npm dependency, tidak terkait kode SmartWMS.

# Kamis, 18 Juni 2026 — LPP Web Tracking Reconciliation (Tahap 1-3) — THESIS CORE

Mulai implementasi fitur inti skripsi: bandingkan data DAT Oracle dengan
LPP Web Tracking untuk mendeteksi selisih administrasi mutasi aset antar
cost center (CGA1/CGA2/CGA3).

### Konfirmasi scope sebelum eksekusi
- Upload 3 file LPP (.xls per CGA) sekaligus dalam 1 dropzone, CGA
  auto-detect dari nama file (bukan 3 dropzone terpisah)
- Kondisi 3 "Aset Intransit" ditunda — belum ada file "Report Intransit",
  fokus dulu ke kondisi 1, 2, 4, 5 yang bisa dihitung dari DAT+LPP saja
- Strategi upload LPP: full replace (delete-then-insert), sama seperti DAT
- Hasil reconciliation ditampilkan di 2 tempat: tab "LPP Monitoring" (raw
  data) dan halaman baru `/reconciliation` (hasil 4 kondisi)
- Integrasi auto-lock Mutasi WT dari LPP — **ditunda**, dikerjakan di sesi
  terpisah nanti setelah reconciliation core stabil

### Analisis file sample LPP
User upload `LPP_CGA1.xls` — ternyata file ini **HTML table** dengan
ekstensi `.xls` (bukan Excel biner), pola umum sistem reporting web lama.
Strategi parsing jadi lebih simpel dari DAT: cukup `DOMParser`, tidak perlu
SheetJS. Validasi terhadap file asli (via jsdom): 2690/2690 baris terparse
sempurna, 0 skip, tidak ada duplikat `No Aktiva`, kolom `Saldo Awal` selalu
0 dan `Keluar` selalu 0 (representasi snapshot aset yang ADA saat ini di
CGA tersebut — cukup cek presence by kode_asset untuk reconciliation).

### Tahap 1 — Schema, Parser, Upload Pipeline
- `lpp_raw` table: `kode_asset`, `toko` (CGA1/2/3, bersih), `deskripsi`,
  `saldo_awal`/`masuk`/`keluar`/`saldo_akhir`, `uploaded_at` + index
- `lppParser.ts` — parse HTML-table-as-.xls, `detectCGAFromFilename()`
  (regex `CGA[123]` case-insensitive), validasi duplikat CGA antar file
- `lppBatchProcessor.ts` — mirror `batchProcessor.ts` (DAT), termasuk
  pola `batchIndex`/`totalBatches`/`isLastBatch` (pelajaran dari fix
  kritis asset_notes 17 Juni — mencegah kelas bug yang sama)
- API `/api/lpp/clear` (DELETE semua) + `/api/lpp/process` (batch insert)
- UI `UploadLPPSection.tsx` — drag 3 file sekaligus, preview badge CGA per
  file sebelum proses, progress bar, di halaman Upload Data (ganti card
  "Upload LPP Update" yang sebelumnya "Coming Soon")

User test: 3 file (CGA1/2/3) berhasil diupload, **4690 records** masuk
ke `lpp_raw` di Supabase.

### Tahap 2 — LPP Monitoring Tab
- API `GET /api/lpp/monitoring` — fetch semua `lpp_raw` (pagination loop,
  sama pola dengan `dat-summary`)
- Hook `useLPPMonitoring` (di `useMonitoring.ts`)
- Tab "LPP Monitoring" di halaman Monitoring (sebelumnya empty state)
  sekarang fungsional: filter Cost Center (ALL/CGA1/CGA2/CGA3), search
  kode_asset/deskripsi, tabel (No, Kode Aset, Deskripsi, CGA badge, Saldo
  Awal, Masuk, Saldo Akhir), pagination — state terpisah dari tab DAT

User feedback: awalnya minta 4 summary card juga (Total Kode Aset, Total
Saldo Awal, Total Masuk, Total Saldo Akhir) mengikuti pattern tab DAT —
ditambahkan, mengikuti filter yang aktif.

### Tahap 3 — Reconciliation Engine
**Logic 4 kondisi** (kondisi 3 "Aset Intransit" belum aktif):

| # | DAT | LPP | Status | Aksi |
|---|---|---|---|---|
| 1 | Ya | Ya | Fisik di CGA | Normal |
| 2 | Ya | Tidak | Belum Mutasi Oracle | Warning — mutasi Oracle |
| 4 | Tidak | Ya | Belum Mutasi WT | Warning — buat SJ WT |
| 5 | Tidak | Tidak | Fisik Allocated | Normal, sudah keluar CGA |

Universe pembanding untuk kondisi 5 dibatasi ke kode_asset yang PERNAH
tercatat di sistem (union `assets_raw` ∪ `lpp_raw` ∪
`surat_jalan_items.kode_asset`) — bukan literal seluruh kode aset yang
mungkin ada (tidak terbatas kalau diambil mentah). Logic diverifikasi
dengan dummy data sebelum implementasi (4 skenario kode_asset, hasil
sesuai matrix).

- API `GET /api/reconciliation` — fetch `assets_raw` + `lpp_raw` +
  `surat_jalan_items` secara paralel, build Map per sumber, hitung
  kondisi per kode_asset di universe, return summary count + items array
- Hook `useReconciliation`
- Halaman baru `/reconciliation` — 4 summary card (klik untuk filter),
  filter Cost Center + search, tabel hasil dengan badge kondisi
- Menu baru "Reconciliation" di Sidebar (antara Monitoring dan
  Classification)

### Bug ditemukan & fixed — Badge CGA tampil teks panjang
**Laporan bug** (dari screenshot): kolom "CGA" di tabel reconciliation
menampilkan teks panjang "CGA1 – Cadangan General Affairs 1" yang wrap
jadi 3 baris, bukan badge bersih "CGA1".

**Root cause:** `assets_raw.toko` (DAT) menyimpan label lengkap dari
Oracle, BUKAN kode singkat — beda dengan `lpp_raw.toko` yang sudah bersih
("CGA1"/"CGA2"/"CGA3", diekstrak dari nama file saat upload). Pattern ini
sebenarnya sudah pernah ditangani di tempat lain (`monitoringExporter.ts`
punya helper `extractCGACode()`), tapi belum diterapkan di
`reconciliation-route.ts` — toko DAT mentah langsung di-assign ke field
`toko` untuk kondisi 1 & 2, lolos ke `CGA_BADGE` lookup di client (yang
cuma punya key "CGA1"/"CGA2"/"CGA3"), tidak match, fallback nampilin
string mentah.

**Fix:** tambah helper `extractCGACode()` (regex `CGA\d`) di
`reconciliation-route.ts`, diterapkan saat build `datMap` — semua
downstream (kondisi 1 & 2) otomatis pakai kode singkat, konsisten dengan
LPP.

### Git workflow — branch terpisah
User mengerjakan ini di GitHub Codespace, khawatir kehilangan progress
kalau session berakhir sebelum sempat commit. Solusi: buat branch baru
`feature/reconciliation`, commit dengan message sementara ("commit
sementara : proses reconciliation belum selesai..."), push ke remote.
**Belum di-merge ke `main`.**

**Rencana lanjutan** (dikonfirmasi dengan user):
1. Apply fix badge CGA di branch `feature/reconciliation`
2. Amend commit message jadi proper (pakai `git commit --amend`)
3. Force-push dengan `--force-with-lease` (lebih aman dari `--force` polos)
4. Test ulang halaman `/reconciliation`
5. Merge ke `main` (`--ff-only` karena cuma 1 commit di branch)
6. Hapus branch `feature/reconciliation` setelah merge sukses

### Pending untuk sesi berikutnya
- Eksekusi langkah git di atas (amend, force-push, merge ke main)
- Integrasi Mutasi WT otomatis dari LPP (auto-lock checkbox di Rekap Alokasi)
- Kondisi 3 "Aset Intransit" — tunggu file Report Intransit
- Aktivasi Dashboard Baris 2 (DAT vs LPP per CGA), bisa reuse summary count
- Konfirmasi: kondisi 2 (SJ WT dibuat tapi belum BTB) — actionable warning
  atau informational saja (BTB kewenangan toko tujuan)
- Export Excel/PDF untuk hasil reconciliation (belum ada)

## 18 Juni 2026 (lanjutan) — Fix Kritis: Pagination Row-Limit di Auto-clear asset_notes

### Laporan bug
User update beberapa catatan di tabel Monitoring (10 catatan di 10
kode_asset berbeda, hasil pencarian "DVR"), refresh — masih ada (jadi
sudah masuk DB). Reupload DAT — setelah itu cuma 2 dari 10 catatan yang
selamat. Dikonfirmasi kode_asset terkait masih muncul normal di Monitoring
DAT (jadi bukan auto-clear yang benar/legit — asetnya tidak keluar CGA).

### Investigasi
File DAT yang diupload: 4666 baris, 10 batch. Fix kritis 17 Juni (skip
auto-clear kecuali `isLastBatch`, query ulang `assets_raw` saat batch
terakhir) sudah benar diterapkan — dikonfirmasi masih ada di kode saat
file diupload untuk dicek. Jadi ini BUKAN regresi dari fix 17 Juni,
melainkan bug baru yang sebelumnya tidak ketauan.

### Root cause
Step 7 (auto-clear `asset_notes`) di `api/process/route.ts`:
```js
const { data: allRawKodes } = await supabase
  .from('assets_raw')
  .select('kode_asset')
```
Query ini **tidak pakai `.range()` / pagination**. Supabase PostgREST
punya limit default **1000 baris per query** — query tanpa pagination
diam-diam truncate ke 1000 baris pertama TANPA error. Dengan DAT 4666
baris, query ini cuma dapat ~1000 kode_asset (urutan dari Postgres, bukan
urutan tertentu yang predictable), bukan semua 4666. Akibatnya 3666
kode_asset valid lainnya salah dianggap "tidak ada di DAT" — kalau ada
catatan di kode_asset yang kebetulan jatuh di luar 1000 yang ke-fetch,
catatan itu ikut dihapus sebagai "stale".

Simulasi node mengkonfirmasi: query lama dapat 1000/4666 baris (3666
hilang dari pembanding), query dengan pagination loop dapat semua
4666/4666 dalam 5 iterasi (`FETCH_SIZE=1000`).

Step 6 (re-apply tag "Allocated") punya celah serupa secara prinsip —
`.in('kode_asset', allocatedKodes)` bisa kena limit yang sama kalau hasil
match-nya >1000 baris (belum terjadi karena jumlah aset teralokasi masih
di bawah situ, tapi berpotensi seiring data bertambah).

### Fix
- Tambah helper `fetchAllKodeAsset()` — pagination loop (`.range()`,
  `FETCH_SIZE=1000`, sama pola dengan `dat-summary` & `lpp/monitoring`
  yang sudah benar dari awal) — dipakai di step auto-clear `asset_notes`
- Step re-apply tag Allocated: query `.in()` di-chunk per 200 kode_asset
  (bukan 1 query besar) — hasil match per chunk otomatis jauh di bawah
  limit 1000, jadi tidak ada kemungkinan ke-truncate sama sekali
- Update komentar kode supaya jelas KENAPA pagination wajib di sini

File: `api/process/route.ts`.

### Rule baru ditambahkan ke project_context.md
**WAJIB pagination loop untuk query tabel apapun yang potensial >1000
baris.** Ini bukan cuma soal `assets_raw` — berlaku untuk tabel besar
manapun di masa depan. Ditambahkan ke Coding Standards sebagai reminder
permanen, supaya kelas bug ini tidak terulang lagi di kode baru.

### Data loss
8 dari 10 catatan yang hilang sudah terhapus dari DB sebelum fix
diterapkan — tidak ada cara recover otomatis. User perlu input ulang
manual kalau masih ingat isinya.

### Verifikasi
User konfirmasi fix bekerja — test dengan catatan tersebar di halaman
awal/tengah/akhir Monitoring (PAGE_SIZE=30, ±156 halaman untuk 4666 aset),
reupload DAT, semua catatan utuh.

## 18 Juni 2026 (lanjutan) — Aktivasi Dashboard Baris 2 + Deep-link Reconciliation

### Konteks
User menunjukkan screenshot Dashboard, Baris 2 (Rekonsiliasi DAT vs LPP)
masih placeholder "Coming Soon". Karena reconciliation engine sudah ada
(Tahap 3, lihat entry sebelumnya), tinggal diaktivasi pakai data yang sama.

### Penemuan tooling penting: akses repo langsung via git clone
Sebelum mulai, user tanya cara biar Claude bisa baca struktur repo
terupdate tanpa upload manual tiap kali. Dicoba `git clone` ke repo user
(`github.com/iyunn/smart-warehouse-management-system`) — **berhasil**,
karena repo ternyata **public** (dikonfirmasi via GitHub API:
`private: false`). User skeptis ("gimana aku tau kamu clone repo ku?"),
dibuktikan dengan menampilkan `git remote -v` + `git log` — commit
message-nya match persis dengan kerjaan yang sudah didiskusikan
sepanjang sesi (fix pagination, LPP reconciliation, dst), jadi praktis
mustahil itu repo yang salah.

**Implikasi workflow ke depan**: Claude bisa `git clone` repo langsung
(read-only) untuk baca file terbaru tanpa minta upload manual. User tetap
yang jalankan `git add/commit/push` manual (rule lama tidak berubah).
Disimpan ke memory permanen biar sesi berikutnya tidak perlu re-discover.

**Catatan keamanan**: user diberi tahu repo-nya public — kalau ada secret/
API key yang ke-commit, perlu dicek & di-rotate.

### Implementasi Dashboard Baris 2
- Baca `src/app/page.tsx`, `src/hooks/useReconciliation.ts`,
  `src/components/dashboard/CGASummaryCards.tsx` langsung dari clone
  (tidak ada upload manual sama sekali untuk tahap ini)
- Komponen baru `DATvsLPPCards.tsx` — self-contained, panggil
  `useReconciliation()` sendiri (reuse, tidak ada API baru). Breakdown per
  CGA dihitung client-side dari `items`: filter `toko === code`, lalu
  hitung Total DAT (kondisi 1+2), Total LPP (kondisi 1+4)
- `page.tsx` — ganti `<DATvsLPPPlaceholder />` jadi `<DATvsLPPCards />`
- `PlaceholderCards.tsx` — hapus export `DATvsLPPPlaceholder` (dead code)

### Bug konseptual ditemukan oleh user — desain ulang "Selisih"
Versi pertama nampilin 1 angka "Selisih" = `Total DAT - Total LPP`.
User tanya: "2.675 - 2.690 = 15, kok beda sama yang ditampilkan (371)?"

**Root cause bukan bug kode, tapi salah desain konseptual.** Breakdown
sebenarnya:
- Total DAT = Kondisi 1 + Kondisi 2
- Total LPP = Kondisi 1 + Kondisi 4
- "Selisih" yang ditampilkan = Kondisi 2 + Kondisi 4 (gabungan dua
  masalah berbeda), BUKAN `Total DAT - Total LPP` (yang secara matematis
  = Kondisi 2 - Kondisi 4, bisa saling meniadakan kalau kedua angka besar
  dan berdekatan)

Contoh kasus asli (CGA1): Kondisi 2 ≈ 178 (Belum Mutasi Oracle), Kondisi 4
≈ 193 (Belum Mutasi WT). Subtraksi: 178-193 = -15 (kelihatan kecil/tidak
masalah). Penjumlahan (yang benar): 178+193 = 371 aset yang SEBENARNYA
butuh tindakan. Subtraksi naive menyembunyikan ~356 aset bermasalah karena
dua masalah berbeda itu kebetulan saling mendekati secara jumlah.

**Fix**: card di-redesign — tampilkan **4 angka terpisah** (Total DAT,
Total LPP, Belum Mutasi Oracle, Belum Mutasi WT), tidak pernah digabung
jadi 1 angka "selisih" lagi. Ini prinsip desain yang harus diingat untuk
fitur reconciliation manapun ke depan: kondisi yang berlawanan arah JANGAN
dikurangi, harus ditampilkan terpisah atau dijumlah (kalau memang representasi
"total butuh tindakan" yang diinginkan).

### Fitur tambahan — Deep-link Dashboard → Reconciliation
User minta: angka selisih (sekarang 2 angka: Belum Mutasi Oracle/WT) bisa
diklik, langsung ke data detailnya.

**Implementasi:**
- `DATvsLPPCards.tsx` — angka jadi `<Link href="/reconciliation?kondisi=2&cga=CGA1">` (atau `kondisi=4` untuk WT)
- `reconciliation/page.tsx` — tambah `useSearchParams`, baca `kondisi` &
  `cga` dari URL di `useEffect` (sekali saat mount), pre-apply ke state
  filter (`activeKondisi`, `cga`) yang sudah ada
- Karena `useSearchParams` butuh `Suspense` boundary di Next.js App
  Router, komponen utama di-rename `ReconciliationPageContent`, dibungkus
  `<Suspense>` di default export `ReconciliationPage` — pattern yang sama
  dipakai di `sj/buat/page.tsx` (sudah established sebelumnya)

User tanya apakah ini konflik dengan mekanisme existing — dikonfirmasi
tidak, karena pattern Suspense+useSearchParams sudah established
sebelumnya, dan filter state tetap `useState` biasa (cuma diinisialisasi
dari URL sekali di awal, behavior manual filter tidak berubah).

### Update dokumentasi & memory
- `project_context.md`: Dashboard Baris 2 dipindah dari "Known Issues
  placeholder" ke "Completed", lesson learned soal Selisih didokumentasikan
  lengkap (penting supaya tidak terulang di fitur reconciliation lain),
  drill-down limitation diupdate (partial resolved — Dashboard→Reconciliation
  ada, Reconciliation→aksi belum)
- Memory permanen: tambah catatan repo public + cara akses via git clone

### Pending untuk sesi berikutnya (prioritas dikonfirmasi user)
1. **3 gap teknis Reconciliation** (freshness indicator, cross-CGA
   mismatch, aging/durasi tracking) — explicit confirmed sebagai next
2. Integrasi Mutasi WT otomatis (ditunda sejak awal)
3. Kondisi 3 Aset Intransit (butuh file)
4. Drill-down dari tabel Reconciliation ke aksi langsung (Buat SJ WT)

## 18 Juni 2026 (lanjutan) — Freshness Indicator DAT & LPP pindah ke Sidebar

### Konteks
User meminta freshness indicator (kapan DAT & LPP terakhir diupload) dipindah
ke Sidebar supaya terlihat di semua halaman tanpa harus buka halaman Reconciliation.
Sekaligus menghapus DataStatusCards dari Dashboard karena info sudah ada di Sidebar.

### Proses
Sempat diimplementasi sebagai FreshnessBanner di halaman Reconciliation (3 file:
`reconciliation-route.ts` + `useReconciliation.ts` + `reconciliation-page.tsx`)
dalam sesi sebelumnya. User sudah apply ke lokal tapi belum push ke remote.
Keputusan: pindah ke Sidebar supaya lebih persistent. 3 file reconciliation
di-revert ke versi sebelum FreshnessBanner, digantikan pendekatan Sidebar.

### Implementasi
- API baru `/api/freshness` — 2 query ringan (MAX uploaded_at dari `assets_raw`
  dan `lpp_raw`), pakai `.maybeSingle()` bukan `.single()` agar tidak throw
  error kalau tabel kosong (pelajaran dari bug `.single()` sebelumnya)
- `Sidebar.tsx` — hook `useFreshness()` inline, fetch `/api/freshness` sekali
  saat mount. Widget "DAT Update" + "LPP Update" di atas user profile block,
  hanya muncul saat sidebar tidak collapsed. Format: `18 Jun 2026 10:30`
- `src/app/page.tsx` (Dashboard) — hapus import `DataStatusCards` dan blok
  JSX "Baris 1: Status Data" — info sudah ada di Sidebar, jadi redundant

### Catatan teknis
- File reconciliation (route, hook, page) di-revert ke versi remote yang bersih
  (tanpa FreshnessBanner) karena user sudah apply lokal tapi belum push
- `.maybeSingle()` vs `.single()` — penting: `.single()` throw error kalau
  0 baris, `.maybeSingle()` return null dengan aman. Gunakan `.maybeSingle()`
  untuk query yang mungkin return 0 baris (tabel baru/kosong)


# 19 Juni 2026 — Cross-CGA Mismatch (Kondisi 6) + Skip Aging Tracking

### Fitur: Cross-CGA Mismatch Detection (Kondisi 6)

Engine reconciliation sebelumnya hanya cek presence (ada/tidak ada
by kode_asset), tidak cek konsistensi CGA. Aset yang ada di DAT CGA1
tapi di LPP tercatat CGA2 dianggap Kondisi 1 "normal" — padahal itu
selisih administrasi yang perlu investigasi.

**Fix:** Kondisi 1 dipecah jadi 2 kasus:
- CGA sama di DAT dan LPP → tetap Kondisi 1 (normal)
- CGA BEDA → Kondisi 6 "Mismatch CGA" (warning, badge ungu)

**Perubahan teknis:**
- `reconciliation-route.ts` — cek `dat.toko === lpp.toko` saat keduanya ada.
  Field baru `tokoLPP: string | null` di ReconItem, hanya diisi untuk K6.
  Summary tambah `kondisi6: 0`
- `useReconciliation.ts` — update `ReconciliationItem` (tambah `tokoLPP?`,
  `kondisi: 1|2|4|5|6`) dan `ReconciliationSummary` (tambah `kondisi6`)
- `reconciliation-page.tsx` — tambah Kondisi 6 ke KONDISI_CONFIG (label
  "Mismatch CGA", warna ungu), grid summary card jadi `md:grid-cols-5`,
  kolom CGA di tabel untuk K6 tampilkan `[CGA1] → [CGA2]` (DAT → LPP
  via dua badge warna masing-masing + arrow), URL param deep-link support
  `kondisi=6`

Logic diverifikasi via node simulasi — A2 dengan DAT:CGA1/LPP:CGA2
terdeteksi K6 dengan `tokoLPP:"CGA2"`, semua kondisi lain tidak terpengaruh.

### Keputusan: Skip Aging/Durasi Tracking

Gap teknis terakhir (aging = catat sejak kapan aset stuck di K2/K4)
diputuskan **tidak perlu diimplementasi** setelah diskusi:
- Tim pengguna kecil (1-2 admin GA) yang tau konteks sendiri
- Upload DAT & LPP tidak terjadwal rutin (ad-hoc), jadi angka aging
  misleading dan tidak actionable
- Yang penting untuk admin GA: ada/tidaknya selisih, bukan berapa hari
- Untuk laporan TA: bisa disebutkan sebagai "future enhancement" tanpa
  diimplementasi — tidak mempengaruhi kelengkapan core feature

### Known Limitations Reconciliation — Status Final
- ✅ Freshness indicator → di Sidebar
- ✅ Cross-CGA mismatch → Kondisi 6
- ~~Aging/durasi tracking~~ → SKIP (keputusan final)
- ⏳ Drill-down tabel → aksi langsung (belum dikerjakan)

### Catatan Workflow
Ditemukan bahwa Codespace URL 404 sering terjadi karena port forwarding
timeout (bukan error kode). Solusi: klik kanan port 3000 di tab "Ports"
VS Code → "Open in Browser". Memory dan `chat-rule.md` diupdate untuk
catat bahwa Fillian SELALU bekerja di Codespace (bukan mesin lokal),
sehingga perubahan yang di-apply di Codespace tidak terlihat Claude
sampai di-push ke remote.

# 19 Juni 2026 (lanjutan) — Import SJ WT dari PDF + Storage Analysis + chat-rule.md

### Fitur: Import Surat Jalan Web Tracking dari PDF

User meminta fitur agar PDF SJ WT bisa di-upload → SmartWMS otomatis buat
SJ record + isi kode_asset di Rekap Alokasi (WT tidak punya fitur autorecap).

**Tantangan parsing PDF:**
pdfjs-dist mengekstrak teks per "text run" PDF. Setiap kolom tabel dan label
field menjadi item terpisah. "1 Baik" tersplit jadi "1" dan "Baik". Header
tabel tersplit per kolom (bukan 1 baris utuh). Debugging dilakukan dengan
console.log raw text di browser untuk lihat struktur asli.

**Solusi parser (dual-mode):**
- `fullText` (join spasi) untuk header regex — Tujuan, Tanggal, Pembawa, No SJ
- `lines` (join newline) untuk deteksi kode_asset — TIDAK pakai header tabel,
  langsung cari kode_asset pertama (`/^[A-Z]\d{2}\.\d+$/`) sebagai anchor
- Kondisi: cari baris `/^\d{1,2}$/` (angka saja), bukan "1 Baik" satu baris

**pdfjs-dist version saga:**
- v6 (latest): gagal dengan `Promise.withResolvers` dan `Promise.try` (ES2024,
  belum ada di Codespace Node.js)
- v3.11.174: error `canvas` module karena Next.js SSR coba bundle Node.js code
- Fix canvas: `dynamic({ ssr: false })` di upload page — cukup, tidak perlu
  webpack externals (yang malah konflik dengan Turbopack Next.js 16)
- Worker: copy ke `public/pdf.worker.min.js` (CDN tidak reliable di Codespace)

**Files:**
- `src/lib/wtSJParser.ts` — parser dengan dual-mode
- `src/app/api/sj/import-wt/route.ts` — lookup/auto-create tujuan, generate
  No SJ SmartWMS, insert surat_jalan + items (kode_asset + mutasi_wt_status=true)
- `src/components/UploadWTSJSection.tsx` — drag PDF → preview modal → submit
- `src/app/upload/page.tsx` — section baru "Surat Jalan Web Tracking"
- `public/pdf.worker.min.js` — worker file pdfjs-dist

**Pending:** card "Import SJ WT Bulk" (Coming Soon) perlu dipindah ke bawah
supaya card Import SJ WT bisa full-width (keterangan overflow card saat ini).

### Supabase Storage Analysis

Dilakukan karena user khawatir soal limit 500MB Supabase free plan.
Total saat ini: ~4MB (0.8%). Tabel full-replace tidak bertumbuh. Tabel
akumulasi (sj*, asset_notes, keyword_rules) tumbuh ~117KB/bulan.
Risiko nyata: pause proyek setelah 7 hari tidak aktif — lebih kritis untuk
demo TA daripada storage limit. Future re-struktur: fokus ke surat_jalan*
kalau data sudah ribuan (archiving/soft-delete strategy).
Disimpan ke memory Claude dan didokumentasikan di Known Issues.

### docs/chat-rule.md

File baru ditambahkan ke repo: panduan cara kerja antara Fillian & Claude/AI
lain, berisi: session startup protocol (baca project_context.md dulu), cara
baca repo via curl (hemat token vs git clone), Codespace workflow notes (bukan
mesin lokal, port timeout bukan code error), Supabase row-limit reminder, dan
checklist sebelum present file ke user.

# 20 Juni 2026 — Export Excel Reconciliation + Fitur Barang Masuk/Penerimaan Barang

### Export Excel Hasil Reconciliation

Melengkapi fitur reconciliation yang sudah ada — satu-satunya yang kurang
adalah output file untuk dibawa ke luar sistem (laporan ke atasan, dll).

**Implementasi:**
- `src/lib/reconciliationExporter.ts` (new) — 3 sheet:
  - Ringkasan: count + persentase per kondisi, breakdown Total DAT/LPP/Selisih
    per CGA dari SEMUA data (tidak dipengaruhi filter aktif di layar)
  - Detail: item sesuai filter aktif di layar (kondisi + CGA yang dipilih),
    termasuk info filter di header sheet
  - Perlu Tindakan: khusus Kondisi 2/4/6 dari seluruh data + kolom "Aksi
    Diperlukan" yang eksplisit per kondisi
- `src/app/reconciliation/page.tsx` — tambah tombol "Export Excel" (emerald)
  di kanan atas, `handleExport` useCallback diletakkan SETELAH `filtered` dan
  `paginated` declaration (bug awal: diletakkan sebelum — `filtered used before
  declaration` error TypeScript)

---

### Fitur Barang Masuk / Penerimaan Barang

Mekanisme baru untuk mencatat barang yang kembali dari toko ke CGA (return/
tarikan). Menghasilkan dokumen "Surat Penerimaan Barang".

**Keputusan desain:**
- Extend `surat_jalan` (bukan tabel baru) karena ditampilkan dalam 1 tabel
  rekap alokasi yang sama
- Kolom `jenis` ('keluar'|'masuk', DEFAULT 'keluar') — backward compatible
  100%, semua SJ existing otomatis jadi 'keluar' tanpa update data
- Barang gaib (tidak diketahui kode_asset): kode_asset dikosongkan, keterangan
  diisi manual — tidak butuh flag khusus
- Nomor dokumen: tetap format `SJ-Manual/CGA/...` (beda di jenis field)

**Tahap 1 — Fondasi:**
- SQL migration: `ALTER TABLE surat_jalan ADD COLUMN jenis TEXT NOT NULL
  DEFAULT 'keluar' CHECK (jenis IN ('keluar', 'masuk'))`
- `sjTypes.ts`: tambah `JenisSJ` type + field `jenis` ke `SuratJalan`,
  tambah `kode_asset?` ke `SJItemForPDF` (dibutuhkan `SuratPenerimaanPDF`)
- `useSJList.ts`: tambah `jenis` ke `SJListItem`
- `api/sj/route.ts`: handle `jenis` di POST/PATCH/GET (select `jenis` di list)

**Tahap 2 — Form Penerimaan:**
- `src/app/sj/masuk/page.tsx`: form mirip `/sj/buat` tapi semantik berbeda —
  "Asal Toko" (bukan Tujuan), "Pengirim" (bukan Pembawa), penerima auto
  "Admin GA", tidak ada mode Draft, POST dengan `jenis: 'masuk'`. Aksen
  warna emerald (beda dari SJ keluar yang cyan)
- `Sidebar.tsx`: tambah menu "Penerimaan Barang" di group "Surat Jalan Manual"

**Tahap 3 — PDF + UI:**
- `SuratPenerimaanPDF.tsx`: PDF portrait (bukan landscape seperti SJ keluar),
  aksen emerald, kolom Kode Aset di tabel, tanda tangan pengirim = nama yang
  diinput (bukan placeholder)
- `sjPdfHelpers.ts`: semua fungsi (generate/download/print) terima parameter
  `jenis` opsional, auto-pilih PDF yang tepat. Backward compatible — default
  'keluar'
- `SJPreviewModal.tsx`: prop `jenis` opsional (default 'keluar'), diteruskan
  ke helpers
- `sj/list/page.tsx`: badge `↑ Keluar` (cyan) / `↓ Masuk` (emerald) di
  kolom baru, header "Tujuan / Asal"
- `hooks/useSJReport.ts`: tambah `jenis_sj: 'keluar'|'masuk'`
- `api/sj/report/route.ts`: select `jenis` dari surat_jalan, return sebagai
  `jenis_sj`
- `sj/report/page.tsx` (Rekap Alokasi): no_sj emerald kalau masuk, cyan
  kalau keluar
- `excelExporter.ts`: kolom baru "Masuk/Keluar" setelah No. SJ di export Excel

**Revisi setelah test:**
1. PDF portrait (bukan landscape)
2. Nama pengirim di tanda tangan = `data.pembawa` (nama yang diinput)
3. Teks: "Barang di atas telah diterima oleh pihak kami" (bukan "kondisi baik
   oleh pihak CGA/GA")
4. Warna no_sj hijau di Rekap Alokasi untuk jenis masuk
5. Kolom Masuk/Keluar di Excel export Rekap Alokasi

**Bug fix selama development:**
- `SuratPenerimaanPDF.tsx`: error `Property 'kode_asset' does not exist on
  type 'SJItemForPDF'` — fix dengan menambah `kode_asset?: string` ke
  `SJItemForPDF` di `SuratJalanPDF.tsx` (proper typed, bukan cast `as any`)

# 25 Juni 2026 — DAT Closing Snapshot + Dashboard Trend CGA

### Fitur: DAT Closing Snapshot Bulanan

Upload DAT closing per bulan → simpan hanya agregasi per CGA ke DB.
4666 baris raw data → 3 rows di DB (1 per CGA per bulan). Sangat ringan.

**Keputusan desain:**
- Tabel baru `dat_closing` terpisah dari `assets_raw` (bukan di-reuse)
  karena data closing adalah snapshot historis, bukan current state
- UNIQUE(bulan, cga) → upload ulang bulan yang sama = timpa (upsert)
- Hanya 4 metric: total_items, total_qty, total_nilai, total_tercatat
  (sama persis dengan yang ditampilkan di Monitoring — akurat)
- Raw data di-discard setelah kalkulasi client-side → DB tetap ringan

**Bug fix:** `parseTxtFile` menerima `File` bukan string, dan return
`Promise<ParseResult>` bukan synchronous — perlu `await` dan destructure
dari result, bukan langsung dari return value.

### Fitur: Dashboard Baris 3 — Trend CGA

Line chart 3 garis (CGA1 emerald, CGA2 amber, CGA3 rose) dari data
dat_closing. Toggle 4 metric tanpa reload. Export Excel 1 sheet semua
metric sekaligus (12 kolom: 3 CGA × 4 metric).

### Upload Page Revisi

- UploadClosingSection replace placeholder "DAT Closing" yang sudah ada
  di grid DAT section (bukan tambah section baru)
- LPP Closing placeholder dihapus (tidak akan diimplementasi)
- Style fix: semua upload card (`UploadLPPSection`, `UploadWTSJSection`,
  `UploadClosingSection`) disamakan ke `bg-[#111827]` agar lebih visible
  di atas background halaman `bg-[#080e18]`

### Diskusi arsitektur LAN offline

User bertanya soal kemungkinan self-hosted LAN di kantor PT. Indomarco.
Kesimpulan: perubahan terbesar adalah Supabase → PostgreSQL lokal (ratusan
query perlu dimigasi). Frontend tidak berubah. Untuk saat ini tetap pakai
Supabase (lebih dari cukup untuk skala SmartWMS). LAN implementation bisa
jadi "rencana implementasi" di Bab 5 laporan TA.

### Diskusi fitur Live Stock / Budget Stok

User mengusulkan fitur perbandingan aktual aset vs budget/target per jenis
per CGA dengan flag over/under. Formula budget belum fix (CGA1: toko baru/
upgrade/peremajaan; CGA2: toko tutup + 5% total cabang; CGA3: belum ada).
Keputusan: masuk sebagai planned feature, budget diinput manual user dulu,
formula dinamis ditambahkan setelah formula dikonfirmasi ke stakeholder GA.

### Diskusi dark/light mode

User tanya kemungkinan fitur dark/light toggle. Kesimpulan: perubahan
besar-besaran karena semua styling hardcoded dark mode. Solusi efisien:
Tailwind `dark:` variant + CSS variables. Ditunda sampai fitur core selesai
— dimasukkan ke "saran pengembangan lanjutan".

# 27 Juni 2026 — Sistem Autentikasi Supabase Auth + CRUD User

### Scope & Keputusan Desain

- Provider: Supabase Auth (email+password) — sudah terintegrasi dengan project
- Role: Super Admin + Admin (Viewer dihapus dari scope — tidak perlu untuk internal tool GA)
- Registration: terbuka tapi status default `pending` — Super Admin yang approve
- Forgot password: magic link via Supabase (lebih aman dari kirim password random)
- `@supabase/ssr` untuk SSR-safe session management di Next.js App Router

### Tahap 1 — Fondasi

**SQL migration:**
- Tabel `profiles` (extend auth.users): username, nik, email, role, status
- Trigger `handle_new_user` — auto-create profile saat register
- RLS policy `authenticated_read_own` — user hanya bisa baca profile sendiri

**Supabase helpers:**
- `src/lib/supabase-client/client.ts` — browser client (createBrowserClient)
- `src/lib/supabase-client/server.ts` — server client (createServerClient)
- `src/lib/supabase-client/middleware.ts` — session refresh helper

**Catatan penting:**
- Folder dinamai `supabase-client/` bukan `supabase/` karena Turbopack
  error: "reading file src/lib/supabase — Is a directory (os error 21)".
  Turbopack conflict saat memproses globals.css dengan folder bernama sama
  dengan package name.
- Next.js 16.2.4 rename konvensi `middleware.ts` → `proxy.ts`, dan nama
  fungsi export dari `middleware` → `proxy`.

**Halaman /login:**
- Form email + password
- Cek status profile setelah login — tolak kalau pending/rejected
- Redirect ke dashboard kalau active

### Tahap 2 — Register, Session, Forgot Password

- `/register` — form username/NIK/email/password, status pending, success screen
- `/forgot-password` — kirim magic link via `resetPasswordForEmail`
- `/auth/callback/route.ts` — exchange code untuk session, redirect ke
  reset-password kalau type=recovery
- `/auth/reset-password` — set password baru via `updateUser`
- `SessionContext.tsx` — provider expose user, profile, role, signOut,
  isSuperAdmin, isAdmin ke seluruh app
- `layout.tsx` — wrap dengan SessionProvider
- `Topbar.tsx` — nama + role dinamis dari useSession, klik avatar untuk logout

**Bug ditemui:**
- "Profil tidak ditemukan" setelah login — RLS memblokir query profiles.
  Root cause: session belum ter-set di cookies saat query langsung setelah
  signInWithPassword. Fix: disable RLS untuk testing, lalu buat policy
  `authenticated_read_own` dengan `TO authenticated` yang benar.
- RLS policy rekursif (`super_admin_read_all` yang query profiles dari dalam
  profiles trigger) menyebabkan infinite loop → semua login gagal.
  Fix: DROP policy rekursif, Super Admin operasi via service_role di API route.

**Email rate limit Supabase free tier:**
- Limit ~3 email/jam — terlalu ketat untuk onboarding teman-teman di hari Senin
- Solusi: fitur "Tambah User" oleh Super Admin yang bypass email sama sekali

### Tahap 3 — Role Enforcement + Admin Panel

**Halaman /admin/users:**
- Lihat semua user + status, approve/reject/nonaktifkan/aktifkan
- Naik/turun role (admin ↔ super_admin)
- Tambah User — modal form, langsung active via `auth.admin.createUser` +
  `email_confirm: true` (bypass email confirmation dan rate limit)
- Hapus User — konfirmasi modal, permanent delete via `auth.admin.deleteUser`
  (profiles ikut cascade karena ON DELETE CASCADE)

**API /api/admin/users:**
- Semua operasi via `SUPABASE_SERVICE_ROLE_KEY` (bypass RLS)
- `verifySuperAdmin()` — cek session dari cookie sebelum setiap operasi
- `SUPABASE_SERVICE_ROLE_KEY` perlu diset di Codespace secrets DAN Vercel
  environment variables (dua tempat terpisah)

**Role enforcement:**
- Tombol hapus SJ di Daftar Surat Jalan — hidden untuk non-Super Admin
- Halaman /admin/users — auto-redirect ke / kalau bukan Super Admin
- Menu "Manajemen User" di Sidebar — hanya tampil untuk Super Admin

**Sidebar:**
- Tambah menu Manajemen User (violet, hanya Super Admin)
- Tombol logout di pojok bawah (ikon door-exit)

---

## 19 Juli 2026 — Staging Area (DAT Masuk dari Luar CGA)

### Konteks & Tujuan

Ada kasus di mana DAT dari luar CGA fisiknya dikembalikan ke CGA (via Penerimaan
Barang / SJ jenis 'masuk'). User ingin menambahkan catatan pada DAT tersebut, tapi
kalau DAT terbaru belum di-reupload, item itu belum muncul di Monitoring — jadi
catatan tidak bisa langsung ditambahkan.

Solusi: staging area menampung DAT masuk sampai DAT terbaru di-upload. Kalau
kode_asset staging muncul di DAT baru (lokasi CGA), catatan otomatis pindah ke
Monitoring (asset_notes) dan item dihapus dari staging.

### Keputusan Desain (dari tanya-jawab dengan Fillian)

- DAT masuk staging: otomatis dari fitur Penerimaan Barang (SJ masuk). Ada
  kode_asset → normal. Tidak ada → "AT Lebih" (aktiva tidak beridentitas)
- Match untuk trigger pindah catatan: kode_asset + harus di CGA (toko CGA1/2/3)
- Kapan pindah: keduanya — auto saat upload DAT + tombol manual
- Tampil: tab baru di Monitoring (samping DAT/LPP)

### Tahap 1 — Fondasi

- SQL: tabel `staging_area` (id, kode_asset nullable, jenis, merk, deskripsi,
  catatan, asal_toko, is_at_lebih, sj_id FK→surat_jalan ON DELETE SET NULL,
  tanggal_masuk). RLS allow_all.
- `src/app/api/staging/route.ts` — GET (list), PATCH (edit catatan), DELETE
  (hapus manual), POST action=sync. Sync pakai pagination BATCH 200 untuk cek
  keberadaan kode_asset di assets_raw + validasi toko CGA via extractCGA().
  Catatan: kolom di assets_raw = `kode_asset` (bukan no_seri).
- `src/hooks/useStaging.ts` — hook fetch, return {items, loading, refresh}
- `src/app/api/sj/route.ts` — auto-insert ke staging saat jenis='masuk'.
  asal_toko diambil dari sj_tujuan (kode + nama). is_at_lebih = !kode_asset.
  Best-effort: kalau insert staging gagal, SJ tetap tersimpan (tidak rollback).
- `src/components/sj/SJItemsTableMasuk.tsx` — varian SJItemsTable untuk
  Penerimaan Barang, dengan kolom Kode Aset (badge "AT Lebih" amber kalau kosong)
  dan checkbox AT (is_aktiva). Kolom lengkap: No, Kode Aset, Jenis, Merk,
  Serial Number, Qty, Satuan, Baru, AT, Keterangan, Aksi.
- `src/app/sj/masuk/page.tsx` — ganti SJItemsTable → SJItemsTableMasuk

**Bug tampilan:** grid awalnya pakai Tailwind arbitrary class
`grid-cols-[36px_minmax(140px,1fr)_...]` → kolom stack vertikal (berantakan).
Root cause: Tailwind v4 JIT tidak generate arbitrary class untuk komponen baru.
Fix: pakai inline style `gridTemplateColumns` yang tidak bergantung Tailwind.

### Tahap 2 — Tab Staging di Monitoring

- `src/components/StagingTab.tsx` — tab baru:
  - Tabel: No, Kode Aset (badge AT Lebih), Jenis, Merk, Asal Toko, Catatan, Aksi
  - CatatanCell auto-save on blur via PATCH /api/staging
  - Tombol "Sinkronkan Sekarang" (POST action=sync) + pesan hasil
  - Tombol hapus per row (DELETE)
  - Info panel: total, count Normal vs AT Lebih
- `src/app/monitoring/page.tsx` — integrasi tab. activeTab jadi
  "dat"|"lpp"|"staging". Ternary lpp/dat dibungkus `activeTab !== "staging"`
  agar tidak render DAT block saat staging aktif.

Keputusan: StagingTab dipisah jadi komponen sendiri (bukan inline di monitoring)
supaya monitoring page tidak membengkak.

### Tahap 3 — Auto-sync saat Upload DAT

- `src/app/api/process/route.ts` — di blok isLastBatch (setelah cleanup
  asset_notes, DAT terbaru sudah lengkap):
  - Helper `extractCGA()` — ekstrak kode CGA dari toko
  - Helper `fetchKodeAssetCGASet()` — ambil semua kode_asset lokasi CGA
    (pagination loop, tidak modif fetchAllKodeAsset yang dipakai cleanup notes)
  - Helper `syncStagingToNotes()` — pindahkan catatan staging→asset_notes untuk
    item yang kode_asset-nya di CGA set, lalu hapus dari staging
  - Dipanggil best-effort (try/catch) — kalau gagal, upload DAT tetap sukses

Logika sync diverifikasi via simulasi node: item CGA→sync, item non-CGA→skip,
item tidak ada di DAT→skip, AT Lebih→difilter di query.

**Known issue (ditunda):** kode_asset yang diinput di Penerimaan Barang belum
tampil di PDF Surat Penerimaan Barang. Kemungkinan SuratPenerimaanPDF atau
sjPdfHelpers tidak pass kode_asset ke data.items.

---

## 19 Juli 2026 (lanjutan) — Perbaikan Konflik Logika & Review Mutasi

Sesi lanjutan setelah Staging Area di-merge ke main. Fokus: beberapa masalah kecil
dan konflik logika yang muncul saat pemakaian.

### #2 — Staging: edit catatan tidak lagi refresh seluruh list

Root cause: tiap CatatanCell blur memanggil `refresh()` yang re-fetch seluruh list
staging → re-render penuh (terasa seperti "halaman refresh"). Kalau isi banyak item
berturut-turut, tiap blur trigger re-fetch = menyebalkan.

Fix: tambah `updateItemLocal` di useStaging — update satu item di state lokal tanpa
network call. Catatan sudah tersimpan via PATCH, tidak perlu re-fetch. Refresh penuh
hanya untuk sync & delete (yang mengubah struktur list).

### AT Lebih bisa diisi kode_asset

Gap: item AT Lebih (tanpa kode_asset) tidak pernah ikut sync (query filter
`.not(kode_asset, is, null)`), nyangkut selamanya. Fix: API PATCH /api/staging
sekarang bisa update kode_asset (auto-matikan is_at_lebih). UI: tombol "+" di badge
AT Lebih → input inline → isi kode → badge berubah jadi kode hijau, siap ikut sync.

### #4 — Hapus auto-checklist mutasi Oracle

Root cause: di handleKodeBlur, `nextMutasi = trimmed ? (isAktiva ? true : false)`
— begitu kode_asset diisi pada item aktiva, mutasi Oracle auto-checklist. Padahal
ada case user sudah input kode tapi belum bisa mutasi Oracle (kendala teknis).

Fix: `nextMutasi = trimmed ? currentMutasi : false` — status mutasi dipertahankan,
tidak dipaksa true. User kontrol checkbox manual. Kalau kode dikosongkan, mutasi
reset false (logis — tidak ada kode = tidak mungkin mutasi).

### #5 — Filter Review Mutasi di Rekap Alokasi

Interface untuk review cepat item yang belum dimutasi. 4 chip filter: Semua,
Belum Oracle, Belum WT, Belum Keduanya. Bekerja bersama filter existing (periode,
search). Resolve nilai mutasi dengan allocOverride agar akurat tanpa refetch.
Hanya item is_aktiva yang masuk review (non-AT tidak perlu mutasi).

### #3 — Auto-isi kode_asset dari Penerimaan + logika mutasi masuk terbalik

Root cause utama: kode_asset yang diinput di Penerimaan Barang TIDAK ikut disimpan
ke surat_jalan_items (hanya masuk staging_area). Akibatnya kode tidak muncul di
Rekap Alokasi maupun PDF.

Fix bertahap:
1. sj-route POST & PATCH: tambah kode_asset ke itemsToInsert
2. PDF: mapping items ke pdfData men-drop kode_asset di DUA tempat berbeda —
   sj/list (preview dari daftar) DAN sj/masuk (preview setelah submit). Keduanya
   diperbaiki. Tipe SJItemForPDF & komponen PDF sudah siap render kode_asset.

**Logika mutasi masuk (TERBALIK dari keluar):**
- Barang keluar (TIDAK diubah): kode HILANG dari DAT → "✓ Dimutasi" (barang keluar CGA)
- Barang masuk (reversed K1): kode ADA di DAT → "✓ Dimutasi" (barang kembali ke CGA
  setelah user mutasi oracle & re-upload DAT terbaru)

computeIsMutated di /api/sj/report sekarang sadar jenis SJ. Lock guard PATCH juga
reversed untuk masuk (tolak edit kalau kode sudah ada di DAT). Diverifikasi via
simulasi node — kedua arah benar, barang keluar tidak berubah perilaku.

Alur lengkap barang masuk: penerimaan + input kode → item editable (kode belum di
DAT lama) → user mutasi oracle + re-upload DAT → kode muncul di DAT → lock "✓ Dimutasi".

### Staging: item terhapus saat SJ induknya dihapus

Root cause: staging_area.sj_id pakai ON DELETE SET NULL — saat SJ dihapus,
surat_jalan_items CASCADE tapi item staging cuma di-set sj_id NULL → nyangkut.

Fix: DELETE /api/sj hapus item staging (WHERE sj_id = id) SEBELUM hapus SJ (setelah
SJ dihapus, link sj_id hilang). Item staging yang sudah ke-sync tidak terpengaruh
(sudah tidak ada di tabel) — catatan di Monitoring tetap aman, memang itu tujuannya.

---

## 20 Juli 2026 — Fix Tag Allocated (Transaksi Terakhir) + Perbaikan Dashboard

### Tag Allocated: konflik keluar/masuk

Skenario tabrakan: Barang A keluar dari CGA1 (20 Juli, tag Allocated) → balik ke
CGA2 via penerimaan (29 Juli, tag hilang) → keluar lagi dari CGA2 (2 Agustus,
Allocated lagi).

Root cause: step 6 process route (re-apply Allocated saat upload DAT) ambil SEMUA
kode_asset dari surat_jalan_items tanpa lihat jenis. Kode A muncul 3x (keluar-
masuk-keluar) → selalu ke-tag Allocated, meski fisiknya sudah balik ke CGA.

Fix: query join ke surat_jalan ambil tanggal + jenis. Reduce ke transaksi TERAKHIR
per kode_asset (by tanggal, tie-breaker created_at). Tag Allocated HANYA kalau
transaksi terakhir = 'keluar'. Kalau terakhir 'masuk', tidak di-tag (barang balik).
Diverifikasi via simulasi node: A (terakhir keluar) → Allocated, C (terakhir masuk)
→ tidak di-tag.

### Dashboard — 5 perbaikan + 1 lanjutan

**#1 Hapus card "Belum Input Kode Aset"** dari DashboardWarningCards (grid jadi 2 kolom).

**#2 Hapus card "Perbandingan Closing vs Update"** (ClosingVsUpdatePlaceholder) dari
page.tsx + import-nya.

**#3 Progres Mutasi Oracle mentok 1.000** — root cause: query .limit(50000) dengan
join !inner tetap kena truncate senyap 1000 dari PostgREST. Fix: helper
fetchAllATItems() dengan pagination range loop. Sekalian filter benar: hanya SJ
keluar submitted/completed (SJ masuk & draft tidak masuk progres mutasi keluar —
dikonfirmasi Fillian: hitung yang keluar saja).

**#4 Chart Pengiriman Harian 0 semua** — root cause: bug alignment Promise.all yang
AKU buat sendiri saat fix #3. Waktu hapus atItemsResult dari Promise.all, urutan
query vs destructuring jadi ketukar: assetsCleanJenisResult (Card 2) dapat query
Card 3 (id,tanggal), dan sjBulanResult (Card 3) dapat query Card 2 (id saja, tanpa
tanggal) → sjTanggalMap kosong → dailyMap tidak keisi → semua 0. Fix: tukar urutan
2 query surat_jalan di Promise.all agar match destructuring. Plus pagination item
per SJ. Pelajaran: kalau hapus item dari Promise.all, cek ulang alignment.

**#5 Timestamp DAT tidak sinkron LPP** — root cause: LPP set uploaded_at
new Date().toISOString() eksplisit saat insert, DAT andalkan default DB now() yang
beda per batch. Fix di process route: DAT set uploadedAt eksplisit satu timestamp
untuk semua batch (samakan mekanisme dengan LPP).

**Ringkasan Aset per Gudang tidak akurat** (lanjutan) — 3 root cause: (1) .limit(10000)
tanpa pagination, (2) extract CGA pakai toko.split(' - ')[0] yang fragile (gagal
untuk en-dash/lowercase/CGA-di-tengah) vs monitoring pakai regex match(/CGA\d/i),
(3) sumber assets_raw polos vs monitoring assets_clean join assets_raw!inner. Fix:
helper fetchBreakdownPerCGA() dengan pagination + extractCGACode regex + sumber
assets_clean join assets_raw (SAMA dengan monitoring). Query lama di Promise.all
diganti Promise.resolve({data:null}) placeholder agar posisi destructuring tetap.
Diverifikasi via simulasi: regex benar untuk semua format toko.

Catatan: process-route.ts sudah termasuk fix tag Allocated + uploaded_at eksplisit.
Rencana ke depan (disebut Fillian): pertimbangkan menghilangkan mekanisme
draft/submitted pada Surat Jalan karena sepertinya tidak kepakai — perlu petakan
dampak dulu (halaman buat SJ, filter status, query dashboard submitted/completed).

---

## 21 Juli 2026 — Live Stock + Fondasi Theme System (branch `stock`)

Fitur dikembangkan di branch terpisah `stock` (checkpoint bertahap) sampai stabil,
baru merge ke main. Budget ditunda menunggu Excel dari Fillian.

### Keputusan arsitektur (dikonfirmasi Fillian)
- Live Stock: untuk SEKARANG di dalam auth; publik (tanpa login) menyusul.
- Sumber data: assets_clean join assets_raw!inner (SAMA dengan Monitoring).
- Theme: preferensi disimpan di profiles DB (ikut akun), bukan localStorage saja.
- Stock = akumulasi CGA1 + CGA2 saja. CGA3 dikecualikan (barang akan dimusnahkan).

### Tahap 1 — Fondasi Theme
- Migration kolom theme di profiles (dark/light, default dark).
- ThemeContext: sumber kebenaran DB profile, cache localStorage untuk anti-flash.
  Apply class dark/light ke <html>. Script inline di layout <head> untuk apply
  tema dari cache sebelum React mount (hindari FOUC).
- ThemeToggle: switch ala website konvensional (track + knob + ikon matahari/bulan).
- globals.css: CSS variable tema (--bg, --surface, --text, --accent, --cga1/2/3)
  di-scope ke .dark/.light. Dipakai halaman Stock; bisa diperluas ke seluruh app.
- SessionContext: expose theme dari profile.
- Keputusan: toggle dipasang di dalam halaman Stock dulu (bukan sidebar global),
  karena app existing masih dark-only (warna hardcoded). Kalau toggle global
  dipasang sekarang, halaman lain rusak saat light. Light mode penuh = fitur terpisah.

### Tahap 2 — Menu Sidebar
- Menu "Stock" (icon bar chart) dengan submenu Live Stock & Budget. Pola submenu
  sama dengan "Surat Jalan Manual" yang sudah ada.

### Tahap 3 — Live Stock
- API GET /api/stock/live: pagination range loop, hitung per jenis (CGA1+CGA2,
  CGA3 skip via extractCGA regex). Return total, cga1, cga2, kategori, merkBreakdown
  (urut desc). Verified via simulasi node (cpu 10: Zyrex 5, Wearnes 3, Gear 2).
- Halaman /stock/live:
  - Tabel kiri di-GROUP per kategori (kategori_oracle), kategori & jenis urut A-Z.
    flatOrder untuk auto-cycle mengikuti urutan grouped. Verified via simulasi.
  - Panel kanan: hero (angka besar + pie dengan persen di tengah donut), stat cards
    CGA1/CGA2/Total, List Merk full-height dengan bar proporsi per merk.
  - Revisi dari feedback: layout awal terlalu kosong → dirombak jadi padat.
- Mode idle/screensaver:
  - Auto-cycle antar jenis tiap 6 detik (toggle Auto/Manual), auto-refresh data 60s.
  - Fullscreen (Fullscreen API): sembunyikan Sidebar/Topbar, jam live + tanggal +
    DAT update (ala papan bandara), progress bar auto-cycle (0→100% per 6s, verified),
    auto-scroll ke item aktif. Sync state saat keluar via ESC.
  - Klik manual di tabel kiri → pilih jenis + pause auto-cycle.

### Tahap 4 — Budget (PENDING)
- Menunggu Excel budget dari Fillian (mekanisme/standar over/under). Halaman belum dibuat.

### Catatan
- migration_theme.sql harus dijalankan di Supabase sebelum test.
- Semua file di-syntax-check via esbuild + logika diverifikasi via simulasi node.

---

## 21 Juli 2026 (lanjutan) — Prodsus/Non-Prodsus, Redesign UI, Top 10 + MERGE ke main

Lanjutan fitur Live Stock di branch `stock`, lalu di-MERGE ke main (fast-forward).
Live Stock kini live di production. Budget masih ditunda (menunggu Excel).

### Mekanisme Prodsus / Non-Prodsus (kolom "Sub Coce" / kolom D DAT)
Kebutuhan: Live Stock menampilkan pembagian tiap jenis jadi NON-PRODSUS dan PRODSUS
berdasarkan kolom "Sub Coce" di DAT.txt Oracle.
- Keputusan Fillian: sub_coce '0' (atau semua nol) = non-prodsus; selain itu = prodsus
  (produk khusus, mis. FRDCHICKEN, SAYB, PCAFE, YCGOLD). Simpan dua-duanya: nilai
  asli sub_coce + flag is_prodsus.
- List Prodsus = breakdown per nilai sub_coce (prodsus saja). Prodsus/non-prodsus
  dihitung PER JENIS TERPILIH (ikut cycle/klik).

Perubahan data layer:
- migration_sub_coce.sql: kolom sub_coce (TEXT default '0') + is_prodsus (BOOLEAN)
  + index idx_assets_raw_is_prodsus di assets_raw.
- types.ts: AssetRecord tambah sub_coce + is_prodsus.
- txtParser.ts: mapping header "Sub Coce" → sub_coce (nama header persis dari DAT
  Fillian: Cabang, Kelompok Status, Toko, Sub Coce, Kategori, No. Seri, ...).
  Derive is_prodsus.
- process/route.ts: raw object insert tambah sub_coce + is_prodsus.

[CRITICAL FIX] Non-prodsus di DAT Fillian ternyata nilainya "00000000" (8 nol),
BUKAN "0". Cek awal `sub_coce !== '0'` salah menganggap "00000000" sebagai prodsus,
akibatnya semua item lari ke PRODSUS. Fix di 3 tempat (parser, process route, API):
pakai regex `/^0*$/` — semua-nol atau kosong = non-prodsus. Verified via simulasi
node (0, 00000000, 000, "" → non-prodsus; FRDCHICKEN dll → prodsus).

API /api/stock/live:
- Per jenis tambah: nonProdsus (+CGA1/CGA2), prodsus (+CGA1/CGA2), prodsusBreakdown
  (per nilai sub_coce, urut desc). Select tambah sub_coce + is_prodsus.
- Verified via simulasi: Chest Freezer 500 (290) = 200 non-prodsus + 90 prodsus,
  List Prodsus FRDCHICKEN 50 / SAYB 30 / PCAFE 10.

### Redesign UI Live Stock (padat, sesuai mockup Fillian)
Beberapa iterasi dari feedback screenshot Fillian:
- Info bar besar (jam + tanggal UPPERCASE + "DAT update: ...") SELALU tampil (dulu
  cuma saat fullscreen — makanya di screenshot fullscreen headernya kecil).
- Angka Total Stock diperbesar (clamp s/d 12rem), pie 300px dengan persen di tengah.
- "LIVE STOCK" jadi label di ATAS pie (dulu absolute → menumpuk pie; fix jadi in-flow).
- Bawah: dua blok besar NON-PRODSUS & PRODSUS (komponen ProdsusBlock, angka besar +
  card CGA1/CGA2 masing-masing) + LIST PRODSUS (bar proporsi per sub_coce prodsus).
- Kolom kanan dibagi 2: List Merk (atas) + Top 10 Stock (bawah). Top 10 = 10 jenis
  total terbanyak, clickable (lompat ke jenis + pause), highlight jenis terpilih.
  Verified sort desc via simulasi.

### Fix-fix
- [FIX] Tombol play/pause kebalik: autoCycle jalan → PauseIcon (klik untuk pause),
  berhenti → PlayIcon. (Sebelumnya terbalik.)
- [FIX] Pie tidak muncul di awal (cuma angka), baru muncul setelah klik jenis.
  Root cause: ResponsiveContainer butuh ukur parent saat mount; parent belum stabil.
  Fix: ganti dengan PieChart ukuran fixed 300×300 + isAnimationActive=false → render
  sejak awal tanpa perlu klik.
- [FIX] Layout shift (konten "naik/kepotong" saat load, normal setelah refresh).
  Root cause: grid pakai height calc(100vh - Npx) dengan angka tebakan tinggi header;
  header info bar tingginya berubah saat font/data belum load. Fix: main jadi flex
  flex-col, grid pakai flex-1 min-h-0 (isi sisa otomatis, tanpa calc).

### Housekeeping
- File backup lama (bckp*/bckup*) ikut kehapus dari main saat merge (sudah di-git rm
  di branch stock sebelumnya). Disarankan .gitignore pola backup ke depan.
- [FIX build] xlsxParser.ts membuat objek AssetRecord tapi belum punya sub_coce +
  is_prodsus → type error saat deploy Vercel. Fix: tambah dua field + derive
  is_prodsus (konsisten txtParser). batchProcessor.ts aman (hanya pakai tipe param).

### Status
- MERGE ke main SUKSES (fast-forward), deploy Vercel hijau. Live Stock live.
- WAJIB sebelum tampil di TV: jalankan migration_theme.sql + migration_sub_coce.sql
  di Supabase PRODUCTION, lalu re-upload DAT (biar sub_coce/is_prodsus keisi).

---

## 22 Juli 2026 — Dashboard Redesign + Rapikan Sidebar/Topbar + Fondasi Light Mode

### Dashboard redesign (lebih padat, kurangi space kosong)
Iterasi dari feedback Fillian (mockup):
- Perlu Tindakan: dari 2 card memanjang jadi 2 card berdampingan, SEMUA warna
  biru/cyan (bukan kuning+ungu), tiap card ada ikon (database/globe) + angka besar.
- Ringkasan per Gudang: dari 3 card bertumpuk jadi 1 panel list inline (CGA1/2/3
  sebagai baris: kode+label+detail Qty/Perolehan/Tercatat inline, angka barang besar
  di kanan) + tombol "Lihat detail gudang" → /monitoring.
- Layout: Trend CGA 2/3 + Ringkasan per Gudang 1/3 berdampingan; Perlu Tindakan 1/3
  + Rekonsiliasi DAT vs LPP 2/3. Semua pakai items-stretch biar tinggi seragam
  (tidak pincang).
- Fix: header "Rekonsiliasi DAT vs LPP" sempat dobel (komponen DATvsLPPCards sudah
  punya header sendiri) — dihapus dari page.
- Tahap 2 (KPI angka besar + Analitik Prodsus) sempat dibuat lalu DIBATALKAN atas
  permintaan Fillian (tidak suka). API fetchProdsusStats + komponen KPI di-revert.

### Rapikan Sidebar & Topbar
- Sidebar: hapus menu Settings (dummy href #) + kategori SYSTEM. Semua menu jadi
  satu di MAIN MENU. Surat Jalan Manual & Manajemen User pindah ke MAIN MENU
  (Manajemen User pakai flag adminOnly, tetap khusus Super Admin).
- Fix active state: route /stock/* sebelumnya jatuh ke default "dashboard" (getActiveId
  tidak ada handling /stock). Ditambah deteksi /stock/live → stock-live.
- Topbar: hapus search bar + icon notif (belum berfungsi). Sisakan nama user + role
  + logout (ikon logout diperjelas).
- Dropdown "Stock" DIHAPUS → "Live Stock" jadi item tunggal di MAIN MENU (Budget
  dibatalkan).
- User info sidebar bawah → diganti tombol Logout merah estetik (border/bg/teks rose).

### Fondasi Light Mode
- Toggle theme dinaikkan ke Topbar global (kiri user info), pakai ThemeToggle collapsed.
- Pendekatan konversi: CSS override otomatis di scope `.light` (globals.css) yang
  membalik warna hardcoded (bg gelap → terang, text-white/* → slate gelap,
  bg-white/[0.0x] → gelap-transparan, border-white/* → gelap-transparan, hover states).
  Warna aksen (cyan/emerald/amber/rose/violet) tidak diubah. body background ikut token.
- Alasan pendekatan ini: menghindari edit puluhan halaman satu-satu; ~90% warna umum
  langsung ke-handle. Sisa: tuning per halaman untuk warna spesifik (gradient/hex unik).

### Live Stock — perbaikan responsif TV (sesi sebelumnya, tercatat di sini)
- Angka besar pakai vmin (bukan vw) biar skala ikut tinggi layar → tidak kepotong di
  720p. Font list clamp(13px,1vw,16px) → lebih kebaca di 1080p. Margin vertikal +
  padding responsif (vmin/vh). Header & legend flex-wrap.
- Fix active sidebar Live Stock (nyangkut ke Dashboard).
- Pie: ResizeObserver ukur kontainer → pieSize responsif (radius proporsional).

### Housekeeping
- File backup (bckp*) sempat ke-push ke branch stock lalu ke-git-rm. Disarankan
  .gitignore pola backup.

### Catatan
- Budget DIBATALKAN (out of scope TA).
- Fitur direncanakan berikutnya: Pendingan Alokasi (list barang pending per Tujuan,
  sort by Wilayah, checklist kirim, shortcut Buat SJ pre-filled). Perlu kolom wilayah
  di sj_tujuan.

---

## 23 Juli 2026 — Fix PDF Surat Jalan, Perbaikan Buat SJ/Rekap, Fitur Pendingan Alokasi

### Fix output PDF Surat Jalan (hilangkan batas 15 item)
Masalah: dulu dipasang `ITEMS_PER_PAGE = 15` (manual pagination — split item per
chunk 15, tiap chunk satu `<Page>`) karena page-break otomatis di tengah tabel besar
sempat nge-bug (halaman 1 cuma header, tabel pindah ke halaman berikutnya).
Akibatnya: halaman dengan tepat 15 item bawahnya kosong & jelek, dan tanda tangan
selalu di chunk terakhir walau ruang masih banyak.

Solusi — natural flow @react-pdf:
- Manual chunk DIHAPUS (`chunkItems` + `ITEMS_PER_PAGE` dibuang). Satu `<Page>` berisi
  SEMUA item; @react-pdf memecah otomatis kalau tabel kepenuhan.
- Header tabel (`TableHeaderRow`) pakai `fixed` → berulang tiap halaman saat tabel pecah.
- `DocumentHeader` (logo/judul/tujuan) TIDAK fixed → hanya di halaman pertama
  (ini yang dulu bikin bug "halaman 1 header doang").
- Tiap `TableRow` + total row + signature section pakai `wrap={false}` → tidak
  kepotong di batas halaman; blok TTD utuh mengikuti item terakhir.
Hasil: item ≤15 → TTD padat di bawah tabel; item >15 → tabel mengalir, TTD ikut di
halaman terakhir (bukan halaman kosong terpisah).

### Perbaikan halaman Buat SJ & Rekap Alokasi
- **Auto-scroll** (`SJItemsTable`): helper `scrollToBottom` mencari scroll container
  terdekat (main dengan overflow-y-auto) lalu `scrollTo` ke scrollHeight (double rAF
  agar DOM baris baru sudah render). Dipakai di tombol "+ Tambah Baris" DAN tombol
  duplikat baris (ikon panah bawah). Catatan: `scrollIntoView` pada sentinel setinggi
  0 diabaikan browser — itu sebab percobaan awal tidak jalan.
- **Auto-scroll saat fokus**: `onFocusCapture` di container tabel → field yang dapat
  fokus via Tab/Shift+Tab/klik otomatis di-scroll ke viewport (`block: "nearest"`,
  hanya scroll kalau di luar layar).
- **Dropdown Satuan keyboard nav**: `SatuanSelect` kini support ArrowDown/Up (navigasi),
  Enter (buka/pilih), Escape (tutup), Space (buka). Highlight ikut keyboard + mouse.
- **Filter Merk di Rekap Alokasi** (`/sj/report`): tambah "merk" ke SearchField type +
  SEARCH_FIELD_LABEL + case di switch filter + case "all" + opsi dropdown + placeholder.

### Light Mode — perbaikan lanjutan
- **Theme tidak persist saat refresh** (balik ke dark). Root cause: useEffect DB-sync di
  `ThemeContext` jalan setiap `profile` berubah dan MENIMPA pilihan terbaru dengan nilai
  DB lama. Fix: DB-sync hanya SEKALI saat profile pertama load (`dbSyncedRef`),
  localStorage jadi prioritas (kalau sudah ada nilai, tidak ditimpa profile),
  `userTouchedRef` mencegah timpa setelah toggle manual, error update DB di-log.
- **Topbar & tombol collapse sidebar tetap dark**: override CSS per-hex ternyata rapuh
  (topbar pakai `bg-[#0d1117]/80` — variant opacity, class-nya beda). Fix: Topbar,
  `aside` Sidebar, dan tombol collapse diubah pakai TOKEN langsung
  (`var(--surface)` / `var(--surface-3)` via inline style), tidak bergantung override.
- globals.css: lengkapi override hex yang terlewat (`#111827`, `#0f1724`, `#0c1421]/95`,
  `#1a2030`, `#1a1a1f`, `#0d1117]/80` & `/95`).

### FITUR BARU — Pendingan Alokasi (`/sj/pendingan`)
Daftar rencana kirim manual per Tujuan (bukan kalkulasi stok) — membantu GA mencatat
barang apa saja yang masih harus dikirim ke tiap toko/tujuan.

**Database:**
- `sj_tujuan` tambah kolom `kota` + `kecamatan` (keduanya nullable).
- Tabel baru `pendingan_items` (flat, 1 tabel): id, tujuan_id (FK → sj_tujuan,
  ON DELETE CASCADE), jenis, qty, keterangan, created_at.
  Dipilih flat (bukan header+detail) karena tidak ada metadata per-tujuan yang perlu
  disimpan — grouping cukup di query/UI, lebih ringan.
- Index: idx_pendingan_items_tujuan, idx_pendingan_items_created, idx_sj_tujuan_kota.
- [PENTING] `pendingan_items` awalnya kena RLS default project → error
  "new row violates row-level security policy". Fix: `DISABLE ROW LEVEL SECURITY`
  (konsisten dengan tabel lain yang diakses via anon key dari API server-side).
- Data kota/kecamatan diisi massal dari file `alamat-toko.xlsx` (828 baris) via satu
  statement `UPDATE ... FROM (VALUES ...) WHERE t.kode = v.kode` — hanya meng-update
  tujuan yang kode-nya ada di file. 7 kota: Batang, Demak, Jepara, Kendal, Kudus,
  Pekalongan, Semarang.

**API & hook:**
- `GET/POST/DELETE /api/pendingan` — GET list (join sj_tujuan untuk kota/kecamatan,
  optional filter ?tujuan_id), POST batch insert, DELETE hard-delete by ids.
- `usePendingan` hook: items + loading + refresh + addItems + clearItems.
- `POST/PATCH /api/sj/tujuan` diupdate agar menerima `kota` & `kecamatan`.

**Halaman (layout 2 kolom):**
- KIRI: tombol "Pendingan Baru" + dropdown filter Kota (default "Semua Kota") +
  list tujuan yang punya pending, di-group **Kota → Kecamatan** (urut A-Z), tiap
  tujuan ada cekbox-tujuan (clear semua item tujuan itu) + badge jumlah pending.
- KANAN: item tujuan terpilih (jenis, qty, keterangan) dengan cekbox-item per baris.
  Centang sebagian → tombol "Clear N item tercentang". Kalau SEMUA item tercentang →
  badge "Semua tercentang" muncul. Clear = hard-delete.
- INPUT: lewat MODAL form ala Buat SJ — pilih Tujuan (dropdown searchable) + tabel
  item multi-baris (`PendinganItemsTable`: jenis autocomplete + allowCustom, jumlah,
  keterangan) dengan Tambah Baris, duplikat baris ke bawah, hapus baris, auto-scroll.
  Simpan sekaligus batch.
  [DECISION] Dibuat komponen tabel BARU (bukan reuse SJItemsTable) supaya ramping —
  SJItemsTable bawa kolom merk/satuan/SN/tag yang tidak dipakai di pendingan.
- Menu "Pendingan Alokasi" ditambahkan di submenu Surat Jalan Manual.

**Glass theme (uji coba di halaman ini saja):**
- Glassmorphism: panel semi-transparan + `backdrop-filter: blur()`, background halaman
  diberi radial gradient supaya efek blur kelihatan (glass butuh sesuatu di belakang).
- Light mode: ala iOS — `blur(20px) saturate(160%)`, opacity 0.45, shadow halus.
- Beban performa minim: murni CSS, GPU-accelerated, tanpa perhitungan JS.
- Blur & opacity dibuat sebagai CSS variable terpisah di blok "KONTROL GLASS THEME"
  di atas style, supaya mudah di-tuning manual (tinggal ganti angka).
- Semua warna teks/border/aksen pakai token `--pend-*` yang berbeda per tema:
  dark → cyan terang (#38bdf8) & teks putih; light → cyan gelap (#0369a1),
  teks slate (#1e293b), emerald gelap (#047857) supaya kontras & terbaca.

### Catatan
- Budget tetap DIBATALKAN (out of scope TA).
- Shortcut "Buat SJ" dari pendingan (pre-fill form) TIDAK jadi dibuat — diputuskan
  fokus ke list + checklist saja.

---

## 24 Juli 2026 — 7 Temuan Revisi, Penutupan Celah SJ Masuk, Checkbox "Keduanya"

### 7 temuan revisi (batch)
1. **Urgensi pendingan** — `pendingan_items` tambah kolom `urgensi`
   ('tinggi'/'sedang'/'rendah', default 'sedang') + index idx_pendingan_items_urgensi.
   Dipilih per item saat input. Filter Urgensi berdampingan dengan filter Kota
   (2 dropdown sejajar), keduanya bertumpuk. Badge urgensi berwarna kontras di
   dark & light; dot kecil di baris tujuan menandai urgensi tertinggi. Item lama
   otomatis dianggap 'sedang'.
2. **Merk pendingan** — `pendingan_items` tambah kolom `merk` (default ''). Kolom
   input baru di form (autocomplete master merk) + tampil di list item.
3. **Cekbox tujuan** — clear langsung hard-delete tanpa dialog konfirmasi.
4. **SJ masuk berubah jadi keluar saat diedit** — root cause: PATCH /api/sj selalu
   set `jenis` (`jenis === 'masuk' ? 'masuk' : 'keluar'`), sedangkan halaman Buat SJ
   tidak mengirim `jenis` saat edit → undefined → jatuh ke 'keluar'. Fix: `jenis`
   hanya di-update kalau body memang mengirimnya (headerPatch kondisional). Plus bug
   lanjutannya: preview/print PDF setelah edit SJ masuk pakai template SJ keluar —
   fix dengan meneruskan prop `jenis` (dari existingSJ.jenis) ke SJPreviewModal;
   generateSJPdfBlob memang sudah memilih SuratPenerimaanPDF saat jenis 'masuk'.
5. **Tanggal Excel Rekap** — dicek ternyata sudah benar (pakai it.tanggal dari input),
   tidak ada perbaikan.
6. **Title tab browser** — semua halaman client component (tidak bisa export metadata),
   tapi semua sudah pakai <Topbar title="...">. Solusi: Topbar set document.title =
   `${title} — SmartWMS` via useEffect, plus cleanup ke default saat unmount (halaman
   auth tanpa Topbar). Satu perubahan, 14 halaman otomatis benar.
7. **Master Tujuan** — form tambah input Kota & Kecamatan (opsional), tabel tampilkan
   kedua kolom, search ikut mencakup keduanya. API tujuan POST/PATCH sudah menerima
   kota/kecamatan dari sprint sebelumnya.

Migration: `migration-pendingan-merk-urgensi.sql` (kolom merk + urgensi + index).

### Penutupan celah alur SJ masuk (arsitektur)
Diskusi arsitektur: `surat_jalan` menampung 2 jenis dokumen (keluar/masuk) dibedakan
kolom `jenis`. Kolom `tujuan_id` bermakna ganda (tujuan untuk keluar, ASAL untuk masuk)
— tidak merusak data, hanya penamaan. Yang berbahaya: satu jalur edit (`/sj/buat`)
memperlakukan dua jenis dokumen seragam. Ditutup 3 celah:

- **Staging tidak sinkron saat edit** — POST SJ masuk auto-insert ke `staging_area`,
  DELETE membersihkannya, tapi PATCH dulu tidak menyentuhnya. Akibat: barang yang
  dihapus nyangkut di staging, barang baru tidak masuk staging (tidak bisa diberi
  catatan sebelum sync ke asset_notes). Fix: PATCH sinkronkan staging_area untuk SJ
  masuk (replace penuh, pola sama dengan surat_jalan_items). Catatan lama dipertahankan
  via pencocokan kode_asset.
- **Barang sudah di CGA muncul lagi di staging** — fix lanjutan: item yang kode asetnya
  sudah ada di assets_raw dengan toko CGA di-skip dari staging (aturan sama dengan
  syncStagingToNotes()). Cek cuma untuk kode aset di SJ itu (bukan seluruh DAT), ringan.
- **Jalur edit salah** — tombol Edit di Daftar SJ dulu selalu ke /sj/buat. Fix: baca
  `sj.jenis` → SJ masuk ke `/sj/masuk?edit=`, keluar ke `/sj/buat?edit=`. Halaman
  Penerimaan Barang (`/sj/masuk`) kini dukung mode edit: hydrate form dari existingSJ,
  submit PATCH (bukan POST), judul & tombol menyesuaikan ("Edit/Update Penerimaan
  Barang"), setelah simpan kembali ke /sj/list (bukan reset form).

Hasil: kolom `tujuan_id` tetap bermakna ganda di DB (tidak masalah), tapi tiap jenis
dokumen kini punya halaman editnya sendiri sehingga tidak ada lagi perlakuan seragam
yang salah.

### Checkbox "Keduanya" di Rekap Alokasi
Masalah: mutasi Oracle & WT dikerjakan di 2 program berbeda, tidak bisa bersamaan.
Kalau user centang salah satu duluan, baris langsung hilang dari filter "Belum Keduanya"
padahal belum selesai. Fix: kolom baru "Keduanya" (paling kanan tabel) — satu klik
set/batalkan mutasi Oracle + WT sekaligus. Satu request PATCH (API /api/sj/report sudah
dukung conditional update dua field). kode_asset ikut dikirim agar tidak terhapus jadi
null saat mutasi_oracle_status diset. Disabled untuk baris non-aktiva.

---

## 25 Juli 2026 — Arah Tarik/Kirim, Fix Staging Non-AT, Edit Item Pendingan

### Mekanisme Arah (Tarik / Kirim) di Pendingan Alokasi
Kebutuhan riil: satu toko bisa punya dua jenis kebutuhan sekaligus —
- `kirim` = barang baru dari gudang DIKIRIM ke toko
- `tarik` = barang bekas / ex-peremajaan DITARIK dari toko ke gudang

Implementasi:
- `pendingan_items` tambah kolom `arah` (TEXT, default 'kirim') + index
  idx_pendingan_items_arah. Migration: `migration-pendingan-arah.sql`.
- API POST validasi VALID_ARAH = ['kirim','tarik'], fallback 'kirim' kalau nilai
  tidak sah. GET ikut select kolom arah.
- `PendinganItemsTable`: kolom Arah baru (SearchableDropdown, sebelum Urgensi).
  Karena per ITEM, dalam satu entri tujuan bisa dicampur kirim & tarik.
- Halaman: badge Arah di list item (Kirim = biru, Tarik = ungu; versi gelap saat
  light mode agar kontras). Filter Arah di panel kiri ("Kirim & Tarik"/Kirim/Tarik),
  bertumpuk dengan filter Kota & Urgensi.
- Item lama tanpa arah otomatis dianggap 'kirim'.

### [BUG FIX] Non-AT tidak boleh masuk staging
Root cause: POST /api/sj memasukkan SEMUA item SJ masuk ke `staging_area` tanpa cek
`is_aktiva`. Barang non-AT (consumable, sparepart) tidak akan pernah muncul di DAT,
sehingga `syncStagingToNotes()` tidak pernah membersihkannya → NYANGKUT SELAMANYA
di Staging Area.

Fix: filter `is_aktiva` di POST **dan** PATCH sebelum insert ke staging_area.
Item AT tanpa kode_asset TETAP masuk sebagai AT Lebih (itu memang tujuan fitur —
beda kasus dengan non-AT).

Data non-AT lama yang sudah terlanjur nyangkut dibersihkan manual oleh Fillian
lewat halaman Staging (hapus).

### Fitur Edit Item Pendingan
Tanpa migration (semua kolom sudah ada).
- Endpoint baru `PATCH /api/pendingan` — pola conditional update (sama dengan
  /api/sj): hanya field yang dikirim yang di-update, agar tidak menimpa field lain
  dengan nilai kosong. Validasi: jenis tidak boleh kosong (ditolak 400), qty < 1
  dinormalkan jadi 1, nilai urgensi/arah di luar daftar sah DIABAIKAN (bukan
  ditimpa) sehingga nilai lama dipertahankan.
- Hook `usePendingan` tambah `updateItem(id, patch)`.
- UI: tombol edit (ikon pensil) di kolom paling kanan tiap baris item → modal edit
  berisi Jenis, Merk, Jumlah, Arah, Urgensi, Keterangan (Jumlah/Arah/Urgensi
  disusun 3 kolom agar ringkas). Tombol edit sengaja TIDAK di-disable saat item
  tercentang — koreksi masih boleh selama belum di-clear.

---

## 26 Juli 2026 — Refactor UI ke Design Token Tailwind (branch `style`, BERJALAN)

> Dikerjakan di branch terpisah `style`, BELUM di-merge ke main.
> Alasan branch terpisah: menyentuh seluruh tampilan, sementara main dipakai
> operasional harian divisi GA.

### Latar belakang
Fillian ingin bisa mengubah warna, ukuran font, dan jenis font dengan mudah.
Awalnya dibuat lapisan CSS override, tapi Fillian menilai itu bukan "cara asli
Tailwind" (Tailwind bekerja lewat class di komponen). Diputuskan refactor ke
mekanisme resmi Tailwind v4, dicicil per halaman.

### Temuan setup (hasil verifikasi)
- Instalasi = **npm proper Tailwind v4** (`tailwindcss ^4` + `@tailwindcss/postcss`),
  BUKAN Play CDN. `postcss` tidak tercantum eksplisit — normal, dibawa Next.js.
- Tidak ada `build.css` karena memakai jalur PostCSS plugin + Next.js: kompilasi
  otomatis saat `next dev`/`next build`, hasil masuk `.next/static/css/` (gitignored).
  `build.css` hanya ada di jalur Tailwind CLI (proyek tanpa bundler).

### Struktur globals.css (3 lapis)
1. **Panel kustomisasi** — semua knob di satu blok `:root`: font family, 9 tingkat
   ukuran font (8–16px), 4 radius, warna dark & light, + warna aksen khusus light
   untuk kontras. Nilai default DISAMAKAN PERSIS dengan tampilan sebelumnya.
2. **`@theme inline`** — menghasilkan utility class semantik resmi Tailwind:
   `bg-canvas/surface/panel/field`, `border-line`, `text-heading/body/muted/dim`,
   `text-accent/success/warning/danger/info`, `text-nano/mini/tiny/small/base2/
   lead/sub/title/display`. Pakai `inline` supaya class menunjuk langsung ke
   `--surface`/`--text` sehingga ikut berganti saat toggle tema.
3. **Lapisan kompatibilitas** — memetakan ~1.500 class hardcoded lama
   (`text-white/40`, `bg-[#0d1117]`, `text-[12px]`) ke token, dengan `!important`,
   supaya halaman yang BELUM dimigrasi tetap ikut tema. Dihapus bertahap seiring
   migrasi selesai.

### [BUG FIX] Kontras light mode
Root cause: aplikasi memakai warna terang khas dark mode (`text-cyan-400` 62×,
`text-rose-400` 49×, `text-amber-300` 31×). Di latar terang jadi pudar.
Diukur dengan rasio kontras WCAG (minimal 4.5): warna lama berada di **1.44–2.69**
(amber-300 = 1.44, praktis tak terbaca). Setelah dipetakan ke versi gelap
(`--ui-light-cyan` #0369a1 dst): **5.01–7.10**, semua lolos AA.

### [BUG FIX] `dark:` tidak ikut toggle
Tailwind v4 secara bawaan mengaitkan `dark:` ke `prefers-color-scheme` (setelan OS),
bukan class `.dark` aplikasi. Ditambahkan:
```
@custom-variant dark (&:where(.dark, .dark *));
@custom-variant light (&:where(.light, .light *));
```
[GOTCHA] Sempat error `@custom-variant dark has no selector or body` karena ditulis
dengan DUA SPASI setelah nama variant (untuk perataan kolom). Parser Tailwind
menolak. Harus tepat satu spasi.

### [GOTCHA] Dua class warna tidak boleh ditumpuk
`className="text-heading text-gray-100"` → `text-gray-100` diabaikan. Pemenang
ditentukan urutan di CSS hasil build, BUKAN urutan penulisan di className.
Untuk menimpa: pakai satu class saja, atau varian `text-gray-900 dark:text-cyan-400`.
Hindari nama class yang ada di lapisan kompatibilitas (dipaksa `!important`).

### Keputusan: apa yang jadi token, apa yang tetap arbitrary
Penyaring: **berulang & bermakna → token; sekali-pakai & spesifik → arbitrary.**
- Token: warna, ukuran font, radius, (rencana) lebar sidebar.
- Tetap arbitrary: `grid-cols-[...]` tabel (dipakai sekali, angkanya menggambarkan
  kolom tabel itu sendiri — dijadikan token justru menurunkan keterbacaan),
  tinggi panel sekali-pakai, posisi absolut. Dokumentasi resmi Tailwind memang
  menganjurkan arbitrary value untuk kasus sekali-pakai.
- Class layout (`flex`, `gap-2`, `px-4`) SUDAH idiomatis — tidak ada yang diubah.

### Prosedur migrasi per halaman (dipakai konsisten)
Hanya class warna & ukuran font yang diganti. Setiap halaman diverifikasi 3 hal:
1. Syntax lolos esbuild
2. Kode di luar `className` **identik byte-per-byte** (bukti nol perubahan logika)
3. Jumlah class layout tidak berubah (bukti layout tidak bergeser)

[GOTCHA] Verifikasi #2 sempat menandai "berubah" di Manajemen User — ternyata class
yang disimpan di konstanta (`const STATUS_BADGE: Record<string,string>`) lalu dipakai
via `${STATUS_BADGE[u.status]}`. Itu tetap class UI, cuma tidak literal di className.
Halaman lain dengan badge status (Daftar SJ, Rekap Alokasi) kemungkinan sama.

### Progres migrasi
| # | Halaman | Status |
|---|---------|--------|
| 1 | Template Item (`/sj/templates`) | ✅ selesai |
| 2 | Master Tujuan (`/sj/tujuan`) | ✅ selesai |
| 3 | Manajemen User (`/admin/users`) | ✅ selesai |
| 4 | Pendingan Alokasi | ⏳ berikutnya (hati-hati: punya blok glass `--pend-*` sendiri) |
| 5 | Upload | belum |
| 6 | Rekap Alokasi | belum |
| 7 | Daftar SJ | belum |
| 8 | Buat SJ | belum |
| 9 | Monitoring | belum |
| 10 | Dashboard | belum |
| — | Live Stock | **DILEWATI** — ukuran TV (`vmin`/`clamp`) sudah disetel, mudah rusak |

Urutan sengaja dari halaman paling jarang dipakai supaya kalau ada yang meleset
dampaknya kecil.

### Dokumentasi
`docs/UI-CUSTOMIZATION.md` — panduan lengkap: tabel "mau ubah apa", pemetaan class
lama→baru, contoh migrasi, resep cepat (tampilan lega, nuansa hijau, kontras tinggi),
aturan menimpa warna, dan daftar nilai bawaan untuk balik ke awal.

---

## 27 Juli 2026 — Merge Refactor UI ke main, Fix Duplikat Kode Aset, Filter Kategori, Fix Kop PDF

### Branch `style` di-merge ke main lalu dihapus
Refactor UI (3 dari 10 halaman) digabungkan ke `main` dan branch `style` dihapus.
Pekerjaan migrasi berikutnya dilanjutkan langsung di `main`.
Branch lama `stock` juga dihapus (0 commit yang belum ada di main).

[CATATAN GIT] Sempat terjadi *diverged* di branch `style`: commit docs di-push dari
Codespace, sementara repo lokal (yang belum menarik commit itu) melakukan
`git merge origin/main`. Kedua sisi maju ke arah berbeda. Diselesaikan dengan
`git pull` biasa — merge bersih karena file yang disentuh berbeda
(docs vs `report/page.tsx`).

### [BUG FIX] Kode aset yang sudah dimutasi memblokir input duplikat
Gejala: input `C06.000001` di Rekap Alokasi ditolak "kode sudah dipakai", padahal
kode itu ada di SJ Penerimaan yang SUDAH terkonfirmasi mutasi.

Root cause: `usedKodes` (di `sj/report/page.tsx`, bukan API) dibangun dari SELURUH
item tabel tanpa memandang status mutasi.

Alasan kenapa itu salah: satu aset punya siklus hidup berulang — masuk ke gudang
lewat SJ Penerimaan, lalu dikirim lagi ke toko lewat SJ Keluar dengan kode yang
sama. Baris yang sudah dimutasi adalah CATATAN RIWAYAT, bukan pemakaian aktif.

Fix: item ber-`is_mutated` dikeluarkan dari `usedKodes`. Status mutasi diresolusi
lewat `allocOverride` supaya akurat tanpa perlu refresh. Fungsi asli (mencegah salah
ketik kode kembar pada dua baris yang sama-sama belum diproses) tetap jalan.

### [BUG FIX] Kop surat hilang di halaman lanjutan PDF
Gejala: kalau blok tanda tangan terdorong ke halaman 2, halaman itu cuma berisi
kolom TTD tanpa identitas surat.

Root cause: `DocumentHeader` sengaja TIDAK `fixed` (warisan dari perbaikan
23 Juli, karena dulu dikira `fixed` yang menyebabkan bug "halaman 1 header doang").

Fix: `DocumentHeader` menerima prop `fixed`, diteruskan ke 3 blok teratasnya
(header, metaContainer, tujuanSection).

[VERIFIKASI] Diuji dengan MERENDER PDF SUNGGUHAN (`@react-pdf/renderer` v4.5.1
dipasang di sandbox, hasil dibaca pdfplumber):
- tanpa `fixed`, 36–42 item → hal 2: TTD tanpa kop
- dengan `fixed`, 36–42 item → hal 2: kop + TTD
- posisi hal 2: kop y=37–55, isi mulai y=94 → TIDAK bertabrakan.
  @react-pdf memang menyediakan ruang untuk elemen `fixed` di halaman lanjutan.

### Fitur: filter multi-kategori di Rekap Alokasi
Tombol `[All][C][P][Q][S][T]…` di kanan baris "Review Mutasi", di atas tombol Reset.
Multi-pilih dengan toggle: klik nyala, klik lagi mati. Set kosong = semua tampil.
Tombol dibuat OTOMATIS dari kategori yang ada di data (bukan daftar hardcoded).

Sumber data: item Surat Jalan hanya menyimpan `jenis`, sedangkan kategori ada di
`assets_raw.kategori_oracle`. API report membangun peta jenis→kategori memakai pola
join yang sama dengan Live Stock (`assets_clean` join `assets_raw!inner`), lalu
menempelkan field `kategori` ke tiap item.
[BEBAN] Ini menambah SATU pemindaian tabel saat memuat Rekap. Kalau terasa lambat,
opsi berikutnya: pindahkan ke endpoint master dengan cache 5 menit (pola
`useMasterJenis`).

Filter ikut mempengaruhi ekspor Excel (memakai `filtered` yang sama), bertumpuk
dengan filter lain, dan ikut ter-reset tombol Reset.

[GOTCHA] Saat menyisipkan filter, sempat error runtime `out is not defined` karena
nama variabel akumulator di blok `filtered` ditebak (`out`) padahal aslinya `result`.
Syntax check TIDAK menangkapnya (secara sintaksis sah, cuma tak terdeklarasi).
Pelajaran: baca variabel di sekitar titik sisip, jangan menebak.

# 30 Oktober 2026 — Awal SmartWMS V2 (repo baru, PC lokal) + Tahap 1a & 1b

### Konteks
TA selesai. SmartWMS dipindah dari cloud (Vercel + Supabase) ke PC kantor Fillian sebagai server,
diakses lewat LAN, sekaligus di-improve → **SmartWMS V2**. Repo baru `github.com/iyunn/smart-wmsV2`,
diawali clone repo V1 beserta histori. Development di PC lokal Windows (terminal MSYS2 bash),
Codespace tidak dipakai lagi.

### Keputusan utama (detail & alasan: `docs/v2/ARCHITECTURE.md` D-01 s.d. D-21)
- **PostgreSQL 18**, bukan MySQL/XAMPP: skema V1 sudah PostgreSQL (`uuid`, `timestamptz`, `jsonb`,
  `ON CONFLICT`, `ilike`) → pindah lewat `pg_dump`; XAMPP membawa Apache + PHP yang tidak terpakai.
- **Kysely + `pg`** (bukan PostgREST), atas permintaan "pakai yang scalable": SQL penuh untuk
  agregasi di DB, tipe di-generate dari skema, tanpa limit 1.000 baris. Kontrak API V1 tetap (D-08).
- **Auth sendiri** (app_users + user_sessions + bcryptjs); lupa password via email diganti reset
  oleh Super Admin.
- **Windows Service via WinSW**, bukan PM2.
- Dev & prod sama-sama **native Windows**; DB & port dipisah (`smartwms_dev`/3001 vs `smartwms`/3000).
- **Light theme** diadaptasi dari STYLEGUIDE AYAMSMART → `docs/v2/STYLEGUIDE.md`; dark tetap.

### [SECURITY] Temuan V1 — hotfix DILEWATI
`src/lib/supabaseClient.ts` berisi anon key di repo publik, dan semua policy RLS allow-all → data
Supabase bisa dibaca/diubah siapa pun yang membaca repo. 23 route API juga berjalan sebagai `anon`,
sehingga RLS tidak bisa diperketat tanpa mengubah kode dulu.
Rencana hotfix (Tahap 0a kode + 0b RLS) disusun, tapi **dilewati atas keputusan Fillian** karena V1
akan ditinggalkan. Konsekuensi yang dicatat: celah tetap terbuka sampai cutover → Tahap 7 wajib
mem-pause project Supabase / mencabut akses anon di hari cutover (PRD §7, §8).

### Tahap 1a — setup repo
Dokumen baru: `docs/v2/PRD.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `STYLEGUIDE.md`; `docs/chat-rule.md`
ditulis ulang untuk V2 (dua repo, PC lokal, perintah bash MSYS2); `README.md`; `.gitattributes` (LF).
Saat setup pertama: `Expand-Archive` gagal karena terminal bash, bukan PowerShell; commit gagal karena
identitas git belum diset; push 403 karena kredensial GitHub tersimpan milik akun lain → solusi:
`git config --global user.*` dan username `iyunn` di URL remote.

### Tahap 1b — fondasi database
- `deploy/windows/setup-db.sql`: role `smartwms_owner` (migrasi) + `smartwms_app` (hanya DML),
  database UTF8, default privileges (D-20). Idempotent — aman dijalankan ulang.
- `src/server/db/create.ts` (pabrik koneksi + parser tipe), `index.ts` (instance `db`, server-only,
  singleton saat hot reload), `migrate.ts` (`latest`/`down`/`status`/`check`), `types.ts` (codegen).
- Parser tipe disamakan dengan V1 (D-21): int8 & numeric → number, date → string.
- `.kysely-codegenrc.json` (opsi codegen di file, bukan argumen, supaya aman di cmd.exe & bash).
- Script npm: `dev` (3001), `db:migrate`, `db:codegen`, `test`. `@types/node` naik ke 24 karena
  peer dependency Vitest 5.

[GOTCHA] Kysely 0.29 memindahkan `Migrator` & `FileMigrationProvider` ke `kysely/migration`.
[GOTCHA] Paket `server-only` melempar error bila diimpor di luar Next.js → skrip CLI memakai
`create.ts`, bukan `index.ts`.
[GOTCHA] `--url env(...)` di npm script rusak di shell (tanda kurung) → opsi dipindah ke file config.

[VERIFIKASI] Diuji pada PostgreSQL 16 di sandbox (perilaku role & privileges sama di 18):
setup-db.sql dijalankan 2× tanpa error (idempotent, password berisi tanda kutip aman);
migrasi contoh up → status → down berhasil; codegen menghasilkan tipe benar (int8 → number);
role app bisa INSERT/SELECT/DELETE tapi ditolak CREATE TABLE; `tsc --noEmit` 0 error.

# 30 Oktober 2026 — Tahap 1 selesai, Tahap 2a (snapshot V1)

### Tahap 1 ✅
Fillian: PostgreSQL 18 terpasang di PC dev, `setup-db.sql` jalan, commit Tahap 1a+1b ter-push ke
`smart-wmsV2`. Terverifikasi dari GitHub: `package.json` (smart-wms-v2), lockfile memuat Kysely,
`src/server/db/*`, dokumen V2.
[GOTCHA] Awalnya `psql.exe` tidak ditemukan karena PostgreSQL belum ter-install — skrip sekarang
mengecek lokasi `pg_dump` dan bisa diarahkan lewat variabel `PGBIN`.

### Tahap 2 dipecah tiga
Baseline skema harus ditulis dari skema production asli: dokumentasi `project_context.md` tidak
memuat semua index/constraint/default, dan beberapa SQL migrasi V1 dijalankan manual di Supabase
tanpa tercatat di repo. Maka: **2a** snapshot (dijalankan Fillian, read-only) → **2b** baseline
ditulis dari snapshot → **2c** impor data.

### Tahap 2a
- `scripts/v1/snapshot.sh` — membaca `SUPABASE_DB_URL` dari `.env.local` tanpa men-source seluruh file
  (password bisa berisi karakter shell; `\r` dibuang bila file CRLF), menjalankan `pg_dump --schema-only
  --schema=public --no-owner --no-privileges` dan `snapshot-counts.sql`.
- `scripts/v1/snapshot-counts.sql` — jumlah baris exact per tabel (`query_to_xml`), prefix hash
  `auth.users` (4 karakter, bukan hash), FK public → schema lain, trigger `auth.users`, extension.
- Koneksi wajib lewat **Session pooler** Supabase (port 5432): koneksi direct Supabase umumnya IPv6.

[VERIFIKASI] Diuji terhadap PostgreSQL 16 tiruan (schema `auth` + `profiles` ber-FK ke `auth.users`,
trigger `handle_new_user`, `surat_jalan` dengan RLS & policy, `.env.local` CRLF): snapshot berhasil,
FK & trigger ke `auth` terdeteksi, jumlah baris benar (645).

# 30 Oktober 2026 — Tahap 2a selesai, Tahap 2b (migrasi baseline)

### Tahap 2a ✅
Snapshot ter-push setelah dua kali gagal login (`password authentication failed`) — diselesaikan
Fillian. `snapshot.sh` sekarang menolak baris `SUPABASE_DB_URL` ganda dan placeholder
`[YOUR-PASSWORD]`, serta membuang tanda kutip pembungkus.

Isi snapshot (Supabase production, PostgreSQL 17.6):
- 14 tabel, total ±33 ribu baris: surat_jalan 1.925, surat_jalan_items 7.389, assets_raw/clean 5.173,
  lpp_raw 5.443, sj_tujuan 973, keyword_rules 728, asset_notes 450, staging_area 63,
  pendingan_items 45, dat_closing 18, profiles 4, sj_item_templates 4, classification_logs 0.
- 4 akun, semua hash bcrypt `$2a$` → bisa diverifikasi `bcryptjs`, user tidak perlu ganti password.
- 1 FK ke luar public (`profiles.id → auth.users`), 1 trigger `auth.users` (`handle_new_user`).
- Extension: pgcrypto, uuid-ossp, pg_stat_statements, supabase_vault — tidak ada yang dibutuhkan V2.

### Tahap 2b — `0001_baseline.ts`
Ditulis dari snapshot, **disamakan persis** dengan V1: 14 tabel, semua kolom/tipe/default/nullable,
30 constraint (14 PK, 6 UNIQUE, 5 FK, 5 CHECK), 30 index. Dibuang: 15 policy + RLS, FK & trigger ke `auth`,
function `rls_auto_enable`. `extensions.uuid_generate_v4()` → `gen_random_uuid()` (bawaan PG ≥ 13).

[BUG YANG DICEGAH] Zona waktu. Tiga kolom V1 bertipe `timestamp` **tanpa** zona
(`assets_raw.uploaded_at`, `assets_clean.created_at`, `classification_logs.processed_at`). Di Supabase
server ber-zona UTC, jadi `now()` menyimpan jam UTC. Installer PostgreSQL Windows memakai zona OS
(WIB) → `now()` akan menyimpan jam WIB, dan driver `pg` membaca kolom tanpa zona sebagai jam lokal
proses Node → "DAT update terakhir" bisa bergeser 7 jam. Solusi: database dikunci UTC (D-22) +
parser `timestamp` mengembalikan string format PostgREST (D-21).

Catatan optimasi untuk nanti (tidak diubah demi paritas): `idx_assets_raw_kode` duplikat dengan
index unik `assets_raw_kode_asset_unique`; `idx_assets_raw_toko` tertutup oleh `idx_assets_raw_toko_id`.

[VERIFIKASI] Di sandbox (PostgreSQL 16, server sengaja diset `Asia/Jakarta` meniru Windows):
- Dump Supabase dimuat ke database pembanding, lalu katalog (kolom, tipe, default, nullable,
  constraint, index) dibandingkan dengan hasil migrasi → **identik**, selain tabel `kysely_migration*`.
- Migrasi up → down → up berhasil; codegen menghasilkan 14 tabel; `tsc --noEmit` 0 error.
- Koneksi app: `show timezone` = UTC; `uploaded_at` default = jam UTC (string); int8 → number;
  date → string; role `smartwms_app` bisa INSERT ke tabel baru (default privileges jalan).

[BUG FIX — Windows] `npm run db:migrate` gagal di PC Fillian: "Only URLs with a scheme in: file, data,
and node are supported... Received protocol 'd:'". Root cause: `FileMigrationProvider` bawaan Kysely
memanggil `import()` dengan path absolut Windows (`D:\...`), padahal loader ESM Node.js di Windows
mewajibkan `file:///D:/...`. Di Linux path absolut sah, jadi lolos uji sandbox.
Fix: `FileUrlMigrationProvider` sendiri di `migrate.ts` (path → `pathToFileURL`). Nama migrasi tetap
nama file tanpa ekstensi, jadi riwayat di tabel `kysely_migration` tetap cocok (diuji: status yang
dicatat provider lama terbaca ✓ oleh provider baru).
Pelajaran: kode yang menyentuh path file harus memakai `pathToFileURL` / `path.resolve`, jangan
mengandalkan format path Linux — pengembangan & produksi V2 sama-sama Windows.
Catatan: `show timezone` di PC dev sebelum migrasi = `Asia/Bangkok` (zona OS) — konfirmasi bahwa
penguncian UTC (D-22) memang diperlukan.

# 30 Oktober 2026 — Tahap 2b selesai, Tahap 2c (impor data V1)

### Tahap 2b ✅
Ter-push di commit `26c60ee` (setelah fix `migrate.ts` untuk Windows). `types.ts` di repo identik
dengan hasil codegen sandbox (14 tabel).

### Tahap 2c — `scripts/import-v1.ts` (D-23)
`npm run db:import-v1 -- --confirm smartwms_dev`
- Cek skema dulu: daftar tabel & kolom Supabase vs lokal harus sama; beda = ditolak sebelum menyentuh data.
- Sumber: `begin isolation level repeatable read read only` → semua tabel dari snapshot yang sama.
- Tujuan: satu transaksi — TRUNCATE 14 tabel → `COPY` per tabel (induk → anak) → verifikasi → COMMIT.
- Verifikasi per tabel: `count(*)` + `md5(string_agg(row(...)::text order by ...))` di kedua sisi,
  kedua sesi diset UTC supaya teks timestamptz identik.
- Kenapa COPY: nilai pindah sebagai teks PostgreSQL apa adanya. Kalau lewat JS (`select` → `insert`),
  array `jsonb` dikirim `pg` sebagai array Postgres `{...}` (salah), `numeric` bisa kehilangan presisi,
  dan `timestamp` bisa bergeser zona.
- Dependency baru: `pg-copy-streams` (+ `@types/pg-copy-streams`).

[BUG FIX sebelum rilis] Skrip menggantung bila COPY ke lokal gagal di tengah. Root cause: koneksi
SUMBER masih dalam mode COPY OUT, sehingga `ROLLBACK` di sumber mengantre tanpa batas. Fix: sumber
tidak di-ROLLBACK lewat query, cukup koneksinya diputus (`closeQuietly`: `end()` dengan batas 3 detik,
lalu socket dihancurkan). Aman karena transaksi sumber READ ONLY.
[GOTCHA] Uji constraint gagal pertama kali tidak valid: `add constraint ... check` ditolak karena data
lama melanggarnya — perlu `NOT VALID` agar hanya baris baru yang dicek.

[VERIFIKASI] Sandbox: sumber = database pembanding berisi skema Supabase asli + data uji 27.388 baris
dengan kasus sulit (teks berisi tab/baris baru/backslash/kutip/emoji, array & objek `jsonb`, `numeric`
20 digit, bigint 9e12, `timestamp` mikrodetik, `timestamptz` +07, NULL). Hasil:
- impor penuh & diulang: 14 tabel identik (jumlah + checksum), ±0,6 detik
- tanpa `--confirm`: ditolak · skema beda (kolom baru di sumber): ditolak · DB lokal belum dimigrasi: ditolak
- gagal di tabel ke-9 (constraint uji): keluar dengan error, data lokal sebelum impor UTUH (penanda
  tetap ada, lpp_raw tetap 5.443), 0 sesi tertinggal di sumber
- dibaca lewat `createDb` (proses Node TZ Asia/Jakarta): jsonb = array, teks utuh, int8 = number,
  `timestamp` = string jam UTC

# 30 Oktober 2026 — Tahap 2c selesai, Tahap 3a (auth: database & inti server)

### Tahap 2c ✅
Fillian: impor data V1 ke `smartwms_dev` sesuai (14 tabel, jumlah & checksum identik), commit `2334c4f`.

### Tahap 3 dipecah tiga
Auth menyentuh database, keamanan, dan UI sekaligus → **3a** database & inti server (tanpa UI),
**3b** login/register/proxy/sesi di UI, **3c** manajemen user & ganti password.

### Tahap 3a
- **Migrasi `0002_auth`**: `app_users` (gabungan auth.users + profiles, id sama dengan Supabase),
  `user_sessions`; `profiles` dihapus. Nilai role/status/theme sama dengan V1 (`pending`/`active`/
  `rejected` — di V1 "nonaktifkan" berarti `rejected`). Email & username unik via `lower()`.
- **Impor akun**: `db:import-v1` menyalin `profiles` ⨝ `auth.users` → `app_users` dengan COPY +
  checksum seperti tabel lain. Ditolak bila ada email/username kembar. Akun tanpa password → hash `!`
  + `must_change_password`. `created_at` profil yang NULL diambil dari `auth.users.created_at`
  (bukan `now()`, supaya checksum sumber vs tujuan deterministik).
- **`src/server/auth/`**: `policy.ts` (semua angka aturan), `password.ts` (bcryptjs, kompatibel `$2a$`),
  `tokens.ts` (32 byte acak, simpan SHA-256), `session.ts` (create/validate sliding/revoke),
  `login.ts` (email atau username, kunci 5× gagal/10 menit, upgrade hash cost 10 → 12).
- Keputusan keamanan dari V1 yang dipertahankan: status pending/rejected baru diberitahukan
  setelah password benar. Tambahan: user tak dikenal tetap menjalankan satu bcrypt (dummy hash)
  supaya waktu respons tidak membocorkan apakah akun ada.

[VERIFIKASI] Sandbox: 7 unit test Vitest (password & token) + 23 skenario integrasi terhadap
PostgreSQL dengan 4 akun tiruan ($2a$10$ seperti Supabase, 1 pending, 1 tanpa password) — semua
lolos: login username/email tanpa beda huruf, upgrade hash ke $2b$12$, kunci akun & buka otomatis,
reset hitungan gagal, status pending tidak bocor saat password salah, waktu respons user tak dikenal
≈ password salah (348 vs 332 ms), token asli tidak tersimpan, sliding expiry, sesi kedaluwarsa
dihapus, akun dinonaktifkan → sesi langsung tidak berlaku, cabut semua sesi kecuali sesi sekarang.
`tsc --noEmit` 0 error; codegen 15 tabel.

# 30 Oktober 2026 — Tahap 3a selesai, Tahap 3b (login, register, proxy tanpa Supabase)

### Tahap 3a ✅
Commit `a521d53`. Di PC dev: `0002_auth` jalan, 4 akun V1 masuk `app_users` dengan hash `$2a$10$`.

### Tahap 3b
- **`proxy.ts` baru** (tanpa Supabase): cek optimistis cookie `smartwms_session` berbentuk sah.
  Tanpa cookie → halaman di-redirect `/login?next=<path>`, API → 401 JSON. Publik: `/login`,
  `/register`, `/api/auth/*`, `/api/me`.
  Riset: di Next.js 16 proxy selalu runtime Node.js dan dianjurkan tanpa query database
  (jalan di setiap request termasuk prefetch) → D-06 dipertahankan.
- **Server**: `constants.ts` (nama cookie & pola token, tanpa import — dipakai proxy), `cookies.ts`
  (httpOnly, SameSite=Lax, Secure via env), `guard.ts` (`requireUser`, `requireSuperAdmin`),
  `request-meta.ts` (user-agent/IP untuk sesi).
- **API**: `POST /api/auth/login` (pesan: salah 401, pending/ditolak 403, terkunci 423 + jam buka WIB),
  `POST /api/auth/logout`, `POST /api/auth/register` (pending, role admin, username `[A-Za-z0-9._-]`
  3–32, unik tanpa beda huruf → 409), `GET/PATCH /api/me` (profil bentuk V1 + simpan tema; GET
  memperpanjang cookie mengikuti sliding expiry dan menghapus cookie basi).
- **Client**: `SessionContext` memakai `/api/me` — bentuk nilai context sama dengan V1 (Topbar,
  Sidebar, Daftar SJ, Manajemen User tidak diubah). `ThemeContext` simpan tema lewat `PATCH /api/me`.
  Halaman login: email **atau** username, `?next=` hanya path internal (anti open redirect), muat
  ulang penuh setelah login. Halaman register memanggil API baru.
- **Dihapus**: `/forgot-password`, `/auth/callback`, `/auth/reset-password`,
  `src/lib/supabase-client/{client,server,middleware}.ts` (tidak dipakai lagi). Paket `@supabase/ssr`
  dihapus di Tahap 4f.
- **Sementara**: `/api/admin/users` membaca daftar dari `app_users`; aksi ubah → 503 sampai 3c.

[KEPUTUSAN] Route data V1 (`/api/sj`, dst.) masih memakai Supabase dan belum memanggil
`requireUser()` — saat ini hanya dijaga proxy (cookie berbentuk sah). Aman selama V2 belum dipakai
pengguna; ditutup bertahap di Tahap 4 dan jadi syarat cutover (PRD §7).
[GOTCHA] `/api/me` sengaja publik di proxy: kalau ikut dijaga, cookie basi membuat proxy meloloskan
halaman tapi `/api/me` gagal → client redirect ke /login → loop. `/api/me` yang menghapus cookie basi.

[VERIFIKASI] `tsc` 0 error, Vitest 7/7, `next build` sukses (Proxy terdeteksi). 33 uji HTTP pada
server produksi (`next start`) dengan akun tiruan: redirect & 401 tanpa login, cookie palsu ditolak,
halaman lupa-password 404, login password lama V1 (username huruf besar) → cookie HttpOnly path=/,
`/api/me` bentuk V1, tema tersimpan/divalidasi, Manajemen User super admin 200 / admin 403 / aksi
503, register validasi + kembar email/username (beda huruf) 409 + akun baru pending 403, logout,
akun dinonaktifkan → sesi aktif langsung 401 + cookie basi dihapus, 5× gagal → 423 dengan jam WIB.
Guard `?next=` diuji: `//evil.com`, `/\evil.com`, `https://…`, `javascript:` → `/`.

# 30 Oktober 2026 — Tahap 3b selesai, Tahap 3c (manajemen user & ganti password)

### Tahap 3b ✅
Commit `a66cbd1`. Di PC dev: login username/email dengan password lama, logout, tema, halaman SJ
jalan. Catatan: `EADDRINUSE :3001` saat `npm run dev` = server dev lain masih jalan di terminal lain
(bukan error kode; cek `netstat -ano | grep :3001`, matikan `taskkill //PID <pid> //F`).

### Tahap 3c
- **`src/server/modules/users/`**: `schemas.ts` (zod username/NIK/email/password — dipakai register
  & Manajemen User), `temp-password.ts` (12 karakter acak tanpa karakter mirip, format 4-4-4),
  `service.ts` (list/create/update/delete/resetPassword/changeOwnPassword + semua aturan pengaman).
- **API**: `/api/admin/users` lengkap (kontrak request sama V1, ditambah validasi zod & pesan error),
  `POST /api/admin/users/reset-password`, `POST /api/me/password`.
- **`requireUser({ allowMustChange })`**: akun wajib ganti password ditolak 403 `MUST_CHANGE_PASSWORD`.
- **UI**: `/ganti-password` (gaya halaman login; banner bila wajib), ikon kunci di Topbar, pengalihan
  otomatis di `SessionContext`, login langsung ke `/ganti-password` bila wajib. Manajemen User:
  tombol reset password (modal tampilkan password sementara sekali + salin), label "Terkunci
  sementara" & "Wajib ganti password", banner error (V1 menelan error PATCH diam-diam).
- Akun yang dibuat Super Admin sekarang **wajib ganti password** saat login pertama (V1: tidak).

[BUG DITEMUKAN & DIPERBAIKI SEBELUM RILIS] Deadlock pada aturan "Super Admin terakhir". Versi
pertama mengunci baris target dulu, lalu baris Super Admin lain — dua Super Admin yang saling
menurunkan role bersamaan mengunci dengan urutan bersilangan. Uji 6× transaksi bersamaan:
`deadlock detected` 4 kali (PostgreSQL membatalkan satu → error 500). Fix (D-24): satu query
`... where id = target or (role = super_admin and status = active) order by id for update`.
Uji ulang 15× (role↔role, nonaktif↔hapus, hapus↔hapus): 0 deadlock, selalu tepat satu berhasil +
satu 409, Super Admin aktif tidak pernah habis.
[GOTCHA] Vitest belum mengenal alias `@/` → test pakai import relatif (dicatat di ARCHITECTURE).

[VERIFIKASI] `tsc` 0 error; Vitest 9/9 (tambah 2 test password sementara: format, tanpa karakter
mirip, 1000× tanpa kembar); `next build` sukses; 43 uji HTTP Manajemen User & ganti password lolos
(self-protection, approve → bisa login, admin biasa 403, nonaktif → sesi putus, reset → sesi lama
dicabut + kunci dibuka + 403 MUST_CHANGE_PASSWORD sampai ganti, ganti password: salah/pendek/sama
ditolak, sesi lain dikeluarkan, tambah/kembar/tidak valid/hapus). Uji regresi 3b: 32/33 — satu
yang berubah memang disengaja (aksi Manajemen User dulu 503 sementara, sekarang berfungsi).

# 30 Oktober 2026 — Tahap 3c selesai, Tahap 4 (data layer Supabase → Kysely, satu sprint)

### Tahap 3c ✅
Commit `dda4a5c`. Di PC dev: Manajemen User, reset & ganti password jalan; Vitest 7/7 lolos di
Windows. `EADDRINUSE :3001` = server dev lain masih jalan (lihat catatan 3b).

### Tahap 4 — semua sub-tahap 4a–4f dalam satu paket
Atas permintaan Fillian dikerjakan satu sprint (bukan STOP per sub-tahap).
- **Modul server** `src/server/modules/`: `assets/` (cga, cache, queries), `classification/` (rules,
  reclassify), `sj/` (master, staging, surat-jalan, no-sj, report, import-wt), `upload/` (dat, lpp),
  `reports/` (dashboard, stock-live, dat-summary, reconciliation); helper `src/server/http.ts`.
- **23 route V1** ditulis ulang di atas modul — kontrak request/response sama (D-08) — dan semuanya
  memanggil `requireUser()`; `DELETE /api/sj` → `requireSuperAdmin()` (V1: tombol hanya disembunyikan).
- **2 route baru** pengganti query Supabase langsung dari browser: `/api/keyword-rules`
  (GET/POST/PATCH/DELETE, zod) dan `/api/review/assets`. Client `KeywordRulesTab`, `useKeywordRule`,
  `useReviewAssets` memakai API ini; panggilan `DELETE` cache dari browser dihapus (server yang
  menginvalidasi, D-29).
- **4f**: hapus `src/lib/supabaseClient.ts` (berisi URL + anon key production **hardcoded** — repo publik;
  key tetap ada di histori git → wajib dicabut saat cutover, PRD §7), paket `@supabase/supabase-js` &
  `@supabase/ssr`, env `NEXT_PUBLIC_SUPABASE_*`/`SUPABASE_SERVICE_ROLE_KEY`; `next.config.ts`
  `output: "standalone"`; entri `(tailwind.config.ts)` di `tsconfig.json`. Komentar kode yang masih
  menyebut Supabase/`api/process` diperbarui.

[BUG V1 DITEMUKAN — sudah benar di V2] Dibuktikan dengan harness paritas (lihat VERIFIKASI):
- `GET /api/sj` terpotong **1.000 SJ** (batas PostgREST): data V1 1.925 SJ → ±925 SJ paling lama tidak
  muncul di Daftar SJ. SJ yang dibuat dengan tanggal lampau juga tidak terlihat (uji: 0 dari 4 SJ baru
  bertanggal Maret muncul di V1).
- Simpan SJ bersamaan di bulan yang sama → nomor kembar → 500: **9 dari 12** simpan paralel gagal di
  V1; V2 12/12 berhasil, nomor urut tanpa lompat (D-27).
- Rule keyword dibaca tanpa `ORDER BY` → prioritas rule bergantung urutan fisik tabel (D-25).
- Pagination `.range()` tanpa `ORDER BY` (monitoring, sj/report, stock/live, reconciliation): baris bisa
  ganda/hilang antar halaman saat tabel berubah. V2 satu query, urutan deterministik.
- Re-apply tag `Allocated` di batch terakhir upload DAT membaca item SJ ber-kode aset tanpa
  pagination → maksimal 1.000 item; item sesudahnya kehilangan tag setelah upload DAT.
- `process/clear` menghapus dengan filter `kode_asset <> ''` → baris `kode_asset` NULL tidak ikut
  terhapus. V2 menghapus semua baris.
- Total `perolehan` Dashboard dijumlah float JS per baris; V2 menjumlah `numeric` di SQL. Beda baru
  terlihat pada total > 9×10¹⁵ (data uji ekstrem, bukan data nyata). PDF Rekap DAT masih JS (D-28).

[KEPUTUSAN] D-25 (rule terlama menang), D-26 (route porting tetap validasi manual V1, zod untuk
route baru), D-27 (nomor SJ + transaksi), D-28 (stock/live, dat-summary, reconciliation masih
agregasi JS — sementara), D-29 (cache server-side). Perubahan perilaku yang disengaja:
- Kategori per jenis di Rekap Alokasi = kategori **paling sering** (V1: yang kebetulan terbaca pertama).
- Daftar tanpa urutan V1 kini punya pengikat (`id`) — urutan stabil.
- Error kini lebih jelas: kode tujuan kembar 409 "Kode tujuan ini sudah dipakai." (V1 500 pesan
  PostgreSQL); detail SJ/rule/item yang tidak ada → 404 (V1 500).
- Import WT mencocokkan kode tujuan tanpa beda huruf besar/kecil (V1 `ilike` — hasil sama, tapi tanpa
  risiko wildcard `_`/`%`).
- `created_at`/`updated_at` (`timestamptz`) di JSON berformat `…sssZ` milidetik (V1 `…ssssss+00:00`);
  sudah diputuskan di D-21, client mem-parse keduanya sama.

[GOTCHA] `next start` mencetak peringatan bila `output: "standalone"` — tetap jalan. Produksi
(Tahap 6) menjalankan `node .next/standalone/server.js` lewat WinSW.
[GOTCHA] Cache saran (D-29) tidak tahu bila isi database diganti dari luar aplikasi (`db:import-v1`,
SQL manual) → nilai lama bisa tampil sampai 5 menit. Setelah impor: restart `npm run dev`.
[GOTCHA] Paritas klasifikasi hanya bisa dibandingkan bila urutan fisik rule V1 = urutan
`created_at`; di data V1 ini benar untuk rule yang tidak pernah di-edit.

[VERIFIKASI] `tsc` 0 error; Vitest 15/15 (tambah `no-sj.test.ts`, `cga.test.ts`); `next build`
sukses (33 route API, standalone). **Harness paritas** di sandbox: route V1 asli (commit `dda4a5c`,
client Supabase diarahkan ke PostgREST 14 dengan `db-max-rows=1000` + role `anon` + policy V1 =
emulasi Supabase) vs route V2, dua database berisi data identik hasil `db:import-v1` (27.388 baris):
- 17 endpoint GET: isi identik (setelah normalisasi format waktu & urutan baris yang di V1 tidak
  ditentukan); beda yang tersisa = bug V1 di atas.
- 81 pasang request mutasi (master, SJ keluar/masuk + staging, Rekap Alokasi + kunci 409, staging
  sync, catatan, upload DAT 4.680 baris/10 batch + finalisasi, reklasifikasi + revert, LPP, closing,
  import WT): status & respons sama; **isi 12 tabel identik** di 13 titik pemeriksaan.
- `/api/review/assets` vs query V1 (6 kombinasi sort): baris & urutan sama. PDF Rekap DAT: teks
  identik kecuali digit terakhir total perolehan > 9×10¹⁵ (urutan penjumlahan float, data uji ekstrem).
- Keamanan: 29 route → 401 tanpa sesi & dengan cookie palsu; admin biasa hapus SJ → 403; akun wajib
  ganti password → 403 `MUST_CHANGE_PASSWORD`.
- Browser (Playwright): halaman Classification memuat via API baru, tambah/edit/hapus rule + revert
  jalan, 0 error console.

# 30 Oktober 2026 — Tahap 4 diuji di PC, Tahap 5 (tema light & dark)

### Tahap 4 ✅ (diuji di PC dev)
Commit `906b688`. Checklist 9 poin lolos. Admin biasa tidak melihat ikon hapus SJ (UI V1) dan API
menolak 403 bila dipaksa (ARCHITECTURE §6).

### Tahap 5 — token & fondasi tema
- **Permintaan Fillian:** dark ikut STYLEGUIDE, tapi gelap & nyaman di mata → D-30 (arang hangat,
  teks gading, aksen diredam). PRD C4 & ARCHITECTURE D-16 diperbarui.
- **`globals.css` ditulis ulang** (D-31): token per tema; variabel palet Tailwind lama → token, jadi
  ±1.500 class V1 (`text-cyan-300`, `bg-white/[0.04]`, …) ikut tema tanpa mengubah halaman. Aturan
  kompatibilitas di `@layer utilities` tanpa `!important` → `hover:`/`focus:` tidak lagi tertimpa
  (bug V1: hover di light mode tidak berubah warna pada class yang di-override).
- **Font** `@fontsource-variable/plus-jakarta-sans` & `jetbrains-mono`; `next/font/google` dihapus →
  `next build` tidak butuh internet (syarat server LAN).
- **Bingkai:** Sidebar `glass`, Topbar `glass-bar`, item aktif `bg-brand-50 text-brand-700` +
  `aria-current="page"`, label sentence case ≥ 12px, tombol ciutkan ber-`aria-label`.
- **Grafik Dashboard** memakai token (V1: teks sumbu & tooltip putih/hitam hardcoded → tak terbaca di
  light). **Pendingan**: token halaman diarahkan ke token global, panel data solid.
- PRD Q2 ✅ (Fillian pemegang wewenang IT), Q4: i3 gen 12, NVMe 512 GB, RAM 8 GB (rencana upgrade).

[KEPUTUSAN] `text-white/20…/50` (±270 pemakaian, label & keterangan) dipetakan ke `text-muted`
(≥ 4,5:1), bukan opacity — hierarki sedikit lebih datar, tapi semua terbaca. Warna pudar hanya
`text-faint` untuk dekorasi (STYLEGUIDE §2.1).
[GOTCHA] Teks putih di tombol bergradasi: karena `white` = tinta di light, elemen ber-class isi solid
(`from-cyan-500`, `bg-emerald-600`, …) me-reset `--color-white` ke putih sungguhan.
[GOTCHA] Audit fokus: `transition-all` di input membuat warna outline "setengah jalan" bila diukur
langsung setelah Tab — tunggu ±300 ms.
[CATATAN] Halaman Template Item crash `items.map is not a function` hanya dengan data uji sandbox
(template berisi objek, bukan array) — data asli selalu array (API menyanitasi). Live Stock: label
"LIVE STOCK" bertumpuk dengan angka besar di layar 1440 px — sudah ada sejak V1, masuk Tahap 8 (T4).

[VERIFIKASI] `tsc` 0 error, Vitest 15/15, `next build` sukses tanpa Google Fonts. Screenshot 17
halaman × 2 tema. **Audit kontras otomatis** (Playwright, tiap teks terlihat di 1440×900, latar
disusun dari lapisan induk): V1 ±600 teks gagal AA di light & ±290 di dark → V2 **0** di kedua tema
(elemen disabled dikecualikan sesuai WCAG). `:focus-visible` terukur 2px `brand-600` di input,
tombol, tautan.

# 30 Oktober 2026 — Tahap 5 di-push, Tahap 6a (server Windows: DB produksi, service, deploy)

### Tahap 5 ✅
Commit `f70fe99`.

### Tahap 6 dipecah
6a = server jalan (DB produksi, service, deploy/rollback); 6b = backup harian + uji restore —
backup baru bermakna setelah ada database produksi yang terisi. Fillian: Windows 11.

### Tahap 6a
- **`deploy/windows/`**: `setup-server.ps1` (sekali), `deploy.ps1`, `rollback.ps1`, `status.ps1`,
  `common.ps1`, `tune-postgres.sql`; `setup-db.sql` kini menerima nama role & password lewat
  environment + `-v sync_pw=1`. Semua `.ps1` ASCII & kompatibel Windows PowerShell 5.1.
- **D-32** role produksi sendiri (`smartwms_prod_owner`/`_app`), password acak di `C:\SmartWMS\config`
  dengan ACL; **D-33** clone terpisah + folder rilis + junction + health check + rollback otomatis;
  **D-34** setelan PostgreSQL (localhost saja, memori untuk RAM 8 GB). D-12 diperjelas: WinSW v2.12.0,
  akun LocalService.
- **Kode:** `GET /api/health` publik (status, rilis, DB — tanpa detail), pool DB dibuat saat query
  pertama (`next build` tanpa `DATABASE_URL`), header keamanan + `poweredByHeader: false`.
- **Runbook** `docs/v2/DEPLOY-LOKAL.md` (instalasi, update, rollback, status, troubleshooting).

[BUG DITEMUKAN] `next build` gagal tanpa `.env.local` ("Failed to collect page data") karena
`src/server/db/index.ts` memanggil `requireEnv("DATABASE_URL")` saat modul diimpor. Di PC dev tidak
terlihat karena `.env.local` selalu ada; di clone produksi (D-33) pasti gagal. Fix: `createDb()`
menerima fungsi → pool dibuat saat query pertama (fitur `pool: async () => Pool` di Kysely).
[GOTCHA] Junction `C:\SmartWMS\app` dilepas dengan `cmd /c rmdir`, bukan `Remove-Item -Recurse`
(bisa ikut menghapus isi rilis di PowerShell 5.1).
[GOTCHA] PowerShell 5.1 menganggap tulisan stderr dari program (npm, git) sebagai error bila
output dialihkan → script tidak mengalihkan output program, cukup cek `$LASTEXITCODE`. robocopy:
exit code 0–7 = berhasil.
[GOTCHA] `HOSTNAME` dibaca server standalone Next.js sebagai alamat bind → diset eksplisit `0.0.0.0`.
[KEPUTUSAN] `X-Frame-Options: SAMEORIGIN` (bukan DENY) karena preview PDF SJ memakai iframe.
[CATATAN] PRD Q6 (PC dev = PC server?) belum dijawab — script menangani dua-duanya (PostgreSQL 18
dipakai ulang; dev 3001 & prod 3000 berdampingan dengan database & role terpisah).
[CATATAN] Penggantian `xlsx` dipindah dari Tahap 6 ke Tahap 8 (bukan bagian server).

[VERIFIKASI] Sandbox Linux (bagian khusus Windows — service, firewall, ACL, junction — diuji di PC):
`tsc` 0 error; Vitest 15/15; `next build` **tanpa** file env sukses; kelima `.ps1` lolos parser
PowerShell 7.4 + fungsi `common.ps1` (env file tanpa BOM, kunci lama dipertahankan, password acak)
diuji; `setup-db.sql` dengan role produksi + `sync_pw` diuji di PostgreSQL (role dev tidak bisa
connect ke DB produksi & sebaliknya); migrasi 0001–0002 jalan dengan role owner produksi; rilis
standalone dijalankan persis seperti service (`node --env-file=… server.js`): `/api/health` 200
berisi nama rilis, 503 `db: down` bila DB tak terjangkau, halaman & font self-host terlayani,
API tanpa sesi 401, register menulis lewat role app produksi; header keamanan terkirim.

# 30 Oktober 2026 — Tahap 6a diuji di PC, Tahap 6b (backup, restore, manual admin)

### Tahap 6a — hasil di PC (Windows 11)
`setup-server.ps1` + `deploy.ps1` sukses: rilis `20261030-133805-fc70454`, migrasi 0001–0002 di
database `smartwms`, health OK, service `SmartWMS` & `postgresql-x64-18` Running/Automatic, deploy
1,5 menit. Belum diuji: akses dari PC lain, restart tanpa login, deploy kedua + rollback.
[TEMUAN] Uji pertama memakai dongle Wi-Fi internet (profil Public) dengan Ethernet dimatikan → firewall
(Domain/Private) menutup port 3000 di jaringan itu — perilaku yang benar. Pengguna akan mengakses
lewat **Ethernet LAN kantor** (profil Private/Domain); Wi-Fi internet tetap Public. Runbook diperbaiki
(jangan ubah Wi-Fi umum jadi Private).
[BUG DIPERBAIKI] `Get-LanAddress` hanya menampilkan adapter yang punya default gateway → LAN kantor
tanpa gateway/internet tidak muncul di `status.ps1`/`deploy.ps1`. Kini semua adapter aktif ber-IPv4
(kecuali 169.254.x); adapter Public ditandai "port tertutup".
[TEMUAN] Drive C: 99,9 GB (bebas 21,3 GB) — cukup (backup DB < beberapa MB/hari), dipantau di `status.ps1`.
[CATATAN] Commit `fc70454` berjudul "..." — instruksi sebelumnya memakai `git commit -m "..."` sebagai
placeholder. Tidak di-amend (sudah di-push). chat-rule §2: commit message kini diberikan sebagai
perintah `git commit -F - <<'MSG'` siap tempel.

### Tahap 6b
- **`backup.ps1`** (D-35): `pg_dump` custom → `.partial` → `pg_restore --list` → rename; retensi 14 hari
  (3 terbaru selalu disimpan); salinan luar disk bila salinan terakhir ≥ 7 hari (retensi 56 hari);
  `backup.log` + `last-backup.json`. `deploy.ps1` sudah memanggilnya sebelum migrasi.
- **`setup-backup.ps1`**: `backup.env`, Task Scheduler "SmartWMS Backup Harian" 18:30, SYSTEM,
  `StartWhenAvailable`, langsung menjalankan backup pertama. Script task = `C:\SmartWMS\src\…`
  (ikut ter-update deploy).
- **`restore.ps1`**: uji restore ke `smartwms_restore_test` + bandingkan jumlah baris per tabel;
  `-Production` dengan konfirmasi `RESTORE`, backup pengaman, DB dibuat ulang via `setup-db.sql`.
- **`setup-viewer.ps1` + `viewer.sql`** (D-36): role `smartwms_viewer` baca-saja untuk pgAdmin.
- **`status.ps1`**: umur backup & salinan luar disk, jadwal task, URL per adapter, peringatan bila tidak ada jaringan Private/Domain.
- **Dokumen:** `MANUAL-ADMIN-SERVER.md` (permintaan Fillian: manual admin — nyala/restart, cek,
  masuk database, backup/restore, akun, log, jadwal perawatan, darurat ganti PC, lokasi rahasia);
  DEPLOY-LOKAL §8–9.

[GOTCHA] `pg_dump` tanpa `--create` tidak menyimpan setelan per-database (`ALTER DATABASE … SET
timezone`, D-22) → restore memasang ulang `timezone = UTC`. Hak `CONNECT` database juga hilang saat
DB dibuat ulang → restore produksi membuat DB lewat `setup-db.sql`; akun viewer perlu
`setup-viewer.ps1` lagi.
[GOTCHA] Task Scheduler berjalan sebagai SYSTEM → tujuan luar disk berupa folder jaringan harus
memberi akses ke akun komputer (`NAMA-PC$`); hardisk eksternal lebih sederhana.

[VERIFIKASI] Sandbox: 9 `.ps1` lolos parser PowerShell 7.4, ASCII; `Get-DbConnection` & query
jumlah baris diuji lewat pwsh + psql. Alur PostgreSQL diuji dengan perintah yang sama dengan
script: dump sebagai owner produksi (`pg_restore --list` 17 TABLE DATA) → restore ke DB uji
(jumlah baris 17 tabel identik) → restore produksi (drop → `setup-db.sql` → restore → timezone):
role app bisa SELECT & INSERT, `timezone` UTC. Viewer: SELECT jalan, DELETE ditolak (read-only)
dan tetap ditolak walau read-only dimatikan (permission denied). Bagian khusus Windows (Task
Scheduler, ACL, service) diuji di PC.

# 30 Oktober 2026 — Tahap 6b di PC, LAN Ethernet, data V1 ke produksi, Tahap 9a (warna custom)

### Tahap 6a/6b di PC
- LAN: tes awal 6a memakai dongle Wi-Fi internet (Public, Ethernet dimatikan) — port 3000 memang
  tertutup di sana. Setelah Ethernet aktif (profil Private): `http://192.168.20.27:3000` lancar dari PC lain.
- Data: produksi `smartwms` diisi dari Supabase dengan
  `node --env-file=.env.local --env-file=C:\SmartWMS\config\migrate.env --import tsx scripts/import-v1.ts --confirm smartwms`
  (file env terakhir menang → tujuan = role owner produksi; dicek dulu tanpa `--confirm`).
- 6b: deploy `7b183a5` (backup predeploy 1,4 MB, tidak ada migrasi baru), task harian OK, uji restore
  17 tabel identik, akun viewer dibuat, `status.ps1` Ethernet Private + backup hijau.
- Folder backup → `D:\backup-database` (permintaan Fillian). Catatan: D: kemungkinan partisi NVMe yang
  sama → bukan "luar disk"; salinan luar disk tetap perlu hardisk eksternal / PC lain.
[KEAMANAN] Password akun viewer sempat tertempel di chat (output `setup-viewer.ps1`) → diganti dengan
`setup-viewer.ps1 -NewPassword`. Risiko kecil (PostgreSQL hanya localhost, akun baca-saja), tapi aturan
tetap: output yang berisi password tidak ditempel ke chat.
[SISA 6a] Restart PC tanpa login, rollback + deploy ulang, DHCP reservation.

### Tahap 9a — warna tampilan custom (PRD D10, ARCHITECTURE D-37)
Fillian ingin warna bebas tanpa batasan ("user tidak mungkin memilih warna yang tidak nyaman").
- `src/lib/theme/custom.ts`: 18 warna dasar + bawaan per mode, sanitasi, diff dari bawaan, terapkan ke
  `<html>`, skrip anti-flash, rasio kontras. `globals.css`: token `--accent-solid` & `--plum` baru,
  blok `:root.theme-custom` (±50 turunan via `color-mix`), class isi solid token (`from-brand-500`,
  `bg-danger-700`, …) → teks putih sungguhan.
- Migrasi `0003_theme_custom` + codegen; `SessionUser.themeCustom`; `GET/PATCH /api/me` (zod strict,
  hanya `#RRGGBB`); `ThemeContext` (previewCustom, saveCustom; DB disinkronkan sekali per muat).
- Halaman `/pengaturan/tema` + ikon palet di Topbar: editor per kelompok (color picker + hex + ikon
  kembalikan per warna), tab terang/gelap, contoh tampilan, info keterbacaan, simpan / batalkan /
  semua ke bawaan, keluar tanpa simpan = kembali ke tersimpan, mode penyelamatan `?reset-theme`.
- Live Stock memakai token yang sama → ikut warna custom (belum diuji khusus di layar TV).

[KEPUTUSAN] Tanpa batasan kontras sesuai permintaan; halaman hanya memberi info "jelas / kurang jelas".
Jalan keluar disediakan karena warna teks = warna latar akan membuat tombol simpan pun tak terbaca.
[VERIFIKASI] `tsc` 0 error; Vitest 21/21 (6 test baru: nilai bawaan = globals.css, setiap warna dasar
dipakai, sanitasi menolak kunci asing/`url(...)`/bukan hex, diff, kontras, skrip anti-flash valid);
`next build` sukses (`/pengaturan/tema`). API: simpan 200 (kunci asing dibuang), hex salah/`;url()` 400,
kunci tak dikenal 400, kosong 400, `null` → kolom NULL, tanpa sesi 401. Browser (Playwright):
pratinjau langsung (`--accent` & `--brand-50` turunan berubah), simpan → localStorage + DB, halaman
lain sudah berwarna saat `domcontentloaded` (tanpa kedipan), perangkat lain (localStorage kosong)
ikut dari DB, `?reset-theme` menampilkan bawaan + banner, pindah halaman tanpa simpan kembali ke
tersimpan, 0 error console.

### Tahap 9a — tambahan
Fillian tidak menemukan menu warna (hanya ikon palet kecil di Topbar) → menu **Warna Tampilan** ditambah
di Sidebar (semua user, item aktif saat di `/pengaturan/tema`).

### Pengaman data produksi — kunci impor V1 (ARCHITECTURE D-38)
[BAHAYA] Fillian (30 Okt): `smartwms` sudah berisi data V1 **plus** cukup banyak input baru V2. Perintah
impor produksi yang dipakai 30 Okt (`import-v1.ts --confirm smartwms` dengan `migrate.env`) masih bisa
diulang kapan saja dan akan TRUNCATE semua tabel → data V2 hilang. `--confirm` saja tidak cukup.
- Migrasi `0004_app_settings` (key/value jsonb, hanya role pemilik; role app & viewer dicabut).
- `deploy/windows/import-lock.sql` + `Set-ImportLock` (common.ps1): pasang `import_v1_locked`
  (idempoten, buat tabel bila belum ada) — dipanggil `deploy.ps1` setelah migrasi dan
  `restore.ps1 -Production` setelah pg_restore (backup lama tidak membawa kunci).
  `status.ps1` → bagian "Pengaman data".
- `scripts/import-v1.ts`: (1) database berkunci → ditolak apa pun flag-nya; (2) database berisi data →
  ditolak + jumlah baris per tabel, kecuali `--replace-existing-data`; `app_settings` tidak pernah di-TRUNCATE.
- Docs: DEPLOY-LOKAL §3.4 ditulis ulang, MANUAL §3 & §6.2, ROADMAP 6a & Tahap 7, PRD §7.

[KEPUTUSAN] Tahap 7 **tidak** lagi mengimpor ulang dari Supabase. `smartwms` = sumber kebenaran sejak
30 Okt. Input V1 sesudah 30 Okt (bila ada) disalin selektif per `id` tanpa TRUNCATE.
[VERIFIKASI] Sandbox (PG 16, `smartwms_dev`): migrasi 0004 up/down/up; role app → `permission denied`;
impor tanpa flag ke DB berisi → ditolak + daftar tabel; dengan `--replace-existing-data` (tanpa kunci) →
sukses 14 tabel; `import-lock.sql` dua kali → satu baris; impor berkunci + semua flag → ditolak;
**skrip lama (commit 56843a1) di DB berkunci → gagal di cek skema**; jumlah baris sebelum = sesudah.
Skenario restore dari backup sebelum 0004: `import-lock.sql` membuat tabel + kunci, lalu migrasi 0004
(`if not exists`) tetap jalan. `tsc` 0 error; Vitest 21/21.
[SISA] Fillian: konfirmasi apakah V1 masih dipakai input sesudah 30 Okt (menentukan perlu salin selektif).

### Verifikasi server pengaman data + freeze V1
- Deploy `bbf2b71` di PC; `status.ps1` → kunci impor V1 aktif sejak 2026-10-30 11:17 UTC, health ok.
- Ukuran `C:\SmartWMS`: `releases` 101 MB (3 rilis — pembersihan `-Keep 3` jalan), `src` 671 MB
  (`node_modules` + build, dipasang ulang tiap deploy), lain-lain < 20 MB. Backup harian 1,4 MB.
- Backup: semua file sejak 16:26 sudah di `D:\backup-database`; `C:\SmartWMS\backups` hanya 2 duplikat
  lama (dihapus Fillian). `setup-backup.ps1 -BackupDir D:\backup-database` dijalankan ulang untuk memastikan.
- Dump terakhir Supabase: `D:\backup-database\supabase-v1-final.dump` (schema public, 1,4 MB).

[KEPUTUSAN] Fillian: tidak ada input di V1 sejak impor 30 Okt → tidak perlu salin selektif; Tahap 7 🚧.
[MASALAH] Perintah `powershell -File deploy\windows\backup.ps1` dijalankan di bash MSYS2 → `\` hilang →
"deploywindowsbackup.ps1 does not exist". Solusi: path dengan `/` (chat-rule §2).
[SISA] Pause Supabase, matikan Vercel V1, tag `v1.0-cloud-ta`; salin dump ke flashdisk; salinan luar disk;
6a: restart tanpa login, rollback, DHCP reservation; rotasi password viewer.

### 2 Nov 2026 — Tahap 6a: uji restart
- `status.ps1` sesudah akhir pekan: health ok, kunci impor aktif, backup harian 1 Nov 18:30 OK, log error kosong.
- ✅ Restart PC tanpa login → aplikasi terbuka dari PC lain (Fillian). PRD §7 "service bertahan" tercentang.

[KEPUTUSAN] Uji `rollback.ps1` manual ditunda (Fillian): rollback otomatis di `deploy.ps1` sudah ada dan
memakai mekanisme yang sama; uji di deploy berikutnya.
[SISA] DHCP reservation; konfirmasi Supabase di-pause / Vercel V1 mati / tag `v1.0-cloud-ta`; UAT Tahap 7.

### 2 Nov 2026 — Cutover V1 selesai + fix warna tampilan
- Fillian: project Supabase & Vercel V1 di-pause. Tag `v1.0-cloud-ta` ditunda. Tahap 7 ✅.
[KEPUTUSAN] UAT formal dilewati (Fillian): semua modul sudah dicoba & dipakai; kendala → perbaikan by complain.

[MASALAH] Warna custom tersimpan, pindah halaman lalu kembali ke `/pengaturan/tema` → seluruh app kembali
ke warna bawaan sampai di-refresh. Penyebab (`src/app/pengaturan/tema/page.tsx`): `draft` diinisialisasi
dengan warna bawaan; di render pertama `pending` (null) ≠ `custom` (tersimpan) → `dirty` = true → efek
`[theme]` yang juga jalan saat mount memanggil `previewCustom({})` = pasang bawaan. Efek pengisi draft
lalu memperbaiki isian, tapi efek `[theme]` tidak jalan lagi. Saat refresh `custom` masih null di render
pertama → tidak terjadi (sebab gejala "refresh = benar").
Solusi: `draft` & `loadedFrom` diinisialisasi dari `custom`; efek pratinjau ulang hanya saat mode berganti
(`prevTheme` ref).
[VERIFIKASI] Playwright (sandbox, `next dev`): kode lama → `--bg` hilang di langkah 2 & 4 (bug tereproduksi);
kode baru → `--bg` tetap `#203040` di semua langkah, isian editor = tersimpan, pratinjau tanpa simpan
`#112233` lalu keluar → kembali `#203040`, tab terang/gelap tetap memasang draft; 0 page error. `tsc` 0 error.

### 2 Nov 2026 — Tahap 9c: Surat Jalan — nama pembuat & jarak Qty/Satuan
Permintaan Fillian: "Dibuat" di PDF SJ = nama user yang login (bukan "Admin GA"); Qty & Satuan terlalu dekat.
- Temuan: `created_by` tidak pernah disimpan dari form (server mengabaikannya → default kolom "Admin User");
  import WT menyimpan "Admin GA"; ketiga halaman (buat, masuk, daftar) menulis "Admin GA" langsung ke PDF.
- `createSJ(..., createdBy)` & `importWT(..., createdBy)` ← `user.username` dari `requireUser()`;
  `listSJ` ikut mengirim `created_by`. Halaman buat/masuk: SJ baru → `profile.username`, edit → pembuat asli;
  daftar SJ → pembuat tersimpan. `src/lib/sjCreator.ts`: nilai lama → "Admin GA".
- `SuratJalanPDF.tsx`: Qty `right` 6% → `center` 7%, Satuan 8% → 9% + `paddingLeft: 6`, Keterangan 25% → 23%.

[KEPUTUSAN] "Dibuat" = **pembuat SJ**, bukan orang yang mencetak ulang — dokumen yang sama selalu
tercetak sama. SJ lama tidak punya data pembuat → tetap "Admin GA" (tidak menebak).
[VERIFIKASI] `tsc` 0 error; Vitest 23/23 (2 test baru `sjCreator`). API (sandbox, `next dev`, user `aditya`):
POST /api/sj dengan `created_by: "PALSU"` di body → DB `aditya`; GET /api/sj → `created_by = aditya`;
import-wt → `aditya`; data uji dihapus. PDF dirender sebelum/sesudah (`renderToFile` → PNG): "12Unit" →
"12   Unit", nama pembuat tercetak.
✅ 9c dideploy (`7fee133`) dan dicek Fillian. Uji rollback manual masih ditunda (Fillian).

### 2 Nov 2026 — Tahap 9d: edit user di Manajemen User
Permintaan Fillian: edit nama salah satu user. Akun hanya punya `username` (login, tanpa spasi) — Fillian
memilih **edit username saja** (bukan kolom "nama lengkap" baru).
- `updateUserProfile()` (service users) + `PATCH /api/admin/users` cabang edit data akun (zod strict;
  dicampur role/status → 400). Edit akun sendiri diizinkan (tidak menyentuh aturan Super Admin terakhir).
- `src/app/admin/users/page.tsx`: `EditUserModal` (prefill, kirim yang berubah saja, Enter = simpan,
  pesan error dari server), tombol pensil di semua baris; akun sendiri → `refresh()` sesi (Topbar ikut
  berubah). Kolom aksi 220 → 290px + `whitespace-nowrap` (tombol "→ Super Admin" tidak terlipat dua baris).

[KEPUTUSAN] Ganti nama tidak mengubah SJ lama — `created_by` tetap nama saat SJ dibuat.
[VERIFIKASI] API (sandbox): rename 200; spasi 400 (pesan zod); username `BUDI` & email `Budi@…` bentrok →
409; campur role+username → 400; admin biasa → 403; akun sendiri 200; ubah status (cara lama) tetap 200;
id tidak ada → 404; sesi lama tetap aktif dan SJ baru tercatat `aditya.pratama`; login dengan nama baru OK.
Playwright: modal → simpan → daftar berubah; bentrok → pesan tampil; edit akun sendiri → Topbar berubah;
0 page error. `tsc` 0 error; Vitest 23/23. Data uji dihapus.
✅ 9d dideploy (`fcd7a51`).

### 2 Nov 2026 — Rencana: 9b dulu, lalu 9e Bounty Hunter
Fillian ingin 9b (warna lanjutan) dikerjakan dulu, lalu fitur baru **Bounty Hunter** (catatan pinjaman/janji AS).
[KEPUTUSAN] Bounty: data AS = dropdown + tambah baru (inisial huruf besar); selesai sebagian diizinkan;
semua user boleh menghapus. Detail di ROADMAP 9e.
[KEPUTUSAN] 9b dipecah: 9b-1 preset & bagikan, 9b-2 roda warna; edit warna turunan satu per satu tidak
dikerjakan (lihat ROADMAP).

### 2 Nov 2026 — Tahap 9b-1: preset & bagikan warna
- `presets.ts` (7 preset terang+gelap), `share.ts` (ekspor/impor JSON `smartwms-tema` v1), `presets.test.ts`.
- `/pengaturan/tema`: bagian **Preset** (kartu dengan cuplikan warna mode aktif, tanda "dipakai"), kartu
  **Bagikan warna** (Unduh file, Salin kode, Buka file, Tempel kode). Preset & impor hanya mengisi draft.
[VERIFIKASI] Vitest 42/42 (19 baru: 14 uji kontras preset — semua lolos 4.5:1 tanpa penyesuaian ulang
selain nilai awal yang dipilih; 5 uji ekspor/impor termasuk kunci asing, `url(...)`, versi lebih baru, > 20 KB).
Playwright: preset Laut → `--accent` #7CCFD8 (gelap) / #0F6E7A (terang), simpan → DB, unduh file → format
benar, Bawaan → impor file kembali → Laut aktif lagi, kode `{"halo":1}` ditolak dengan pesan, kode polos
diterima; 0 page error. `tsc` 0 error.
✅ 9b-1 dideploy (`59bb5e9`).

### 2 Nov 2026 — Tahap 9b-2: roda warna
- `src/lib/theme/color.ts`: `hexToHsv`, `hsvToHex`, `angleToHue` + `color.test.ts`.
- `src/components/ColorPicker.tsx` menggantikan `<input type="color">` di `/pengaturan/tema`: cincin hue
  (`conic-gradient` + mask) dan kotak S/V di tengah; `role="slider"` + `aria-valuetext` untuk keduanya;
  pointer capture (mouse & sentuh); hue disimpan di state lokal supaya tidak meloncat saat s/v = 0; nilai
  dari luar (ketik hex, preset, reset) disinkronkan; buka ke atas bila ruang bawah < ±400 px.
[VERIFIKASI] Vitest 45/45 (3 baru: bolak-balik hex↔hsv semua warna bawaan & preset, nilai acuan, sudut
roda). Playwright: klik cincin kanan → hue 90 (`--accent` #78D11F, kolom hex ikut), seret ke kiri → 270,
klik kotak → "kepekatan 80%, kecerahan 70%", Shift+→ → 280, ↑ → kecerahan 71%, kepekatan 0 → hue tetap,
klik warna lain di tema → dipakai, Esc & klik luar menutup, ketik `#00FF00` → roda hue 120, warna paling
bawah (Ungu/LPP) → panel membuka ke atas dan utuh di layar; 0 page error. `tsc` 0 error.
✅ 9b-2 dideploy (`0d2d7b3`; judul commit tertulis "eat(...)" — huruf f terpotong saat ditempel).

### 2 Nov 2026 — Tahap 9e-1: Bounty Hunter — database + API (ARCHITECTURE D-39)
- Migrasi `0005_bounty`: `bounty_as`, `bounty_items`, `bounty_events`; codegen `types.ts` (ikut `app_settings`
  dari 0004 yang belum pernah di-codegen — hanya tipe, role app tetap tidak punya akses).
- `src/lib/bounty.ts`: `BOUNTY_PER_BARANG` 10.000, `normalizeInisial`, `INISIAL_PATTERN`, `sisaBarang`,
  `nilaiBounty`, `formatRupiah`, `todayWib` + test.
- `service.ts`: list (AS + total, item + toko + riwayat), buat (AS dibuat otomatis bila belum ada), ubah
  (catat ringkasan perubahan), selesai sebagian/penuh, batal, hapus (soft). Route `/api/bounty`.

[KEPUTUSAN] Hapus = soft delete walau semua user boleh menghapus — jejak tetap ada di DB.
[KEPUTUSAN] Tanggal default = hari ini WIB dari aplikasi, bukan `current_date` (UTC; jam 00:00–06:59 WIB
masih tanggal kemarin).
[VERIFIKASI] Vitest 48/48 (3 baru). API (sandbox, 2 user): " jto " & "JTO" → satu AS; inisial `jto!`, qty 0,
toko tidak ada, kolom asing, aksi tidak dikenal, tanggal `2026-13-45`/`2026-02-30` → 400 berbahasa Indonesia;
total JTO 30.000 → selesai 1 dari 2 → 20.000; selesai melebihi sisa → 400; **dua user menandai sisa terakhir
bersamaan → 200 + 400, DB qty_selesai tidak melebihi qty**; batal → kembali; ubah qty < sudah kembali → 400,
= sudah kembali → lunas (`selesai_at` terisi); pindah AS; hapus → hilang dari daftar, item terhapus → 404;
tanpa login → 401; riwayat lengkap dengan nama user. Migrasi down/up OK. `tsc` 0 error. Data uji dihapus.
✅ 9e-1 dideploy (`85a5d87`, migrasi 0005 di produksi).

### 2 Nov 2026 — Tahap 9e-2: halaman Bounty Hunter
- `src/app/bounty/page.tsx`, `src/components/bounty/BountyModals.tsx` (catat/ubah, tandai kembali, batalkan,
  hapus), `src/hooks/useBounty.ts`; Sidebar: menu "Bounty Hunter" (ikon target) + `getActiveId`.
- Ceklist = `role="checkbox"` dengan `aria-checked` true / "mixed" (sebagian) / false; klik membuka modal
  jumlah (default = sisa) + catatan. Form mengirim hanya field yang berubah saat Ubah.
[VERIFIKASI] Playwright (sandbox, data contoh 3 catatan): menu Sidebar → halaman; catat baru dengan AS baru
"jto" diketik → "AS baru JTO akan ditambahkan", total Rp60.000 → Rp80.000; tandai 1 dari 2 + "dikembalikan ke
Budi" → ceklist "mixed", Rp70.000; riwayat menampilkan 2 baris dengan nama & catatan; klik kartu RDW → 2 baris;
tandai lunas → hilang dari Belum kembali, muncul di Lunas, JTO keluar dari Wanted; ubah jumlah → × 4; hapus UPS
dengan alasan → hilang, total diperbarui; cari "kasir" → 1; tema gelap OK; lebar 1024 px tanpa scroll samping;
tanpa login → 307 ke /login; 0 error console. `tsc` 0 error; Vitest 48/48. Data uji dihapus.
[CATATAN] Di lebar HP (390 px) seluruh aplikasi masih sempit karena Sidebar tetap 230 px — berlaku untuk
semua halaman (bukan khusus Bounty); kandidat Tahap 8.
✅ 9e-2 dideploy (`ebaef9c`) dan dicek Fillian.

### 2 Nov 2026 — Tahap 9f: Monitoring — Export PDF ikut filter, flag diketik
[MASALAH] Export PDF memanggil `GET /api/reports/dat-summary?cost_center=ALL` (tetap, tanpa filter apa pun),
sedangkan Export Excel memakai `filtered` di browser → isi PDF ≠ layar.
- `src/lib/monitoringFilter.ts`: tipe & label kolom, `parseFlagQuery`, `filterAssets`, `extractCGACode`,
  `describeFilters` (+ test). Halaman Monitoring memakai fungsi ini (filter inline & salinan tipe dihapus).
- Server: `getDATSummary(costCenter, filters?)` mengambil kolom tambahan (merk, kode, deskripsi, invoice,
  catatan) lalu menyaring dengan `filterAssets` (nilai kosong dinormalkan sama dengan `listMonitoringAssets`)
  sebelum agregasi; `POST` route (zod strict). `DATSummaryDocument`: baris "Filter: …" / "Semua data".
- Flag diketik: mode Semua Kolom kini menampilkan chip juga + petunjuk "Tekan Enter untuk menjadikan filter";
  flag yang belum di-Enter sudah ikut menyaring (tabel, Excel, PDF memakai `activeFilters` yang sama).

[KEPUTUSAN] Satu fungsi filter untuk layar dan PDF — tidak menulis ulang logika di SQL (risiko beda hasil).
Cakupan data sama: DAT hanya CGA1–3 dan setiap baris raw punya baris clean (dicek di data dev).
[VERIFIKASI] Vitest 55/55 (7 baru: contoh Fillian, spasi/alias/huruf besar, perilaku lama dropdown, teks
polos di Semua Kolom, kolom tak dikenal, nilai kosong, duplikat, titik dua di isi, filter AND/cost center/
catatan terbaru, ringkasan). Playwright + `pdftotext` (data dev diubah sementara: 120 Printer Ink Jet Canon,
180 Ink Jet Epson, 200 Dot Matrix Epson; dikembalikan setelah uji): tanpa filter → PDF 5.173 = layar;
ketik `jenis:printer ink jet;merk:canon` → layar 120 sebelum Enter + petunjuk; Enter → 2 chip, input kosong;
PDF 120 (40/40/40) "Filter: Jenis: printer ink jet · Merk: canon"; + CGA2 → layar 40, PDF hanya CGA2 = 40;
Excel ikut; dropdown Jenis + "printer" → 500 (lama); lalu `merk:epson;dot` di mode Jenis → 200; 0 error.
`tsc` 0 error.
✅ 9f dideploy (`4d19152`) dan dicek Fillian.

### 2 Nov 2026 — Tahap 9g: Rekap Alokasi — filter SJ Keluar / SJ Masuk
- `src/app/sj/report/page.tsx`: state `jenisSJFilter`; filter dipecah `baseFiltered` (semua filter lain) →
  `filtered` (+ jenis SJ) supaya angka di tombol Keluar/Masuk mengikuti filter lain; reset, `hasActiveFilter`,
  nama file & label periode Excel ikut. Data `jenis_sj` sudah ada di `/api/sj/report` — tanpa perubahan API.
[VERIFIKASI] Playwright (data dev 1.540 SJ keluar / 385 masuk): angka tombol = DB (5.912 / 1.477 item);
SJ Masuk → 1.477 item / 385 SJ, semua No. SJ hijau; SJ Keluar → 5.912 / 1.540, semua cyan; Excel
`Report-Alokasi-SJ-Masuk-Semua-Periode-….xlsx` 1.477 baris, kolom Masuk/Keluar hanya "Masuk"; Reset →
kembali 7.389; 0 error. `tsc` 0 error; Vitest 55/55.

### 2 Nov 2026 — Tahap 9h: Monitoring DAT — kolom Kode Tujuan
Permintaan Fillian: kode aset yang diisi di Rekap Alokasi → Monitoring DAT juga menampilkan kode tujuan SJ-nya
("jangan merubah alur yang tidak perlu"). Keputusan: SJ terakhir; SJ masuk terakhir → kosong; ikut Excel &
bisa dicari.
- `latestTujuanByKode()` (aturan = `finalizeDATUpload` tag Allocated: `distinct on (kode_asset)` urut tanggal,
  created_at; jenis terakhir harus keluar). Dipakai `listMonitoringAssets` (field `kode_tujuan`, `nama_tujuan`,
  `tujuan_no_sj`, `tujuan_tanggal`) dan `getDATSummary` saat ada filter (PDF tetap = layar).
- `monitoringFilter.ts`: field `kode_tujuan` (alias `tujuan`, `kodetujuan`), cocok `kode + nama`, ikut
  pencarian Semua Kolom. Halaman: kolom + sort + dropdown; Excel sheet "Detail DAT" kolom "Kode Tujuan".

[CATATAN] Kode yang transaksi terakhirnya SJ masuk tetap bertanda Allocated sampai upload DAT berikutnya
(perilaku lama `patchAllocation`, tidak diubah) — Kode Tujuan-nya kosong.
[VERIFIKASI] Vitest 56/56 (1 baru: flag `tujuan:`, cocok kode/nama, Semua Kolom). API (sandbox): kode dipakai
SJ keluar lama (T845) lalu SJ keluar baru (T369) → T369; keluar lalu masuk → kosong; satu SJ keluar → T304;
PDF filter `kode_tujuan: T369` → 1 item, "Filter: Kode Tujuan: T369". UI: sel + tooltip (nama toko, No. SJ,
tanggal), `tujuan:T369` → 1 aset, sort, Excel kolom urut setelah Status Alokasi; hapus kode di SJ terbaru →
kembali ke T845; semua kode dihapus → 0 terisi, tag bersih. Query `distinct on` 1,6 ms (7.389 item). 0 error.
✅ 9g (`c2eef97`) & 9h (`dcd4179`) dideploy bersama.

### 2 Nov 2026 — Tahap 9i: Bounty Hunter — Tagih via WhatsApp
- `src/lib/bounty.ts`: `buildWaMessage(items, today)` (hanya sisa > 0, kelompok per AS urut bounty, format
  *tebal*/_miring_ WhatsApp, total bila > 1 AS) + `waLink` (`https://wa.me/?text=` dienkode penuh).
- `BountyModals.tsx`: `WaModal` (pratinjau dapat diedit, Buka WhatsApp tab baru, Salin teks);
  `/bounty`: tombol "Tagih via WA" (label ikut AS terpilih) di toolbar daftar.
[CATATAN] Butuh WhatsApp Desktop atau internet (WhatsApp Web) di PC pengguna; server tetap LAN. Kalimat
penutup "Mohon segera dikembalikan ke GA CGA ya 🙏" bisa diedit sebelum dikirim.

### 2 Nov 2026 — Tahap 9j: Pendingan Alokasi — kota bisa dibuka/tutup
- `src/app/sj/pendingan/page.tsx`: state `openKota` (localStorage `swms-pendingan-kota-open`, try/catch),
  judul kota jadi tombol `aria-expanded` + jumlah toko/item + badge urgensi tinggi, Buka/Tutup semua,
  `autoOpenAll` saat filter 1 kota / 1 kota saja, kota dari tujuan terpilih selalu terbuka.
[VERIFIKASI] Vitest 57/57 (1 baru: pesan WA persis — urutan AS, sebagian, lunas diabaikan, tanpa utang → "",
enkode link). Playwright (sandbox; data uji dihapus/dikembalikan): pesan semua AS benar, link `wa.me`
decode = teks, `target=_blank`, teks diedit ikut ke link, kartu JTO → pesan hanya JTO tanpa total;
Pendingan 4 kota (data uji) → semua tertutup + "Demak 2 tinggi", klik Kendal → terbuka, reload → tetap
terbuka, Buka semua / Tutup semua; 0 error. `tsc` 0 error.

### 2 Nov 2026 — Tahap 9i (revisi): pesan WA ringkas + Export Excel bounty
Fillian: pesan WA terlalu panjang; minta disingkat atau Excel untuk di-copy ke WA sebagai gambar → keduanya.
- `buildWaMessage` ringkas: judul + per AS `*JTO* Rp30.000` + 1 baris per barang (sisa, "dari N" bila sebagian,
  kode toko, umur). Contoh 3 AS / 4 barang: 10 baris (sebelumnya 18). `groupOpenByAs`, `umurHari`,
  `tglIndo` dipakai bersama pesan & Excel.
- `src/lib/bountyExport.ts`: `buildBountySheets` (murni, diuji) + `exportBountyExcel` — sheet "Per AS"
  (AS, barang belum kembali, bounty, TOTAL) & "Detail" (No, AS, barang, sisa, dari, toko, sejak, umur, bounty,
  keterangan + subtotal per AS), lebar kolom, gabung sel judul, format `"Rp"#,##0`. Nama file ikut filter.
[CATATAN] SheetJS CE tidak menulis warna/tebal — tabel dirapikan dengan lebar kolom & format angka. Petunjuk di
modal: blok tabel → Ctrl+C → tempel di WhatsApp; bila tertempel teks, Windows+Shift+S. "Salin teks" butuh
HTTPS untuk clipboard otomatis — di LAN http jatuh ke pesan "blok teks lalu Ctrl+C".
[VERIFIKASI] Vitest 58/58 (pesan ringkas persis, 1 AS tanpa total; Excel Per AS & Detail persis). Playwright
(sandbox, data uji dihapus): pesan 10 baris benar; Unduh Excel → 2 sheet sesuai, format Rupiah & merge judul;
filter JTO → tombol Excel → `Bounty-Belum-Kembali-AS-JTO-….xlsx` hanya JTO; 0 error. `tsc` 0 error.

### 2 Nov 2026 — Bounty Hunter: kartu Wanted → list samping
Fillian: kartu Wanted dihapus (AS ±70); daftar dinaikkan, list Wanted di sampingnya (tabel 3/4, list 1/4).
- `/bounty`: grid `xl:grid-cols-[3fr_1fr]`; `<aside aria-label="Wanted">` sticky, cari inisial (`asSearch`,
  peringkat tetap mengikuti urutan bounty walau disaring), `max-h` + scroll sendiri; < xl: list di atas tabel
  (`order-first`, tinggi maks 18rem). Toolbar daftar: kolom cari + Tagih via WA + Excel dikelompokkan supaya
  satu baris di lebar 3/4.
[VERIFIKASI] Playwright (70 AS / 175 catatan uji, dihapus setelahnya): kartu lama hilang, list 70 AS,
lebar 857 : 286 px (75 % / 25 %) sejajar, urut bounty, klik #1 → filter + "Tagih via WA (BHB)", cari "bh" → 1 AS
peringkat 1, lebar 1024 px tanpa scroll samping; 0 error. `tsc` 0 error; Vitest 58/58.

### 2 Nov 2026 — Bounty: pesan WA kembali detail
Fillian: setelah ada Excel, pesan WA dikembalikan ke format detail (lebih bagus untuk chat pribadi ke AS).
- `buildWaMessage` = format detail awal 9i (judul, per AS + jumlah barang & bounty, nomor, sisa "2 dari 3
  (1 sudah kembali)", kode+nama toko, sejak + umur, keterangan, total bila > 1 AS), memakai `groupOpenByAs` /
  `umurHari` yang juga dipakai Excel. Petunjuk modal: pilih AS di list Wanted untuk chat pribadi.
[VERIFIKASI] Vitest 58/58 (pesan detail persis; 1 AS tanpa total). `tsc` 0 error.

### 17 Des 2026 — Tahap 9l: edit SJ tidak menghapus data alokasi
[MASALAH] Scan celah fungsional (temuan #1, kritis). Edit SJ yang hanya mengganti pembawa menghapus data
alokasi: sebelum edit C06.000001 / Oracle ✓ / WT ✓ / Kode Tujuan T001; sesudah edit kode null, Oracle ✗,
WT ✗, Kode Tujuan "-", tag `Allocated` tetap. Penyebab: `updateSJFull` delete + insert ulang semua item,
dan form SJ keluar tidak mengirim `kode_asset`.
- `updateSJFull`: item lama dikunci (`FOR UPDATE`), dicocokkan menurut `id` (fallback urutan + jenis sama
  untuk klien tanpa id). Cocok → update kolom form saja; baru → insert; dibuang → delete.
- `kode_asset` hanya diubah bila dikirim dan berbeda; ganti kode → `mutasi_oracle_status/at` direset.
- `clearUnusedAllocatedTags`: kode yang lepas (item dibuang / kode diganti / SJ dihapus) dan tidak dipakai SJ
  lain → `assets_clean.tag` Allocated dikosongkan. `deleteSJ` ikut memakainya.
- Form Buat SJ & SJ Masuk mengirim `id` item saat edit; duplikat baris membuang `id`.
[VERIFIKASI] Uji integrasi DB sandbox 10/10: edit pembawa (kode, mutasi + waktunya, id item, tag tetap); klien
tanpa id; tukar urutan (kode ikut itemnya); duplikat & baris baru tanpa kode; item dibuang → tag bersih;
hapus SJ → tag bersih kecuali kode yang dipakai SJ lain; SJ masuk kode sama → mutasi tetap, kode diganti →
Oracle reset, WT tetap, staging ikut kode baru. Uji UI (Playwright): edit pembawa di /sj/buat?edit=… → payload
membawa id, K4 + Oracle ✓ + WT ✓ tetap, 0 error halaman. Vitest 58/58, `tsc` 0 error.

### 17 Des 2026 — Tahap 9m: cari Kode Aset di Rekap Alokasi
[MASALAH] Fillian: input kode aset ditolak "kode sudah dipakai", tapi tidak bisa melihat record mana yang
memakainya karena pencarian `/sj/report` tidak mencakup kode aset.
- `SearchField` + `kode` (label "Kode Aset", slug Excel "Kode-Aset"); "Semua Field" juga mencocokkan kode.
  Kode dibaca dari `allocOverride` bila ada, jadi perubahan yang belum di-reload ikut tercari.
- `usedKodes` jadi `Map<kode, no_sj>`; `AllocationCell` menampilkan "dipakai di <No. SJ> lihat". Tombol
  "lihat" (`handleFindKode`) = `handleReset` lalu cari Kode Aset = kode tersebut.
[VERIFIKASI] Uji UI (Playwright, data sandbox): ketik K4 di baris Monitor → "dipakai di
SJ-Manual/CGA/2026/12/0004 lihat", tidak ada PATCH; klik "lihat" → field Kode Aset, 1 baris (K4); cari "k"
→ K4, K9, K1. 0 error halaman. `tsc` 0 error.

### 17 Des 2026 — Tahap 9n: Pendingan — buka/tutup kota + ringkasan per barang
Fillian: 9l & 9m sudah push + deploy + dites di server.
[MASALAH] Buka Semarang, buka Kudus, klik Semarang lagi → tidak bisa ditutup (atau sebaliknya). Penyebab:
`isKotaOpen` = `autoOpenAll || openKota.has(kota) || selectedKota === kota`. Selama ada toko terpilih di
kota itu, kota dipaksa terbuka; klik judul hanya membalik isi `openKota` tanpa efek terlihat.
- `isKotaOpen` = `autoOpenAll || openKota.has(kota)`; `selectedKota` dihapus. Simpan modal Pendingan Baru
  menambah kota toko itu ke `openKota` (sekali, bisa ditutup lagi).
- `summarizeByJenis` (qty dijumlah, kirim/tarik, jumlah toko, qty per kota; kunci jenis huruf besar, label
  = varian terbanyak). `itemsBase` (urgensi+arah) → `jenisSummary` (+ filter kota); `jenisFilter` diterapkan
  sesudahnya ke daftar kiri & item kanan. Filter jenis aktif → semua kota terbuka.
- Komponen `JenisSummaryStrip` (chip atas) & `JenisRekapTable` (panel kanan saat belum memilih toko);
  tombol "Rekap per barang" untuk kembali dari detail toko.
- Judul kota: kartu ber-border aksen kiri, `text-base2`, badge toko & unit, baris jenis per kota.
[VERIFIKASI] Uji UI (Playwright, 4 toko di Semarang/Kudus/Demak): buka Semarang → pilih toko → buka Kudus →
klik Semarang = tertutup, klik lagi = terbuka, klik Kudus = tertutup. Chip: CPU 6 (3 toko, "cpu"+"CPU"
digabung), Dual Screen 3, Printer 1, UPS 1. Filter Dual Screen → hanya K01 & S01, kota Kudus & Semarang.
0 error halaman. `tsc` 0 error.

### 17 Des 2026 — Tahap 9o: Catatan User (khusus Super Admin)
Fillian: 9n sudah deploy. Minta menu "catatan user" untuk mencatat bug di alur sistem supaya tidak lupa dan
bisa dilihat Claude; khusus Super Admin (menu, bukan hanya daftar).
- Migrasi `0006_user_notes` + `types.ts` (ditambah manual, urut abjad — `kysely-codegen` gagal jalan di
  sandbox). Service `src/server/modules/notes/service.ts`; route `/api/catatan` GET/POST/PATCH/DELETE, semua
  `requireSuperAdmin`, zod `.strict()`. Ubah status → `selesai_at` = `coalesce(selesai_at, now())` / null.
- `src/lib/userNotes.ts`: label, `sortNotes`, `waktuWib`, `buildNotesMarkdown`. `src/lib/clipboard.ts`:
  `copyText` dengan cadangan `execCommand` — `navigator.clipboard` tidak ada di http://192.168.x.x.
- Halaman `/admin/catatan` + menu Sidebar `adminOnly`. Modal "Salin untuk Claude" menampilkan teksnya juga
  (bisa diblok manual) + "Unduh .md".
[CATATAN] Salin teks yang sudah ada (pesan WA Bounty, ekspor tema, password sementara) masih memakai
`navigator.clipboard` langsung → di PC lain lewat http LAN bisa gagal. Belum diubah; kandidat tahap berikut.
[VERIFIKASI] Vitest 61/61 (3 baru: WIB, urutan, markdown persis). API: admin biasa 403 (GET & POST), tanpa
login 401, judul kosong / jenis salah / kolom asing ditolak 400, selesai → `selesai_at` terisi dan tidak
berubah saat edit solusi, dibuka lagi → null, hapus dua kali → 404. UI (Playwright, `isSecureContext`
dipaksa false): tambah 3 catatan, urutan prioritas benar, tab & filter jenis benar, edit status+solusi, salin
berhasil lewat cadangan, markdown sesuai, hapus perlu dua klik; admin biasa tidak melihat menu dan
diarahkan ke "/". 0 error halaman. `tsc` 0 error.

### 17 Des 2026 — Tahap 9p: Bounty Hunter — Master AS
Fillian: 9o sudah deploy; catatan pertama dari menu Catatan User: "Nama AS tidak seragam dan user bisa input
bebas … dibuat database nya … CRUD untuk data AS seperti halaman master tujuan". Keputusan (ditanyakan):
kolom inisial + nama saja; semua user boleh CRUD; perlu fitur gabung AS untuk data lama; data AS akan
diketik Fillian di chat.
- `ensureAs` (membuat AS otomatis) → `resolveAs` (wajib terdaftar). `as_nama` dihapus dari API bounty.
- `src/server/modules/bounty/as.ts`: `listAs`, `createAs`, `updateAs` (bentrok inisial → 409 + saran Gabung),
  `deleteAs` (ditolak bila ada catatan, termasuk soft-deleted), `mergeAs`, `importAs`.
- `/api/bounty/as` GET/POST (tambah | `aksi: impor` | `aksi: gabung`)/PATCH/DELETE; body POST dipilih dari
  `aksi` dulu supaya pesan error tepat.
- `parseAsLines` di `src/lib/bounty.ts` (Tab / ; / | / " - " / = / , / spasi pertama; inisial ganda → baris
  terakhir).
- Halaman `/bounty/as`; form bounty: dropdown AS tanpa `allowCustom`, sublabel nama, tautan ke Master AS;
  tombol "Master AS" di halaman Bounty; Sidebar Bounty Hunter jadi grup (Daftar Bounty, Master AS).
[VERIFIKASI] Vitest 63/63 (2 baru: parser). API (login admin biasa): AS tak terdaftar ditolak saat catat &
ubah bounty; `as_nama` ditolak; impor 1 baru / 1 diperbarui / 2 sama; tambah dobel 409; rename bentrok 409;
hapus AS bercatatan & AS dengan catatan terhapus saja → 409 dengan rincian; gabung JT0→JTO memindahkan
catatan + event "AS digabung: JT0 → JTO", gabung ulang → 404, ke diri sendiri → 400; hapus AS kosong OK;
validasi body kosong / aksi asing / impor tanpa rows berbahasa Indonesia; tanpa login 401. UI (Playwright):
tambah banyak dengan pratinjau & baris salah, Hapus AS bercatatan → tombol Gabung → gabung berhasil, edit
nama, hapus AS kosong; form bounty tidak menawarkan AS ketikan baru. 0 error halaman. `tsc` 0 error.

### 17 Des 2026 — Tahap 9q: tanggal WIB, hapus tujuan aman, salin di LAN, warna catatan Monitoring
Fillian: 9p sudah deploy + 69 AS sudah diimpor. Minta 9q (#3 + #5 + salin LAN) ditambah: teks catatan per baris
di Monitoring selalu oranye dan tidak bisa diubah dari Warna Tampilan → di tema terang kurang kontras.
[MASALAH] (#5) `new Date().toISOString().slice(0, 10)` = tanggal UTC. Jam 00.00–06.59 WIB tanggal bawaan SJ
masih kemarin; `new Date(y, m, 1).toISOString()` di preset "Bulan Ini" = tanggal terakhir bulan lalu.
- `src/lib/dates.ts` + 3 tes. Dipakai di sj/buat, sj/masuk, sj/report (`getPresetRange`), sj/list
  (`isInPeriod` dibandingkan sebagai teks YYYY-MM-DD), wtSJParser, 3 exporter, nama PDF Monitoring & API
  dat-summary. `todayWib` di lib/bounty kini re-export dari dates. dashboard.ts (+7 jam manual) sudah benar.
[MASALAH] (#3) Hapus tujuan → pendingan ikut terhapus (FK CASCADE) tanpa peringatan; gagal hapus karena SJ
hanya menulis ke state error milik modal tambah/edit, jadi tidak terlihat.
- `tujuanUsage` (SJ, pendingan + unit, bounty aktif); `deleteTujuan(id, confirmPendingan)` dalam transaksi
  (`FOR UPDATE`): SJ > 0 → 409; pendingan > 0 dan konfirmasi ≠ jumlah sekarang → 409 + usage.
  API: `GET ?usage=`, `DELETE ?id=&confirm_pendingan=`, validasi UUID. Dialog memakai keduanya.
- `copyText` dipakai juga di BountyModals (WA), admin/users (password sementara), pengaturan/tema (kode warna).
[MASALAH] Catatan Monitoring `text-amber-200/80` → ikut `--cga2` (status peringatan) dengan opasitas 80%;
tidak ada pengaturan tersendiri.
- Token custom baru `note` (CUSTOM_TOKENS, DEFAULT_TOKENS, `--note` di blok .light/.dark, `--color-note`);
  input catatan `text-note`, garis/latar ikut token tema. Pasangan kontras "catatan / kartu" ditambahkan ke tes
  preset & panel Keterbacaan.
[VERIFIKASI] Vitest 66/66. UI (Playwright, zona Asia/Jakarta, jam dipalsukan 17 Des 02.30 WIB): tanggal bawaan
Buat SJ & SJ Masuk = 2026-12-17; Rekap: Hari Ini 4 item, Kemarin 1 (SJ 16 Des), Minggu Ini & Bulan Ini 5
(SJ 30 Nov tidak ikut). Hapus T001 (5 SJ) → tombol mati; hapus K01 → "2 item pendingan (5 unit)" + "1 catatan
Bounty … dikosongkan", tombol aktif setelah centang, terhapus; bounty tetap ada dengan toko null. API: tanpa
konfirmasi / konfirmasi salah → 409 + usage, id tidak valid → 400. Catatan Monitoring: terang rgb(122,74,16) di
putih, gelap rgb(226,178,106), setelah warna custom disimpan via /api/me → rgb(11,90,46). 0 error halaman.
`tsc` 0 error.

### 17 Des 2026 — Tahap 9r: Upload DAT aman (temuan scan #2)
Fillian: 9q sudah deploy; minta 9r dikerjakan sekaligus (tidak bertahap).
[MASALAH] Upload DAT = `/api/process/clear` (hapus semua) lalu batch 500 baris; batch terakhir memulihkan tag &
menghapus catatan usang. Putus di tengah → DAT setengah + tag Allocated hilang; file salah → catatan Monitoring
terhapus permanen; tidak ada konfirmasi / kunci; batch gagal dibiarkan ("parsial").
- Migrasi `0007_dat_upload_staging` (`dat_uploads`, `dat_upload_rows`) + types.
- `src/server/modules/upload/dat.ts` ditulis ulang: `startDATUpload` (advisory lock, satu sesi, stale 30 menit,
  force), `addDATBatch` (klasifikasi saat batch, cek kode kosong/kembar, timpa batch yang sama),
  `previewDATUpload` (cek kelengkapan baris, statistik SQL), `commitDATUpload` (satu transaksi), `cancelDATUpload`.
  `src/lib/datUpload.ts` = bentuk ringkasan + `datWarnings` (5 tes).
- Route: `/api/process` (batch, wajib `upload_id`), `/api/process/{start,preview,commit,cancel}`; `/clear` → 410.
- `batchProcessor`: kirim `upload_id`, coba ulang sekali saat jaringan putus, BERHENTI di batch gagal.
- `UploadSection`: fase `reviewing`/`committing`, panel ringkasan + peringatan + centang, "Ganti DAT sekarang",
  "Ambil alih & upload file ini", Batalkan / gagal → batalkan sesi, `beforeunload` + `sendBeacon` cancel.
- Ikut ditemukan: Sidebar "DAT terakhir" mundur 7 jam — `uploaded_at` (timestamp tanpa zona, UTC) dikirim tanpa
  "Z". `getFreshness` kini menambahkan "Z".
[VERIFIKASI] Vitest 71/71. API (27/27): batch tidak menyentuh DAT; preview ditolak bila baris belum lengkap;
start kedua 409 (+ nama & jam), force mengambil alih dan batch sesi lama 409; kode kembar dalam/antar batch 400;
kirim ulang batch tidak dobel; preview 4 → 5 (keluar 1, masuk 2, per cost center); commit mengganti DAT, tag
Allocated K1/K4 pulih, catatan kode yang masih ada tetap, sesi selesai + tabel sementara kosong; commit ulang
409; file mencurigakan → peringatan, commit tanpa confirm 409 dan DAT tidak berubah; sesi ditinggal 31 menit
dibatalkan otomatis; `/clear` 410; format batch lama 400; tanpa login 401. Atomik: trigger yang menggagalkan
insert assets_clean di tengah commit → 500, DAT identik dengan sebelumnya, sesi tetap bisa dibatalkan.
UI (Playwright, file .txt): file baik → ringkasan tanpa peringatan → ganti → "DAT berhasil diganti"; file
salah → peringatan CGA2 hilang, tombol mati sampai dicentang, Batalkan kembali ke awal; sesi adm2 aktif →
pesan konflik → "Ambil alih" → ringkasan tampil. 0 error halaman. `tsc` 0 error.

### 17 Des 2026 — Tahap 9s: tombol Simpan Draft disembunyikan
Fillian: 9r sudah deploy. Keputusan scan: #4 tetap (semua admin boleh, belum pernah kacau); #10 — draft tidak
terpakai dan teman sering salah pencet "Simpan Draft"; idealnya mekanisme draft dihapus, tapi cukup sembunyikan
tombolnya.
- `sj/buat/page.tsx`: tombol "Simpan Draft" dihapus. Mode edit: SJ berstatus draft → tombol "Submit Surat
  Jalan" dan dikirim "submitted"; status lain dipertahankan seperti sebelumnya ("Update Surat Jalan").
[VERIFIKASI] UI (Playwright): Buat SJ tanpa tombol Simpan Draft; edit SJ submitted → "Update Surat Jalan";
edit SJ draft → "Submit Surat Jalan", tersimpan submitted. 0 error halaman. `tsc` 0 error.

### 18 Des 2026 — Tahap 9t-1: Meja Mutasi (antrean + saran kode aset)
Fillian: 9s sudah deploy; sisa temuan scan tidak urgent. Minta fitur mempermudah mutasi Oracle & Web Tracking.
Ia menjelaskan alur Oracle Forms lengkap (lihat ROADMAP 9t); ±1.578 dari 1.717 item November dimutasi.
Jawaban: kode tujuan = kode toko Oracle (departemen perlu dicek); Cost Center = kode departemen dari Oracle;
SJ masuk: baris 2 toko default + Cost Center CGA; SN ada di deskripsi DAT tapi user harus tetap bebas memilih;
Karyawan = sub-coce DAT; Units = Kuantitas DAT. Fokus Oracle dulu.
- `src/lib/mutasiSaran.ts` (`buildSaran`, 6 tes): SN → sejenis CGA1/CGA2 (merk diutamakan, kode terlama), satu aset
  untuk satu item, CGA3 tidak pernah, SN pendek diabaikan, SN ganda / terpakai dijelaskan.
- `src/server/modules/mutasi/meja.ts`: `getMejaMutasi` (antrean dari `listReportItems` — keluar, aktiva, bukan
  draft, belum mutasi), pool aset bebas (tag, item aktif, `latestTujuanByKode`, asset_notes), stok bebas;
  `cariAset`; `terapkanKode` (validasi lalu `patchAllocation` per item).
- `/api/mutasi` (GET antrean, `?cari=`), `/api/mutasi/terapkan` (POST). Halaman `/sj/mutasi` + menu Sidebar.
[VERIFIKASI] Vitest 77/77. API dengan data contoh (8 aset CGA1/2/3, 1 bercatatan; 2 SJ, 8 item): SN "pf2-abc99"
→ C06.000102 (deskripsi "SN:PF2ABC99"); PC Lenovo → C06.000101; PC Dell → C06.000103 (merk beda); PC bekas →
C06.000050 (CGA2); CGA3 & aset bercatatan tidak disarankan; printer ke-2 → tidak ada stok; kabel non-aktiva
tidak ikut. Terapkan kode dipakai SJ lain / tidak ada di DAT → ditolak per item; kosong → 400; tanpa login 401.
UI (Playwright, admin biasa): info stok kurang, Cari aset → pilih aset bercatatan (manual), kode kembar →
tombol mati + pesan, terapkan 7 → semua pindah ke "Siap mutasi Oracle", Oracle ✓ → Rekap Alokasi
mutasi_oracle = true, tag Allocated terpasang. 0 error halaman. `tsc` 0 error.

### 18 Des 2026 — Tahap 10a: Data Fisik (+ Meja Mutasi jadi "Pengembangan")
Fillian: catatan Monitoring tidak selalu berarti barang terpakai (sering berisi posisi), jadi jangan dipakai memilih
kode aset. Meja Mutasi dikesampingkan dulu (label "Pengembangan"). Minta fitur "Fisik": Baik (ada), Mutasi (sudah
dipakai), Hilang, Rusak, Service, Dipinjam (toko/departemen, berpotensi kembali); juga KKSO & stock opname →
3 data utama: DAT, LPP, Data Fisik. Keputusan (ditanyakan): Mutasi otomatis dari SJ keluar, tapi SJ masuk tidak
selalu Baik; input SO = cetak KKSO + input di PC, dan scan barcode/QR; temuan dicatat sebagai "AT Lebih"; format
KKSO standar: kode aset, deskripsi, tgl perolehan, rasio penyusutan (tercatat ÷ perolehan), B/H/R/S/M/D, keterangan.
Rencana: 10a Data Fisik → 10b otomatis dari SJ → 10c SO + KKSO → 10d scan → 10e rekonsiliasi 3 data.
- Migrasi `0008_asset_fisik` (`asset_fisik`, `asset_fisik_log`); nama constraint tabel dibedakan dari nama
  otomatis CHECK kolom `peminjam` (bentrok "asset_fisik_peminjam_check" saat uji pertama).
- `src/lib/fisik.ts` (status, label/kode KKSO, `fisikTersedia`, `rasioNilai`; 2 tes).
- `src/server/modules/fisik/service.ts` (`listFisik`, `updateFisik`, `riwayatFisik`); `/api/fisik` GET/PATCH.
- Halaman `/fisik` + menu Sidebar "Data Fisik"; Sidebar mendukung `badge` pada sub-menu ("Pengembangan" di Meja
  Mutasi) + banner di halaman Meja Mutasi.
- Meja Mutasi `loadPool`: `asset_notes.catatan` diganti `asset_fisik.status` (`fisikTersedia`).
[VERIFIKASI] Vitest 79/79. API (admin biasa): 8 aset "belum dicek"; ubah 3 → Baik + lokasi; kirim ulang sama →
0 diubah (tanpa riwayat); Dipinjam tanpa peminjam ditolak; Dipinjam → Baik mengosongkan peminjam & tanggal; isi
lokasi saja pada aset belum dicek → Baik; satu kode di luar DAT → seluruh permintaan batal; tanggal / status /
kolom asing ditolak; riwayat urut terbaru. Meja Mutasi: aset Hilang tidak disarankan, aset bercatatan kini bisa
disarankan. UI (Playwright): jumlah per status, filter Belum dicek → pilih semua → Rusak + lokasi (4 aset), Dipinjam
tanpa peminjam ditolak lalu tersimpan, detail menampilkan riwayat, badge "Pengembangan" di menu. 0 error halaman.

### 18 Des 2026 — Tahap 10b: Data Fisik otomatis dari Surat Jalan
Fillian (dari HP, 10a belum di-apply): lanjut 10b, deploy 10a + 10b sekaligus. Tgl perolehan KKSO = Tgl Dokumen
DAT. Label barcode berisi kode aset, tapi SO via scanner tidak dilanjutkan — rencananya SO dari HP lewat bot Telegram.
- Migrasi `0009_fisik_dari_sj`: `surat_jalan_items.kondisi` + pengisian awal (latest keluar → mutasi, oleh "sistem").
- `src/server/modules/fisik/sj-sync.ts` (`syncFisikFromSJ`). Dipanggil di `createSJ`, `updateSJFull` (hanya kode
  yang tersentuh + semua kode bila tanggal/status/jenis SJ berubah), `deleteSJ`, `patchAllocation` (hanya bila
  kode berganti). `by` = username diteruskan dari route `/api/sj`, `/api/sj/report`, `/api/mutasi/terapkan`.
- Form Penerimaan Barang: kolom Kondisi (Baik/Rusak/Service) untuk barang AT; `SJItem.kondisi`; edit SJ masuk
  mengisi ulang kondisi dari DB. `itemFormFields` hanya mengubah kondisi bila dikirim.
[VERIFIKASI] Vitest 79/79. Migrasi di DB uji: kode yang sudah punya data fisik tidak disentuh, kode yang SJ
terakhirnya masuk / hanya di draft tidak diisi, kode keluar-only → mutasi + riwayat (ref SJ). API (13/13): kode di
SJ keluar → Mutasi dengan lokasi tetap; centang Oracle (kode sama) tidak menimpa Hilang manual; ganti kode →
kode lama kembali ke Baik manual, kode baru Mutasi; kode tanpa riwayat manual dilepas → Belum dicek; edit pembawa
tidak menimpa Service manual; ubah tanggal SJ → dihitung ulang; SJ masuk Rusak / tanpa kondisi → Rusak / Baik;
kondisi tersimpan & bisa diubah ke Service; hapus SJ masuk → kembali ke Mutasi (SJ keluar sebelumnya) / Belum dicek;
SJ draft diabaikan; riwayat mencatat sumber SJ + No. SJ. UI: edit SJ masuk menampilkan kondisi dari DB, barang
non-AT tanpa pilihan kondisi, ubah ke Service → tersimpan. 0 error halaman. `tsc` 0 error.

### 18 Des 2026 — Tahap 10c: Stock Opname + KKSO
Fillian (masih dari HP): lanjut 10c, 10a + 10b + 10c di-apply & deploy sekaligus nanti. Bot Telegram dirancang
setelah fitur fisik matang.
- Migrasi `0010_stock_opname` (`so_sesi`, `so_item`, `so_at_lebih`) + types; `src/lib/stockOpname.ts`
  (`ringkasSO`, `urutKKSO`; 2 tes); `src/server/modules/so/service.ts`; `/api/so` (GET daftar / detail, POST buka /
  aksi, PATCH isi hasil).
- Halaman `/so` (daftar + buka), `/so/input?id=` (isi hasil, pintasan kode → Enter → huruf; D → isian peminjam di
  baris; AT Lebih; Sisa = Baik; Selesaikan / Batalkan), `/so/cetak?id=&jenis=kkso|laporan` (HTML cetak A4 lanskap,
  hitam-putih, `color-scheme: light` supaya tema gelap tidak ikut tercetak). Menu Sidebar "Stock Opname".
- Saat uji ditemukan: konten Isi Hasil bergeser ke kiri (form AT Lebih lebih lebar dari layar + scrollIntoView
  menggulir horizontal) → form jadi flex-wrap, `overflow-x-hidden`, `inline: "nearest"`.
[VERIFIKASI] Vitest 81/81. API (21/22 + 1 dicek manual — tes membandingkan objek Date dengan teks; di DB
`dipinjam_sejak` = 2026-12-18 benar): buka CGA1 (6 aset, snapshot membawa lokasi & status fisik), bentrok gudang
sama 409, kode di luar daftar 404, D tanpa peminjam 400, hasil bisa dikosongkan, AT Lebih (+ validasi), selesai
ditolak bila ada kosong (Data Fisik tidak berubah), Sisa = Baik, selesai → Data Fisik (lokasi lama tetap bila SO
kosong, lokasi baru dipakai, dipinjam + peminjam + tanggal SO, keterangan), riwayat hanya untuk yang berubah dengan
ref nomor SO, sesi terkunci, nomor berurutan, batal tidak menerapkan, validasi & tanpa login 401. UI (Playwright):
buka sesi dari modal, kode → Enter → H, D → isian peminjam terfokus, R + lokasi, kode tak dikenal → saran AT Lebih,
AT Lebih ditambah, KKSO & laporan dicetak ke PDF dan dicek visual, selesaikan dengan 3 kosong → terkunci.
0 error halaman. `tsc` 0 error.

### 18 Des 2026 — Tahap 10c (tambahan): SO per jenis barang + keterangan terakhir diisi
Fillian (sebelum apply): minta SO per jenis barang (mis. hari ini hanya "Gun Scanner") dan keterangan last update
saat admin menginput hasil SO.
- `so_sesi.jenis_filter text[]` ditambahkan langsung di migrasi 0010 (belum pernah di-deploy). `jenisTersedia`
  (jenis + jumlah per gudang, dikelompokkan huruf besar), `createSesi` menerima `jenis`, aturan bentrok gudang × jenis.
  API `GET /api/so?jenis_gudang=`. Modal Buka: cari & centang jenis, jumlah aset ikut berubah, tombol Buka mati bila 0.
- Isi hasil: "Terakhir diisi: user · waktu · kode" + per baris "diisi user · waktu". Jenis tampil di daftar, header,
  KKSO, laporan.
[VERIFIKASI] API: daftar jenis CGA1 ("GUN SCANNER" + "Gun Scanner" digabung = 3); SO "gun scanner" → 3 aset; SO
PRINTER CGA1 bersamaan boleh; GUN SCANNER lagi / semua jenis CGA1 → 409; SEMUA gudang jenis UPS boleh; jenis tidak
ada di CGA2 → 409; gudang asing 400. UI: cari "gun" → centang → "1 jenis dipilih · 3 aset" → sesi 3 baris, isi B & H
→ "Terakhir diisi: adm2 · … · C06.000403", KKSO menampilkan Jenis. Vitest 81/81, 0 error halaman, `tsc` 0 error.

### 18 Des 2026 — Tahap 10f: versi sistem + menu Tentang Sistem
Fillian (belum apply 10a–10c): minta keterangan versi format V1(update besar).DDMMYY.kode_push_github dan menu
"Tentang Sistem" berisi (1) penjelasan singkat sistem, (2) update version — daftar update + keterangannya.
Di-deploy bersama 10a–10c.
- `src/lib/version.ts` (`MAYOR_SEJAK` V1 → V2 sejak 2026-10-30 = commit pertama repo V2 028f357, `formatVersi`,
  `parseCommit`; 3 tes). Repo V2 berisi riwayat era V1 (Juni–Okt) → otomatis berlabel V1.
- `src/server/modules/about/collect.ts` (git log → riwayat; `GIT_BIN`, `safe.directory`), `build-info.ts`
  (`build-info.json` di cwd → git → "dev"), `scripts/build-info.ts`, `/api/about`, `versi` di `/api/freshness`.
- `deploy.ps1`: tulis `build-info.json` ke folder rilis setelah build (gagal = peringatan).
- Halaman `/tentang`, `/tentang/update`; Sidebar: grup "Tentang Sistem" (paling bawah) + "Versi" di kotak bawah.
  `.gitignore`: `/build-info.json`.
- Konvensi baru pesan commit: baris `Catatan-rilis: …` = teks untuk pengguna di Riwayat Update.
[VERIFIKASI] Vitest 84/84. `scripts/build-info.ts` di repo uji: V2.181226.367cdf3, 209 commit (V1 170, V2 39; 56
teknis disembunyikan). UI: versi di Tentang & Sidebar, Riwayat Update 153 / 209 dengan teknis, cari "bounty" 8,
detail bullet, "Versi ini" pada commit berjalan. 0 error halaman. `tsc` 0 error.

### 18 Des 2026 — 10c revisi: urutan & kolom Gudang di KKSO / isi SO
Permintaan Fillian (setelah deploy 10a–10f): KKSO diberi kolom gudang DAT (CGA1/CGA2/CGA3) berwarna khas gudang;
urutan KKSO = jenis → merk → gudang → kode aset terbesar dulu (Z–A); halaman isi SO ikut urutan yang sama.
- `urutKKSO` (`src/lib/stockOpname.ts`): jenis & merk tanpa beda huruf besar/kecil, kosong di akhir; gudang CGA1→CGA3;
  kode menurun (numeric). `GUDANG_WARNA_CETAK` (nilai tema terang --cga1/2/3) untuk kertas, `GUDANG_WARNA_KELAS`
  (text-success/warning/danger-700 = token --cga1/2/3) untuk layar.
- `/so/cetak`: kolom **Gudang** setelah Kode Aset (KKSO & tabel selisih Laporan), `print-color-adjust: exact`.
- `/so/input`: daftar diurutkan `urutKKSO` + kolom Gudang berwarna.
[VERIFIKASI] Tes urutKKSO baru (8 kasus), tsc 0 error. E2E: sesi SEMUA gudang 4 jenis → urutan /so/input = KKSO =
ORDER BY upper(jenis), upper(merk), gudang, kode desc di SQL; PDF KKSO dicek (warna CGA1 hijau, CGA2 oranye, CGA3 merah).

### 18 Des 2026 — 10c revisi 2: lembar Summary di KKSO
Permintaan Fillian: 1 lembar tambahan di KKSO berisi summary SO — per gudang (CGA1/CGA2/CGA3 berdampingan): Jenis
Barang | Total Item | Merk | Unit.
- `summaryPerGudang` (`src/lib/stockOpname.ts`): gudang → jenis → merk, 1 kode aset = 1 unit; jenis/merk digabung tanpa
  beda huruf besar/kecil; merk kosong = "(TANPA MERK)"; sesi "SEMUA" selalu menampilkan 3 gudang (kosong = "Tidak ada aset").
- `/so/cetak?jenis=kkso`: `SummaryLembar` di halaman baru (break-before: page) setelah tanda tangan; judul gudang berwarna
  khas; baris Jumlah per gudang. Tidak muncul di Laporan.
[VERIFIKASI] Tes summaryPerGudang, tsc 0 error. E2E sesi 4 jenis semua gudang: CGA1 9 (GUN SCANNER 3 = HONEYWELL 1 +
ZEBRA 2, …), CGA2 1, CGA3 1 = 11 aset; PDF dicek — summary di halaman sendiri, 0 error halaman.

### 18 Des 2026 — 10c revisi 3: isi SO massal, Keterangan = Catatan Monitoring, kotak isian
Permintaan Fillian (halaman /so/input): (1) Keterangan sama dengan Catatan Monitoring, edit di salah satu → keduanya
berubah; (2) isi banyak baris sekaligus (Shift+klik B dari atas ke bawah, juga lokasi), isi satu-satu tetap ada;
(3) teks kotak isian dipudarkan + tombol × untuk mengosongkan. Revisi Monitoring (kolom Fisik/Lokasi/Last Update)
dikerjakan tahap berikutnya.
- Server (`so/service.ts`): selama sesi berjalan `getSesi` membaca keterangan dari `asset_notes`; `updateItem` &
  `isiMassal` menulis `asset_notes` dalam transaksi yang sama (kosong = hapus, seperti `saveAssetNote`). Saat selesai,
  catatan terkini disalin ke `so_item.keterangan` (arsip laporan, maks 500). Edit Monitoring tidak perlu diubah.
- `isiMassal` + `POST /api/so {aksi:"isi_massal", kodes[≤10.000], hasil?|lokasi?|keterangan?, peminjam?}`: semua kode
  wajib ada di sesi (404 bila tidak), D wajib peminjam, satu UPDATE set-based.
- `/so/input`: kolom centang (Shift = rentang, kotak atas = semua hasil filter), Shift+klik tombol hasil = isi rentang
  dari baris terakhir diklik (D → minta peminjam di bar), bar "n aset dipilih" (hasil B..D/Kosongkan, Lokasi, Keterangan),
  konfirmasi bila menimpa hasil lain / keterangan yang sudah ada, filter Gudang CGA1/2/3, cari juga merk & keterangan.
  Komponen `Isian`: teks `text-muted/80` (tegas saat fokus), tombol ×, simpan saat blur/Enter, Esc = batal.
[VERIFIKASI] E2E: Monitoring→SO & SO→Monitoring (inline & massal) sinkron; Shift+klik B 5 baris; filter CGA1 + pilih
semua + lokasi massal hanya CGA1 (9); Shift+klik D → peminjam → 2 baris dipinjam & pilihan dilepas; × mengosongkan
lokasi; API: kode di luar sesi 404, D tanpa peminjam 400, sesi selesai 409; selesai → arsip = catatan saat selesai
(edit Monitoring sesudahnya tidak mengubah arsip). 0 error halaman, tsc 0 error.

### 18 Des 2026 — Monitoring: kolom Fisik, Lokasi, Last Update (opsi A)
Permintaan Fillian: Monitoring diberi kolom Fisik (hasil SO, dropdown 1 status) + filter, Lokasi, dan Last Update
(DD-MMM-YY); Fisik & Lokasi bisa diedit di Monitoring dan langsung tercatat sebagai Last Update. Keputusan: **opsi A** —
hasil SO masuk ke Monitoring saat SO diselesaikan (Data Fisik = sumber), edit di Monitoring langsung ke Data Fisik.
- `listMonitoringAssets` + `asset_fisik` (status, lokasi, peminjam, updated_at/by, sumber) + `soBerjalanByKode` (badge
  "SO" = aset sedang di-SO; hasil SO menimpa saat selesai). `PATCH /api/monitoring {kode_asset, fisik?, lokasi?,
  peminjam?}` → `updateFisik` (sumber manual, ref "monitoring") → balikan `fisikSatu` (Last Update langsung).
  Validasi zod; catatan tetap jalur lama (batas 10.000).
- `monitoringFilter`: field `fisik` (kode 1 huruf / nama status / "belum") & `lokasi`, chip `FisikFilter`, lokasi ikut
  cari semua kolom, `describeFilters` "Fisik: …". Export PDF (POST `fisik`) & Excel (kolom Fisik/Lokasi/Last Update) ikut.
- `tglPendekWib` (`src/lib/dates.ts`): "18-Des-26". Halaman: `FisikCell` (select; D → isian peminjam, ✎ ubah peminjam),
  `LokasiCell` (× kosongkan, Enter/blur simpan, Esc batal), kolom Last Update (title: jam WIB · user · sumber), chip Fisik
  dengan jumlah per status (dalam cost center terpilih), urut kolom Fisik/Lokasi/Last Update. `useMonitoring.patchAsset`.
[VERIFIKASI] Tes baru: chip & flag fisik/lokasi, tglPendekWib. E2E: Belum dicek → R (Last Update 18-Des-26, title jam ·
user · sumber), D + peminjam, lokasi isi & ×, badge SO hanya pada aset SO berjalan, chip D = 3 baris, API D tanpa
peminjam 400 / status salah 400, PDF fisik=dipinjam 200 & flag tak cocok 404, Excel berisi 3 kolom baru. 0 error halaman.

### 18 Des 2026 — Perbaikan: pilihan Halaman Catatan User; batal & urungkan isi SO massal
Catatan User Fillian: (1) dropdown Halaman di "Catatan Baru" tidak memuat menu baru (Stock Opname dll.);
(2) isi massal di /so/input tidak bisa dianulir (Shift+klik B lagi) dan perlu Ctrl+Z (termasuk Lokasi).
- `src/lib/navMenu.ts` = satu sumber menu Sidebar (id, label, href, ikon, sub-menu, adminOnly). Sidebar memetakan ikon;
  `HALAMAN_OPTIONS = halamanOptions()` (semua menu/sub-menu + "Lainnya") → tidak bisa ketinggalan lagi. Disiapkan juga
  untuk tag menu (New / Pengembangan) berikutnya.
- /so/input: Shift+klik hasil pada rentang yang semuanya sudah berisi hasil itu = dikosongkan; titik awal rentang tetap
  (seperti Explorer); Shift+klik centang pada rentang yang sudah tercentang = lepas. **Urungkan**: tumpukan 50 langkah di
  halaman (isi satu-satu, massal, lokasi, keterangan, Sisa = Baik) — Ctrl+Z (di luar kotak teks) atau tombol
  "↶ Urungkan: …". Server `pulihkanItem` / `POST {aksi:"pulihkan", rows[≤10.000]}`: nilai lama per baris, satu transaksi,
  memakai inti `ubahItem` yang sama dengan PATCH (keterangan ikut memulihkan Catatan Monitoring).
[VERIFIKASI] E2E: Shift+klik B 1..5 → bbbbb, ulang → kosong, Ctrl+Z → bbbbb, Ctrl+Z → b (klik pertama), Ctrl+Z → kosong;
lokasi satu & massal diurungkan berurutan; Shift+klik centang ulang melepas 3 pilihan; Ctrl+Z di kotak teks tidak
mengubah hasil; Sisa = Baik 9 aset lalu Ctrl+Z → kembali. Catatan Baru: 24 pilihan termasuk Data Fisik & Stock Opname.
Tes navMenu (id unik, pilihan halaman). Vitest 90/90, tsc 0 error, 0 error halaman.

### 18 Des 2026 — Tag menu Sidebar (Super Admin) + nomor Riwayat Update 1 = paling lama
Catatan User Fillian: (1) nomor urut Riwayat Update dibalik — 1 = update pertama, terbaru = nomor terbesar;
(2) Super Admin bisa memberi tag "New" / "Pengembangan" pada menu Sidebar.
- `nomorUpdate` (`src/lib/version.ts`): hanya update untuk pengguna yang bernomor (1 = paling lama), teknis tanpa nomor
  (tampil "·") → nomor tidak bergeser saat teknis ditampilkan / dicari. `collectFromGit` limit 400 → 5.000 supaya nomor 1
  benar-benar commit pertama.
- Migrasi **0011_menu_tag** (`menu_id` pk, `tag` new|pengembangan, updated_by/at); isi awal Meja Mutasi = Pengembangan
  (badge tertulis di kode dihapus dari `navMenu`). `src/server/modules/menu/tags.ts`, `/api/menu-tag` (GET semua user,
  PUT Super Admin; menu_id divalidasi terhadap `semuaMenuId()`).
- Sidebar: badge tag di menu & sub-menu; titik penanda bila Sidebar diciutkan / grup tertutup; tombol **Atur tag** (khusus
  Super Admin) → daftar semua menu + pilihan tag, langsung tersimpan, Sidebar melebar ke 330px selama mode ini. Tag
  di-cache di memori modul supaya tidak berkedip saat pindah halaman.
[VERIFIKASI] Migrasi 0011 di DB uji (Meja Mutasi = pengembangan). API: admin PUT 403, menu tak dikenal 404, tag salah 400,
hapus tag. UI: Super Admin atur Stock Opname / Data Fisik / Riwayat Update = New → admin biasa melihat badge (Riwayat
Update sebagai titik di grup tertutup), admin tidak melihat tombol Atur tag. Riwayat Update: atas 160 (terbaru), bawah 1
(V1.060526, commit pertama). Tes nomorUpdate & navMenu. Vitest 91/91, tsc 0 error, 0 error halaman.

### 18 Des 2026 — Catatan User: status tombol; animasi sub-menu Sidebar; KKSO lembar AT Lebih terpisah
Catatan User Fillian (tag "New" tidak perlu hilang otomatis):
(1) status catatan bukan dropdown tapi tombol ber-ikon — **Proses** (jam) & **Selesai** (centang) + keterangan status;
(2) sub-menu Sidebar membuka/menutup dengan animasi geser; (3) AT Lebih di KKSO jadi lembar sendiri, tanda tangan 2×.
- `/admin/catatan`: kartu memakai `StatusKet` (ikon + "Baru" / "Sedang dikerjakan" / "Selesai") dan tombol Proses / Selesai
  (aria-pressed; klik tombol yang aktif lagi = kembali ke Baru). Form Edit: pilihan status tombol (Baru / Proses / Selesai).
- Sidebar: sub-menu selalu dirender dalam pembungkus `grid` 0fr ↔ 1fr + opacity, 300 ms ease-in-out (sama dengan ciutkan
  Sidebar), `inert` saat tertutup, `aria-expanded`/`aria-controls`; panah ikut 300 ms. Grup halaman aktif terbuka sejak
  render pertama (tidak beranimasi tiap pindah halaman).
- `/so/cetak` KKSO: komponen `Kop` & `TandaTangan`; lembar 1 = daftar aset + tanda tangan, lembar 2 = **AT Lebih** (kop
  sendiri, 15 baris isian, tanda tangan), lembar 3 = Summary.
[VERIFIKASI] E2E: catatan Baru → Proses ("Sedang dikerjakan") → Selesai (waktu selesai tercatat) → klik Selesai lagi = Baru.
Sub-menu Bounty: tertutup tinggi 0 & inert, 120 ms setelah klik 38 px → 64 px, tutup → 0; grup SJ aktif terbuka awal.
PDF KKSO 3 halaman (daftar + ttd, AT Lebih + ttd, Summary). tsc 0 error, 0 error halaman.

### 18 Des 2026 — Bedah SO × Rekap Alokasi + perbaikan (opsi 1) · KKSO tanda tangan AT Lebih terpotong
Fillian: "ada workflow yang bertabrakan di SO dan Rekap Alokasi (kode Allocated + Tujuan)?" Akar: (a) aset yang sudah
dialokasikan (SJ keluar, belum mutasi Oracle) masih di DAT gudang → ikut KKSO tanpa tanda; (b) Selesaikan SO menimpa
Data Fisik tanpa cek kejadian sesudah baris dihitung & merebut sumber "sj". Direproduksi di sandbox:
S1 Sisa = Baik → Allocated jadi Baik; S2 dihitung B lalu dialokasikan → Mutasi ditimpa Baik; S3 Allocated + Hilang palsu;
S4 kode Hilang dipasang ke SJ keluar tanpa peringatan; S5 kode salah dikoreksi → kode lama terkunci Mutasi selamanya.
Aman: Meja Mutasi tidak menyarankan ulang aset Allocated; kunci Rekap, tag Allocated, upload DAT tidak tersentuh.
Perbaikan (Fillian pilih opsi 1 — tetap ikut KKSO, ditandai, otomatis M):
- A. SO tahu alokasi: `getSesi` menyertakan `alokasi` (live `latestTujuanByKode`); buka SO → aset dialokasikan hasil M oleh
  "sistem" (`otomatis_mutasi`); Sisa = Baik → dialokasikan M, lainnya B. /so/input: "→ Toko · No. SJ", chip "Dialokasikan";
  KKSO: ✓ di kolom M + "→ Toko · No. SJ" di Keterangan + petunjuk "coret M & centang B bila barang masih ada".
- B. Selesai: baris yang Data Fisik-nya berubah lewat SJ / edit manual SESUDAH `diisi_at` DILEWATI (status terbaru menang),
  disimpan di `so_sesi.ringkasan.dilewati`, tampil di jendela Selesai, notifikasi, dan Laporan SO. /so/input menandai baris
  itu "⚠ Sesudah dihitung berubah …" + chip; diisi ulang = tidak dilewati.
- C. Kepemilikan: hasil SO / edit manual yang statusnya sama dengan status dari SJ → `sumber` tetap "sj"; pemulihan saat kode
  dilepas hanya memakai riwayat non-SJ yang MENGUBAH status (`status_lama is distinct from status_baru`).
- D. `patchAllocation`: kode baru di SJ keluar dengan Data Fisik Hilang/Rusak/Service/Dipinjam → 409 `butuh_konfirmasi`
  (kirim ulang `konfirmasi: true`); Rekap Alokasi & Meja Mutasi (terapkan massal) menampilkan konfirmasi. Tidak ada peringatan
  untuk aset yang sedang di-SO (sudah ditangani B, supaya tidak mengganggu alokasi harian).
- KKSO: blok tanda tangan `break-inside: avoid` (tidak pernah terpotong), lembar AT Lebih 12 baris (muat 1 halaman walau
  browser menambah header/footer cetak).
[VERIFIKASI] Skenario S1–S6 setelah perbaikan 19/19 lolos; tes 10b SJ→Fisik 13/13; tes API SO lama: hasil identik dengan
kode sebelum perubahan (8 gagal karena data sandbox sudah berubah, sama persis di main). UI: tanda alokasi & chip, KKSO PDF
dengan header/footer browser 3 halaman, tanda tangan utuh; Rekap Alokasi: tolak konfirmasi → kode tidak tersimpan, setuju →
tersimpan & Mutasi. tsc 0 error, 0 error halaman.

### 18 Des 2026 — Ringkasan Data Fisik, kredit pengembang (terkunci), Riwayat Update lebih ringkas
Catatan User Fillian: (1) summary Fisik di Dashboard & halaman Data Fisik yang berguna untuk manager/supervisor;
(2) kredit "Developed by Fillian Adriansyah Utomo" yang tidak bisa diubah developer lain; (3) hapus kalimat penjelasan
versi di Riwayat Update.
- `src/lib/fisikSummary.ts` (tipe, kelompok warna, persen, perlu dicek; tes) + `src/server/modules/fisik/summary.ts`
  (`GET /api/fisik?ringkasan=1`): cakupan dicek, perlu dicek (belum + > 90 hari), Hilang (jumlah + nilai perolehan/buku),
  Rusak/Service, Dipinjam (terlama), Mutasi belum Oracle, komposisi per gudang + SO terakhir per gudang (SEMUA ikut),
  SO berjalan + progres, daftar pinjaman terlama & hilang bernilai terbesar.
- `src/components/fisik/FisikSummary.tsx`: mode dashboard (tile + batang per gudang + SO berjalan) & lengkap (+ daftar).
  Warna batang 5 kelompok + abu-abu "belum dicek", divalidasi skill dataviz (terang & gelap; urutan dipilih supaya pasangan
  bersebelahan lolos CVD), celah 2px, label + angka di legenda, title per segmen.
- Kredit: `src/lib/credit.ts` (beku) ditampilkan di Sidebar, login, Tentang SmartWMS (kartu Pengembang), metadata
  `authors/creator`; `NOTICE.md`; `package.json` author; `.github/CODEOWNERS`. Kunci: `scripts/cek-kredit.ts` (sidik jari
  SHA-256 credit.ts dengan akhir baris dinormalkan + kredit wajib tampil di 3 tempat + NOTICE) dijalankan `prebuild`
  → `npm run build` / deploy gagal bila kredit diubah/dihapus; juga `src/lib/credit.test.ts`.
- Riwayat Update: kalimat "Setiap update dengan versinya … Versi yang berjalan" dihapus.
[VERIFIKASI] Tes 95/95, tsc 0 error. cek-kredit: teks diubah → exit 1; dihapus dari Sidebar → exit 1; CRLF = LF. UI: kredit
di login/Sidebar/Tentang; ringkasan di Dashboard & Data Fisik (data uji: 100% dicek, 1 perlu dicek > 90 hari, 1 hilang
Rp 6 jt, 3 R/S, pinjaman terlama 46 hari, 2 mutasi), 0 error halaman.

### 18 Des 2026 — Perbaikan celah bedah ulang: kode ganda, Urungkan lintas user, Live Stock "Tersedia" (opsi A)
- **Kode ganda:** `patchAllocation` menolak kode yang masih dipakai item SJ lain yang belum dianggap mutasi (aturan sama
  dengan Rekap Alokasi & Meja Mutasi) → 409 `{ dipakai: no_sj }`; dikunci `pg_advisory_xact_lock` per kode (aman dari
  dua user bersamaan). Rekap Alokasi menampilkan pesan "dipakai di …" dari server.
- **Urungkan lintas user:** baris Urungkan membawa `harapan` (nilai yang diisi aksi itu); `pulihkanItem` melewati baris
  yang nilainya sudah berbeda (hasil / lokasi / keterangan = Catatan Monitoring) → `{ dipulihkan, dilewati }`, ditampilkan
  di notifikasi. Klien lama tanpa `harapan` tetap jalan.
- **Live Stock opsi A:** angka stok DAT tetap; ditambah **Tersedia** (tidak dialokasikan & Data Fisik Baik / belum dicek,
  aturan saran Meja Mutasi) per jenis & total, plus rincian dialokasikan / fisik bukan Baik. Header: "stok DAT n · tersedia m",
  daftar jenis: "x siap · n", panel detail: "Tersedia x — CGA1 · CGA2 · dialokasikan · fisik bukan Baik".
[VERIFIKASI] API 11/11 (kode ganda 409 & bersamaan 200/409, simpan ulang kode sendiri boleh; Urungkan melewati H user lain &
keterangan dari Monitoring; tersedia + dialokasikan + fisik = total DAT). UI: Rekap halaman lama ditolak server dengan pesan
pemakai; Live Stock menampilkan Tersedia. tsc 0 error, 0 error halaman.
Catatan aturan lama (tidak diubah): item SJ keluar lama dianggap "aktif" lagi bila kodenya kembali ke DAT, jadi aset yang
pernah dikirim lalu kembali tidak bisa dipasang ke SJ keluar baru sampai item lama itu ditangani.

### 18 Des 2026 — Bug "double kode aset" C06.052933: kode di barang NON-AT ikut dihitung
Catatan User Fillian: C06.052933 tidak bisa dimutasi hari ini karena terdeteksi dipakai record lama (Agustus) yang kolom
AT-nya TIDAK dicentang. Akar: kode tersimpan di item non-AT (data lama / AT dilepas sesudah kode diisi; kolom kode di
Rekap terkunci untuk non-AT sehingga tidak bisa dibersihkan) dan SEMUA aturan menghitung item tanpa melihat `is_aktiva`.
Sejak cek kode ganda pindah ke server (10m) baris itu memblokir.
- Aturan baru: **kode di item non-AT diabaikan** di Rekap Alokasi (usedKodes & cek server), Meja Mutasi (`activeKodes`),
  `latestTujuanByKode` (tujuan Monitoring, alokasi SO, Live Stock, pool Meja Mutasi), tag Allocated (patchAllocation,
  `clearUnusedAllocatedTags`, upload DAT), Data Fisik dari SJ (`syncFisikFromSJ`), rekonsiliasi.
- `patchAllocation`: item non-AT menolak kode baru (400) tapi boleh dikosongkan. Rekap: baris non-AT yang masih menyimpan
  kode tampil dicoret + tombol × "Bersihkan". Edit SJ: centang AT dilepas / dipasang pada item ber-kode → kode itu
  dihitung ulang (tag & Data Fisik).
- Migrasi **0012_kode_non_at**: membereskan data TURUNAN dari item non-AT (tag Allocated dilepas bila tak ada item AT;
  Data Fisik bersumber SJ dihitung ulang / dikembalikan / dihapus = belum dicek, dicatat di riwayat). Data SJ tidak diubah.
[VERIFIKASI] Skenario bug direproduksi (SJ Agustus, item non-AT ber-kode + tag + Fisik Mutasi): migrasi → tag lepas, Fisik
belum dicek, aset AT pembanding tidak tersentuh, data SJ utuh; kode bisa dipasang ke SJ keluar baru; non-AT isi kode 400 /
kosongkan 200; edit SJ lepas/pasang AT dihitung ulang (8/8). UI Rekap: baris dicoret + × membersihkan. Regresi: bentrok
SO×Rekap 19/19, celah 10m 11/11, SJ→Fisik 13/13. Vitest 95/95, tsc 0 error.
Lanjutan (pertanyaan Fillian "berlaku untuk case sejenis? ada bug baru?" — cek regresi):
- Kolom `is_aktiva` boleh NULL (default false; data V1). Rekap sejak awal memperlakukan NULL = non-AT, aturan baru juga;
  migrasi 0012 diperbaiki memakai `coalesce(is_aktiva, false)` supaya data turunan item AT-NULL ikut dibereskan, plus
  migrasi 0013 (menjalankan ulang 0012, aman diulang) untuk server yang sudah menjalankan versi awal 0012.
- Edit SJ: item ber-kode yang baru dicentang AT langsung mendapat tag Allocated (bila transaksi ber-AT terakhirnya keluar),
  bukan menunggu upload DAT.
- Rekap: chip review **"Non-AT berkode n"** (muncul bila ada) untuk memeriksa data lama — apakah benar non-AT atau aset
  yang lupa dicentang AT; tetap tampil selama filternya aktif.
[VERIFIKASI REGRESI] Upload DAT ulang: tag dipulihkan hanya untuk AT (bukan non-AT / NULL); Reconciliation, Rekap, Dashboard,
Pendingan, Live Stock, Ringkasan Fisik, Meja Mutasi, Monitoring 200; kode AT tetap ditolak ganda, non-AT / NULL bebas;
edit SJ centang AT → Allocated + Mutasi tanpa mengubah item lain; migrasi 0012 dengan NULL (12/12). Ulang: SO×Rekap 19/19,
celah 10m 11/11, SJ→Fisik 13/13, non-AT 8/8, chip UI. Vitest 95/95, tsc 0 error.

### 18 Des 2026 — Status fisik barang yang baru masuk (SJ Penerimaan / staging) sampai DAT terbaru
Catatan User Fillian: barang baru masuk lewat SJ Penerimaan (ada yang langsung Rusak) — status fisiknya bagaimana, juga
sesudah upload DAT terbaru? Diuji di sandbox (kode belum di DAT, satu Rusak, satu kondisi kosong):
- Saat Penerimaan disimpan (bukan draft): Data Fisik langsung tersimpan per kode — Rusak / Baik (kondisi kosong = Baik),
  sumber SJ. Belum tampil di Monitoring / Data Fisik (keduanya menampilkan aset DAT), staging menampung kodenya.
- Sesudah upload DAT yang memuat kodenya: status yang sama langsung tampil (Rusak, Last Update = tanggal Penerimaan),
  staging otomatis kosong, tidak Allocated, Live Stock menghitungnya "fisik bukan Baik", Meja Mutasi tidak menyarankannya,
  SO baru memuatnya dengan status awal Rusak. Upload DAT tidak menyentuh Data Fisik.
Perbaikan kecil: Ringkasan Data Fisik dulu menyebut data fisik di luar DAT sebagai "sudah dimutasi Oracle" — padahal bisa
barang masuk yang menunggu DAT. Kini dipisah: catatan "n barang masuk (SJ Penerimaan) belum tercatat di DAT — x diterima
Rusak / Service" (Dashboard & Data Fisik) + sisa "sudah dimutasi keluar".
[VERIFIKASI] Alur di atas (sandbox), catatan tampil di Dashboard & Data Fisik (3 menunggu, 2 Rusak/Service). Regresi:
SO×Rekap 19/19, celah 10m 11/11, SJ→Fisik 13/13, non-AT 12/12. Vitest 95/95, tsc 0 error, 0 error halaman.

### 18 Des 2026 — Sidebar dikelompokkan ulang (14 menu utama → 8)
Catatan User Fillian: menu Sidebar terlalu banyak; contoh Data Fisik & Live Stock jadi sub-menu Monitoring, Monitoring
lama jadi sub-menu "Monitoring DAT".
- `NAV_MENU` baru: Dashboard · **Monitoring** (Monitoring DAT, Data Fisik, Live Stock, Reconciliation) · Stock Opname ·
  Surat Jalan Manual · Bounty Hunter · **Kelola Data** (Upload Data, Classification) · **Pengaturan** (Manajemen User*,
  Catatan User*, Warna Tampilan) · Tentang Sistem. (* khusus Super Admin — kini bisa per sub-menu, `menuUntuk()`.)
- id menu lama dipertahankan → tag menu (menu_tag) & penanda menu aktif tidak berubah; id baru hanya grup `grup-*`.
  Ikon baru: data (Kelola Data), gear (Pengaturan). Judul halaman /monitoring → "Monitoring DAT"; daftar di Tentang ikut.
[VERIFIKASI] Tes navMenu (grup, id lama tetap, sub-menu Super Admin tersaring). UI: admin biasa tidak melihat Manajemen User /
Catatan User (grup Pengaturan hanya Warna Tampilan), Super Admin melihat semua; grup halaman aktif terbuka otomatis
(/fisik → Monitoring, /admin/catatan → Pengaturan, /monitoring → Monitoring); grup dibuka/tutup; mode ciut menampilkan ikon
& titik tag. Regresi tag menu (Atur tag, badge) lolos. Vitest 96/96, tsc 0 error, 0 error halaman.

### 18 Des 2026 — Tahap 10e: Rekonsiliasi 3 Arah (DAT × LPP × Data Fisik)
Fillian: "rekonsiliasi 3 arah bisa bro, gaskan".
- `src/lib/rekon3.ts` (murni, 5 tes): `klasifikasi3({dat, lpp, fisik, masukTerakhir})` → 15 kesimpulan, 3 tingkat:
  tindakan (hilang masih tercatat; sudah keluar belum mutasi Oracle & WT / Oracle / WT; ada di gudang tapi WT / Oracle
  sudah keluar; ada di gudang tak tercatat), cek (gudang DAT ≠ LPP, belum dicek, masuk menunggu DAT, dipinjam, dipinjam tak
  tercatat), sesuai (sesuai, sesuai Rusak/Service, sudah keluar). Dipinjam diperlakukan masih milik / tercatat.
- `src/server/modules/reports/rekon3.ts` + `GET /api/reconciliation/3-arah`: semesta DAT ∪ LPP ∪ Data Fisik, gudang dari
  `extractCGACodeLoose`, tujuan alokasi (`latestTujuanByKode`), "masuk terakhir" = SJ ber-AT terakhir Penerimaan; ringkasan
  per kategori & tingkat, nilai perolehan aset hilang, info sumber (jumlah + tanggal upload).
- Halaman `/reconciliation/3-arah`: 3 kartu tingkat (klik = filter), chip kesimpulan, cari & gudang, tabel 50/halaman,
  baris saran tindakan, peringatan bila LPP belum di-upload, Export Excel (`src/lib/rekon3Exporter.ts`). Sidebar: Monitoring
  → Rekonsiliasi 3 Arah (`rekon-3`); tombol dari halaman DAT vs LPP; daftar di Tentang.
[VERIFIKASI] Skenario 11 kode (LPP + Data Fisik + beda gudang + hanya di WT + tak tercatat) → 11/11 kesimpulan sesuai harapan.
UI: default Perlu tindakan (6), chip Hilang, kartu Sesuai, cari peminjam, Excel 2 sheet, tautan dari DAT vs LPP. Regresi:
menu aktif /reconciliation vs /3-arah, Sidebar admin & Super Admin. Ditemukan & diperbaiki saat uji: tanggal upload dari pg
("+00") membuat halaman error → dikirim sebagai ISO. Vitest 101/101, tsc 0 error, 0 error halaman.

### 18 Des 2026 — Tahap 10q: Hapus Stock Opname (khusus yang dibatalkan)
Catatan User Fillian: sediakan Delete untuk SO, demi aman hanya bila statusnya dibatalkan; ditanyakan juga kondisi SO yang
diselesaikan padahal belum semua diisi.
- Migrasi `0014_so_hapus`: `so_sesi.dihapus_at / dihapus_by` + constraint (hanya status `batal` yang boleh ditandai hapus).
  Idempoten (`if not exists`).
- `hapusSesi()` (transaksi + `FOR UPDATE`): selain `batal` → 409; hapus `so_item` & `so_at_lebih`, baris sesi tetap sebagai
  penanda → `nextNomor` (max) tidak memakai ulang nomor yang KKSO-nya mungkin sudah tercetak. `listSesi` & `getSesi`
  mengabaikan sesi terhapus (404). Query lain hanya membaca `berjalan`/`selesai` → tidak terpengaruh.
- `POST /api/so { aksi: "hapus" }` (semua admin, sesuai keputusan #4). Halaman /so: tombol Hapus hanya di baris Dibatalkan
  + konfirmasi + pesan berhasil.
- Jawaban pertanyaan: SO yang diselesaikan dengan baris kosong → hanya baris terisi yang mengubah Data Fisik; baris kosong
  tetap status sebelumnya (atau "belum dicek"); sesi terkunci. Usulan lanjutan (belum dikerjakan): "SO lanjutan (sisa)".
[VERIFIKASI] Uji 9 skenario (tolak hapus Berjalan & Selesai, constraint DB, tombol hanya di Dibatalkan, hilang dari daftar,
item terhapus, buka → 404, nomor tidak dipakai ulang, hapus ganda → 404). Regresi SO: konflik-fix 19/19, fix123 11/11,
fisiksj 13/13, regresi10n 12/12. Vitest 101/101, tsc 0 error, 0 error halaman.

### 18 Des 2026 — Perbaikan: aset dialokasikan di SO berjalan tidak otomatis M
Fillian (screenshot SO berjalan): baris bertanda SJ / tujuan ("Dialokasikan 9") hasilnya kosong, padahal tooltip bilang
"Hasil M diisi otomatis".
- Akar masalah: M otomatis (10k) hanya diisi SEKALI saat SO dibuka (`createSesi`). SO yang dibuka sebelum 10k dideploy,
  atau aset yang baru dialokasikan setelah SO dibuka, tidak pernah mendapat M.
- Migrasi `0015_so_alokasi_ditinjau`: `so_item.alokasi_ditinjau` (baris yang hasilnya sudah pernah diisi sistem / disentuh
  user). Baris yang sudah berhasil saat migrasi ditandai true.
- `sinkronAlokasiM()` dipanggil `getSesi` untuk SO berjalan (transaksi + kunci sesi): hasil kosong & belum ditinjau & sedang
  dialokasikan → M (sistem); M oleh sistem yang alokasinya sudah hilang (SJ dihapus/dirilis) & belum disentuh user →
  dikosongkan. Semua penulisan hasil oleh user (isi, isi massal, urungkan, Sisa = Baik) menandai `alokasi_ditinjau`, jadi
  M yang sengaja dikosongkan checker tidak diisi ulang.
[VERIFIKASI] 9 skenario (SO lama → M sistem, non-alokasi tetap kosong, M dikosongkan user tidak diisi ulang, B tetap B,
M sistem tanpa alokasi dikosongkan, stabil dimuat berulang, Sisa = Baik → M/B, SO selesai tidak disinkron). UI: baris M
"diisi sistem". Regresi: konflik-fix 19/19, fix123 11/11, fisiksj 13/13, regresi10n 12/12, hapus SO 9/9. Vitest 101/101,
tsc 0 error.

### 18 Des 2026 — Perbaikan: keterangan "hilang" di halaman isi SO saat menekan R (dan B/M/H/S/D / ubah lokasi)
Fillian (screenshot): klik R → isian Keterangan jadi kosong.
- Akar masalah: selama SO berjalan Keterangan dibaca dari Catatan Monitoring (`asset_notes`), tetapi jawaban `PATCH /api/so`
  (`ubahItem`) mengirim `so_item.keterangan` (arsip, masih kosong sampai SO selesai) → halaman menimpa tampilan dengan kosong.
  Hanya tampilan: catatan di database tidak berubah dan muncul lagi setelah halaman dimuat ulang.
- `ubahItem` kini mengembalikan catatan terkini dari `asset_notes` (atau nilai baru bila keterangan yang diubah).
[VERIFIKASI] Uji browser 9 skenario (R & B → catatan tetap tampil, hasil tersimpan, catatan Monitoring tidak berubah, ubah
lokasi, Ctrl+Z, edit keterangan tetap tersimpan, reload). Kode lama: 3 gagal (bug terbukti), kode baru: 9/9. Regresi:
konflik-fix 19/19, fix123 11/11, fisiksj 13/13, M otomatis 9/9, hapus SO 9/9. Vitest 101/101, tsc 0 error.

### 24 Des 2026 — Tahap 10r: Hasil SO dari Data Fisik + waktu "DAT terakhir"
Catatan User Fillian (22 Des): status diubah jadi Baik di /fisik, tetapi SO yang dibuka sesudahnya tidak otomatis B.
Bukan bug — sejak 10c hasil SO sengaja dimulai kosong. Fillian memilih opsi B: semua aset yang punya status Data Fisik
langsung berhasil status itu; Last Update tetap terlihat sehingga petugas tahu asalnya.
- `isiOtomatis()` (service SO, dipanggil saat SO dibuka & setiap halaman isi SO dibuka, dalam transaksi yang mengunci sesi):
  (1) baris `diisi_oleh = 'data fisik'` mengikuti status Data Fisik terkini; (2) M sistem tanpa alokasi dikosongkan;
  (3) aset dialokasikan → M sistem (menang atas "dari Data Fisik"); (4) baris kosong belum ditinjau + punya status
  Data Fisik → status itu (D ikut peminjam). Baris yang pernah diisi/dikosongkan petugas tidak disentuh.
- Selesai SO: baris "dari Data Fisik" yang tidak disentuh petugas TIDAK ditulis ke Data Fisik (tanpa riwayat SO), jadi
  Last Update tetap = kapan aset itu terakhir benar-benar dicek; tidak ikut aturan "dilewati"/konflik. KKSO cetak tetap
  kosong untuk aset ini (hanya ✓ M alokasi), jadi hitung manual tidak terpengaruh.
- Halaman isi SO: label "dari Data Fisik · update DD-MMM-YY" di baris; "Terakhir diisi" mengabaikan isian otomatis ini.
- Catatan User 21 Des (jam "DAT terakhir" kurang akurat): Sidebar kini memakai waktu upload DAT selesai
  (`dat_uploads.finished_at`, fallback `assets_raw.uploaded_at` untuk data impor V1) dan memuat ulang setelah upload
  DAT/LPP berhasil (`src/lib/freshness.ts`, event `smartwms:freshness`) — sebelumnya Sidebar baru berubah setelah pindah halaman.
[VERIFIKASI] Uji 17 skenario dari Data Fisik (B/R/H/D, kosong, prioritas M alokasi, ikut perubahan Fisik, aset baru diberi
status, isian petugas tidak ditimpa + konflik, dikosongkan tidak diisi ulang, stabil, alokasi dilepas, selesai tidak
menulis ulang & tanpa riwayat, konflik dilewati). Freshness = finished_at, Sidebar segar setelah event. Regresi:
konflik-fix 19/19, fix123 11/11, fisiksj 13/13, keterangan 9/9, hapus SO 9/9, M otomatis 9/9 (uji disesuaikan: aset
non-alokasi yang punya status kini terisi). Vitest 101/101, tsc 0 error, kredit utuh.

### 24 Des 2026 — Tahap 10s: AT Lebih berlanjut ke Data Fisik
Catatan User Fillian (22 Des): jenis & merk AT Lebih dibuat dropdown sesuai database (seperti input Surat Jalan);
setelah AT Lebih diinput tidak ada kelanjutannya. Keputusan Fillian: masuk halaman Fisik (bagian sendiri), ikut hitungan
fisik bertag AT Lebih; user bebas menghapusnya atau mengakuinya dengan kode aset CGA.
- Migrasi `0016_at_lebih_fisik`: `so_at_lebih.gudang`; tabel `fisik_at_lebih` (1 baris per unit; status aktif / diakui /
  dihapus; kode_asset unik untuk yang diakui; jejak siapa & kapan). Backfill AT Lebih dari SO yang sudah selesai.
- Input SO: Jenis & Merk = `<select>` dari master (`/api/sj/master/*`, hasil klasifikasi DAT); server menolak nilai di luar
  daftar dan menyamakan ejaan dengan master. SO "Semua gudang" wajib memilih gudang per AT Lebih.
- `selesaiSesi` → `salinAtLebihDariSO` (idempoten) di transaksi yang sama.
- `src/server/modules/fisik/at-lebih.ts` + `/api/fisik/at-lebih`: daftar, Akui (kode harus ada di DAT; konfirmasi bila
  kode sudah tercatat ada di gudang atau sedang dialokasikan; Data Fisik kode = kondisi & lokasi AT Lebih lewat
  `updateFisikTrx`, riwayat "AT Lebih <SO> diakui", ref nomor SO), Hapus (alasan), Kembalikan. `updateFisik` dipecah:
  inti `updateFisikTrx` bisa dipakai di transaksi lain (validasi sama).
- Halaman /fisik: bagian AT Lebih (tab Belum ditindaklanjuti / Diakui / Dihapus, cari). Ringkasan Data Fisik: "+ n AT
  Lebih" di judul & per gudang, kotak AT Lebih (per kondisi & gudang) dengan tautan tindak lanjut (dashboard → /fisik#at-lebih).
[VERIFIKASI] Uji 20 skenario (jenis/merk di luar daftar ditolak, gudang wajib, ejaan master, dropdown UI, selesai → per
unit, ringkasan, akui: luar DAT ditolak / konfirmasi kode Baik / aset Hilang ditemukan → status & lokasi + riwayat, 1 kode
1 AT Lebih, diakui tak bisa dihapus, UI hapus+alasan / kembalikan / akui+konfirmasi, ringkasan berkurang). Validasi Data
Fisik setelah refactor (D tanpa peminjam, kode luar DAT, panjang lokasi). Regresi: konflik-fix 19/19, fix123 11/11,
fisiksj 13/13, dari Data Fisik 17/17, keterangan 9/9, hapus SO 9/9, regresi10n 12/12 (migrasi ulang 0013–0016).
soapi.mjs / soselesai.mjs lama (10c) sudah tidak sesuai perilaku 10k/10q/10r & fixture → tidak dipakai lagi.
Vitest 101/101, tsc 0 error, kredit utuh.

### 24 Des 2026 — Tahap 10t: Kategori barang SJ × Rekap Alokasi + Filter kolom
Catatan User Fillian (24 Des): khawatir barang salah kategori saat membuat SJ (terkait filter kategori Rekap Alokasi);
minta filter per judul kolom (TUJUAN "T00A" + JENIS "CPU" → keduanya).
Bedah: kategori Rekap Alokasi dicari dari TEKS jenis item SJ yang harus sama persis dengan jenis DAT (hanya btrim). Celah:
(1) beda huruf/spasi ("Gun scanner") → tanpa kategori → item hilang dari tabel begitu filter kategori dipakai, tanpa
tanda apa pun; (2) jenis ketik bebas (allowCustom) / salah pilih jenis → kategori salah; (3) jenis yang tercatat di lebih
dari satu kategori → kategori terbanyak, walau kode asetnya jelas.
- `report.ts`: kategori item AT ber-kode yang masih di DAT = kategori_oracle kode itu (`kategori_sumber: "kode"`); selain
  itu dari jenis dengan kunci huruf besar + spasi rapi; tidak ketemu → "". Tambah `jenis_dat` & `jenis_beda` (jenis SJ ≠
  jenis kode di DAT).
- `src/lib/ejaan.ts` (+tes): `createSJ` / `updateSJFull` menyamakan ejaan jenis & merk dengan master sebelum disimpan
  (jenis baru tetap boleh, dirapikan spasinya).
- Form SJ keluar & penerimaan: tanda "Jenis baru — tanpa kategori" bila jenis di luar daftar DAT.
- Rekap Alokasi: chip kategori "Tanpa kategori n" (huruf "-"), review chip "Jenis ≠ DAT n", tanda "⚠ DAT: <jenis>" di
  kolom Jenis, tooltip jenis menyebut kategori & asalnya.
- Filter kolom (`src/lib/filterKolom.ts` + tes): tombol "Filter kolom" → baris kotak di bawah judul (Tanggal, No. SJ,
  Tujuan, Pembawa, Jenis, Merk, SN, Baru, Satuan, Keterangan, Status, Kode Aset). Langsung tersaring 250 ms setelah
  mengetik / Enter; DAN antar kolom, koma = ATAU, awalan "=" = sama persis, Esc = kosongkan; chip filter aktif + ✕;
  ikut Reset Filter, statistik & Export Excel.
[VERIFIKASI] Uji 16 skenario (ejaan disamakan, jenis baru boleh, kategori dari jenis / kosong / dari kode + jenis ≠ DAT,
chip Tanpa kategori & Jenis ≠ DAT, filter kolom DAN / live / chip / koma / = / Esc / ✕ / Reset). Tanda jenis baru di
form Buat & Penerimaan (edit). Regresi: konflik-fix 19/19, fix123 11/11, fisiksj 13/13, dari Data Fisik 17/17, AT Lebih
20/20. Uji UI lama draft/edit/kode.js gagal sama persis di kode sebelum perubahan (usang). Vitest 109/109, tsc 0 error.

### 24 Des 2026 — Tahap 10u: Live Stock — DAT vs Fisik, CGA3, pie per gudang
Catatan User Fillian (24 Des): perbandingan DAT vs Fisik + summary kondisi (hasil SO) di Live Stock, teks kartu CGA1/CGA2
terlalu kecil, tambah CGA3. Keputusan: CGA3 kartu terpisah (tidak ikut Total Stock / Tersedia / % pie); panel di detail
jenis; tambah pie kecil persentase CGA1/CGA2/CGA3 jenis aktif di ruang kosong.
- `reports/stock-live.ts`: baris CGA3 ikut dibaca tetapi hanya ke `cga3 / nonProdsusCga3 / prodsusCga3` (+ `totalCGA3`);
  per jenis `fisik` (status Data Fisik aset CGA1+CGA2, "belum" = belum dicek), `atLebih` (AT Lebih aktif CGA1/CGA2/tanpa
  gudang, kunci ejaan jenis), `terakhirDicek`; total `fisikTotal`, `atLebihTotal`. Angka lama (total, tersedia, %) tidak berubah.
- Halaman: kartu CGA1/CGA2/CGA3 berjajar, label 12–14 px & angka 22–32 px (CGA3 bergaris putus + "di luar stok");
  panel "DAT vs FISIK" (Data DAT · Ada di gudang · Selisih rinci · AT Lebih · bar kondisi warna Ringkasan Data Fisik ·
  % sudah dicek · terakhir dicek); pie kecil "Per gudang" di antara angka besar & LIVE STOCK (≥1536 px) atau versi ringkas
  di bawah nama jenis; ringkasan "ada di gudang + AT Lebih · CGA3 (di luar stok)" di baris info. Baris legend "x item dari
  total" dipindah ke tooltip pie besar. Layar sempit: kolom pie besar & ukuran nama jenis disesuaikan (sebelumnya nama
  jenis pecah per huruf di 1366 px).
[VERIFIKASI] Uji 10 (CGA3 terpisah, totalStock tetap, fisik per status = Data Fisik, jumlah = DAT, AT Lebih per jenis,
UI ada di gudang / kartu CGA3 / pie / header / auto-cycle). Tangkapan layar 1920×1080 (gelap, muat satu layar) & 1366×768
(terang). fix123 11/11; fix123ui & masukdat (Live Stock) konsisten. Vitest 109/109, tsc 0 error.

### 24 Des 2026 — Rekap Alokasi: tombol Filter kolom jadi ikon
Catatan User Fillian (24 Des 19.14): tombol cukup ikon filter, di kiri & sejajar tulisan "Menampilkan … item";
"Hapus filter kolom" dihilangkan; tombol dalam posisi aktif ditekan → filter kolom direset & tombol nonaktif.
- Ikon 28 px di baris info hasil (kiri "Menampilkan…"), angka jumlah filter aktif di pojok ikon; chip filter aktif (✕
  per kolom) ikut di baris yang sama; petunjuk cara isi hanya tampil saat kotak terbuka & belum ada filter.
- Aktif = kotak filter terbuka atau ada filter. Klik saat aktif → semua filter kolom dikosongkan + kotak ditutup.
[VERIFIKASI] rekapkat.js 21/21 (termasuk ikon sejajar di kiri, angka di ikon, tanpa "Hapus filter kolom", klik aktif →
reset & tutup, dibuka lagi kosong). tsc 0 error.

### 24 Des 2026 — Monitoring DAT: filter per kolom (judul tabel)
Permintaan Fillian (24 Des 19.47): mekanisme filter header Rekap Alokasi juga di /monitoring.
- `src/lib/monitoringFilter.ts`: `MonitoringFilters.kolom` + `KOLOM_MON` (Kat., Jenis, Merk, CGA, Kode Aset, Kode Tujuan
  [kode atau nama toko], Deskripsi, Invoice No., Tgl Dokumen, Catatan, Fisik, Lokasi, Last Update [DD-MMM-YY]) diterapkan
  di `filterAssets` dengan `cocokSemua` (DAN antar kolom, koma = ATAU, "=" sama persis) → layar, Export Excel, dan
  Export PDF (server `dat-summary` kini juga membaca tanggal_dokumen & updated_at; body `kolom` divalidasi zod) identik.
  `describeFilters` ikut menyebut filter kolom (judul PDF / nama file).
- Halaman: ikon filter di kiri "Menampilkan … aset" (angka filter aktif di pojok), chip per kolom dengan ✕, baris kotak
  di bawah judul kolom (Fisik = dropdown status), klik ikon saat aktif = reset & tutup, ikut Reset Filter. Kolom angka
  (Qty, Perolehan, Tercatat) tanpa kotak.
[VERIFIKASI] monitoringFilter.test.ts +2 (DAN / = / koma / fisik / tujuan / last update); monkolom.js 11/11 (ikon sejajar,
live, DAN, PDF 200 + kolom asing 400, Excel, dropdown Fisik, reset via ikon, "=" kode, Reset Filter). Regresi monfisik /
monchip / fix123 OK; note.js gagal sama di kode lama (fixture). Vitest 111/111, tsc 0 error.

### 24 Des 2026 — Filter kolom selalu menyala (Monitoring DAT & Rekap Alokasi)
Catatan User Fillian (24 Des 22.43): hilangkan tulisan petunjuk; tombol filter header default menyala, diklik = reset filter
lalu tetap menyala.
- Kedua halaman: baris kotak filter di bawah judul kolom selalu tampil (`kolomBuka` default true); klik ikon = kosongkan
  semua filter kolom, kotak & ikon tetap menyala. Petunjuk cara isi dipindah ke tooltip ikon.
[VERIFIKASI] monkolom.js 12/12, rekapkat.js 21/21 (default tampil & menyala, tanpa petunjuk, klik = reset tetap menyala).
Vitest 111/111, tsc 0 error.

### 25 Des 2026 — Tahap 11a: Master Pembawa (otomatisasi SJ Web Tracking, tahap 1)
Fillian mengirim langkah membuat SJ di Web Tracking (WT) + HAR (tersanitasi, tanpa cookie) + simpanan halaman WT.
Keputusan: semi-otomatis (lihat ROADMAP 11). Jawaban Fillian: tujuan non-toko dipilih langsung dari daftar "Dikirim
ke" (termasuk CGA2/CGA3); "TOKO TERLAMPIR" tidak bisa dipakai otomatis (toko hanya di keterangan); departemen di luar
daftar WT → GA; NIK tidak diketahui → 0; pembawa dari dropdown master tetapi tetap boleh bebas.
Temuan HAR: WT = ASP.NET WebForms + UpdatePanel. Field: ddltipe (MTSI = Mutasi Aktiva), ddldikirimdari (05 GA, 10 CGA1,
11 CGA2, 12 CGA3, 21 GA_TAMPUNG), txtsn + btncari → modal datagrid (checkbox) + btnpilih, listalat$ctlNN$sjketer
(keterangan per item), ddldikirimke (03 TOKO, ±237 opsi), combobox toko ctoko2 (±845, TextBox + HiddenField),
ddldibawaoleh (saat TOKO: 01 EDP, 02 AS, 03 TOKO, 05 GA, 07 ACL), txtnik, txtnama, btnsimpan. Setelah Submit halaman
memuat iframe reportsTemp/SJ-000576-GA-G801-XII-2026.pdf → nomor SJ WT bisa ditangkap. Daftar opsi/toko WT tidak
disimpan di repo (repo publik) — dibaca dari halaman WT saat bookmarklet jalan.
- Migrasi `0017_pembawa` (nama, departemen, NIK angka default 0, aktif; unik dept+nama tanpa beda huruf) + seed dari
  pembawa SJ keluar lama ("GA - KHAKIM" → GA / KHAKIM, tanpa " - " → GA).
- `src/lib/webTracking.ts` (+tes): kode WT, `wtDibawaOleh` (di luar EDP/AS/TOKO/GA/ACL → GA), `wtDikirimDari` (satu CGA →
  CGA itu, campuran → GA), parse/format pembawa, NIK & nama untuk WT. Maks 20 item per SJ WT.
- `/api/sj/pembawa` + halaman Master Pembawa (tambah/ubah/hapus, kolom "WT: Dibawa Oleh", jumlah dipakai SJ, peringatan
  nama berangka). Menu Surat Jalan Manual → Master Pembawa. Form Buat SJ: saran pembawa (datalist) + tautan kelola master;
  teks pembawa di SJ tetap "DEPT - NAMA".
[VERIFIKASI] pembawa.js 13/13 (seed, WT DEV→GA, NIK huruf ditolak, duplikat ditolak, UI tambah/ubah/hapus, peringatan
angka, saran di Buat SJ, ketik bebas, menu aktif). webTracking.test.ts 4. Regresi fix123 11/11, konflik-fix 19/19,
regresi10n 12/12 (migrasi ulang 0013–0017), rekapkat 21/21, sidebar2 OK. Vitest 115/115, tsc 0 error.

### 25 Des 2026 — Tahap 11b: Antrian SJ Web Tracking
- Migrasi `0018_sj_wt`: `surat_jalan_items.wt_nomor / wt_at / wt_by / wt_tujuan` (+ indeks wt_nomor).
- `src/lib/antrianWT.ts` (+tes): `kelompokkanAntrian` — item SJ keluar (bukan draft/arsip) barang AT ber-kode yang belum
  Mutasi WT → paket per tujuan efektif + pembawa, urut kode, dipotong 20; Dikirim Dari dari lokasi LPP WT (saldo > 0),
  cadangan DAT, campuran → GA; Dikirim ke: kode non-toko (EDP/AS/HO/GA/ACL/VIRTUAL/CGA1-3/AREAn/Gnnn[DL]) langsung,
  selain itu TOKO + kode toko (perkiraan — bookmarklet 11c memastikan dari daftar WT); pembawa dicocokkan ke Master
  Pembawa (NIK; belum terdaftar → 0 + peringatan); peringatan nama berangka & kode tidak di LPP WT. SJ "TOKO TERLAMPIR"
  (kode tujuan TOKO) → daftar "perlu tujuan" dengan saran kode toko dari keterangan ("… / TK52 - KRASAK"). `normalisasiNomorWT`
  menerima "SJ-000575/GA/G801/XII/2026" maupun nama PDF "SJ-000576-GA-G801-XII-2026.pdf".
- `src/server/modules/sj/antrian-wt.ts` + `/api/sj/antrian-wt` (GET, POST catat / tujuan / batal): catat = transaksi +
  FOR UPDATE, tolak item yang sudah bernomor lain / total > 20 per nomor, set Mutasi WT; batal = item kembali ke antrian.
- Rekap Alokasi: lepas centang Mutasi WT ikut melepas nomor SJ WT; nomor tampil sebagai tooltip kolom Mutasi WT.
- Halaman `/sj/antrian-wt` (menu Surat Jalan Manual → Antrian SJ Web Tracking): tab Antrian / Sudah dibuat, kartu paket
  (isian WT urut seperti form WT, tabel kode + lokasi WT + SJ asal, Salin kode aset, Catat nomor), panel perlu tujuan
  ("Pakai semua isian"), riwayat + Batalkan.
[VERIFIKASI] antrianwt.js 16/16 (draft tidak ikut, campuran → GA, TOKO→kode, pembawa master, G028DL langsung + DEV→GA +
peringatan LPP, perlu tujuan + saran, UI isian, pakai semua isian, nomor tidak valid, catat dari nama PDF + Mutasi WT,
tolak nomor ganda, tooltip Rekap, riwayat, batalkan, lepas centang Rekap). antrianWT.test.ts 3. Regresi fix123 11/11,
konflik-fix 19/19, fisiksj 13/13, regresi10n 12/12 (migrasi ulang s.d. 0018), rekapkat 21/21; pembawa.js 12/13 (cek
"dipakai SJ" butuh SJ fixture yang sudah dihapus uji lain). Vitest 118/118, tsc 0 error.

### 25 Des 2026 — Tahap 11c: Bookmarklet pengisi form Web Tracking (+ Master Pembawa dikosongkan)
Permintaan Fillian: data pembawa dikosongkan & mulai dari awal (isi awal 0017 banyak dobel); lanjut tahap 3.
- Migrasi `0019_wt_tugas`: hapus pembawa `created_by = 'migrasi'` (yang ditambah manual tetap; SJ tidak terpengaruh
  karena pembawa di SJ teks sendiri) + tabel `wt_tugas` (token acak 192-bit, payload isian, kedaluwarsa 2 jam).
- `src/server/modules/sj/wt-tugas.ts`: `siapkanTugasWT(paket_key)` (paket dihitung ulang dari antrian; berubah → 409),
  `bacaTugasWT`. `POST /api/sj/antrian-wt { aksi: "siapkan" }`; GET antrian ikut mengirim `wt_url` (env `WT_URL`,
  bawaan http://172.24.16.160:8942/suratjalan).
- `GET /api/wt/paket?token&cb` — JSONP publik (proxy) untuk halaman WT (beda origin, tanpa cookie); cb divalidasi.
- `public/wt/smartwms-wt.js` (publik di proxy via prefiks /wt/): token dari `window.name` ("smartwms-wt:<token>",
  dipasang tombol "Isi di Web Tracking") atau ditempel manual; buka form /suratjalan di iframe (origin sama, WT tidak
  mengirim X-Frame-Options) → isi berurutan dengan menunggu postback async (PageRequestManager endRequest) atau penuh
  (load iframe): Tipe MTSI → Dikirim Dari → kode aset (cari kosong lalu centang sekaligus; sisanya per kode) → Dikirim ke
  (kode tujuan yang ada persis di daftar dipilih langsung, mis. R7AP/G028DL; selain itu TOKO + combobox toko: TextBox +
  HiddenField = indeks <li>) → Dibawa Oleh → NIK & Nama. Submit tidak ditekan (disorot oranye). alert() WT di bingkai
  dicatat ke bar. Setelah Submit, nomor SJ WT dibaca dari reportsTemp/SJ-…pdf → tombol Salin nomor.
- Halaman Antrian SJ WT: panel pasang bookmarklet (seret ke bookmark bar; href javascript: dipasang lewat ref karena React
  memblokirnya), tombol "Isi di Web Tracking ↗" (jendela dibuka saat klik agar tidak diblokir, lalu diberi nama & alamat),
  "Salin kode paket" untuk buka manual.
[VERIFIKASI] Tiruan halaman WT (e2e/wtmock: WebForms-like, UpdatePanel async, modal datagrid, combobox toko, Submit →
iframe PDF). wtisi.js 23/23: migrasi 0019, bookmarklet, tab baru + window.name, terisi 3/3 (GA campuran, TOKO→T7LO indeks
1, GA, NIK/nama master), Submit tidak otomatis, nomor SJ-000577/GA/G801/XII/2026 terbaca, WT menerima isian lengkap,
buka manual + tempel kode, kode tidak ketemu dilaporkan, G028DL langsung + CGA1, DEV→GA + NIK 0 + nama tanpa angka,
R7AP langsung, token salah, Tutup, klik 2x, kedaluwarsa, cb tidak valid. Regresi antrianwt 16/16, pembawa 13/13 (fixture
disesuaikan: tidak ada isi awal lagi), fix123 11/11, konflik-fix 19/19, regresi10n 12/12. Vitest 118/118, tsc 0 error.
Belum diuji di Web Tracking asli (tidak terjangkau dari sandbox).

### 25 Des 2026 — Tahap 11d: nomor SJ Web Tracking tercatat otomatis
- Migrasi `0020_wt_tugas_selesai`: `wt_tugas.nomor`, `selesai_at`.
- `selesaiTugasWT(token, nomor)` (wt-tugas.ts): token sah & ≤ 12 jam sejak tiket dibuat, nomor dinormalisasi, tiket yang
  sudah mencatat nomor lain ditolak (409), nomor sama idempoten → `catatNomorWT(item_ids, nomor, "<user> (otomatis WT)")`.
- `GET /api/wt/selesai?token&nomor&cb` — JSONP publik (proxy), membalas { nomor, jumlah } / { error }.
- Bookmarklet: setelah nomor terbaca dari reportsTemp/SJ-…pdf → catat ke SmartWMS; berhasil → "dibuat & tercatat (n item,
  Mutasi WT tercentang)"; gagal → alasan + tombol Salin nomor untuk catat manual.
- Antrian SJ WT memuat ulang saat tab kembali aktif (visibilitychange); langkah 4 panel bookmarklet diperbarui.
[VERIFIKASI] wtisi.js 28/28 (+ tercatat otomatis, DB 3 item bernomor + Mutasi WT + wt_by "(otomatis WT)", idempoten,
nomor lain ditolak, format salah ditolak, paket pindah ke Sudah dibuat). Regresi antrianwt 16/16, pembawa 13/13, fix123
11/11, konflik-fix 19/19, regresi10n 12/12 (s.d. 0020). Vitest 118/118, tsc 0 error, API lain tetap 401 tanpa login.

### 25 Des 2026 — Tahap 11e: saran kode aset Meja Mutasi v2
- Permintaan: pemilihan kode aset otomatis harus meniru cara user (baru CGA1 tapi bisa CGA2 dan user harus tahu, jenis
  sama, SN dulu, lalu kode terlama, fisik Baik diutamakan tapi R/S bisa saja sudah selesai service).
- `src/lib/mutasiSaran.ts` ditulis ulang: `PoolAsset.fisik`, `bebas` tidak lagi memuat syarat fisik. SN cocok → aset itu
  dari CGA1/CGA2 walau Rusak/Service (tanda `fisik_cek`). Sejenis: urut fisik tersedia > gudang sesuai > merk sama >
  Baik > kode terkecil; gudang lain (tanda `gudang_lain`), merk lain (`merk_beda`), Rusak/Service paling akhir
  (`fisik_cek`); Hilang/Dipinjam/Mutasi & CGA3 tidak pernah. Saran membawa `gudang`, `fisik`, `tanda`, `jumlah_kandidat`,
  catatan alasan ("PC CGA1 (sesuai: baru) · fisik belum dicek · kode terlama dari 5 pilihan").
- `meja.ts`: status fisik dikirim ke saran & info aset; stok bebas tetap hanya fisik tersedia; Cari aset menandai R/S tidak bebas.
- `/sj/mutasi`: badge gudang (warna CGA) + fisik, peringatan per item, ringkasan "Perlu dicek sebelum diterapkan",
  banner kekurangan per jenis + baru/bekas, panel lipat "Cara SmartWMS memilih kode aset"; kandidat datalist memuat gudang & fisik.
[VERIFIKASI] Vitest 122/122 (mutasiSaran 10: + gudang lain, urutan fisik, urutan prioritas lengkap, SN+Rusak/CGA3).
E2E meja11e.js 19/19 (6 PC + 1 printer: CGA1 belum dicek, merk beda, fallback CGA2, SN+Service, Rusak terakhir,
Hilang/Mutasi kosong, badge/peringatan/ringkasan/penjelasan). Regresi fix123 11/11, konflik-fix 19/19, antrianwt 16/16,
fisiksj 13/13. tsc 0 error.

### 25 Des 2026 — Tahap 11e revisi: tanpa centang otomatis
- Permintaan Fillian: saran kode jangan langsung tercentang (hindari "asal klik Terapkan" → semua kode ikut diterapkan).
- `/sj/mutasi`: saran hanya mengisi kolom kode; semua checkbox kosong saat dimuat; tombol "Centang semua yang ber-kode"
  dihapus; mengganti kode (ketik / Cari aset…) melepas centang item itu sehingga harus dicek ulang; info "n dicentang".
[VERIFIKASI] meja11e.js 25/25 (+ 0 tercentang saat dimuat, tombol Terapkan nonaktif, centang manual → 1, ganti kode →
centang lepas, kode kosong → checkbox nonaktif). tsc 0 error.

### 25 Des 2026 — Tahap 11f: pengaman SJ Web Tracking dobel + catatan SJ WT permanen
- Catatan Fillian: SJ WT dobel terjadi bila Submit diklik berkali-kali saat loading (tiap klik = SJ baru, nomor beda,
  kode sama; hanya 1 yang bisa di-BTB) atau halaman di-refresh saat loading. Penghapusan SJ WT lewat pengajuan ke HO.
  Dua user di paket berbeda aman; kode yang sudah di SJ WT berstatus Intransit sehingga tidak muncul lagi di Daftar List Alat.
- Bookmarklet (`public/wt/smartwms-wt.js`): penjaga klik/submit (capture) di bingkai WT — klik Submit pertama diteruskan,
  klik berikutnya / Enter diblokir dengan pesan; tirai "Web Tracking sedang membuat SJ… (n dtk) — jangan klik Submit lagi /
  refresh"; `beforeunload` selama proses; nomor dipantau tiap detik (+ endRequest UpdatePanel); WT menjawab tanpa nomor →
  tetap terkunci, tombol "Buka kunci Submit" (konfirmasi: pastikan SJ belum terbentuk); setelah nomor → Submit diblokir
  permanen; paket yang sudah bernomor tidak dibuka lagi; Submit selagi SmartWMS masih mengisi form ditahan.
- Migrasi `0021_wt_submit`: `wt_tugas.submit_at`, `submit_n`. `GET /api/wt/submit` (JSONP publik, token tiket) dicatat saat
  Submit ditekan. `submitTertunda(item_ids)` → Antrian SJ WT menandai paket "⚠ Submit sudah ditekan … cek daftar SJ WT dulu"
  + konfirmasi sebelum "Isi di Web Tracking"; bookmarklet tiket baru juga meminta konfirmasi. Tiket disimpan 7 hari.
- Tombol "Batalkan" di tab Sudah dibuat + aksi API `batal` dihapus. Item ber-nomor SJ WT terkunci: Rekap (lepas Mutasi WT
  → 409, ganti kode → 409, sel WT 🔒, centang Keduanya tidak bisa dilepas), Edit SJ (ganti kode / lepas AT / buang item →
  409), Hapus SJ → 409 (DELETE kini meneruskan pesan SJError).
[VERIFIKASI] wtdobel.js 27/27 (mock WT menahan Submit 4 dtk: 5 klik + requestSubmit → 1 Submit sampai WT, beforeunload,
submit_n tercatat, nomor tercatat, Submit setelahnya diblokir, token sama → "sudah tercatat"; jawaban tanpa nomor →
terkunci, peringatan Antrian + konfirmasi, bookmarklet tiket baru konfirmasi, buka kunci → Submit kedua tercatat; kunci
Rekap/Edit/Hapus SJ, edit biasa & Mutasi Oracle tetap boleh). Regresi wtisi 28/28, antrianwt 17/17, pembawa 13/13,
fix123 11/11, konflik-fix 19/19, regresi10n 12/12 (s.d. 0021), meja11e 25/25. Vitest 122/122, tsc 0 error.

### 25 Des 2026 — Tahap 11g: bug saran Gun Scanner di Meja Mutasi
- Laporan Fillian: Gun Scanner baru (merk Honeywell, tanpa SN) disarankan dari CGA2 merk lain ("Baru diambil dari CGA2 —
  CGA1 habis" + "Merk Honeywell tidak ada"), padahal Gun Scanner CGA1 & Honeywell CGA1/CGA2 masih banyak.
- Akar masalah (direproduksi): buildSaran membagi aset item per item urut SJ terlama, dan tiap item mengambil aset terbaik
  MENURUT DIRINYA. Item tua tanpa merk mengambil kode terkecil (bisa Honeywell CGA1); item bekas yang CGA2-nya habis
  mengambil CGA1. Item baru Honeywell yang datang belakangan tinggal kebagian sisa. Contoh: 3 item tua tanpa merk + 1 item
  Honeywell, CGA1 = Zebra, Zebra, Honeywell → versi 11e: Honeywell dapat CGA2 Zebra; versi 11g: Honeywell dapat CGA1 Honeywell.
- `mutasiSaran.ts`: pembagian bertingkat (8 tingkat = fisik tersedia × gudang sesuai × merk sama) untuk seluruh antrean;
  dalam satu tingkat item ber-merk didahulukan lalu SJ terlama; di dalam tingkat Baik > kode terkecil. Kandidat = aset yang
  masih bebas setelah semua item kebagian. Jenis/merk dibandingkan tanpa beda huruf/spasi/tanda baca. `PoolAsset.ket`
  (alasan tidak bebas). `diagnosa()` → status tiap aset sejenis (saran / bisa dipakai / item lain / tidak bebas / fisik /
  CGA3 / bukan CGA) + aset yang deskripsinya mirip tapi jenis DAT beda.
- `meja.ts`: `hitungSaran()` dipakai bersama; `diagnosaItem()`; `GET /api/mutasi?diagnosa=<item_id>`.
- `/sj/mutasi`: tombol "Kenapa kode ini?" → modal ringkasan per gudang (+ merk diminta), peringatan jenis DAT beda,
  tabel aset + status + tombol Pakai untuk aset yang bisa dipakai; panel "Cara SmartWMS memilih" diperbarui.
[VERIFIKASI] Vitest 126/126 (mutasiSaran 14: + merk tidak dicuri item tanpa merk, CGA1 tidak dicuri item bekas, ejaan
spasi/tanda baca, diagnosa). E2E meja11g.js 11/11 (skenario Gun Scanner + modal), meja11e 25/25, fix123 11/11,
konflik-fix 19/19. tsc 0 error.

### 25 Des 2026 — Tahap 11h: keterangan SJ ke Web Tracking
- Permintaan Fillian: keterangan item SJ SmartWMS ikut diisi ke kolom keterangan WT — (a) apa adanya, kosong dibiarkan
  kosong, batas WT tidak diketahui.
- Rekaman jaringan: tiap baris `bodyx_listalat` punya `<input name="ctl00$bodyx$listalat$ctlNN$sjketer">` tanpa maxlength &
  tanpa postback (sel terakhir; sel ke-2 = kode).
- `keteranganWT()` (webTracking.ts): satu baris, spasi dirapikan, "<" ">" dibuang dan "&#" dipisah (request validation
  ASP.NET), dipotong di `WT_KETERANGAN_MAKS` = 100. Payload tiket: `keterangan[]` (sejajar `kode`) + `keterangan_terpotong`.
- Bookmarklet: `isiKeterangan()` setelah Dibawa Oleh/NIK/Nama (paling akhir, tidak tertimpa postback); bar menyebut
  "n keterangan" dan memperingatkan yang dipotong. Antrian SJ WT: baris "Keterangan / baris" di Isian WT + "Ket:" per item.
[VERIFIKASI] wtisi.js 31/31 (+ keterangan masuk WT apa adanya/dirapikan, kosong tetap kosong, 120 karakter → 100 +
peringatan, bar "1 keterangan"), wtdobel 27/27, antrianwt 17/17. Vitest 129/129, tsc 0 error.

### 25 Des 2026 — Tahap 12a: CSV TEMPLATE_ASSIGNMENT Oracle dari Meja Mutasi
- Konteks: Oracle R12 Forms (Avant Browser + Java) → bookmarklet tidak mungkin; robot / AutoHotkey kemungkinan tidak
  diizinkan. Fillian menunjukkan jalur resmi: upload CSV TEMPLATE_ASSIGNMENT (banyak kode, tujuan berbeda, sekaligus);
  siapa pun admin GA boleh, ada log; nama file `TEMP_ASSIGNMENT_SMG_YYYYMMDD.csv` tetap sama dalam sehari dan setiap
  upload diproses sebagai pengajuan baru.
- Format (contoh + "buat_claude.xlsx"): `SERIAL_NUMBER,NEW_TOKO,NEW_DEPT,NEW_SUB_DEPT`, koma tanpa kutip, tanpa BOM, CRLF,
  baris terakhir tanpa enter. Default 0000 / 000000 / 00000000; toko ATAU dept (yang lain default); NEW_SUB_DEPT = sub-coce.
- `src/lib/oracleAssignment.ts` (+test): petakanTujuan (4 karakter → toko; CGA1-3/GA/HRD/G### → dept pasti; EDP/AS/HO/
  ACL/AREA/G###XX/lainnya ≤ 6 → dept "cek"; TOKO/kosong → perlu isi), subDeptDariDAT, cekBaris, buatCSV, namaFileAssignment
  (tanggal WIB, cabang dari env ORACLE_CABANG, bawaan SMG). Daftar sub-coce diambil dari DAT (tidak di-hardcode).
- Migrasi `0022_oracle_ekspor`: oracle_ekspor (nama_file, isi CSV, jumlah, status aktif/batal, dibuat/batal oleh) +
  oracle_ekspor_item (item, kode, isian). `src/server/modules/mutasi/oracle-ekspor.ts`: petaOracle, daftarSubCoce,
  buatEkspor (validasi + FOR UPDATE: barang AT SJ keluar, kode sama, belum diekspor/dicentang, masih di DAT; lalu Mutasi
  Oracle tercentang), riwayatEkspor (status item: dimutasi = kode hilang dari DAT; masih_di_cga = ada DAT selesai setelah
  file dibuat; menunggu_dat; dilepas), isiEkspor, batalEkspor (lepas centang item yang masih di DAT).
- `GET/POST /api/mutasi/oracle` (+ `?unduh=`); `/api/mutasi` membawa usulan `oracle` per item siap + `sub_coce`.
- UI `src/components/mutasi/OracleEkspor.tsx` menggantikan isi tab "Siap mutasi Oracle": pilih manual, isian NEW_TOKO /
  NEW_DEPT / NEW_SUB_DEPT bisa diubah (mengubah melepas pilihan), peringatan "cek" & galat per item, tombol Oracle ✓
  manual tetap ada, riwayat file (unduh lagi dengan peringatan, batal "belum diupload", rincian status per kode).
[VERIFIKASI] Vitest 134/134 (oracleAssignment 5). E2E oracle12a.js 25/25 (pemetaan toko/TOKO TERLAMPIR/CGA3/EDP, sub-coce,
validasi, unduh CSV byte-per-byte, centang Oracle, ekspor ulang ditolak, unduh ulang, status setelah DAT, batal,
ekspor lagi setelah batal). Regresi meja11e 25/25, meja11g 11/11, fix123 11/11, konflik-fix 19/19, regresi10n 12/12
(s.d. 0022), antrianwt 17/17. tsc 0 error.

### 25 Des 2026 — Tahap 12b: revisi uji coba CSV Oracle
- Uji coba Fillian: (1) Sub Coce harus langsung menampilkan pilihan saat diklik (datalist bawaan menyembunyikan semua
  karena isi default "00000000"); (2) label diganti Toko Tujuan / Dept Tujuan / Sub Coce; (3) kolom yang terisi dua-duanya
  jadi merah; (4) baris disorot saat hover supaya tidak salah mengedit baris lain.
- Catatan Oracle: kode yang sama di pengajuan berikutnya tidak ditolak — lokasi terakhir yang diproses yang berlaku.
- `SubCoceInput.tsx` (combobox: buka = semua pilihan, ketik = saring, panah/Enter/Esc, kode bebas tetap boleh);
  `daftarSubCoce()` → { kode, sumber: DAT | pernah dipakai }. `kolomSalah()` mewarnai kolom (aria-invalid).
  Baris Meja Mutasi (kedua tab): hover:bg-panel + focus-within (latar + garis kiri aksen).
- `buatEkspor`: kode yang masih ada di file aktif (belum dikembalikan) ditolak dari item mana pun. Migrasi
  `0023_oracle_ekspor_ulang` (diulang_at/oleh) + `ulangEkspor()` / aksi API `ulang` / tombol "Kembalikan yang masih di
  CGA" (hanya setelah ada DAT selesai sesudah file dibuat): centang Mutasi Oracle dilepas, status item "Kembali ke antrean".
[VERIFIKASI] oracle12a.js 36/36 (+ kolom merah, hover, combobox semua pilihan/pilih/saring, kembalikan ditolak sebelum
DAT, kembalikan setelah DAT, jejak diulang, ekspor ulang). Regresi meja11e 25/25, meja11g 11/11, fix123 11/11,
konflik-fix 19/19, regresi10n 12/12 (s.d. 0023). Vitest 134/134, tsc 0 error.

### 25 Des 2026 — Tahap 12c: tebakan Sub Coce untuk CSV Oracle
- Catatan Fillian: dalam 1 SJ hanya sebagian item ber-sub-coce (mis. 3 sarana Point Cafe = PCAFE, sisanya default); 1 jenis
  bisa beberapa sub-coce (Meja Display D1: GRILLFOOD/SAYB/STEAMED/default/SRNPNJ; Mesin Penyegel Gelas: PCAFE/YCGOLD;
  Mesin Kopi PC = PCAFE; Mesin Kopi YCG = YCGOLD/YCOFFEE); toko biasanya hanya satu merek kopi (PCAFE atau YCGOLD);
  sub-coce aset bisa diubah kapan saja; mengisi sub-coce di SJ memberatkan; data aturan lengkap belum ada.
- `src/lib/subCoce.ts` (+test 7): subDariKeterangan (alias merek/produk + kode sub-coce dikenal sebagai kata utuh),
  bangunStatJenis, tebakSubCoce — keterangan → statistik jenis pasti (1 sub-coce, ≥ 3 data) → jenis umumnya default →
  teman satu SJ yang pasti → riwayat toko → wajib pilih; jenis tanpa data → default.
- `oracle-ekspor.ts`: konteksSubCoce() (statistik DAT + riwayat CSV ×2, riwayat toko terbaru, kode dikenal); petaOracle
  kini menerima sj_id/jenis/keterangan dan mengembalikan sub, sub_sumber, sub_info, sub_opsi, sub_wajib (+ sub_dat info).
  Catatan: 12a/12b mengisi Sub Coce dari sub-coce DAT per kode — dihentikan karena sub-coce bisa sudah berubah.
- UI: baris "Sub Coce: X · sumber" + chip pilihan cepat; wajib pilih → kotak merah & tidak bisa dicentang; pilihan user
  ditampilkan "Sub Coce dipilih"; penjelasan urutan tebakan di atas daftar.
[VERIFIKASI] Vitest 141/141. E2E subcoce12c.js 11/11 (Mesin Kopi PC → PCAFE, penyegel ikut SJ, wajib pilih ke TU46, chip
YCGOLD → CSV, keterangan Yummy Coffee Gold → YCGOLD, riwayat toko TU46 → YCGOLD), oracle12a 37/37, meja11e 25/25,
meja11g 11/11, fix123 11/11, konflik-fix 19/19. tsc 0 error.

### 25 Des 2026 — Tahap 12d: validasi Mutasi Oracle oleh upload DAT
- Temuan Fillian: log TEMPLATE_ASSIGNMENT Oracle (hanya bisa disalin) tidak akurat — 6 kode diajukan, log menulis 3 sukses
  & "4 data berhasil diupdate", cek manual 4 berhasil. Usulan Fillian: validasi lewat centang Rekap Alokasi + DAT — sudah
  tidak di CGA → ✓ Dimutasi, masih di CGA → centang dilepas. DAT selalu diupload segera setelah ditarik (awal hari,
  istirahat, akhir hari), jadi risiko DAT basi kecil; tetap diberi jeda 1 jam.
- `validasi-oracle.ts` → `validasiOracleSetelahDAT()` dipanggil di transaksi `commitDATUpload` setelah assets_raw diganti
  (ikut batal bila commit gagal — datatomic tetap utuh). Kriteria lepas: SJ keluar bukan draft, AT, centang Oracle,
  mutasi_oracle_at ≤ mulai upload − 1 jam, item = transaksi SJ terakhir kode itu, kode masih di DAT. Hasil: dicek,
  dimutasi (dicentang sejak DAT sebelumnya & hilang dari DAT), dilepas[], ditunda → `dat_uploads.ringkasan.oracle`.
- Migrasi `0024_oracle_dilepas` (surat_jalan_items.oracle_dilepas_at/ket); dibersihkan saat dicentang lagi (CSV / Rekap).
  oracle_ekspor_item aktif ditandai diulang "otomatis (DAT, user)".
- UI: ringkasan "Validasi Mutasi Oracle" di hasil upload DAT; banner DAT terakhir + baris "↩ Masih di CGA menurut DAT …"
  di tab Siap mutasi Oracle; riwayat file: "Kembali ke antrean (otomatis, DAT)", jumlah kembali ke antrean, tombol
  Batalkan hanya bila masih ada item menunggu DAT / masih di CGA. Urutan pilihan Sub Coce yang seri kini alfabetis.
[VERIFIKASI] E2E oracle12d.mjs 14/14 (dilepas / dimutasi / ditunda < 1 jam / SJ masuk sesudahnya tidak disentuh / tanpa
waktu centang tidak disentuh / file CSV diulang otomatis / Meja & riwayat & banner / centang lagi membersihkan). Regresi
oracle12a 37/37, subcoce12c 11/11, meja11e 25/25, meja11g 11/11, fix123 11/11, konflik-fix 19/19, antrianwt 17/17,
regresi10n 12/12 (s.d. 0024), datatomic (DAT tetap utuh saat commit gagal). datapi 17/27 sama dengan sebelum perubahan
(fixture uji lama, bukan regresi). Vitest 141/141, tsc 0 error.

### 25 Des 2026 — Tahap 13a: Audit & Simulasi Classification
- Pertanyaan Fillian: apakah classification sudah optimal / ada celah teknis, workflow, atau yang bisa mengacaukan data.
- Uji langsung mesin v1 (src/lib/classifier.ts): "MESIN KOPI PC WMF" → PC (aturan PC lebih tua menang);
  "MEJA DISPLAY D1 120CM" → MEJA; "PRINTER(EPSON) L3110" & "PRINTER_EPSON" → Unknown; "GUN SCANNER HONEYWELL1450G"
  → merk Unknown. Dari kode: urutan created_at lalu id (uuid acak bila created_at kembar); nilai disimpan apa adanya
  (ejaan ganda); reclassify hanya baris Unknown; aturan bisa diubah semua admin tanpa riwayat.
- `src/lib/classifierV2.ts` (calon, BELUM dipakai upload DAT): siapkanRules (urut kata terbanyak → keyword terpanjang
  → terlama → A–Z; nilai dikanonikkan ke ejaan aturan terlama; merk ≥ 4 huruf cocok di awal kata diikuti angka),
  normalizeTextV2 (semua non-alfanumerik = spasi), classifyAssetV2.
- `src/lib/auditKlasifikasi.ts`: waktu kembar, keyword sama nilai beda, ejaan ganda (+ jumlah aset), aturan spesifik
  tertutup aturan umum lebih tua (+ aset terdampak), basi (v1 dengan aturan sekarang vs tersimpan), simulasi v1 vs v2
  (perubahan dikelompokkan dari → ke + 5 contoh, Unknown v1 vs v2). 6.000 aset × 600 aturan ≈ 1 dtk.
- `GET /api/classification/audit` (requireUser, hanya membaca) + tab "Audit & Simulasi" di /review
  (`AuditKlasifikasiTab.tsx`).
[VERIFIKASI] Vitest 146/146 (classifierV2 5). E2E klas13a.mjs 13/13 (simulasi mesin kopi/PRINTER(EPSON)/HONEYWELL1450G,
tertutup, ejaan ganda, waktu kembar, basi, UI, data & aturan tidak berubah). tsc 0 error.

### 25 Des 2026 — Tahap 13b: prioritas aturan, suku cadang, pratinjau dampak
- Hasil 13a di data kantor (Fillian): simulasi v2 mengubah 42 aset dan semuanya salah — deskripsi memuat nama suku
  cadang + nama barang induk ("PENGGANTIAN KOMPRESSOR COOLER 2 PINTU") dan yang benar suku cadangnya; "LCD MONITOR
  ZYREX 15 INCH" memang LCD Monitor 15". Bagian audit lain 0, Unknown 27 → 27 → mesin v1 sudah tepat; v2 dihapus
  (src/lib/classifierV2.ts). Pertanyaan Fillian: bagaimana mengantisipasi tumpang tindih bila aturan KOMPRESSOR dihapus
  lalu dibuat ulang (jadi lebih baru → kalah oleh COOLER 2 PINTU).
- Migrasi `0025_keyword_rules_prioritas`: prioritas = row_number(created_at nulls last, id) × 10 (hasil tidak berubah),
  suku_cadang boolean. `src/lib/aturanKlasifikasi.ts` (+test 7): urutkanAturan (suku cadang → prioritas → created_at →
  id), jejak, pratinjauPerubahan, kalahAturan, analisisTumpangTindih (usulan suku cadang = aturan yang sekarang menang
  di tumpang tindih; aturan mati = cocok tapi tidak pernah menang). Mesin classifyAsset tidak diubah.
- `rules.ts`: loadRulesForClassifier/listRules diurutkan sama; createRule → prioritas paling bawah; updateRule melepas
  suku_cadang bila bukan jenis; semuaAturan, asetUntukKlasifikasi, reklasifikasiSemua (semua aset, hanya baris yang
  berubah, per 500), terapkanAksi / pratinjauAksi / simpanUrutan. POST/PATCH/DELETE keyword-rules → reklasifikasi penuh.
  `/api/keyword-rules/pratinjau` & `/api/keyword-rules/urutan` (skema.ts). Tombol Reclassify → reklasifikasi penuh.
- UI Keyword Rules: kolom #, filter tipe, toggle Suku cadang (jenis), ▲▼ (langsung bila 0 aset berubah, selain itu
  pratinjau), Edit → pratinjau bila ada dampak / kalah, Hapus → pratinjau + saran pakai Edit (revert lama dihapus).
  `PratinjauDampak.tsx` (modal bersama). Tab "Audit Aturan": usulan suku cadang (pilih → pratinjau → tandai), aturan
  yang tidak pernah berlaku; simulasi v2 dihapus.
[VERIFIKASI] Vitest 148/148. E2E klas13b.mjs 25/25 (reklasifikasi penuh, pratinjau tanpa mengubah data, hapus & buat
ulang KOMPRESSOR → kalah (masalah lama) → tandai suku cadang → Kompresor lagi, ▲▼, validasi/401, UI pratinjau & batal,
Audit tandai suku cadang). klas13a 10/10, oracle12a 37/37, subcoce12c 11/11, meja11e 25/25, meja11g 11/11,
fix123 11/11, konflik-fix 19/19, antrianwt 17/17, oracle12d 14/14, regresi10n 12/12 (s.d. 0025). tsc 0 error.

### 25 Des 2026 — Tahap 13c: riwayat aturan, pulihkan, alarm upload DAT
- Migrasi `0026_keyword_rules_log` (aksi buat/ubah/hapus/pindah/suku_cadang/pulihkan, rule_id, keyword, rule_type,
  sebelum/sesudah jsonb, dampak = jumlah aset yang diklasifikasi ulang, oleh, dibuat_at, dipulihkan_at).
- `rules.ts`: snap, catatLog, ambilAturan, riwayatAturan, AturanError, aturanPulihan (prioritas semula, turun 1 bila
  terpakai; ditolak bila sudah dipulihkan / keyword sama sudah ada), pulihkanAturan; pratinjau aksi "pulihkan";
  simpanUrutan mengembalikan entri riwayat (aturan yang dipindah / ditandai). Route POST/PATCH/DELETE keyword-rules &
  /urutan mencatat riwayat dengan user. `/api/keyword-rules/riwayat` GET + POST pulihkan.
- `dat.ts` commit: sebelum assets_raw diganti, aset yang deskripsinya sama dengan DAT sebelumnya tetapi jenis/merk staging
  berbeda → `ringkasan.klasifikasi` (jumlah + perubahan dikelompokkan). Sejak 13b perubahan aturan lewat aplikasi
  langsung mengklasifikasi ulang, jadi alarm ini jaring pengaman untuk perubahan di luar alur (normalnya 0).
- UI: tombol "Riwayat" di Keyword Rules (`RiwayatAturan.tsx`, tombol Pulihkan → pratinjau); alarm di ringkasan upload
  DAT (UploadSection) & bagian "Upload DAT terakhir: aset berubah karena aturan" di Audit Aturan.
[VERIFIKASI] E2E klas13c.mjs 14/14 (hapus tercatat + prioritas semula, pratinjau & pulihkan, pulihkan dua kali 409,
semua aksi tercatat, alarm DAT dari perubahan aturan langsung di database, UI riwayat/pulihkan/alarm). klas13b 25/25,
klas13a 10/10, oracle12d 14/14, datatomic utuh, oracle12a 37/37, subcoce12c 11/11, meja11e 25/25, meja11g 11/11,
fix123 11/11, konflik-fix 19/19, antrianwt 17/17, regresi10n 12/12 (s.d. 0026). Vitest 148/148, tsc 0 error.

### 30 Des 2026 — Tahap 11i: tabrakan dua tab pengisi Web Tracking
- Bug lapangan: dua paket ("Isi di Web Tracking" + bookmarklet) diisi hampir bersamaan di dua tab satu browser →
  C06.059856 (paket lain) ikut masuk SJ WT tujuan TJUR bersama C06.059965. Akar: WT (ASP.NET) menyimpan "Daftar List
  Alat" sementara di server per SESI login (cookie), bukan per tab — tombol Pilih di tab mana pun menambah ke daftar
  yang sama. Bar tab TJUR menulis "Terisi 1/1" (skripnya sendiri hanya menambah 1), baris asing tanpa keterangan.
  Klaim 11f "dua tab beda paket aman" salah untuk satu browser — dikoreksi ke user.
- `smartwms-wt.js`: (1) kunci `smartwms-wt-kunci` di localStorage asal WT {token, judul, sejak, hb}, detak 5 dtk,
  basi 90 dtk (timer tab latar bisa diperlambat Chrome); tab ke-2 ditanya → Batal tutup / OK ambil alih; tab yang
  diambil alih (detak atau cek seketika saat Submit) tidak bisa Submit. Dilepas di Tutup, nomor didapat, pagehide.
  (2) Setelah Dikirim Dari dipilih: kode di daftar yang bukan milik paket → konfirmasi hapus (klik Delete WT per baris,
  postback) atau berhenti. (3) Klik Submit (di handler capture yang sama dengan anti-dobel 11f, sinkron): daftar harus
  persis kode paket, Dikirim Dari / Dikirim ke / Toko sama seperti diisi; selain itu diblokir + pesan menyebut kode,
  OK = tetap kirim. (4) kodeTerkirim = isi daftar saat Submit → `/api/wt/selesai?...&kode=`.
- `wt-tugas.ts` selesaiTugasWT(token, nomor, kodeTerkirim?): hanya item yang kodenya ikut terkirim yang diberi nomor;
  tidak ada sama sekali → 409. Kode yang tidak ikut tetap di Antrian. Route memvalidasi format & maks. 40 kode.
  Tanpa `kode` (bookmarklet lama di cache) perilaku lama.
- Mock WT: daftar alat per sesi (cookie ASP.NET_SessionId) + tombol Delete berfungsi.
[VERIFIKASI] E2E wtdua.js 15/15 (kunci menolak tab ke-2, ambil alih → tab lama Submit diblokir, kode asing terdeteksi
& dihapus, SJ TK52 hanya kodenya, item T7LO tetap di antrean, kode manual & toko diubah → Submit diperiksa),
wtkode.js 3/3, wtisi 32/32 (skenario 3 disesuaikan: kini diminta ambil alih), wtdobel 27/27 (C10 tunggu elemen,
bukan jeda tetap), antrianwt 17/17, pembawa 13/13. Vitest 148/148, tsc 0 error.

### 30 Des 2026 — Revisi pencarian & filter Belum Oracle (ikut rilis 11i)
- Antrian SJ WT: pencarian dulu hanya tujuan, pembawa, kode, No SJ, jenis, merk (bukan keterangan) dan hanya daftar
  paket → "FOLLOW UP SARANA POS RUSAK 2026" tidak ketemu. Kini `cocokCari` (src/lib/cariTeks.ts: NFKD tanpa aksen,
  huruf kecil, spasi dirapatkan, "mengandung") ke semua kolom paket + item (No SJ, tanggal, kode, jenis, merk, SN,
  keterangan, pembawa, tujuan, wt_tujuan, lokasi CGA), juga bagian "Perlu tujuan". Tab "Sudah dibuat" dicari di server
  (`riwayatWT(500, cari)`: having bool_or(strpos(teks dinormalisasi, q) > 0), strpos → % / _ bukan wildcard) supaya
  tidak terbatas 60 riwayat terakhir; route baru `/api/sj/antrian-wt/riwayat`.
- Meja Mutasi: sama, ditambah kode tersimpan / dipilih / saran + deskripsi, gudang, jenis, merk DAT-nya + usulan Oracle.
- Rekap Alokasi bug: filter "Belum Oracle" memakai centang `mutasi_oracle` saja, sedangkan badge "✓ Dimutasi"
  (is_mutated server: kode SJ keluar sudah hilang dari DAT CGA) → item ber-badge ikut muncul. Kini "sudah" = dicentang
  ATAU badge Dimutasi (sama dengan sel tabel); centang manual yang menunggu DAT tetap dianggap sudah (divalidasi 12d).
  Catatan: kartu Dashboard "belum mutasi Oracle" masih menghitung centang saja (belum diubah).
- Jebakan: `'\\s+'` di template `sql` harus ditulis ganda — `'\s+'` di template literal JS menjadi `'s+'` dan Postgres
  mengganti huruf "s" (tertangkap E2E: No SJ tidak ketemu).
[VERIFIKASI] E2E cari30.js 21/21 (FOLLO / spasi ganda / huruf kecil di Antrian & Meja Mutasi, riwayat via server
termasuk No SJ, "%" bukan wildcard, Belum Oracle: badge DAT tersembunyi, belum dicentang muncul, dicentang menunggu DAT
tersembunyi, Belum Keduanya). Regresi: antrianwt 17/17, wtisi 32/32, wtdua 15/15, meja11e 25/25, meja11g 11/11,
oracle12a 37/37, subcoce12c 11/11, rekapkat 21/21, rekapkonf & fix123ui tanpa error. meja.js / fisik.js / chipnonat.js
gagal sama persis di kode sebelum revisi (tes usang / butuh data yang tidak ada di sandbox). Vitest 152/152, tsc 0 error.

### 30 Des 2026 — Tahap 11j: antre otomatis pengisi Web Tracking
- Masukan user setelah uji 11i: menunggu Submit sebelum paket berikutnya memperlambat kerja; usul melepas kunci setelah
  tahap isi kode. Ditolak karena daftar alat WT tetap berisi kode paket sebelumnya di SERVER sampai Submit — kode yang
  ditambah tab lain sesudahnya ikut terkirim di SJ tab pertama (persis kasus TJUR). Diganti antre otomatis.
- `smartwms-wt.js`: kunciLain() / antrean lain → tungguGiliran(): daftar di localStorage `smartwms-wt-antre`
  {token, judul, sejak, hb} (detak 5 dtk, basi 90 dtk, sejak disimpan sendiri supaya posisi tetap walau timer tab latar
  diperlambat); bangun oleh event `storage` (kunci dilepas saat nomor terbaca / Tutup / pagehide) + jajak 1 dtk; giliran =
  tidak ada kunci aktif DAN terdepan → ambilKunci + cek ulang 400 ms (balapan dua tab). Tombol "Ambil alih" (konfirmasi)
  menggantikan dialog 11i. Form WT baru dibuka setelah giliran (daftar alat tidak tersentuh selama antre). document.title
  diberi tanda status; dikembalikan saat Tutup.
- Auto-submit belum dibuat — menunggu keputusan user (Submit selama ini ditekan manusia).
[VERIFIKASI] wtdua.js ditulis ulang 22/22 (4 paket: A mengisi, B antre-1, C antre-2 tanpa dialog & tanpa menyentuh form;
A Submit → B mengisi sendiri ±2,5 dtk; C naik; SJ tiap toko hanya kodenya; D Ambil alih → kode C ditawarkan dihapus, C
tidak bisa Submit; tab antre ditutup keluar antrean; lapis 3 tetap). wtisi 32/32 (skenario 3: antre → Ambil alih),
wtdobel 27/27, wtkode 3/3, antrianwt 17/17, cari30 21/21. Vitest 152/152, tsc 0 error.

### 30 Des 2026 — Tombol bersihkan pencarian (Antrian SJ WT & Meja Mutasi)
- Komponen `KotakCari`: tombol × muncul hanya bila ada teks, Esc juga mengosongkan, fokus tetap di kotak. aria-label
  tombol "Bersihkan" (bukan "Hapus pencarian" — mengandung "cari" sehingga getByLabel("Cari") jadi dua elemen).
[VERIFIKASI] bersih30.js 11/11 (× tersembunyi/tampil, klik × & Esc mengosongkan, daftar kembali, fokus tetap, label
unik), cari30 21/21, antrianwt 17/17, meja11e 25/25, tsc 0 error; tangkapan layar kedua kotak dicek.

### 30 Des 2026 — Tahap 11k: paket Antrian SJ WT per No SJ SmartWMS
- Pertanyaan user: kode C belum mau dimutasi tetapi tergabung satu paket dengan A & B dari SJ lain (tujuan + pembawa
  sama). Keputusan user: paket per No SJ SmartWMS. Filter tanggal (sempat dibuat) DIBATALKAN user — bisa lewat Rekap.
- `kelompokkanAntrian`: kunci `tujuan|pembawa|No SJ` (tujuan tetap di depan — dibaca `split("|")[0]`), urut tanggal →
  No SJ → kunci. PaketWT + `no_sj`, `tanggal`. Judul tiket WT + " · No SJ" (bar bookmarklet & pesan antre 11j).
  Kotak paket menampilkan No SJ + tanggal. Pemakai lain: hanya siapkanTugasWT (cari paket per kunci) — konsisten.
- Halaman yang terbuka sebelum deploy memegang kunci lama → "Isi di Web Tracking" menjawab "Paket sudah berubah… Muat
  ulang" (409); tiket yang sudah dibuat tidak terpengaruh (payload menyimpan item_ids).
[VERIFIKASI] Vitest 153/153 (kasus baru: dua SJ tujuan+pembawa sama tidak digabung, urut tanggal, TOKO TERLAMPIR dua
tujuan → dua paket, kunci unik). antrianwt 19/19 (fixture disesuaikan: SJ/1 campuran CGA 3 item, SJ/2 paket sendiri,
catat SJ/1 tidak menyentuh SJ/2), wtisi 32/32, wtdua 22/22, wtdobel 27/27, wtkode 3/3, cari30 21/21, bersih30 11/11,
pembawa 13/13, tsc 0 error.

### 30 Des 2026 — Saran tujuan WT dari keterangan: format "HP PCAFE / TRQ2"
- Laporan user: daftar "Perlu tujuan WT" tanpa saran padahal keterangan berisi kode toko ("HP PCAFE / TRQ2", "/ T6I5",
  "/ TWUP"…). Penyebab: saranTokoDariKeterangan hanya mengenali "KODE - NAMA".
- Kini tiga pola: "KODE - NAMA" (di mana pun), "TOKO KODE", lalu (bila keduanya tak ada) segmen dipisah / , ; | yang
  isinya persis 4 karakter alnum. Ditolak: kata umum 4 huruf (TOKO, UNIT, BARU, …) dan 4 angka (tahun). Lebih dari satu
  kode berbeda → null. Tetap saran — user menekan Pakai / Pakai semua isian.
- Meja Mutasi (NEW_TOKO untuk SJ TOKO TERLAMPIR dari keterangan) menunggu keputusan user (contoh data, simpan atau tidak).
[VERIFIKASI] Vitest antrianWT 12 kasus baru (TRQ2, T6I5, huruf kecil, dua toko → null, UNIT/TOKO/2026 → null), total
153/153. E2E saran30.js 3/3 (API & UI: kotak isian terisi TRQ2/T6I5/TK52, "Pakai semua isian (3)"), antrianwt 19/19, tsc 0.

### 30 Des 2026 — Tahap 14a: SO Aktiva AS — tarik jawaban Gform
- Fitur baru (tidak terkait gudang): pemantauan SO aset toko oleh AS. Spreadsheet jawaban asli: 5.471 jawaban sejak
  Apr 2024 (tab "Absen Masuk"), plus tab analisa manual Tim Aset (List Toko, Resum Per AM) — acuan 14d.
- Kerahasiaan link ("siapa saja yang punya link"): tabel `so_as_sumber` (satu baris), API hanya mengirim samaran
  (`samarkanLink`), error penarikan diterjemahkan ke pesan tanpa URL, log hanya pesan. Tidak di repo / .env.
- Penarikan: `export?format=csv&gid=` (ikut redirect), batas 90 dtk & 40 MB; HTML / 401 / 403 / 404 → "meminta login";
  CSV di-parse SheetJS (raw). `olahJawaban`: kolom dari awalan judul pertanyaan; urutan tanggal (DMY/MDY) dideteksi dari
  seluruh kolom; salah ketik AS ditangani (tahun 2 digit "6/6/0024" → 2024, sel ber-urutan lain "8/17/0024"); kode toko
  "TAO7_FATMAWATI" / "Tw7h_donorejo" terbaca; NIK–nama dipisah. Data asli: 6 kode toko & 1 tanggal tak terbaca (memang
  salah ketik: "FFCC5-PELANG", "TEST", nama orang).
- Simpan: DELETE + INSERT per 1000 dalam satu transaksi (bukan TRUNCATE — role aplikasi di server hanya punya
  select/insert/update/delete; dibuktikan dengan role uji: TRUNCATE "permission denied"). Riwayat di `so_as_tarik`.
- Menu di grup Monitoring (menu atas maksimal 8). Kode toko F (franchise) / T (reguler) + 3 karakter (keterangan
  user) → `kodeToko.ts`; saran tujuan WT ikut diperketat (KOPI / MEJA / R7AP tidak lagi terbaca sebagai toko).
- Bug tampilan tertangkap E2E: pesan gagal panjang melebarkan kolom kanan & menutup tombol "Ganti link" → kolom kanan
  dibatasi 420 px, teks turun baris.
[VERIFIKASI] Vitest 163/163 (soAs 8 kelompok kasus dari data asli, kodeToko, antrianWT F/T). E2E soas14a.js 25/25
dengan tiruan Google (CSV data asli 5.471 baris, redirect 307, minta login, tab salah, server mati): samaran saja di
API/HTML, tidak ada tarikan tanpa tombol, ganti bukan tambah, data lama aman saat gagal, log tanpa ID, riwayat 2
berhasil / 3 gagal. Regresi saran30 3/3, antrianwt 19/19, cari30 21/21, bersih30 11/11, tsc 0 error.

### 30 Des 2026 — Tahap 14b: SO Aktiva AS — pembagian area per periode
- File acuan: "LIST DESEMBER" (968 baris × 37 kolom): judul, "PERIODE : DESEMBER 2026", angka 833, baris judul kolom
  (NO · KODE · TOKO · LIST · KELAS · TGL BUKA · EMAIL · KEC · INS · SPV · INS · AM), 833 toko aktif, lalu bagian TOKO TUTUP
  PERMANENT / SEMENTARA / TAKE OVER (kolom AS/AM "TOKO TUTUP" / "TOKO TO"; keterangan TO di kolom EMAIL, tanggal tutup
  di nama toko). Tabel AM di kanan (NIK, No. HP, email, jumlah AS) — tidak dipakai, No. HP tidak disimpan.
- `src/lib/soAsArea.ts`: baris judul dicari (KODE + SPV/AS + AM, 40 baris pertama); kolom dari judul (kemunculan
  pertama = tabel kiri); INS = kolom tepat di kiri SPV / AM; periode & angka jumlah dari baris di atas judul; status per
  baris (isi AS/AM, "(TUTUP …)" di nama, penanda bagian sebagai cadangan); kode F/T + 3; kode dobel → baris terakhir;
  peringatan (jumlah beda, dobel, kode salah, tanpa AS/AM, INS tak ada). Hasil file asli: aktif 833 (F 265 · T 568) =
  rekap manual Tim Aset ("Resum Per AM"), 69 AS = "JML AS", 13 AM, 84 tutup, 20 take over, tanpa peringatan.
- Browser membaca Excel (SheetJS, sheet pertama yang punya baris judul, 30 kolom pertama) → server mengolah ulang
  (`pratinjau` / `simpan`). Migrasi 0028: so_as_area_unggah (pk periode) + so_as_area (fk cascade, unique periode+kdtk).
  Unggah ulang periode sama = hapus + isi ulang dalam satu transaksi. Hak role aplikasi dicek dengan role uji
  (delete cascade + insert jalan).
- Halaman SO Aktiva AS kini bertab: Jawaban Gform · Pembagian Area.
[VERIFIKASI] Vitest 167/167 (soAsArea: judul turun & kolom bergeser, status, peringatan, file salah). E2E soas14b.js
21/21 dengan file asli (pratinjau angka sama dengan rekap manual, belum tersimpan sebelum Simpan, filter Aktif / Tutup /
Take over, cari semua kolom, unggah ulang mengganti, periode lain, hapus cascade, tanpa No. HP, API 400, file Gform
ditolak). Regresi soas14a 25/25, tsc 0 error.

### 30 Des 2026 — Tahap 14d: SO Aktiva AS — analisa (+ baris sampah di spreadsheet)
- Laporan user: admin mengetik baris "sampah" di bawah jawaban asli spreadsheet (Cap waktu "-", Periode Mei 2024, kode
  toko) — 14a menghitungnya sebagai jawaban (cap waktu tak terbaca). Kini baris tanpa cap waktu tanggal-jam sah dilewati
  (`dilewati_tanpa_cap`, diberitahukan setelah tarikan); jawaban Gform asli selalu punya cap waktu otomatis.
- Keputusan user: sudah SO = ≥ 1 jawaban berkode toko di periode sama; diisi AS lain → tetap sudah, diberi tanda; jawaban
  toko di luar daftar aktif → daftar "di luar pembagian area"; cut off ditentukan user per periode (fleksibel).
- `src/lib/soAsAnalisa.ts` (murni): per toko (jawaban terbaru, jumlah, AS lain, setelah cut off = jawaban PERTAMA
  sesudah tanggal cut off WIB), per AM → per AS (F/T, %, kode belum), luar (alasan kode tak terbaca / tutup / take over /
  tidak ada), kondisi (barcode / label / kendala / alat dari jawaban terbaru). samaAS: NIK sama ATAU nama sama / awalan
  (NIK sering salah ketik: 201302513 vs 2013025123).
- Uji data asli Desember: 110 / 833 (F 29 / 265 · T 81 / 568) 13,2%, per AM SSI 19 · SDO 27 · APN 9 · SHD 11 · MFT 13 ·
  PTI 13 · KML 12 · SIO 4 · ELI 2 · STO/ARW/CMA/MTA 0 — SAMA PERSIS dengan "Resum Per AM" Tim Aset. Tambahan: 4 jawaban
  di luar area (TX72, TTQX, FSDW, "TEST"), 5 toko barcode perlu cetak ulang, 2 toko dijawab > 1×.
- Migrasi 0029 so_as_periode (cut off). API /api/so-as/analisa (GET, POST cutoff). Validasi tanggal ketat — Date.parse
  JS menggeser "2026-02-31" ke 3 Maret (tertangkap E2E: tadinya 500 dari Postgres).
[VERIFIKASI] Vitest 175/175. E2E soas14d.js 26/26 (CSV tiruan + 300 baris sampah: 5.471 jawaban, Mei 2024 tetap 471;
ringkasan & per AM = manual; klik AM → AS; belum SO 723, filter AM 58; kondisi cetak ulang 5; luar 4; cut off 27 Des →
"Lewat 3 hari", 13 toko terlambat = hitungan SQL; tersimpan; 5 Jan → "Sisa 6 hari"; hapus; periode tanpa area → arahkan
ke tab Pembagian Area). Regresi soas14a 25/25 (tab bawaan kini Analisa), soas14b 21/21, saran30, antrianwt, tsc 0.

### 30 Des 2026 — Tahap 14d2: baris "-" = data EDP (bukan sampah), tampilan Analisa dirombak
- Laporan user setelah deploy 14d: progres turun dari hampir 100% ke 13%. Bedah file lengkap (download 17.00):
  "Absen Masuk" 23.058 baris = 5.471 jawaban ber-cap waktu + 17.587 baris "-" (kode toko + periode, kolom N "ok"),
  satu blok per periode sejak Mei 2024. Rumus Tim Aset: List Toko!F = IF(COUNTIF('Absen Masuk'!O:O, kode & periode &
  "ok") >= 1, "1", "0"), O = UPPER(LEFT(E,4)) & B & N. Blok Desember (664 toko) ⊂ Data EDP (770) dan hampir tak beririsan
  dengan 114 toko ber-Gform → tempelan toko sudah SO menurut EDP yang AS-nya tidak mengisi Gform (ditempel setelah 15.00 —
  file 15.00 masih 110). 14d melewatinya → 13%; 14a menghitungnya sebagai jawaban biasa → ~100%.
- Keputusan user: 93% = EDP + Gform; data EDP nanti bisa ditarik dari Oracle. Kolom N ikut rumus (hanya "ok").
- `olahJawaban`: baris tanpa cap waktu sah ber-kode toko & periode → sumber "edp" ("-" dikosongkan); kolom tanda dicari
  dari isi (`cariKolomTanda`: kolom di luar pertanyaan, ≥ 80 % sel terisi "ok"/"nok"); sah = tanda "ok" (tak ada kolom
  tanda → semua sah). Migrasi 0030: so_as_jawaban + sumber, tanda, sah.
- `analisa`: hanya baris sah; EDP → sudah SO (via "edp" / "keduanya"), tidak dipakai untuk kondisi / AS lain / cut off;
  ringkasan via_gform / via_edp / tidak_sah; per AM / AS gform & edp.
- Verifikasi data asli: SmartWMS 773 / 833 (92,8 %) vs List Toko 771 / 831 — semua 771 toko sama; 2 selisih (TRGM, TYYZ)
  ada di pembagian area tetapi di luar rentang rumus F4:F834 Tim Aset (831 baris). Belum SO 60 sama.
- Tampilan (permintaan user): kartu utama (persen besar bergradasi, batang bertumpuk Gform | EDP | belum dengan celah
  2 px — warna slot 1–2 palet kategori tervalidasi CVD #257de0 / #f47230, bukan warna tema yang bisa diubah user),
  per AM (Toko & Sudah dengan F·T / Gform·EDP sebagai teks kecil, batang + persen gradasi HSL 0 → 48 → 130, urut progres
  terendah, AS dengan chip toko belum), kondisi berbatang per pertanyaan + klik → tabel toko (kode, nama, AS, AM, tanggal
  SO, foto), "Perlu dicek" terhubung dari kartu. Tab Jawaban: tombol sumber Gform / Data EDP / Semua; baris nok ditandai.
[VERIFIKASI] Vitest 177/177. E2E soas14d.js 33/33 dengan CSV file lengkap (5.471 Gform + 17.581 EDP, 9 tak sah; Des 116
+ 664; 92,8 % 773/833; legenda 110 · 663 · 60; per AM = rumus Tim Aset; hue 130 untuk 100 %, 99 untuk 80,9 %; urut terendah →
ELI; Wdcp tidak support → 31 toko; cetak ulang 5; luar TX72/TTQX/FSDW; TEST tanpa tanda tidak dihitung; cut off). Regresi
soas14a 25/25, soas14b 21/21, saran30, antrianwt; role uji mengisi kolom baru; tangkapan layar gelap & terang dicek.

### 30 Des 2026 — Tahap 14c: menu Monitoring SO Toko + unggah data SO AS (laporan Oracle MONITORING_OAT)
- User mengirim data "EDP" yang sebenarnya: laporan Oracle MONITORING_OAT_SOAS-DEC26FRC / -DEC26REG (pemisah "|", per aset
  per toko, 21 kolom). Istilah: "data SO AS" (bukan data EDP), Tanggal OAT = Opname Aktiva Tetap; REG = toko reguler,
  FRC = franchise; laporan terpisah, ditarik tiap bulan. Nanti ada data SO IC (departemen IC, bentuk hampir sama) untuk
  membandingkan hasil SO IC vs SO AS; progres AS / AM tetap dari Gform + SO AS.
- Bedah: FRC 264 toko / 11.934 aset (240 sudah OAT · 10 sebagian · 14 belum), REG 569 / 43.642 (493 · 7 · 69) = 833 toko =
  pembagian area. 664 baris tempelan "-" Desember ⊂ toko sudah OAT; 39 dari 114 toko ber-Gform belum ber-Tanggal OAT
  (selisih "proses H+1 / buat CO ke EDP" analisa manual Tim Aset). Qty Rusak / Hilang / Lebih OAT = input AS (konfirmasi).
- Keputusan user: sudah SO = Tanggal OAT; tempelan diabaikan bila file ada; sebagian = sudah + tanda; daftar AS & toko yang
  tidak isi Gform tetapi ada data SO AS; menu sendiri "Monitoring SO Toko" (bukan di Monitoring gudang).
- `src/lib/soOat.ts`: kolom dari judul, pemisah dideteksi, Nama SO → sumber AS/IC + periode + jenis ("SOAS-DEC26FRC-SMG"),
  Tanggal "04-DEC-26", ringkasPerToko (sudah / sebagian / belum). Migrasi 0031 so_oat_unggah (pk periode+sumber+jenis) +
  so_oat_aset (fk cascade). Browser mendekode file windows-1252, kirim teks mentah (text/plain, ≤ 30 MB); server mengolah
  ulang. File SO IC ditolak di halaman SO AS.
- Menu: NAV_MENU naik 8 → 9 (batas tes dinaikkan; sidebar dicek muat di layar 1000 px). Halaman bertab /so-as dipecah:
  /so-toko (Analisa), /gform (JawabanGform.tsx dipisah dari page), /area, /data-so-as; Kerangka.tsx; /so-as → redirect.
  Analisa belum memakai data SO AS (tahap 14c2).
[VERIFIKASI] Vitest 181/181 (soOat: Nama SO, tanggal, sudah/sebagian/belum, qty, file salah). E2E soas14c.js 22/22 dengan
file asli (dua file sekaligus, angka pratinjau = bedah, belum tersimpan sebelum Simpan, DB 11.934 + 43.642, tabel 833,
filter belum 83 / sebagian 17 / FRC 264, qty F5Z3 = SQL, unggah ulang mengganti, file salah & SO IC ditolak, hapus
cascade, menu & halaman baru). Regresi soas14a 25/25, 14b 21/21, 14d 33/33 (alamat halaman baru), tsc 0; role uji ok.

### 30 Des 2026 — Antrian SJ WT: "Dikirim Dari" GA bila ada kode tanpa lokasi WT
- Catatan user: kode berlokasi WT "-" tidak selalu di luar CGA — kode yang baru dimutasi WT dari toko ke CGA belum masuk
  LPP yang diunggah. Minta "Dikirim Dari" diisi GA.
- Sebelumnya: lokasi = cga_lpp || cga_dat (cadangan DAT) dan wtDikirimDari membuang lokasi kosong → paket CGA1 + "-" →
  CGA1; kode hanya-DAT → CGA DAT. Kini lokasi = cga_lpp saja; wtDikirimDari: ada kosong / "-" (atau daftar kosong) → GA;
  satu CGA → CGA itu; campuran → GA. Rincian lokasi di kotak paket menampilkan "tidak diketahui n". Bookmarklet memakai
  dikirim_dari paket — ikut.
[VERIFIKASI] Vitest 181/181 (webTracking: [CGA1, null] / [CGA2, "-"] / [] → GA; antrianWT: LPP "-" + DAT CGA1 → GA).
E2E wtlpp.js 7/7 (paket "-" saja → GA, CGA1 + "-" → GA, semua LPP CGA1 → CGA1, kotak paket, form WT Dikirim Dari = 05/GA).
Regresi: wtisi 32/32 (2 ekspektasi disesuaikan: paket G028DL berisi C06.777777 tanpa LPP & R7AP C06.009991 hanya DAT →
kini GA, sesuai aturan baru), antrianwt 19/19, wtdua 22/22, wtdobel 27/27, wtkode 3/3, saran30 3/3, tsc 0.


### 30 Des 2026 — Tahap 14c2: Analisa SO AS memakai Tanggal OAT (data SO AS)
- Keputusan user: sudah SO = ada Tanggal OAT (file MONITORING_OAT); Gform = absen AS; selisih dua arah; toko sebagian
  aset tetap sudah (ditandai); tempelan "-" di spreadsheet diabaikan bila file jenis itu ada; label "data EDP" → "data SO AS".
- soAsAnalisa.analisa(area, jawaban, cutoff, dataSo, hariIni): dasar per toko "oat" (file jenis F→FRC / T→REG diunggah)
  atau "tempel" (cadangan rumus List Toko: tempelan || Gform). Kategori lengkap / tanpa_gform / gform_saja / belum.
  Selisih (dasar oat, isi Gform tanpa OAT): umur = hari ini − tanggal SO Gform, solusi rumus Tim Aset (≤1 "Proses H+1",
  ≥2 "Silakan buat CO ke EDP"). as_tanpa_gform: AS & tokonya (data SO ada, Gform tidak diisi). Cut off memakai Tanggal
  OAT pertama. Mode hasil oat / campur / tempel. Server memuat so_oat_unggah + tokoOat periode itu.
- Layar: batang isi Gform | tanpa Gform | belum; keterangan dasar perhitungan + ajakan unggah; kartu "Gform, data SO
  belum masuk"; rincian per AM/AS "Gform x · tanpa y · selisih z"; kolom keterangan + solusi di Toko belum SO; bagian
  baru "Selisih Gform vs data SO AS" (3 tab: Gform tanpa data SO urut umur, AS tidak isi Gform, SO sebagian x/y aset).
[VERIFIKASI] Data asli Desember (area + Gform + OAT FRC & REG): 750/833 = 90% = toko ber-Tanggal OAT di DB; 75 lengkap,
675 tanpa Gform (62 AS), 35 selisih; tanpa file → kembali 773/833 (rumus Tim Aset). Vitest 183/183, E2E soas14c2 23/23
(campur REG saja, oat, umur/solusi, tab, cut off OAT, hapus file). Regresi soas14a 25/25, 14b 21/21, 14c 22/22, 14d 34/34
(label baru), tsc 0. Tanpa migrasi.

### 30 Des 2026 — Tahap 14c3: Kondisi Aset (qty rusak / hilang / lebih / stiker rusak)
- Keputusan user: belum ada format rekap Tim Aset (bebas); satuan keduanya (unit + kode aset); tampilan per AM/AS, per jenis
  aset, toko teratas, rincian aset per toko; halaman baru di Monitoring SO Toko.
- src/lib/soKondisi.ts (murni): rekapKondisi(toko, area) → total (+ toko terdampak per ukuran), per AM → AS, toko; toko di
  file tetapi tidak ada di pembagian area → kelompok terakhir "Di luar pembagian area". Stiker rusak = jumlah kode aset.
- src/server/modules/so-toko/kondisi.ts: agregasi SQL per toko & per jenis aset (±55 rb baris tidak dikirim ke browser);
  rincian aset per toko & daftar toko per jenis diambil saat diklik. Jenis aset = deskripsi tanpa nomor seri
  (regex SN | S/N | IMEI | NO SERI di akhir; String.raw agar \s tidak hilang) — 13.629 deskripsi → 4.465 jenis.
- API GET /api/so-toko/kondisi (periode | kdtk | deskripsi; kdtk divalidasi 4 karakter). Halaman /so-toko/kondisi, menu
  "Kondisi Aset" (navMenu + Sidebar + Tentang).
- Temuan data Desember (dilaporkan ke user, tidak diubah): 473 dari 632 toko ber-rusak mencatat rusak = 100% unit semua
  asetnya; kolom verifikasi kosong / sama dengan qty OAT.
[VERIFIKASI] Total = hitungan Python langsung dari file asli (rusak 154.281 unit / 35.083 kode / 632 toko; hilang 3.126 /
388 / 87; lebih 18.770 / 5.070 / 65; stiker 18.840 / 364). Vitest 186/186. E2E soas14c3 28/28 (kartu, per AM = SQL, urut
ukuran, klik AS, toko teratas = SQL, rincian F5Z3, jenis teratas & toko per jenis = SQL, 4.465 jenis, validasi API, 401).
Regresi soas14a 25/25, 14b 21/21, 14c 22/22, 14d 34/34, 14c2 23/23, tsc 0. Tanpa migrasi.

### 31 Des 2026 — Hotfix: jejak tiket WT yang sudah di-Submit tidak lagi dihapus
- Laporan user: ada SJ Web Tracking dobel dari Antrian SJ WT tanggal 25 Des (hari rilis 11b–11h; pengaman dobel 11f rilis 14.09).
- wt_tugas sebelumnya dihapus setelah 7 hari → tiket 25 Des akan hilang 1 Jan. Kini hanya tiket yang TIDAK pernah di-Submit
  yang dihapus; tiket ber-submit_at disimpan permanen (jejak untuk menelusuri SJ WT dobel). Kecil: ±1 baris per paket.
- Audit celah versi terbaru (dilaporkan ke user, perbaikan menunggu persetujuan): (a) paket sama dibuka 2× → tab ke-2 antre lalu
  mengisi kode yang sama tanpa cek ulang; (b) kunci & antrean hanya per browser (beda PC / admin tidak terlindungi); (c) tiket
  lama tetap bisa dipakai walau itemnya sudah tercatat lewat tiket lain / Catat nomor manual; nomor SJ kedua yang ditolak
  ("sudah tercatat di …") tidak disimpan di mana pun.

### 31 Des 2026 — Tahap 11l: menutup celah SJ Web Tracking dobel (digabung dengan hotfix jejak tiket)
- Celah (audit): (a) paket sama dibuka 2× → tab ke-2 antre lalu mengisi kode yang sama tanpa cek ulang; (b) kunci & antrean
  hanya per browser → beda PC / admin bisa Submit paket yang sama; (c) tiket lama tetap bisa dipakai walau itemnya sudah
  tercatat; (d, ditemukan saat uji) mode manual (pengisian berhenti) melewati pemeriksaan daftar alat → kode sisa yang
  sudah tercatat bisa ikut ter-Submit.
- Server: gerbangSubmitWT (wt-tugas.ts) + GET /api/wt/gerbang (JSONP, publik di proxy). Transaksi: tiket FOR UPDATE, item
  paket FOR UPDATE (dua Submit bersamaan dilayani bergantian); tolak bila tiket bernomor / > 12 jam / item hilang / ada
  kode ber-wt_nomor / tiket lain ber-submit_at > dibuat_at tiket ini dengan nomor null. Lolos → submit_at/submit_n dicatat
  (pengganti /api/wt/submit; endpoint lama tetap ada untuk tab bookmarklet lama). bacaTugasWT mengembalikan `tercatat`.
  sedangDiisi() → Antrian GET `sedang_diisi`. selesaiTugasWT: nomor yang gagal dicatat disimpan ke nomor_ditolak /
  ditolak_alasan / ditolak_at (migrasi 0032) kecuali ulangan nomor yang sama.
- Bookmarklet: klik Submit ditahan → periksaGerbang() → bila ok Submit diklik ulang otomatis (lolosGerbang); gagal /
  SmartWMS tak menjawab → batal + pesan; submit tanpa klik (Enter / requestSubmit) dengan submitter Submit ditahan;
  berhentiTercatat() saat paket dibaca & setelah antre (periksa ulang; Submit tertunda baru → konfirmasi); KODE_TIKET
  sebagai patokan daftar alat walau PAKET belum ada (mode manual).
- Antrian: banner "▶ Sedang dibuka di Web Tracking oleh X sejak …" + konfirmasi sebelum membuka paket yang sama lagi.
[VERIFIKASI] E2E baru wt11l 29/29: dibuka 2× (antre → berhenti, 1 SJ), dua PC (PC B diblokir saat PC A diproses lalu
"sudah tercatat"), Submit bersamaan dua PC (tepat 1 lolos), kode dicatat manual (Submit form lama diblokir, tiket lama
berhenti sebelum mengisi), gerbang tak terjangkau → batal, Enter ditahan, mode manual diperiksa, nomor ditolak tersimpan,
alur normal submit_n = 1. wtjejak 17/17. Regresi: wtdobel 27/27, wtisi 32/32, wtdua 23/23 (+1 cek peringatan "sedang
dibuka" — tes lama menyesuaikan dialog baru), wtkode 3/3, wtlpp 7/7, antrianwt 19/19, saran30 3/3, meja11g 11/11,
soas14c3 28/28, vitest 186/186, tsc 0.

### 31 Des 2026 — Revisi Stock Opname: input AT Lebih seperti Buat Surat Jalan Manual
- Permintaan user: merk AT Lebih boleh custom; mekanisme input dibuat seperti Buat Surat Jalan Manual (input satu-satu dengan
  dropdown biasa terasa lama). Keputusan: jenis tetap dari daftar jenis DAT (bisa diketik untuk mencari, tanpa custom).
- Server (so/service.ts): addAtLebihBanyak(id, rows) — jenis dicocokkan ke master (salah → "Baris n: …", semua ditolak),
  merk ejaanMaster (cocok daftar → ejaan master, baru → dirapikan spasinya), gudang per baris (SO semua gudang), satu
  transaksi insert. addAtLebih = pembungkus satu baris. API: aksi at_lebih_tambah_banyak (1–200 baris); skema baris dipakai
  bersama (AT_LEBIH).
- Layar (so/input): tabel draf ala SJItemsTable — SearchableDropdown jenis (tanpa custom) & merk (allowCustom), SN, kode label,
  kondisi, qty, lokasi, keterangan, duplikat ↓ (SN & kode label dikosongkan, fokus ke SN baris baru), hapus, + Tambah Baris,
  "Simpan n AT Lebih"; baris tanpa jenis / gudang ditandai & tombol simpan nonaktif; draf di localStorage
  `smartwms-so-atlebih:<id sesi>`; galat ditampilkan di bawah tabel. Lebar kolom lewat style (kelas Tailwind dinamis tidak terbaca).
[VERIFIKASI] atlebih.js 27/27 (diperbarui: merk custom diterima & dirapikan; simpan banyak menolak semua bila 1 baris salah;
UI jenis tanpa "Gunakan", merk "Gunakan: …", duplikat + fokus SN, draf bertahan saat muat ulang, simpan 2 baris; alur
selesai → Data Fisik → akui tetap). sohapus 9/9, lsfisik 10/10, vitest 186/186, tsc 0. soui, tiga, sojenis, soketr, somassal,
sosum, soundo, sourut, fisik: gagal sama persis pada kode SEBELUM perubahan (skrip uji lama, teks layar sudah berubah) — bukan regresi.

### 31 Des 2026 — Tahap 15a: Cek SJ Web Tracking dobel
- Latar: user menemukan 4 kode aset ber-SJ WT dobel (hanya 1 dibuat lewat Antrian SJ WT). Cara cek manual (user): WT →
  Laporan → Detail Alat → Serial Number = kode aset → Tampil → History Alat; dobel = 2 SJ berturut-turut tanpa BTB (nomor
  biasanya selisih 1). Kebutuhan: daftar kode ber-SJ dobel untuk berita acara penghapusan SJ WT ke HO; riwayat disimpan.
- Struktur halaman WT dari user (konsol): form /EDPDetailReport (ASP.NET, viewstate + event validation), ctl00$bodyx$ddlcabang,
  ctl00$bodyx$txtsn, ctl00$bodyx$btncari1 "Tampil"; label #bottomx_lbSN/lbDesc/lbLoc; tabel #bottomx_historyAlat (Tanggal,
  No. Dokumen, Ket, Dari, Ke, Pembawa, Kondisi; terbaru di atas). Kode tidak ada → WT tetap menampilkan detail kode
  SEBELUMNYA → hasil sah hanya bila lbSN = kode.
- src/lib/wtDobel.ts (murni): tanggalWT, jenisDok (SJ / BTB / lain), analisaDobel (urut terlama, tanggal sama = kebalikan
  urutan tabel; rangkaian SJ ≥ 2 tanpa BTB = grup dobel, ditandai berurutan bila nomor +1; dokumen lain tidak memutus),
  bacaDaftarKode (Excel 1 kolom: judul/kosong dibuang, kembar dihitung, bukan-kode dilaporkan).
- DB 0033: wt_cek (token cek_…, sumber antrian/excel, kedaluwarsa 24 jam) + wt_cek_kode (status antre/aman/dobel/
  tidak_ada/gagal, grup, riwayat, pesan). Server wt-cek.ts: kandidat dari wt_tugas ber-submit_at (jsonb kode, rentang WIB,
  opsi belum pernah dicek), buat cek, daftar & detail, ambilCek (antre + gagal → bisa dilanjutkan / diulang), simpanHasilCek
  (validasi, analisa, ringkasan seluruh cek). API /api/sj/cek-wt (login) + /api/wt/cek (JSONP publik, token).
- Bookmarklet: token "cek_" → cekDobel(): fetch GET /EDPDetailReport lalu POST "Tampil" per kode dengan isian form halaman
  sebelumnya (hidden + cabang terpilih + txtsn + btncari1) — tanpa iframe/klik, hanya membaca; parse DOMParser; sesi habis
  (bukan halaman Detail Alat) → berhenti + petunjuk; galat HTTP → gagal, lanjut kode berikutnya; jeda 120 ms; Tutup
  menghentikan putaran; ringkasan akhir dari server (seluruh cek).
- Halaman /sj/cek-wt-dobel (menu Surat Jalan Manual → Cek SJ WT Dobel): tab Dari Antrian SJ WT / Upload Excel, tombol "Cek
  di Web Tracking ↗" (window.name smartwms-wt:<token>), progres (segar tiap 3 dtk), filter SJ dobel (bawaan) / tidak
  ditemukan / gagal / aman, cari, riwayat alat dengan SJ dobel disorot, "Lanjutkan di Web Tracking", ekspor Excel
  (SJ WT Dobel + Semua Hasil), riwayat cek.
[VERIFIKASI] Mock /EDPDetailReport (struktur asli, data uji di folder e2e — tidak di repo). E2E cekwt 31/31: kandidat (unik,
huruf besar, rentang, tanpa tiket tak ber-Submit), 7 kode = 7 permintaan, hanya membaca (0 Submit), contoh asli
C06.000123 SJ-000101 & 102 berurutan, 3 SJ satu grup, dobel di akhir, tidak ditemukan (detail lama WT), aman (SJ terakhir
belum BTB / tanpa riwayat), riwayat alat, ekspor Excel, belum pernah dicek → 0; Excel 22 kode (kembar & judul dibuang);
sesi WT habis → lanjutkan tanpa mengulang (23 permintaan); galat WT → gagal + bisa diulang; token salah/kedaluwarsa/di
luar daftar ditolak; 401 tanpa login. Vitest 193/193 (+7 wtDobel). Regresi WT: wt11l 29/29, wtdobel 27/27, wtisi 32/32,
wtdua 23/23, wtkode 3/3, wtlpp 7/7, antrianwt 19/19, saran30 3/3, meja11g 11/11, wtjejak 17/17; tsc 0.

### 31 Des 2026 — Tahap 16a: Rekap BTB (Bukti Terima Barang PPSP)
- Tujuan (user): Tim Aset tahu barang baru + atas namanya sebelum dijadikan kode aset, tanpa menunggu Excel manual PIC BTB
  (PIC BTB satu departemen GA → akses admin biasa). Contoh: 2 PDF BTB + Excel "REKAP BARANG DATANG" (NO SP, TGL DATANG, KODE
  TOKO, ALOKASI, NAMA BARANG, QTY, NAMA SUPPLIER, LOKASI KIRIM, TGL BTB, NO BTB, SERIAL NUMBER).
- Keputusan user: TGL DATANG = Tanggal BTB; alokasi = kode toko dari Keterangan (Master Tujuan), bila tidak ada → pilih Master
  Tujuan atau ketik bebas; kolom tambahan: keterangan utuh, kode barang & type, harga/PPN/total; NO SP = angka tengah Nomor SP;
  nama barang apa adanya dari PDF; satu baris per barang, SN dari Keterangan setelah "SN;" (bisa diedit); lokasi kirim per BTB
  (bawaan KANTOR); banyak PDF sekaligus, Nomor BTB yang sudah ada dilewati; filter header seperti Rekap Alokasi.
- src/lib/btbPdf.ts (murni): potongan teks pdfjs {str,x,y} → baris per y → kepala (Nomor SP, supplier "NAMA, CV [kode]", Nomor SJ,
  Nomor BTB, Tanggal BTB), baris barang (No | kode barang | kode type | nama … | satuan | qty | harga | ppn | total; potongan
  dipecah per spasi karena pdfjs bisa menggabungkan teks), nama terlipat disambung, cap "RE-PRINT" dibuang, kaki (Grand Total,
  Keterangan, pembuat) dibaca di halaman mana pun (BTB > 1 halaman), peringatan bila jumlah total ≠ Grand Total.
  bacaKeterangan: atas nama / SN / kandidat kode toko (kodeToko, stopword "TOKO" dll.).
- DB 0034: btb_dok (pk nomor_btb) + btb_item (pk nomor_btb,no; cascade). Server btb/index.ts: alokasi dari Master Tujuan
  (upper(kode)), pratinjau, simpan (on conflict do nothing → dilewati), rekap per rentang Tgl BTB, ubah (kode toko harus ada di
  master → alokasi = nama master; teks bebas; lokasi kirim huruf besar; SN per baris), hapus. API /api/btb (login, zod).
- Halaman /sj/btb: tombol unggah dimuat next/dynamic { ssr: false } (components/btb/TombolUnggahBTB.tsx) — pdfjs-dist memuat
  modul Node `canvas`: impor langsung di halaman membuat `next build` GAGAL (ditemukan saat uji build produksi); FileList disalin
  sebelum input di-reset (bila tidak, daftar file kosong). Pratinjau, tabel 17 kolom + baris filter per kolom (lib/filterKolom:
  koma = ATAU, "=" persis) + chip, "Alokasi perlu dicek", ringkasan, halaman 100 baris, dialog ubah (SearchableDropdown Master
  Tujuan allowCustom, lokasi kirim, SN per barang, hapus), ekspor Excel judul "REKAP BARANG DATANG <tahun>", kepala baris 5,
  tanggal sebagai nomor seri Excel + format dd/mm/yyyy (objek Date SheetJS bergeser detik di zona Asia).
[VERIFIKASI] 2 PDF asli user terbaca tanpa peringatan (6 + 1 barang, Grand Total cocok). Vitest 199/199 (+6 btbPdf, data
disamarkan). E2E btb 30/30 (4 file sekaligus: 2 asli + 1 tiruan berisi 2 BTB + 1 bukan BTB; kode toko dari master; perlu dicek;
unggah ulang dilewati; filter/ATAU/persis/chip; ubah via Master Tujuan & ketik bebas; lokasi kirim; SN; ekspor; rentang; hapus;
validasi API; 401). `next build` produksi berhasil; tsc 0. PDF asli & data tiruan hanya di folder uji sandbox, tidak di repo.

### 31 Des 2026 — Susun ulang Sidebar: Rekap BTB menu sendiri, Surat Jalan Manual dipecah per alur kerja
- Permintaan user: sub-menu Surat Jalan Manual (12) membingungkan; Rekap BTB jadi menu sendiri. Pilihan user: pecah per alur
  kerja, nama "Surat Jalan Manual" tetap, Rekap BTB setelah Stock Opname.
- navMenu.ts: Dashboard · Monitoring · Stock Opname · **Rekap BTB** (menu utama, ikon box) · **Surat Jalan Manual** (Buat SJ,
  Daftar SJ, Penerimaan Barang, Rekap Alokasi, Pendingan Alokasi) · **Web Tracking** (grup baru grup-wt, ikon globe: Antrian
  SJ WT, Meja Mutasi, Cek SJ WT Dobel) · Bounty Hunter · Monitoring SO Toko · **Kelola Data** (+ Master Tujuan, Master
  Pembawa, Template Item) · Pengaturan · Tentang. id menu & alamat halaman TIDAK berubah (tag menu, menu aktif, tautan lama,
  Catatan User tetap). Tentang: daftar fitur ikut diperbarui.
[VERIFIKASI] Sidebar di browser 13/13 (menu aktif + grup terbuka untuk 9 halaman yang dipindah, isi tiap grup), sidebar2 (admin
& super admin), btb 30/30, cekwt 31/31, soas14c3 28/28, vitest 199/199 (navMenu.test diperbarui), tsc 0.
