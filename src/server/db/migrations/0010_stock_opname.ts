import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0010 — Stock Opname (ROADMAP 10c, ARCHITECTURE D-45).
//
//   so_sesi      satu sesi SO per gudang (CGA1/CGA2/CGA3/SEMUA), opsional dibatasi jenis barang
//                (jenis_filter kosong = semua jenis). Nomor SO/CGA/YYYY/MM/NN.
//   so_item      SNAPSHOT aset DAT saat sesi dibuka (KKSO dicetak dari sini, jadi daftar tidak berubah
//                walau DAT diganti) + hasil hitung B/H/R/S/M/D, lokasi, peminjam, keterangan.
//   so_at_lebih  "AT Lebih": fisik ada di gudang tapi tidak ada di DAT.
//
// Sesi "selesai" → hasil diterapkan ke Data Fisik (sumber 'so', ref = nomor SO) dan sesi terkunci.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table so_sesi (
      id           uuid primary key default gen_random_uuid(),
      nomor        text not null unique,
      gudang       text not null check (gudang in ('SEMUA', 'CGA1', 'CGA2', 'CGA3')),
      jenis_filter text[] not null default '{}' check (cardinality(jenis_filter) <= 50),
      tanggal      date not null,
      petugas      text not null default '' check (length(petugas) <= 200),
      catatan      text not null default '' check (length(catatan) <= 1000),
      status       text not null default 'berjalan' check (status in ('berjalan', 'selesai', 'batal')),
      created_by   text not null default '',
      created_at   timestamptz not null default now(),
      finished_by  text,
      finished_at  timestamptz,
      ringkasan    jsonb
    )
  `.execute(db);
  await sql`create index so_sesi_created_idx on so_sesi (created_at desc)`.execute(db);

  await sql`
    create table so_item (
      so_id            uuid not null references so_sesi (id) on delete cascade,
      kode_asset       text not null,
      deskripsi        text not null default '',
      jenis            text not null default '',
      merk             text not null default '',
      gudang           text not null default '',
      tanggal_dokumen  text not null default '',
      biaya_perolehan  bigint not null default 0,
      jumlah_tercatat  bigint not null default 0,
      status_awal      text,
      lokasi_awal      text not null default '',
      hasil            text check (hasil is null or hasil in ('baik', 'mutasi', 'hilang', 'rusak', 'service', 'dipinjam')),
      lokasi           text not null default '' check (length(lokasi) <= 100),
      peminjam         text not null default '' check (length(peminjam) <= 150),
      keterangan       text not null default '' check (length(keterangan) <= 500),
      diisi_oleh       text,
      diisi_at         timestamptz,
      primary key (so_id, kode_asset),
      constraint so_item_dipinjam_wajib_peminjam check (hasil is distinct from 'dipinjam' or length(btrim(peminjam)) > 0)
    )
  `.execute(db);

  await sql`
    create table so_at_lebih (
      id             uuid primary key default gen_random_uuid(),
      so_id          uuid not null references so_sesi (id) on delete cascade,
      jenis          text not null check (length(btrim(jenis)) between 1 and 100),
      merk           text not null default '' check (length(merk) <= 100),
      serial_number  text not null default '' check (length(serial_number) <= 100),
      kode_label     text not null default '' check (length(kode_label) <= 40),
      kondisi        text not null default 'baik' check (kondisi in ('baik', 'rusak', 'service')),
      qty            integer not null default 1 check (qty between 1 and 9999),
      lokasi         text not null default '' check (length(lokasi) <= 100),
      keterangan     text not null default '' check (length(keterangan) <= 500),
      created_by     text not null default '',
      created_at     timestamptz not null default now()
    )
  `.execute(db);
  await sql`create index so_at_lebih_so_idx on so_at_lebih (so_id)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists so_at_lebih`.execute(db);
  await sql`drop table if exists so_item`.execute(db);
  await sql`drop table if exists so_sesi`.execute(db);
}
