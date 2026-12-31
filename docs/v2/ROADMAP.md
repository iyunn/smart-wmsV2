# ROADMAP — SmartWMS V2

> Urutan kerja V2. **Setiap tahap berdiri sendiri dan diakhiri STOP** — Claude berhenti,
> Fillian apply + test + push, lalu konfirmasi sebelum tahap berikutnya (`chat-rule.md` §3).
> Repo V1: `github.com/iyunn/smart-warehouse-management-system` · Repo V2: `github.com/iyunn/smart-wmsV2`
> Status: ⬜ belum · 🚧 dikerjakan · ✅ selesai · ⏸ ditunda
> Terakhir diupdate: 30 Oktober 2026

Setiap kali tahap selesai: update status di file ini + entry baru di `development-journal.md`.

---

## Ringkasan

| Tahap | Nama | Repo | Status |
|---|---|---|---|
| 0a | Hotfix keamanan V1 — kode | V1 | ⏸ dilewati |
| 0b | Hotfix keamanan V1 — SQL RLS | V1 (Supabase) | ⏸ dilewati |
| 1a | Setup repo V2 (clone + remote baru + dokumen) | V2 | ✅ |
| 1b | Fondasi V2 (PostgreSQL dev, dependency, `src/server/db`) | V2 | ✅ |
| 2a | Snapshot skema & jumlah baris Supabase | V2 | ✅ |
| 2b | Migrasi `0001_baseline` | V2 | ✅ |
| 2c | Impor data V1 + pembanding jumlah baris | V2 | ✅ |
| 3a | Auth — database & inti server | V2 | ✅ |
| 3b | Auth — login, register, proxy, sesi di UI | V2 | ✅ |
| 3c | Auth — manajemen user & ganti password | V2 | ✅ |
| 4a–4f | Data layer per domain (Supabase → Kysely) — satu sprint | V2 | ✅ |
| 5 | Tema light & dark — token & fondasi (T1–T2) | V2 | ✅ |
| 6a | Server Windows: DB produksi, service, deploy | PC server | 🚧 sisa uji restart & rollback |
| 6b | Backup harian + uji restore + manual admin | PC server | ✅ (luar disk menunggu) |
| 7 | UAT & cutover | — | ⬜ |
| 8 | Tema per halaman (T3) + Live Stock (T4) | V2 | ⬜ |
| 9a | Improvement D10: warna tampilan custom | V2 | 🚧 |
| 9 | Improvement V2 lain (PRD §5.D) | V2 | ⏸ menunggu pilihan |

Branch kerja di repo V2: `main`. Fitur besar boleh pakai branch sementara (`feat/...`) lalu merge.

---

> **Tahap 0a & 0b dilewati** (keputusan Fillian, 30 Okt 2026): V1 akan ditinggalkan saat migrasi lokal.
> Konsekuensi: data Supabase V1 tetap terbuka sampai cutover → Tahap 7 **wajib** memutus akses Supabase
> di hari cutover. Rencana di bawah disimpan sebagai referensi bila keputusan berubah.

## Tahap 0a — Hotfix keamanan V1: kode ⏸ (repo V1)
**Tujuan:** tidak ada lagi kode yang memakai anon key hardcoded; semua query server pakai client server-only.
- Buat `src/lib/supabase-client/admin.ts` (service role, menolak dipanggil dari browser)
- 23 route API berjalan sebagai anon: 11 impor `@/lib/supabaseClient` + 12 membuat client anon sendiri → semua pakai `admin.ts`;
  `admin/users` juga dipindah ke `admin.ts` (satu sumber service role)
  (kalau tidak, route anon ikut rusak saat RLS diperketat di 0b)
- 3 file client (`KeywordRulesTab`, `useKeywordRule`, `useReviewAssets`): pakai browser client ber-sesi (`supabase-client/client.ts`)
- Hapus `src/lib/supabaseClient.ts`
- SQL audit (read-only) untuk melihat status RLS & policy production
**Selesai bila:** semua halaman jalan normal di Vercel setelah deploy; hasil SQL audit dikirim ke Claude.
**STOP**

## Tahap 0b — Hotfix keamanan V1: SQL RLS ⏸ (Supabase V1)
**Tujuan:** role `anon` tidak bisa membaca/menulis tabel apa pun; hanya user login berstatus `active`.
- Function `public.is_active_user()` (SECURITY DEFINER, anti-rekursi)
- Ganti policy allow-all → `TO authenticated USING (is_active_user())`
- `profiles`: baca milik sendiri; update hanya kolom `theme`
- Uji dengan `curl` + anon key → harus kosong/ditolak
**Selesai bila:** curl anon gagal, aplikasi tetap jalan untuk user aktif.
**STOP**

## Tahap 1a — Setup repo V2 ✅
- Tag `v1.0-cloud-ta` pada commit TA terakhir (`17e9862`), di-push ke repo V1 dan V2
- Folder lokal V2 = clone repo V1 → remote `origin` diarahkan ke `smart-wmsV2`, remote `v1` ke repo lama
- `.gitattributes` (LF, ARCHITECTURE D-19), README V2, dokumen `docs/v2/*` + `docs/chat-rule.md` V2
**Selesai bila:** `smart-wmsV2` berisi histori V1 + commit dokumen V2; `npm run dev` jalan lokal (masih Supabase).
**STOP**

## Tahap 1b — Fondasi V2 ✅
- Prasyarat di PC dev: Node.js 24 LTS (minimal 22.12), PostgreSQL 18 (installer EDB, termasuk pgAdmin 4)
- `deploy/windows/setup-db.sql` → role `smartwms_owner` + `smartwms_app`, database `smartwms_dev` (D-20)
- Dependency: `kysely`, `pg`, `bcryptjs`, `zod`, `server-only`; dev: `kysely-codegen`, `vitest`, `tsx`, `@types/pg`, `@types/node@24`
- `src/server/db/{create,index,migrate,types}.ts`, `migrations/`, `.kysely-codegenrc.json`, `.env.example` (+ `!.env.example` di `.gitignore`)
- Script npm: `dev` (port 3001), `db:migrate` (`latest`/`down`/`status`/`check`), `db:codegen`, `test`
**Selesai bila:** `npm run db:migrate -- check` terhubung ke PostgreSQL 18, `npm run db:migrate` & `npm run db:codegen` jalan tanpa error, `npm run dev` tetap jalan.
**STOP**

## Tahap 2 — Skema baseline & migrasi data
Dipecah tiga karena baseline harus ditulis dari skema **production** asli, bukan dari dokumentasi.

### 2a — Snapshot V1 ✅
- `bash scripts/v1/snapshot.sh` (read-only) → `db/v1-snapshot/schema.sql` + `db/v1-snapshot/row-counts.txt`
- Isi snapshot: struktur public, jumlah baris exact per tabel, prefix hash `auth.users`, FK ke schema lain, trigger `auth.users`, extension
**Selesai bila:** dua file snapshot ter-push ke repo.
**STOP**

### 2b — Migrasi baseline ✅
- `src/server/db/migrations/0001_baseline.ts` dari snapshot: tabel, constraint, index, function yang dipakai
- Dibuang: policy & `ENABLE ROW LEVEL SECURITY`, grant role Supabase (`anon`/`authenticated`/`service_role`), FK & trigger ke `auth.*` (ditangani Tahap 3), function `rls_auto_enable`; `extensions.uuid_generate_v4()` → `gen_random_uuid()`
- Database dikunci UTC (D-22); parser `timestamp` tanpa zona (D-21)
- `npm run db:codegen` → `types.ts`
**Selesai bila:** `npm run db:migrate` membuat semua tabel di `smartwms_dev`; `types.ts` berisi semua tabel V1.
**STOP**

### 2c — Impor data ✅
- `npm run db:import-v1 -- --confirm <db>`: salin 14 tabel public Supabase → lokal dengan `COPY` (ARCHITECTURE D-23); urut induk → anak; **satu transaksi** di tujuan (gagal = ROLLBACK); sumber dibaca READ ONLY dari satu snapshot; bisa diulang — dipakai lagi saat cutover
- Verifikasi otomatis per tabel: jumlah baris + checksum md5 isi, harus identik
- Data akun (`auth.users`) ditunda ke Tahap 3
**Selesai bila:** semua tabel cocok 100% dengan `row-counts.txt` / hitungan langsung.
**STOP**

## Tahap 3 — Auth V2
Dipecah tiga. Aturan auth lengkap: ARCHITECTURE §5.

### 3a — Database & inti server ✅
- Migrasi `0002_auth.ts`: `app_users`, `user_sessions`; `profiles` dihapus
- `db:import-v1` mengisi `app_users` dari `profiles` + hash `auth.users` (cek email/username kembar dulu)
- `src/server/auth/`: `policy.ts`, `password.ts`, `tokens.ts`, `session.ts`, `login.ts` + unit test
- UI **belum** berubah (V1 masih login lewat Supabase)
**Selesai bila:** migrasi & impor jalan; `app_users` berisi 4 akun dengan hash `$2a$10$`; `npm test` lolos.
**STOP**

### 3b — Login, register, proxy ✅
- Cookie sesi + `requireUser()`/`requireSuperAdmin()`; `proxy.ts` baru (cek cookie, tanpa Supabase)
- API `/api/auth/login`, `/api/auth/logout`, `/api/auth/register`, `/api/me` (+ simpan tema)
- Halaman `/login` (email atau username) & `/register`; `SessionContext` & `ThemeContext` tanpa Supabase
- Hapus `/forgot-password`, `/auth/callback`, `/auth/reset-password`, `src/lib/supabase-client/{client,server,middleware}.ts`
- `/api/admin/users` sementara: daftar user dari `app_users` (read-only); aksi ubah → 503 sampai 3c
**Selesai bila:** login akun V1 dengan password lama berhasil, logout, tema tersimpan, halaman terproteksi.
**STOP**

