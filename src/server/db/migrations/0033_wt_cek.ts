import { type Kysely, sql } from "kysely";

// 0033 — tahap 15a (31 Des): Cek SJ Web Tracking dobel. Satu "cek" = daftar kode aset (dari Antrian SJ WT atau upload
// Excel) yang diperiksa bookmarklet di WT → Laporan → Detail Alat; hasil per kode disimpan sebagai riwayat.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists wt_cek (
      id             uuid default gen_random_uuid() primary key,
      token          text not null unique,
      sumber         text not null check (sumber in ('antrian', 'excel')),
      keterangan     text not null default '',
      total          integer not null default 0,
      dibuat_oleh    text not null,
      dibuat_at      timestamptz not null default now(),
      kedaluwarsa_at timestamptz not null,
      selesai_at     timestamptz
    )`.execute(db);
  await sql`
    create table if not exists wt_cek_kode (
      cek_id    uuid not null references wt_cek(id) on delete cascade,
      kode      text not null,
      urutan    integer not null,
      status    text not null default 'antre' check (status in ('antre', 'aman', 'dobel', 'tidak_ada', 'gagal')),
      deskripsi text not null default '',
      lokasi    text not null default '',
      grup      jsonb,
      riwayat   jsonb,
      pesan     text not null default '',
      dicek_at  timestamptz,
      primary key (cek_id, kode)
    )`.execute(db);
  await sql`create index if not exists wt_cek_kode_kode_idx on wt_cek_kode (kode, dicek_at desc)`.execute(db);
  await sql`create index if not exists wt_cek_dibuat_idx on wt_cek (dibuat_at desc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists wt_cek_kode`.execute(db);
  await sql`drop table if exists wt_cek`.execute(db);
}