### 3c — Manajemen user ✅
- `/admin/users` + API: approve/reject/aktifkan, ubah role, tambah, hapus, **reset password** (password sementara + wajib ganti)
- Halaman ganti password (wajib bila `must_change_password`); ganti/reset → sesi lain dicabut
- Tidak boleh menonaktifkan / menurunkan role / menghapus diri sendiri atau Super Admin terakhir
- Aturan di `src/server/modules/users/service.ts` (bukan di UI); akun wajib ganti password ditolak 403 di API (kecuali ganti password & tema) dan diarahkan ke `/ganti-password`
**Selesai bila:** semua aksi Manajemen User V1 jalan + reset password.
**STOP**

## Tahap 4 — Data layer per domain ✅
Setiap route diganti ke Kysely, **kontrak API sama** (ARCHITECTURE D-08), diuji di halaman terkait.
> **Dikerjakan dalam satu sprint** (permintaan Fillian, 30 Okt 2026) — tabel sub-tahap di bawah tetap
> jadi daftar isi. Pengecualian ini hanya untuk Tahap 4; tahap berikutnya kembali STOP per tahap.

**Wajib di setiap route yang dimigrasi:** `requireUser()` (atau `requireSuperAdmin()`) di baris pertama handler. Sampai route dimigrasi, route data V1 hanya dijaga proxy (cek cookie) — celah ini harus tertutup sebelum cutover (PRD §7).

| Sub | Domain | Route |
|---|---|---|
| 4a | Master & ringan | `sj/tujuan`, `sj/templates`, `sj/master/jenis`, `sj/master/merk`, `keyword-rules/values`, `freshness` + `KeywordRulesTab`/`useKeywordRule` via API |
| 4b | Upload pipeline | `process`, `process/clear`, `lpp/process`, `lpp/clear`, `closing`, `staging`, `sj/import-wt` |
| 4c | Surat Jalan | `sj`, `pendingan`, `sj/report` |
| 4d | Analisa | `monitoring`, `lpp/monitoring`, `reconciliation`, `reclassify` + `useReviewAssets` via API |
| 4e | Dashboard & laporan | `dashboard/stats`, `stock/live`, `reports/dat-summary` (agregasi di SQL, D-10) |
| 4f | Bersih-bersih | Hapus `@supabase/*`, `supabase-client/`, env Supabase; file sampah V1 (mis. `(tailwind.config.ts)`, `bckp/`, daftar dikonfirmasi dulu); `next.config.ts` → `output: 'standalone'` |

**Hasil:**
- 23 route data V1 + 2 route baru (`/api/keyword-rules`, `/api/review/assets` — pengganti query
  Supabase langsung dari browser) memakai `src/server/modules/**`; semua memanggil `requireUser()` /
  `requireSuperAdmin()` (hapus SJ: Super Admin)
- `src/lib/supabaseClient.ts` (URL + anon key production hardcoded) dihapus; paket `@supabase/*` dihapus;
  `SUPABASE_DB_URL` tetap di `.env.example` khusus impor/cutover
- Keputusan baru: ARCHITECTURE D-25 s.d. D-29
- File sampah V1 (`(tailwind.config.ts)`, `bckp/`): perintah hapus diberikan terpisah, opsional.
  `Miscellaneous/` belum disentuh (berisi contoh PDF SJ WT yang masih berguna untuk uji)
**Selesai bila:** `tsc`/Vitest/`next build` bersih; tidak ada impor `@supabase`; uji paritas V1↔V2 lolos;
semua halaman jalan di PC dev dengan data hasil `db:import-v1`.
**STOP**

## Tahap 5 — Tema light & dark: token & fondasi ✅
- **T1:** token light sesuai STYLEGUIDE; **dark ikut STYLEGUIDE** versi gelap nyaman di mata
  (permintaan Fillian, D-30). Palet Tailwind lama dipetakan ke token lewat variabel CSS (D-31) →
  seluruh app ikut palet baru tanpa mengubah halaman; aturan `.light … !important` V1 dihapus
- **T2:** font `@fontsource` (hapus `next/font/google` → build tanpa internet), latar `app-backdrop`,
  utilitas `glass`/`glass-bar` (Sidebar, Topbar), radius 8/10/12/18/24, bayangan hangat,
  `:focus-visible`, scrollbar ikut tema
- Ikut dirapikan karena bagian bingkai/token: Sidebar & Topbar (token, `aria-current`, label
  sentence case ≥ 12px), warna grafik Dashboard (V1: teks sumbu putih → tak terlihat di light),
  token halaman Pendingan → token global
- Belum: komponen `Button`/`Panel`/`ConfirmDialog`, sentence case & ukuran font per halaman,
  Live Stock → Tahap 8
**Selesai bila:** semua halaman terbaca di light & dark; tidak ada teks < 4,5:1 (audit otomatis).
**STOP**

## Tahap 6 — Server Windows & backup
Dipecah dua: server jalan dulu (6a), baru backup diuji di atas server yang sudah jalan (6b).
Prasyarat: izin IT (PRD Q2 ✅), PC: Windows 11, i3 gen 12, NVMe 512 GB, RAM 8 GB (Q4).
Runbook: `docs/v2/DEPLOY-LOKAL.md`.

### 6a — DB produksi, service, deploy 🚧
- `deploy/windows/setup-server.ps1`: DB `smartwms` + role produksi sendiri (D-32), setelan PostgreSQL
  (D-34, `listen_addresses = localhost`), service WinSW akun LocalService (D-12), firewall TCP 3000
  Domain/Private, PC tidak sleep
- `deploy.ps1` / `rollback.ps1` / `status.ps1`: clone terpisah → build → rilis → migrasi → junction →
  health check + rollback otomatis (D-33)
- `GET /api/health` (publik), pool DB lazy (build tanpa env), header keamanan di `next.config.ts`
- ✅ 30 Okt: setup + deploy pertama sukses di PC (rilis `20261030-133805-fc70454`, health OK)
- ✅ LAN: Ethernet profil Private, `http://192.168.20.27:3000` lancar dari PC lain; data V1 diimpor ke
  `smartwms` (`db:import-v1` dengan `migrate.env` produksi)
- ✅ Pengaman data (D-38): kunci `import_v1_locked` di `smartwms` dipasang `deploy.ps1`; `import-v1.ts`
  menolak database berkunci / berisi data. **Sejak 30 Okt `smartwms` = sumber kebenaran — tidak ada impor ulang**
- ✅ 30 Okt di PC: deploy `bbf2b71`, `status.ps1` → "Kunci impor V1 : aktif sejak 2026-10-30 11:17 UTC";
  `releases` dibatasi 3 rilis (±34 MB/rilis), `src` ±670 MB stabil
- ✅ Deploy update berkali-kali (`7b183a5` → `aaa956d` → `56843a1` → `bbf2b71`), rilis lama dibersihkan otomatis
- ✅ 2 Nov: PC di-restart **tanpa login** → `http://192.168.20.27:3000` terbuka dari PC lain (Fillian);
  backup harian tetap jalan selama akhir pekan (1 Nov 18:30)
- ⏸ Uji `rollback.ps1` manual **ditunda** (keputusan Fillian 2 Nov): rollback otomatis di `deploy.ps1`
  sudah ada, mekanismenya sama (pindah junction). Uji saat deploy berikutnya: rollback → kembali
  `rollback.ps1 -Release <terbaru>`
- Sisa: DHCP reservation MAC Ethernet di router
**Selesai bila:** `http://<IP>:3000` terbuka dari PC lain; service menyala sendiri setelah PC restart
tanpa login; `deploy.ps1` kedua kali (update) dan `rollback.ps1` berhasil.
**STOP**

### 6b — Backup, restore, manual admin ✅
- `backup.ps1` (D-35): `pg_dump` custom, verifikasi, retensi 14 hari, salinan luar disk mingguan;
  dipanggil `deploy.ps1` sebelum migrasi
- `setup-backup.ps1`: Task Scheduler harian 18:30 (SYSTEM, jalan saat PC menyala bila terlewat)
- `restore.ps1`: uji restore ke DB terpisah + bandingkan jumlah baris; restore produksi dengan
  konfirmasi & backup pengaman
- `setup-viewer.ps1`: akun database baca-saja untuk pgAdmin (D-36)
- `status.ps1`: umur backup & salinan luar disk; URL per adapter (Public = tertutup), peringatan bila tidak ada jaringan Private/Domain
- `docs/v2/MANUAL-ADMIN-SERVER.md`: manual harian admin server; DEPLOY-LOKAL §8–9
- ✅ 30 Okt di PC: deploy `7b183a5` + backup predeploy (1,4 MB), task harian OK, uji restore 17 tabel
  identik dengan produksi, akun viewer dibuat
- Folder backup dipindah ke `D:\backup-database` (permintaan Fillian; partisi D: — bukan luar disk).
  ✅ Dipastikan 30 Okt: `setup-backup.ps1 -BackupDir`, semua backup sejak 16:26 + harian 18:30 di D:
- Menunggu: **salinan luar disk** (hardisk eksternal / PC lain)
**Selesai bila:** backup terjadwal jalan (hasil 0x0); uji restore lolos; salinan luar disk terisi.
**STOP**

## Tahap 7 — UAT & cutover ✅
- ⏭ Checklist UAT formal **dilewati** (keputusan Fillian 2 Nov): semua modul sudah dicoba langsung di
  server LAN dan dipakai harian; kendala diperbaiki berdasarkan laporan pengguna
- ~~Freeze input V1 → dump terakhir → import → compare-counts~~ **dibatalkan 30 Okt (D-38):** `smartwms`
  sudah berisi data V1 + input baru V2; impor ulang = TRUNCATE = data V2 hilang
- ✅ Freeze V1: Fillian (30 Okt) — **tidak ada input di V1 sejak impor 30 Okt** → salin selektif tidak diperlukan
- ✅ Dump terakhir Supabase (schema `public`): `D:\backup-database\supabase-v1-final.dump` (1,4 MB, 30 Okt 18:23;
  tidak dihapus retensi backup karena namanya bukan `smartwms_*`). Salinan ke flashdisk: menyusul
- ✅ Pengguna pindah ke URL LAN (`http://192.168.20.27:3000`)
- ✅ 2 Nov: project **Supabase di-pause** (anon key di repo publik tidak bisa dipakai lagi; bisa di-resume
  ≤ 1 tahun) dan project **Vercel V1 di-pause** (URL V1 → 503) — Fillian
- ⏸ Tag `v1.0-cloud-ta` di repo V1: nanti (belum diperlukan); archive repo V1 (read-only) setelah masa cadangan
- Database dev sesudah Supabase di-pause: `db:import-v1` tidak bisa dipakai lagi → isi dev dari backup produksi
**Selesai bila:** semua kriteria PRD §7 tercentang.
**STOP**

## Tahap 8 — Tema per halaman ⬜
- **T3:** per halaman: pakai class token, sentence case (ganti `uppercase`), ukuran font minimal, tombol ≥ 40px; hapus override lapisan kompatibilitas halaman tersebut
- Urutan: Pendingan → Upload → Rekap Alokasi → Daftar SJ → Buat SJ → Monitoring → Dashboard → Review → Reconciliation → Auth
- **T4:** Live Stock terakhir, uji di resolusi TV
**STOP per halaman**

## Tahap 9 — Improvement V2
Setiap improvement dari PRD §5.D mendapat sub-tahap sendiri di sini.

### 9a — Warna tampilan custom (PRD D10) ✅
- Halaman `/pengaturan/tema` (ikon palet di Topbar): 18 warna dasar tema terang & gelap bebas diubah
  (color picker + kode hex), pratinjau langsung di seluruh aplikasi, simpan/batal/semua ke bawaan,
  info keterbacaan (hanya info, tidak membatasi)
- Warna turunan dihitung CSS (`:root.theme-custom`, color-mix) — tanpa CSS/JS tambahan per halaman
- Migrasi `0003_theme_custom` (`app_users.theme_custom jsonb`), `PATCH/GET /api/me`, anti-flash
- Jalan keluar: `/pengaturan/tema?reset-theme`
- 🐞 2 Nov (laporan Fillian): pindah halaman lalu kembali ke *Warna Tampilan* → seluruh app tampil warna
  **bawaan** (refresh = benar lagi). Penyebab: draft halaman diisi warna bawaan di render pertama → dianggap
  "ada perubahan" → efek pratinjau memasang warna bawaan. Fix: draft langsung dari warna tersimpan;
  pratinjau ulang hanya saat mode terang/gelap benar-benar berganti
**Selesai bila:** warna tersimpan & ikut antar-perangkat, tanpa kedipan saat halaman dibuka.
**STOP**

### 9c — Surat Jalan: nama pembuat & jarak kolom (permintaan Fillian 2 Nov) ✅
- Kolom tanda tangan **"Dibuat"** di PDF = username akun yang membuat SJ (dulu selalu "Admin GA").
  Disimpan **server** di `surat_jalan.created_by` dari sesi (`POST /api/sj`, `POST /api/sj/import-wt`) —
  nilai dari browser diabaikan; edit SJ tidak mengubah pembuat. Cetak ulang dari Daftar SJ memakai
  pembuat tersimpan; SJ lama (pembuat tidak tercatat: "Admin User"/"Admin GA"/kosong) tetap "Admin GA"
  (`src/lib/sjCreator.ts`)
- PDF: kolom Qty rata tengah (7%) + Satuan diberi jarak kiri (9%), Keterangan 25% → 23%
**Selesai bila:** SJ baru tercetak dengan nama pembuat; Qty & Satuan tidak menempel.
- ✅ 2 Nov: deploy `7fee133`, dicek Fillian
**STOP**

### 9d — Manajemen User: edit data akun (permintaan Fillian 2 Nov) ✅
- Tombol **Edit** (ikon pensil) di setiap baris "Semua User", termasuk akun sendiri → modal username / NIK /
  email (hanya field yang berubah dikirim). Pilihan Fillian: cukup username (tanpa kolom "nama lengkap")
- `PATCH /api/admin/users { id, username?, nik?, email? }` (Super Admin; zod strict; tidak boleh digabung
  dengan role/status) → `updateUserProfile()`; unik tanpa beda huruf besar/kecil → 409
- Sesi tidak dicabut: nama baru langsung dipakai (sesi dibaca ulang dari DB per request); SJ lama tetap
  mencatat nama lama (`created_by` = catatan sejarah)
**Selesai bila:** Super Admin bisa mengganti username user lain/sendiri; login & SJ baru memakai nama baru.
- ✅ 2 Nov: deploy `fcd7a51` (Fillian)
**STOP**

### 9f — Monitoring: Export PDF ikut filter + flag diketik (permintaan Fillian 2 Nov) ✅ (`4d19152`)
- 🐞 Export PDF (Rekap DAT) selalu berisi SEMUA data, tidak ikut filter seperti Export Excel. Fix: filter
  dipindah ke `src/lib/monitoringFilter.ts` dan dipakai **tabel, Export Excel, dan server PDF** (satu fungsi);
  `POST /api/reports/dat-summary { cost_center, quick, tags }` → PDF hanya baris yang cocok, judul halaman
  menulis "Filter: …", nama file ikut filter. `GET ?cost_center=` tetap (tanpa filter lain)
- Flag bisa diketik langsung: `jenis:printer ink jet;merk:canon` + Enter → 2 flag (pemisah `;`, nama kolom
  tanpa beda huruf besar/kecil, alias `kode`/`kategori`/`invoice`/`desk`/`merek`). Berlaku di mode Semua Kolom
  (flag langsung menyaring saat diketik, Enter menjadikan chip, teks polos tetap pencarian biasa) dan di mode
  kolom (teks polos tetap jadi flag kolom yang dipilih — perilaku lama). Nama kolom tak dikenal = teks biasa
**Selesai bila:** PDF = data yang tampil di tabel untuk filter yang sama; flag diketik membentuk chip.
**STOP**

### 9g — Rekap Alokasi: filter SJ Keluar / SJ Masuk (permintaan Fillian 2 Nov) ✅ (`c2eef97`)
- `/sj/report`: tombol **Jenis SJ: Semua · SJ Keluar · SJ Masuk** (di baris Periode) dengan jumlah item
  masing-masing sesuai filter lain yang aktif; warna sama dengan No. SJ di tabel (keluar cyan, masuk hijau).
  Ikut ke tabel, statistik, Export Excel (nama file `Report-Alokasi-SJ-Masuk-…`, label periode) dan Reset
**Selesai bila:** memilih SJ Masuk/Keluar hanya menampilkan & mengekspor jenis itu.
**STOP**

### 9h — Monitoring DAT: kolom Kode Tujuan (permintaan Fillian 2 Nov) ✅ (`dcd4179`)
- Kode aset diisi di Rekap Alokasi → Monitoring DAT menampilkan **Kode Tujuan** = kode toko dari SJ yang
  memakai kode itu. Keputusan Fillian: 1 kode di beberapa SJ → **SJ terakhir**; transaksi terakhir **SJ masuk
  → kosong** (barang sudah kembali ke CGA). Aturan sama dengan pemulihan tag Allocated saat upload DAT
- Dihitung saat dibaca (`latestTujuanByKode()` di `src/server/modules/assets/queries.ts`, satu query
  `distinct on`), tidak disimpan → ikut berubah saat kode di Rekap Alokasi diubah/dihapus dan tetap ada setelah
  upload DAT. Alur Rekap Alokasi & tag Allocated **tidak diubah**
- Kolom tabel (bisa diurutkan, tooltip: nama toko + No. SJ + tanggal), **Export Excel** (kolom "Kode Tujuan"),
  **bisa dicari**: dropdown "Kode Tujuan" / ketik `tujuan:T001` (cocok kode atau nama toko), ikut pencarian
  Semua Kolom dan Export PDF
**Selesai bila:** kode aset yang dialokasikan ke SJ keluar menampilkan kode tokonya di Monitoring.
**STOP**

### 9i — Bounty Hunter: Tagih via WhatsApp (permintaan Fillian 2 Nov) ✅ (`2aa4fbd`)
- Tombol **Tagih via WA** di daftar bounty → modal berisi pesan tagihan utang **belum lunas** sesuai filter
  AS (kartu Wanted) & kata cari: per AS (urut bounty terbesar), barang × sisa (sebagian ditulis "2 dari 3"),
  toko, sejak kapan + umur, keterangan, total. Teks bisa diedit → **Buka WhatsApp** (`wa.me/?text=`, pilih
  kontak/grup di WhatsApp Desktop/Web) atau **Salin teks**. `buildWaMessage`/`waLink` di `src/lib/bounty.ts`
- Nomor HP AS tidak disimpan (belum diminta) → kontak dipilih di WhatsApp
- ✅ dideploy `8a4c0f9`. Revisi (Fillian 2 Nov: pesan terlalu panjang): pesan **ringkas** 1 baris per barang
  (`• Monitor ×2 dari 3 · T10 · 21 hari`, tanpa keterangan/nama toko) + **Export Excel** (tombol "Excel" di
  toolbar & "Unduh Excel" di modal; sheet **Per AS** ringkas + **Detail**, format Rupiah, judul digabung) untuk
  di-copy ke WA sebagai gambar (`src/lib/bountyExport.ts`)
- ✅ dideploy `057c6ab`. Fillian: pesan WA kembali **detail** (untuk chat pribadi ke 1 AS — pilih AS di list
  Wanted dulu); ringkasan banyak AS lewat Excel
- Revisi tampilan (Fillian 2 Nov: AS ±70): **kartu Wanted dihapus**; daftar bounty naik dan di sampingnya
  **list Wanted** (tabel 3/4, list 1/4 pada layar ≥ 1280 px; di layar lebih kecil list di atas tabel): peringkat,
  inisial, jumlah barang & umur, bounty; cari inisial; klik = filter; list bisa di-scroll sendiri & menempel

### 9j — Pendingan Alokasi: daftar per kota bisa dibuka/tutup (permintaan Fillian 2 Nov) ✅ (`8a4c0f9`)
- Judul kota di daftar kiri `/sj/pendingan` = tombol buka/tutup (ikon panah) + "N toko · M item" + tanda
  "X tinggi" bila ada toko berurgensi tinggi. Bawaan tertutup; kota yang dibuka diingat di browser
  (localStorage). "Buka semua / Tutup semua kota". Selalu terbuka bila filter 1 kota / hanya 1 kota, dan kota
  dari toko yang sedang dipilih. Isi per kecamatan & alur pendingan tidak berubah

### 9l — Edit / hapus SJ tidak lagi menghapus data alokasi (temuan scan 17 Des) ✅
- Sebelumnya edit SJ (mis. ganti pembawa saja) menghapus lalu membuat ulang semua item, sehingga Kode Asset,
  status Mutasi Oracle/WT dan Kode Tujuan di Rekap Alokasi & Monitoring hilang, sementara tag `Allocated`
  tertinggal di aset
- `updateSJFull` sekarang mencocokkan item lama menurut `id` (klien lama tanpa id: menurut urutan bila jenis
  sama). Item yang cocok hanya diubah kolom form-nya; kode & status mutasi tetap. Item baru di-insert, item
  yang dibuang dari form dihapus
- Kode hanya berubah bila form mengirim `kode_asset` (SJ masuk). Bila kode diganti, Mutasi Oracle direset
  (aset berbeda), Mutasi WT tetap
- Tag `Allocated` dibersihkan untuk kode yang tidak lagi dipakai SJ mana pun (item dibuang, kode diganti,
  SJ dihapus). Kode yang masih dipakai SJ lain tetap `Allocated`
- Duplikat baris di form = item baru (id tidak ikut disalin)

### 9m — Rekap Alokasi: cari menurut Kode Aset (permintaan Fillian 17 Des) ✅
- Pilihan "Kode Aset" di dropdown Cari `/sj/report` (sebagian kode, huruf besar/kecil sama); "Semua Field"
  ikut mencari kode aset. Memakai kode terkini, termasuk yang baru diubah di halaman tanpa reload
- Peringatan kode kembar sekarang menyebut SJ pemakainya ("dipakai di SJ-Manual/…") + tombol "lihat" yang
  mereset semua filter lalu mencari kode itu, jadi baris pemakainya pasti tampil walau beda periode / jenis SJ

### 9n — Pendingan Alokasi: perbaikan buka/tutup kota + ringkasan per barang (permintaan Fillian 17 Des) ✅
- Bug: kota dari toko yang sedang dipilih dipaksa terbuka, jadi judul kota itu tidak bisa ditutup (dan
  setiap klik hanya membalik status tersembunyi). Sekarang buka/tutup murni dari klik; setelah simpan
  "Pendingan Baru", kota toko tersebut dibuka sekali
- Ringkasan per barang di atas halaman: chip per jenis (total unit + jumlah toko), ikut filter kota/urgensi/
  arah. Klik chip = filter daftar toko & item ke jenis itu (klik lagi / "Filter: … ✕" untuk melepas)
- Panel kanan saat belum memilih toko = tabel rekap per barang (Total, Kirim, Tarik, Toko, sebaran per kota).
  Tombol "Rekap per barang" di panel toko untuk kembali
- Judul kota lebih menonjol: kartu bergaris aksen, nama kota lebih besar, badge "N toko" & "N unit", baris
  ringkas jenis per kota (mis. "CPU 3 · Dual Screen 2")
- Jenis dikelompokkan tanpa beda huruf besar/kecil ("cpu" = "CPU")

### 9o — Catatan User: catat bug / kendala alur / ide (permintaan Fillian 17 Des) ✅
- Menu baru "Catatan User" (`/admin/catatan`), **khusus Super Admin** (menu, halaman, dan API)
- Catatan: judul, jenis (Bug / Kendala alur / Ide), prioritas, halaman/menu, detail (langkah sampai masalah
  muncul), status (Baru / Dikerjakan / Selesai), solusi. Tercatat siapa & kapan membuat/mengubah/selesai
- Tab Belum selesai / Selesai / Semua, filter jenis, cari teks. Urutan: dikerjakan → baru → selesai, lalu
  prioritas, lalu terbaru. Status bisa diganti langsung dari kartu. Hapus pakai konfirmasi dua klik
- "Salin untuk Claude": markdown dari catatan yang sedang tampil, siap ditempel ke chat; cadangan salin untuk
  akses http LAN (bukan secure context) + tombol "Unduh .md"
- Migrasi `0006_user_notes` (jalan otomatis saat deploy)

### 9p — Bounty Hunter: Master AS (catatan user Fillian 17 Des) ✅
- Masalah: inisial AS diketik bebas di form bounty → AS dobel / tidak seragam (mis. JTO & JT0)
- Halaman baru **Bounty Hunter → Master AS** (`/bounty/as`, semua user): tambah, edit (inisial & nama),
  hapus, cari; kolom utang aktif, barang belum kembali, jumlah catatan
- **Tambah banyak**: tempel daftar (2 kolom dari Excel, atau `INISIAL; Nama`, `INISIAL - Nama`, dst.) dengan
  pratinjau baru / ubah nama / sudah ada; inisial yang sudah ada → nama diperbarui
- **Gabung**: AS dobel / salah ketik → semua catatan bounty-nya pindah ke AS yang benar (riwayat tiap
  catatan mendapat "AS digabung: X → Y"), AS asal dihapus
- Hapus hanya untuk AS tanpa catatan (termasuk yang sudah dihapus) — selain itu diarahkan ke Gabung
- Form Catat bounty: AS **hanya dipilih dari Master AS** (tampil inisial + nama, tidak bisa ketik AS baru);
  API menolak inisial yang belum terdaftar. Menu Bounty Hunter jadi grup: Daftar Bounty & Master AS

### 9q — Perbaikan kecil: tanggal WIB, hapus tujuan aman, salin di LAN, warna catatan Monitoring (17 Des) ✅
- **Tanggal WIB** (temuan scan #5): `src/lib/dates.ts` (`todayWib`, `addDaysIso`, `monthStartIso`). Tanggal
  bawaan Buat SJ / SJ Masuk, preset Rekap Alokasi (Hari Ini, Kemarin, Minggu Ini, Bulan Ini), filter periode
  Daftar SJ, tanggal cadangan impor PDF WT, dan nama file ekspor tidak lagi memakai tanggal UTC
  (dulu jam 00.00–06.59 WIB terbaca kemarin dan "Bulan Ini" mulai dari tanggal terakhir bulan lalu)
- **Hapus Master Tujuan** (temuan scan #3): dialog menampilkan pemakaian dulu — dipakai SJ → tidak bisa
  dihapus; punya pendingan → ditampilkan jumlah item/unit yang ikut terhapus + centang konfirmasi; catatan
  bounty → tokonya dikosongkan. Server menolak hapus bila jumlah pendingan belum dikonfirmasi. Pesan gagal
  hapus kini tampil di dialog (dulu tidak terlihat)
- **Salin teks di LAN**: tombol salin pesan WA Bounty, kode warna tema, dan password sementara memakai
  `copyText` (cadangan untuk http://192.168.x.x)
- **Warna Catatan Monitoring**: token tema baru "Catatan Monitoring" (`--note`) di Warna Tampilan → Teks;
  bawaan terang `#7A4A10` (7:1 di kartu putih), gelap `#E2B26A`; ikut dicek di panel Keterbacaan

### 9r — Upload DAT aman (temuan scan #2) ✅
- Dulu: DAT lama dihapus dulu lalu diisi per batch → upload putus = data setengah & tag Allocated hilang;
  file salah langsung menghapus catatan Monitoring; tidak ada konfirmasi; dua orang bisa upload bersamaan;
  batch gagal tetap dianggap "selesai parsial"
- Sekarang: batch masuk ke **tabel sementara**; DAT yang dipakai aplikasi tidak disentuh sampai user
  mengonfirmasi. **Ringkasan perubahan** sebelum ganti: baris lama → baru, aset keluar / baru (+ contoh kode),
  catatan Monitoring yang terhapus, tag Allocated yang lepas, jumlah per cost center yang berubah
- **Peringatan** (wajib centang "Saya sudah cek"): baris turun ≥ 20%, cost center hilang total, ≥ 25%
  catatan Monitoring terhapus
- **Ganti DAT** = satu transaksi (gagal di tengah → tidak ada yang berubah). Batch gagal / Batalkan / halaman
  ditutup → sesi dibatalkan, DAT lama utuh. Kirim ulang batch tidak dobel; kode kembar di file ditolak
- **Satu upload pada satu waktu**; upload lain yang masih berjalan bisa "Ambil alih"; sesi ditinggal > 30 menit
  batal otomatis. Riwayat upload (siapa, kapan, ringkasan) tersimpan di `dat_uploads`
- Endpoint lama `/api/process/clear` → 410 (halaman lama yang masih terbuka tidak bisa menghapus DAT)
- Ikut diperbaiki: "DAT terakhir" di Sidebar mundur 7 jam (jam UTC terbaca sebagai jam lokal)
- Migrasi `0007_dat_upload_staging` (jalan otomatis saat deploy)

### 9s — Surat Jalan: tombol "Simpan Draft" disembunyikan (temuan scan #10, keputusan Fillian 17 Des) ✅
- Mekanisme draft tidak terpakai dan tombolnya sering terpencet saat mau membuat SJ sungguhan → tombol
  "Simpan Draft" di Buat SJ dihilangkan (SJ Masuk memang tidak punya draft). Status draft di database/API tetap
  ada (tidak ada perubahan data)
- SJ draft lama yang dibuka lewat Edit: tombolnya "Submit Surat Jalan" dan tersimpan sebagai submitted
- #4 (aksi berbahaya untuk semua admin): tetap seperti sekarang — keputusan Fillian, belum pernah bermasalah

### 9t — Meja Mutasi: mempermudah mutasi Oracle (lalu Web Tracking) (permintaan Fillian 18 Des) 🚧
Alur manual sekarang (±1.578 aset/bulan): cari item belum mutasi di Rekap Alokasi → cari kode aset (SN di
Monitoring, atau aset sejenis yang masih kosong) → tempel ke Rekap → Oracle Forms: Find Assets (Asset Number,
Book IDM_REG_SMG_COM) → Assignments: Unit Change −Units / +Units, Expense Account & Location (Shift+F5 dari baris
1, ganti segmen Toko / Cost Center / Karyawan) → Done → centang di SmartWMS. Fokus Oracle dulu, WT menyusul.
- Status: **dalam pengembangan** (label di menu & halaman, keputusan Fillian 18 Des) — dilanjutkan setelah Data Fisik
- **9t-1 ✅ antrean + saran kode aset**: menu Surat Jalan Manual → **Meja Mutasi** (`/sj/mutasi`). Item aktiva di
  SJ keluar (bukan draft) yang belum mutasi Oracle, dikelompokkan per SJ. Saran kode otomatis: SN di deskripsi
  DAT (huruf/angka, ≥ 5 karakter) → kalau tidak ada, aset sejenis yang bebas (tidak Allocated, tidak dipakai SJ
  aktif, tanpa Kode Tujuan; sejak 10a: fisik Baik / belum dicek — catatan Monitoring tidak lagi dipakai) dari CGA1 (barang baru) / CGA2 (bekas), merk sama
  diutamakan, kode terlama dulu; CGA3 tidak pernah. Kode bisa diganti manual / "Cari aset…"; diterapkan
  sekaligus (server cek: ada di DAT, tidak dipakai SJ lain yang belum mutasi, tidak dobel). Info stok kurang.
  Tab "Siap mutasi Oracle": salin kode aset & kode tujuan, tombol Oracle ✓
- **9t-1b ✅ (11e, 25 Des) saran kode v2** (Catatan Fillian 25 Des): SN cocok tetap disarankan walau gudang lain / fisik
  Rusak/Service (diberi tanda). Sejenis diurutkan: fisik Baik/belum dicek > gudang sesuai (baru CGA1, bekas CGA2;
  gudang lain bila habis) > merk sama > Baik > kode terkecil; Rusak/Service paling akhir; Hilang/Dipinjam/Mutasi & CGA3
  tidak pernah. UI: badge gudang & fisik, peringatan, ringkasan "perlu dicek", panel "Cara SmartWMS memilih kode aset".
  Saran tidak dicentang otomatis — user mengecek & mencentang sendiri per item (tanpa "Centang semua").
- **9t-1c ✅ (11g, 25 Des) bug Gun Scanner**: item baru Honeywell mendapat CGA2 merk lain padahal CGA1/Honeywell ada —
  penyebab: saran dibagikan item per item (SJ terlama dulu), jadi item tua tanpa merk menghabiskan aset yang lebih cocok
  untuk item lain. Kini dibagikan bertingkat untuk seluruh antrean (fisik tersedia · gudang sesuai · merk sama → tingkat
  berikutnya; item ber-merk didahulukan dalam satu tingkat); jenis/merk dibandingkan tanpa beda spasi/tanda baca;
  tombol "Kenapa kode ini?" (rincian semua aset sejenis + status + aset jenis DAT beda).
  Usulan berikutnya: "paling lama di cost center" memakai tanggal masuk CGA (butuh riwayat DAT/penerimaan).
- **9t-2a ✅ (12a, 25 Des) CSV TEMPLATE_ASSIGNMENT Oracle**: Oracle menerima file `TEMP_ASSIGNMENT_SMG_<YYYYMMDD>.csv`
  (SERIAL_NUMBER,NEW_TOKO,NEW_DEPT,NEW_SUB_DEPT; toko ATAU dept, yang lain default 0000 / 000000; sub default 00000000)
  untuk mutasi banyak aset sekaligus — robot/AutoHotkey kemungkinan tidak diizinkan, jadi ini jalurnya. Tab "Siap mutasi
  Oracle": usulan isian dari tujuan SJ (TOKO TERLAMPIR → tujuan WT per item; sub-coce dari DAT), dipilih manual, divalidasi,
  "Buat CSV Oracle" → file + catatan (0022) → Mutasi Oracle tercentang; riwayat file (unduh lagi, batal bila belum
  diupload) + status per item terhadap DAT terbaru (✓ Dimutasi / menunggu DAT / masih di CGA).
- **9t-2b ✅ (12b, 25 Des) revisi uji coba**: label Toko Tujuan / Dept Tujuan / Sub Coce; kotak Sub Coce langsung
  menampilkan semua pilihan saat diklik (DAT + pernah dipakai, ketik untuk menyaring, kode lain boleh); kolom toko & dept
  merah bila terisi dua-duanya; baris disorot saat hover / sedang diedit (juga di tab Perlu kode). Oracle tidak menolak
  kode yang sama di upload berikutnya (pengajuan terakhir yang berlaku) → kode di file aktif tidak bisa diekspor lagi
  dari item mana pun; "Kembalikan yang masih di CGA" (migrasi 0023) untuk mengekspor ulang setelah DAT menunjukkan gagal.
- **9t-2c ✅ (12c, 25 Des) tebakan Sub Coce**: tidak diisi di SJ; Meja Mutasi menebak dari keterangan SJ (merek/produk:
  point cafe, yummy coffee gold, sosis, saybread, steam, …) → statistik jenis barang (DAT + riwayat CSV; selalu satu
  sub-coce ≥ 3 data) → jenis yang umumnya default tetap default → produk khusus "bisa beberapa" ikut barang pasti di SJ
  yang sama → riwayat toko tujuan (toko satu merek kopi) → selain itu wajib dipilih (tombol pilihan cepat). Sub-coce DAT
  per kode hanya info. Aturan manual per jenis (master) menyusul bila data tersedia.
- **9t-2d ✅ (12d, 25 Des) validasi Mutasi Oracle oleh DAT**: log TEMPLATE_ASSIGNMENT tidak akurat (tertulis 3 sukses,
  nyatanya 4) → patokan DAT. Setiap upload DAT: item SJ keluar ber-centang Mutasi Oracle yang kodenya sudah tidak di DAT
  → ✓ Dimutasi; masih di CGA → centang dilepas otomatis (migrasi 0024 oracle_dilepas_at/ket), kembali ke Meja Mutasi
  dengan keterangan, file CSV asal mencatat "kembali ke antrean (otomatis)". Pengaman: hanya yang dicentang ≥ 1 jam
  sebelum upload DAT, hanya transaksi SJ terakhir kode itu, item lama tanpa waktu centang tidak disentuh. Ringkasan di
  hasil upload DAT & banner Meja Mutasi. Berlaku juga untuk centang manual di Rekap Alokasi.
- **9t-2 lembar Oracle**: Units/Unit Change, segmen Expense Account & Location per aset (toko / departemen /
  SJ masuk ke CGA), prodsus → Karyawan = sub-coce DAT. Butuh: kode departemen (Cost Center), kode CGA, contoh
  string Expense Account & Location yang sudah benar
- **9t-3 (opsional)**: pengetik otomatis Oracle (AutoHotkey) yang berhenti sebelum Done
- **Web Tracking**: setelah Oracle selesai (Fillian akan kirim screenshot per langkah)

## Tahap 10 — Data Fisik & Stock Opname (permintaan Fillian 18 Des)
Data utama ke-3 di samping DAT (Oracle) dan LPP (Web Tracking). Catatan Monitoring tetap catatan bebas (sering
berisi posisi barang), bukan penanda barang terpakai.

### 10a — Data Fisik ✅ (kode) 🚧 (deploy)
- Menu **Data Fisik** (`/fisik`): semua aset DAT + status fisik **B**aik / **M**utasi / **H**ilang / **R**usak /
  **S**ervice / **D**ipinjam (tidak ada data = "Belum dicek"), lokasi di gudang, peminjam + tanggal (wajib bila
  Dipinjam), keterangan, rasio nilai buku (tercatat ÷ perolehan; 0% = saatnya diremajakan)
- Filter status (dengan jumlah), gudang, jenis, cari; pilih banyak → ubah sekaligus; klik baris → detail + riwayat
  (siapa, kapan, dari → ke, sumber manual / SO / SJ)
- Data Fisik disimpan per kode aset, tetap ada saat DAT diganti
- Meja Mutasi: saran kode memakai Data Fisik (Baik / belum dicek), bukan catatan Monitoring
- Migrasi `0008_asset_fisik`

### 10b — Otomatis dari Surat Jalan ✅ (kode) 🚧 (deploy, bersama 10a)
- Kode aset di **SJ keluar** → fisik **Mutasi**. **SJ masuk** → kolom baru **Kondisi** per barang AT di form
  Penerimaan Barang (Baik / Rusak / Service; kosong = Baik), karena barang kembali tidak selalu baik
- Status diturunkan dari transaksi SJ terakhir kode itu (tanggal terbaru; SJ draft diabaikan), dihitung ulang hanya
  saat ada kejadian SJ untuk kode itu: SJ dibuat / dihapus, kode diisi / diganti (Rekap Alokasi, Meja Mutasi, form),
  kondisi diubah, item ditambah / dibuang, atau tanggal / status / jenis SJ berubah. Edit biasa (pembawa, qty) dan
  centang Oracle/WT tidak menimpa status yang diubah manual
- Kode dilepas dari semua SJ → status kembali ke status manual / SO terakhir; tidak ada → "Belum dicek"
- Pengisian awal saat migrasi: kode yang transaksi SJ terakhirnya keluar → Mutasi (data fisik yang sudah ada tidak
  disentuh; SJ masuk lama tidak diisi karena kondisinya tidak diketahui)
- Migrasi `0009_fisik_dari_sj` (kolom `surat_jalan_items.kondisi` + pengisian awal)

### 10c — Stock Opname + KKSO ✅ (kode) 🚧 (deploy, bersama 10a + 10b)
- Menu **Stock Opname** (`/so`): buka sesi per gudang (CGA1 / CGA2 / CGA3 / Semua), nomor `SO/CGA/YYYY/MM/NN`.
  Daftar aset = **snapshot DAT** saat sesi dibuka (+ status & lokasi fisik terakhir)
- **SO per jenis barang** (permintaan Fillian 18 Des): saat membuka sesi bisa centang satu / beberapa jenis (mis. hanya
  GUN SCANNER; daftar jenis + jumlah aset per gudang, tanpa beda huruf besar/kecil); kosong = semua jenis. Beberapa
  sesi boleh berjalan bersamaan selama gudang ATAU jenisnya tidak bersinggungan. Jenis tampil di daftar, halaman isi
  hasil, KKSO, dan laporan
- **KKSO** (cetak / simpan PDF, A4 lanskap, urut lokasi → jenis → kode): kode aset, deskripsi, tgl perolehan
  (= Tgl Dokumen DAT), rasio nilai buku, lokasi, kotak B / H / R / S / M / D, keterangan, 8 baris kosong AT Lebih,
  tanda tangan Dibuat / Diperiksa / Mengetahui
- **Isi hasil** (`/so/input`): klik B/H/R/S/M/D per baris, atau ketik kode aset → Enter → tekan huruf (cepat dari
  KKSO kertas); D wajib isi peminjam; lokasi & keterangan per baris; tersimpan otomatis; filter belum diisi / per
  hasil; "Sisa = Baik"; keterangan **terakhir diisi** (siapa, kapan, kode) + per baris "diisi oleh · jam"; **AT Lebih** (jenis, merk, SN, kode di label, kondisi, qty, lokasi, keterangan)
- **Selesaikan**: hasil → Data Fisik dalam satu transaksi (sumber SO + nomor di riwayat; lokasi kosong tidak menghapus
  lokasi lama); baris kosong boleh dibiarkan (tidak mengubah Data Fisik) dengan konfirmasi; sesi terkunci.
  **Laporan hasil SO** (ringkasan per hasil, aset selain Baik, AT Lebih, tanda tangan). Batalkan = tidak diterapkan
- Migrasi `0010_stock_opname`

- Revisi 18 Des: KKSO & halaman isi SO diurutkan **jenis → merk → gudang (CGA1→CGA3) → kode aset terbesar dulu**;
  kolom **Gudang** berwarna khas CGA1/CGA2/CGA3 di KKSO, Laporan, dan halaman isi SO
- Revisi 18 Des (2): KKSO + lembar **Summary Stock Opname** — per gudang: jenis barang, total item, merk, unit
- Revisi 18 Des (3): isi SO **massal** (Shift+klik hasil / centang baris → hasil, lokasi, keterangan), filter gudang;
  **Keterangan SO = Catatan Monitoring** (satu data); kotak isian pudar + tombol ×
- Revisi 18 Des (4): **Monitoring** + kolom **Fisik** (dropdown, filter chip & flag `fisik:`), **Lokasi**, **Last Update**
  (DD-MMM-YY), Fisik/Lokasi bisa diedit (langsung jadi Last Update); hasil SO masuk saat SO diselesaikan (opsi A)
- Revisi 18 Des (5): KKSO — **AT Lebih jadi lembar sendiri** dengan tanda tangan (tanda tangan 2×: daftar aset & AT Lebih)
- Revisi 18 Des (6): **SO × Rekap Alokasi** (D-48) — aset dialokasikan ditandai & otomatis M, Selesaikan SO melewati baris yang
  berubah sesudah dihitung, sumber "sj" tidak direbut, konfirmasi kode ber-fisik bermasalah; tanda tangan KKSO tidak terpotong
- Revisi 31 Des ✅: AT Lebih diinput seperti Buat Surat Jalan Manual — tabel banyak baris, dropdown yang bisa diketik,
  duplikat baris ↓ (tanpa SN & kode label, kursor ke SN), simpan semua sekaligus (aksi `at_lebih_tambah_banyak`, satu
  transaksi), draf tersimpan di browser per sesi. Jenis tetap dari daftar DAT; **merk boleh di luar daftar** (ejaan master
  bila cocok, selain itu dirapikan spasinya).

### 10f — Versi sistem + menu Tentang Sistem ✅ (kode) 🚧 (deploy, bersama 10a–10c) (permintaan Fillian 18 Des)
- Format versi **`V<update besar>.<DDMMYY>.<kode commit GitHub>`**, mis. `V2.181226.a986fc3`. Mayor dari
  `MAYOR_SEJAK` di `src/lib/version.ts` (V1 = era Supabase, V2 sejak 30 Okt 2026); tanggal = tanggal commit (WIB)
- Menu **Tentang Sistem** → **Tentang SmartWMS** (penjelasan singkat, 3 data utama, daftar menu, versi yang berjalan)
  dan **Riwayat Update** (semua update per versi, nomor urut, jenis Fitur / Perbaikan / Peningkatan, cari, detail,
  perubahan teknis disembunyikan bawaan). Versi juga tampil di kotak bawah Sidebar
- Sumber riwayat = commit git: `deploy.ps1` menjalankan `scripts/build-info.ts` → `build-info.json` di folder rilis.
  Kalimat untuk pengguna ditulis di pesan commit dengan baris **`Catatan-rilis: …`** (boleh beberapa baris); tanpa
  itu, judul commit dipakai (awalan `feat(x):` & kode tahap dibuang)

### 10d — SO dari HP lewat bot Telegram (ide, dikaji dulu) ⬜
- Scanner barcode di PC tidak dilanjutkan (keputusan Fillian 18 Des). Label aset berisi kode aset. Kajian: server
  harus bisa menjangkau api.telegram.org dari jaringan kantor, data aset melewati server Telegram (perlu izin),
  dan siapa saja yang boleh memakai bot

### 10e — Rekonsiliasi 3 data (DAT × LPP × Fisik) ✅ (kode) — halaman Monitoring → Rekonsiliasi 3 Arah
- Per kode aset (semesta DAT ∪ LPP ∪ Data Fisik): gudang menurut DAT & LPP + status fisik → 15 kesimpulan dalam 3 tingkat
  (Perlu tindakan / Perlu dicek / Sesuai) dengan saran tindakan (`src/lib/rekon3.ts`, teruji). Tujuan alokasi & No. SJ ikut.
- Filter tingkat / kesimpulan / gudang / cari, Export Excel (Ringkasan + Detail). Rekonsiliasi DAT vs LPP lama tetap.

### 10q — Hapus Stock Opname ✅ (kode)
- Hanya SO berstatus **Dibatalkan** (tidak pernah mengubah Data Fisik). Daftar aset & AT Lebih dihapus; baris sesi disimpan
  sebagai penanda (`dihapus_at/by`, migrasi 0014) supaya nomor SO tidak dipakai ulang. SO Berjalan/Selesai tidak bisa dihapus.
- Perbaikan: hasil M otomatis untuk aset dialokasikan kini juga pada SO yang sudah berjalan (SO lama / alokasi baru),
  disinkronkan setiap halaman isi SO dibuka (`so_item.alokasi_ditinjau`, migrasi 0015).
- 10r ✅ (kode) Hasil SO "dari Data Fisik": aset yang punya status Data Fisik langsung berhasil status itu (opsi B,
  24 Des), mengikuti perubahan Fisik selama SO berjalan, tidak ditulis ulang saat selesai bila tidak disentuh petugas.
  Sidebar "DAT terakhir" = waktu upload selesai (`dat_uploads.finished_at`) & langsung segar setelah upload.
- 10s ✅ (kode) AT Lebih: jenis/merk dropdown dari database (divalidasi server), gudang per baris untuk SO semua gudang;
  saat SO selesai tiap unit masuk Data Fisik → bagian AT Lebih (migrasi 0016 `fisik_at_lebih`, backfill SO lama), ikut
  Ringkasan Data Fisik bertag AT Lebih; Akui dengan kode aset DAT (Data Fisik kode = kondisi & lokasi) / Hapus / Kembalikan.
- 10t ✅ (kode) Rekap Alokasi: kategori item AT ber-kode dari kode asetnya di DAT, selain itu dari jenis (tanpa beda
  huruf/spasi); chip "Tanpa kategori" & "Jenis ≠ DAT"; ejaan jenis/merk SJ disamakan dengan master saat disimpan; tanda
  "Jenis baru — tanpa kategori" di form SJ; Filter kolom di judul tabel (DAN antar kolom, koma = atau, "=" sama persis).
- 10u ✅ (kode) Live Stock: panel DAT vs Fisik per jenis (DAT · ada di gudang B+R+S · selisih D/M/H/belum · AT Lebih
  + bar kondisi), kartu CGA1/CGA2/CGA3 berjajar & lebih besar (CGA3 terpisah, di luar total), pie kecil per gudang.

### 9b — Pemilih warna lanjutan ✅ (9b-1 `59bb5e9`, 9b-2 `0d2d7b3`)
Dipecah per tahap kecil (preferensi Fillian), masing-masing berhenti untuk dicek:
- **9b-1 Preset & bagikan warna** ✅ kode — `src/lib/theme/presets.ts`: 7 preset (Bawaan, Laut, Hutan, Senja,
  Anggur, Grafit, Kontras tinggi) untuk terang & gelap, **dijaga test kontras AA 4.5:1** (11 pasangan × 2 mode);
  klik = isi draft (belum tersimpan), kartu aktif ditandai "dipakai". `src/lib/theme/share.ts`: Unduh file
  `smartwms-warna.json` / Salin kode / Buka file / Tempel kode (format `smartwms-tema` v1, disaring
  `sanitizeCustomTheme`, maks 20 KB). Tanpa perubahan database/API.
- ✅ 9b-1 dideploy (`59bb5e9`)
- **9b-2 Roda warna** ✅ (deploy `0d2d7b3`) — `src/components/ColorPicker.tsx`: tombol contoh warna → panel roda (cincin hue
  + kotak kepekatan/kecerahan) + "warna lain di tema ini"; seret mouse/jari, keyboard (panah ±1,
  Shift ±10), hue diingat saat warna abu-abu, Esc/klik luar menutup, panel membuka ke atas bila ruang di
  bawah kurang. Konversi HSV di `src/lib/theme/color.ts` (diuji). Kolom hex tetap ada
- ~~Edit warna turunan satu per satu~~ — **tidak dikerjakan**: ±50 warna turunan dihitung dari 18 warna dasar
  (D-37); membukanya = data per user ±4× lebih besar dan warna mudah tidak serasi. Ganti warna dasar sudah
  mengubah turunannya

### 9e — Bounty Hunter: catatan pinjaman/janji AS ✅ (9e-1 `85a5d87`, 9e-2 `ebaef9c`, dicek Fillian)
Masalah (Fillian 2 Nov): AS (Area Supervisor, inisial mis. "JTO") meminjam barang (mis. printer dot matrix
untuk toko kelolaannya) dan berjanji mengembalikan barang rusaknya; janji terlupa, atau barang dikembalikan
ke orang lain. Semua user perlu bisa melihat & memperbarui.
- Input: AS (**dropdown + tambah baru**, inisial disimpan huruf besar → "jto" = "JTO"), jenis barang
  (dropdown sama dengan Buat SJ), jumlah, toko (opsional, dropdown Tujuan SJ), keterangan, tanggal ditetapkan
- Daftar per AS: kekurangan apa saja, sejak kapan, **nilai bounty = Rp10.000 × jumlah barang belum kembali**
  (naik bila utang baru, turun saat diselesaikan)
- Ceklist **bisa sebagian** (kembali 1 dari 2 → sisa tetap utang, bounty turun sesuai jumlah); catat siapa &
  kapan menandai selesai
- **Semua user** boleh tambah, edit, ceklist, dan hapus (keputusan Fillian)
- **9e-1 Database + API** ✅ kode — migrasi `0005_bounty` (D-39), `src/lib/bounty.ts` (aturan + test),
  `src/server/modules/bounty/service.ts`, `GET/POST/PATCH/DELETE /api/bounty` (zod strict, pesan Indonesia).
  Hapus = soft delete + riwayat
- **9e-2 Halaman** ✅ kode — `/bounty` + menu Sidebar "Bounty Hunter" (semua user): ringkasan (total bounty,
  barang belum kembali, AS berutang, utang tertua), kartu **Wanted** per AS urut bounty terbesar (klik = filter),
  daftar dengan tab Belum kembali / Lunas / Semua + cari, **kotak ceklist** per catatan (kosong / sebagian /
  lunas) → modal jumlah yang kembali + catatan, Batalkan tanda, Ubah, Riwayat, Hapus (dengan alasan).
  Form: AS dropdown + ketik inisial baru, jenis = master jenis SJ (boleh ketik), toko = Tujuan SJ (opsional),
  tanggal (default hari ini WIB), keterangan. Utang ≥ 7 hari ditandai warna peringatan
  (`src/app/bounty/page.tsx`, `src/components/bounty/BountyModals.tsx`, `src/hooks/useBounty.ts`)
**Selesai bila:** semua user bisa mencatat, menandai kembali (sebagian/semua), dan melihat total bounty per AS.
**STOP**

### Lainnya ⏸
Menunggu pilihan Fillian dari PRD §5.D.

## 11 — Otomatisasi SJ Web Tracking (25 Des 2026)
Semi-otomatis: SmartWMS menyiapkan SJ WT, bookmarklet mengisi form WT di browser user (sudah login), user klik Submit,
nomor SJ WT tercatat balik. Robot penuh ditolak (simpan password, WT rapuh, nomor SJ dokumen resmi).
- 11a ✅ (kode) Master Pembawa (0017, `/sj/pembawa`) + saran pembawa di Buat SJ + aturan WT (`src/lib/webTracking.ts`).
- 11b ✅ (kode) Antrian SJ WT (`/sj/antrian-wt`, migrasi 0018): paket per tujuan + pembawa (≤ 20 item), isian WT
  (Dikirim Dari dari LPP WT/DAT, campuran → GA; Dikirim ke langsung/TOKO; Dibawa Oleh; NIK; Nama), "perlu tujuan" untuk
  SJ TOKO TERLAMPIR (saran dari keterangan), catat nomor SJ WT → Mutasi WT tercentang, riwayat + batalkan.
- 11c ✅ (kode) Bookmarklet "SmartWMS → WT" (`public/wt/smartwms-wt.js`): tiket per paket (0019 `wt_tugas`, token 2 jam,
  JSONP `/api/wt/paket`), form SJ WT diisi di bingkai (Tipe, Dikirim Dari, kode aset, Dikirim ke/Toko, Dibawa Oleh, NIK,
  Nama) tanpa menekan Submit; nomor SJ WT dibaca setelah Submit & bisa disalin. Diuji dengan tiruan halaman WT.
- 11d ✅ (kode) Nomor SJ WT tercatat otomatis setelah Submit: bookmarklet → JSONP `/api/wt/selesai` (token tiket, migrasi
  0020 `wt_tugas.nomor/selesai_at`; idempoten, nomor lain ditolak, batas 12 jam) → `catatNomorWT` (Mutasi WT tercentang).
- 11f ✅ (kode) Pengaman SJ WT dobel + catatan SJ WT permanen (Catatan 25 Des: WT membuat SJ baru untuk tiap Submit yang
  sampai — klik Submit berkali-kali / refresh saat loading → SJ dobel, penghapusan lewat Head Office). Bookmarklet: klik
  Submit pertama diteruskan, berikutnya diblokir; form ditutup tirai "sedang diproses"; refresh/tutup tab → konfirmasi
  browser; jawaban tanpa nomor → Submit tetap terkunci sampai "Buka kunci Submit". Migrasi 0021 `wt_tugas.submit_at/
  submit_n` + JSONP `/api/wt/submit` → Antrian & bookmarklet memperingatkan "Submit sudah ditekan, cek WT dulu". Tombol
  Batalkan nomor dihapus; item bernomor SJ WT terkunci (Rekap: Mutasi WT & kode; Edit SJ: kode/AT/buang item; hapus SJ).
- 11h ✅ (kode) Keterangan item SJ → kolom keterangan tiap baris "Daftar List Alat" WT (apa adanya, kosong dibiarkan,
  dirapikan & tanpa karakter yang ditolak ASP.NET, maks. 100 karakter + peringatan karena batas WT tidak diketahui).
- 11i ✅ (bug 30 Des) Tabrakan dua tab: "Daftar List Alat" WT disimpan di server per sesi login → dua paket diisi
  bersamaan di satu browser saling tercampur (kode paket A ikut ke SJ toko B). Bookmarklet: kunci satu paket per
  browser (localStorage + detak, "Ambil alih" dengan konfirmasi; tab yang diambil alih tidak bisa Submit), cek kode
  asing di daftar sebelum mengisi (tawarkan hapus via Delete WT), cek saat Submit (daftar = persis kode paket, Dikirim
  Dari / ke / Toko tidak berubah; diblokir, bisa dilanjutkan dengan konfirmasi), nomor dicatat hanya ke kode paket
  yang benar-benar terkirim (`/api/wt/selesai?kode=`).
- Revisi 30 Des (ikut rilis 11i): pencarian SEMUA kolom (mengandung, tanpa beda huruf besar/kecil & spasi ganda —
  `src/lib/cariTeks.ts`) di Antrian SJ WT (paket, perlu tujuan, tab "Sudah dibuat" dicari di server lewat
  `/api/sj/antrian-wt/riwayat?cari=`) dan Meja Mutasi (termasuk keterangan, kode saran/pilihan + deskripsi DAT, usulan
  Oracle). Rekap Alokasi: filter Belum Oracle / Belum Keduanya memakai status yang sama dengan badge "✓ Dimutasi".
- 11j ✅ Antre otomatis pengisi WT: tab ke-2 dst. tidak ditolak tetapi antre (urutan klik bookmarklet); begitu tab yang
  mengisi mendapat nomor SJ / ditutup, tab terdepan mengisi sendiri. Judul tab menandai status (⏳ antre · ▶ mengisi ·
  ✅ siap Submit · ✓ nomor). Ambil alih tetap tersedia lewat tombol di bar (dengan konfirmasi).
- Revisi 30 Des: tombol × (Bersihkan) + Esc di kotak cari Antrian SJ WT & Meja Mutasi (`src/components/KotakCari.tsx`).
- 11k ✅ Antrian SJ WT: satu paket = satu No SJ SmartWMS (dulu gabungan semua SJ bertujuan + pembawa sama, sehingga
  kode SJ lain ikut ke SJ WT). Kunci `tujuan|pembawa|No SJ#n`; SJ "TOKO TERLAMPIR" tetap dipisah per tujuan WT; maks 20
  item; paket urut tanggal SJ (terlama dulu). Kotak paket & judul bookmarklet menyebut No SJ.
- 11l ✅ Pengaman SJ WT dobel lintas tab / PC / admin (audit 31 Des): gerbang Submit di server (/api/wt/gerbang, atomik
  per item — kode sudah tercatat / paket sudah di-Submit tiket lain sejak tiket ini dibuat / tiket > 12 jam → diblokir;
  SmartWMS tak menjawab → batal); periksa ulang paket saat dibuka & setelah antre; peringatan "Sedang dibuka di Web
  Tracking" di kartu Antrian; mode manual tetap membandingkan daftar alat dengan kode tiket; nomor SJ yang ditolak
  disimpan (0032); jejak tiket ber-Submit disimpan permanen. Fitur cek SJ WT dobel menunggu langkah dari user.
- 15a ✅ **Cek SJ WT Dobel** (/sj/cek-wt-dobel): kode aset dari Antrian SJ WT (tiket ber-Submit, rentang tanggal, opsi
  belum pernah dicek) atau upload Excel 1 kolom → bookmarklet (token `cek_…`) membaca WT → Laporan → Detail Alat
  (/EDPDetailReport, hanya membaca) → dobel = 2+ "Surat Jalan" berturut-turut tanpa "Penerimaan" (src/lib/wtDobel.ts);
  preview kode dobel (+ nomor berurutan), riwayat alat, ekspor Excel, riwayat cek, lanjutkan setelah sesi WT habis (0033).
- 16a ✅ **Rekap BTB** (/sj/btb, menu Surat Jalan Manual): unggah banyak PDF Bukti Terima Barang PPSP sekaligus (dibaca di
  browser, src/lib/btbPdf.ts) → pratinjau (Nomor BTB yang sudah ada dilewati) → rekap per baris barang format "REKAP BARANG
  DATANG" Tim Aset + kode barang/type, harga/PPN/total, keterangan; alokasi dari kode toko di Keterangan (Master Tujuan) atau
  atas nama (perlu dicek; ubah: pilih Master Tujuan / ketik bebas); filter header seperti Rekap Alokasi; ekspor Excel (0034).
- Sidebar 31 Des ✅: Rekap BTB menu utama; Surat Jalan Manual dipecah → Surat Jalan Manual (5) · Web Tracking (3) · master SJ ke Kelola Data (id & alamat tetap).
- Revisi 30 Des: saran tujuan WT dari keterangan juga mengenali kode toko saja ("HP PCAFE / TRQ2") dan "TOKO TRQ2";
  dua kode berbeda → tanpa saran (ambigu).
- Revisi 30 Des: "Dikirim Dari" paket mengikuti lokasi Web Tracking (LPP) saja — satu kode tanpa lokasi WT ("-", mis.
  baru dimutasi WT dari toko ke CGA, belum ada di LPP terakhir) → GA. Dulu lokasi kosong diambil dari DAT / diabaikan.

## 13 — Classification: audit & mesin v2 (25 Des)
- 13a ✅ Audit & Simulasi (hanya membaca) — tab baru di Classification. Temuan mesin sekarang: aturan terlama menang
  (PC mengalahkan MESIN KOPI PC, MEJA mengalahkan MEJA DISPLAY D1), urutan acak bila created_at kembar, hanya - / . ,
  sebagai pemisah (PRINTER(EPSON) → Unknown), merk menempel nomor model tak terbaca (HONEYWELL1450G), ejaan nilai
  ganda (PRINTER/Printer), reclassify hanya Unknown. Simulasi calon mesin v2 (src/lib/classifierV2.ts) per aset.
- 13a hasil di data kantor: 42 perubahan simulasi v2 semuanya SALAH (suku cadang vs barang induk: KOMPRESSOR vs COOLER
  2 PINTU, MATA PRINTER vs PRINTER LQ, BBN/BOX/TAILGATE vs KENDARAAN NIAGA, LCD MONITOR 15" vs LCD CCTV); bagian lain 0,
  Unknown 27 → 27. Mesin v1 dipertahankan; "yang paling spesifik menang" dibatalkan.
- 13b ✅ Prioritas aturan terlihat (migrasi 0025: prioritas = urutan lama persis, suku_cadang) + tingkat suku cadang
  (selalu menang) + ▲▼ + pratinjau dampak (tambah/ubah/hapus/pindah/suku cadang; "kalah oleh" untuk aturan baru) +
  hapus menyarankan Edit + reklasifikasi SEMUA aset setiap aturan berubah (juga tombol Reclassify) + Audit Aturan:
  usulan suku cadang (tandai langsung) & aturan yang tidak pernah berlaku.
- 13c ✅ Riwayat perubahan aturan (migrasi 0026 keyword_rules_log: aksi, sebelum → sesudah, dampak, oleh) + Pulihkan
  aturan terhapus ke prioritas semula (dengan pratinjau) + alarm upload DAT: aset berdeskripsi sama yang jenis/merk-nya
  berubah (penyebab aturan) → ringkasan upload & tab Audit Aturan.

## 14 — SO Aktiva AS (pemantauan SO aset toko oleh Area Supervisor)

Alur lapangan: AS SO aset di toko → isi Gform "Absen SO Aktiva AS" → Tim Aset menarik spreadsheet jawaban → analisa.
Keputusan user 30 Des: satu Gform/spreadsheet untuk semua bulan (admin mengganti opsi Periode tiap bulan); spreadsheet
ber-akses "siapa saja yang punya link" — link TIDAK boleh bisa diakses publik dari repo; ditarik hanya saat tombol
ditekan; pengguna hanya Tim GA Aset; Data EDP ditunda (pengembangan); analisa dari spreadsheet dulu.

- 14a ✅ Menu Monitoring → SO Aktiva AS: link spreadsheet disimpan di database server (samaran saja ke browser, tidak di
  log), "Tarik data dari Gform" (CSV ekspor Google, ganti seluruh salinan; gagal → data lama tetap), daftar jawaban per
  periode + cari. Kolom dicari dari judul pertanyaan. Kode toko F/T + 3 (`src/lib/kodeToko.ts`, juga dipakai saran
  tujuan WT).
- 14b ✅ Tab Pembagian Area: unggah file pembagian area (hasil meeting cabang) → pratinjau (periode dari judul file,
  bisa diganti; aktif F/T, AS, AM, tutup, take over; dibandingkan angka jumlah di file) → simpan (mengganti periode yang
  sama) / hapus periode. Baris judul & kolom dicari dari judulnya; status per baris dari isi kolom AS/AM ("TOKO TUTUP",
  "TOKO TO") & nama toko "(TUTUP …)". Tabel AM di kanan (No. HP) tidak dibaca / disimpan.
- 14c ✅ Menu atas baru **Monitoring SO Toko** (bukan workflow gudang — permintaan user): Analisa SO AS (/so-toko), Jawaban
  Gform, Pembagian Area, Data SO AS (/so-toko/data-so-as); /so-as dialihkan. Unggah laporan Oracle MONITORING_OAT (nama
  "data SO AS", bukan "data EDP"; Tanggal OAT = Opname Aktiva Tetap) per bulan, file FRC & REG (boleh sekaligus), pratinjau
  → simpan (ganti periode × jenis) / hapus; daftar per toko (sudah / sebagian / belum OAT, tanggal, jam, aset, qty rusak /
  hilang / lebih input AS, stiker rusak). Tabel umum so_oat_* dengan sumber AS / IC (SO IC menyusul).
- 14c2 ✅ Analisa memakai Tanggal OAT (keputusan user): sudah SO = ada Tanggal OAT; Gform = absen AS; selisih dua arah (isi
  Gform tapi OAT belum → proses H+1 / buat CO ke EDP; OAT ada tapi Gform tidak diisi → daftar AS & toko); sebagian
  ditandai; tempelan "-" di spreadsheet diabaikan bila file periode itu ada. Batas solusi = rumus Tim Aset (≤1 hari
  "Proses H+1", ≥2 "Silakan buat CO ke EDP"); tanpa file → cadangan rumus List Toko; satu jenis saja → mode campur.
- 14c3 ✅ Submenu **Kondisi Aset** (/so-toko/kondisi): rekap qty rusak / hilang / lebih / stiker rusak (kolom OAT input AS)
  dalam unit + kode aset; kartu ukuran (mengurutkan semua tabel); tab Per AM / AS (klik AS → tokonya), Per jenis aset
  (deskripsi tanpa nomor seri SN/IMEI; klik → toko bermasalah), Per toko (toko teratas, filter AM/AS, rincian aset per toko).
  Agregasi di database; toko di file tanpa pembagian area → kelompok "Di luar pembagian area". 14f ⏳ Unggah data SO IC + perbandingan
  hasil SO IC vs SO AS.
- 14d ✅ Tab Analisa (tab bawaan): progres per AM → AS (F/T, %, toko belum per AS), toko belum SO (filter AM, cari),
  kondisi dari jawaban terbaru (barcode GA / label / kendala / proses SO — klik untuk daftar toko), perlu dicek (di luar
  pembagian area + alasan, diisi AS lain, setelah cut off, dijawab > 1×), cut off per periode (ditentukan user; sisa /
  lewat hari). Aturan: sudah SO = ≥ 1 jawaban berkode toko itu di periode sama; AS lain tetap dihitung, diberi tanda.
  Data asli Desember = hitungan manual Tim Aset (110 / 833, per AM sama persis).
- 14d2 ✅ (koreksi 14a+) Baris tanpa cap waktu ternyata BUKAN sampah: tempelan data EDP oleh Tim Aset (toko sudah SO
  menurut EDP, AS tidak isi Gform; satu blok per periode, bertanda "ok") — rumus List Toko menghitungnya. Kini dibaca
  sebagai sumber "data EDP", ikut menghitung sudah SO tetapi tampil terpisah (via Gform · via data EDP); kolom tanda
  ok/nok (tak berjudul) dideteksi dari isinya — hanya "ok" yang dihitung. Hasil Desember = rumus Tim Aset toko per toko
  (771 + 2 toko yang tak tercakup rentang rumus F4:F834). Tampilan Analisa dirombak: kartu utama + batang bertumpuk,
  per AM lebih lega (urut progres terendah, chip toko belum), gradasi persentase 0% merah → 50% kuning → 100% hijau,
  kondisi jawaban berbatang + klik → tabel toko (AS, AM, tanggal, foto). Tab Jawaban: pilihan sumber Gform / Data EDP.
  Nanti (14c) sumber EDP bisa diganti tarikan Oracle langsung.
- 14e ⏳ Ekspor Excel + template WhatsApp penagihan AS (teks, bisa diedit, disalin).

