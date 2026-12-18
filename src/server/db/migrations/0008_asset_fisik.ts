import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0008 — Data Fisik (ROADMAP 10a, ARCHITECTURE D-43). Data utama ke-3 di samping DAT (Oracle) dan LPP
// (Web Tracking): kondisi FISIK tiap kode aset.
//
//   asset_fisik      satu baris per kode aset yang pernah dicek. Tidak ada baris = "belum dicek".
//                    Disimpan per kode_asset (bukan FK ke assets_raw) supaya tetap ada saat DAT diganti.
//   asset_fisik_log  riwayat setiap perubahan (siapa, kapan, dari → ke, sumber: manual / so / sj).
//
//   status: baik (ada di gudang) | mutasi (sudah dipakai/dikirim) | hilang | rusak | service | dipinjam
//   dipinjam ⇒ peminjam wajib diisi.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table asset_fisik (
      kode_asset      text primary key check (length(btrim(kode_asset)) between 1 and 40),
      status          text not null check (status in ('baik', 'mutasi', 'hilang', 'rusak', 'service', 'dipinjam')),
      lokasi          text not null default '' check (length(lokasi) <= 100),
      peminjam        text not null default '' check (length(peminjam) <= 150),
      dipinjam_sejak  date,
      keterangan      text not null default '' check (length(keterangan) <= 500),
      sumber          text not null default 'manual' check (sumber in ('manual', 'so', 'sj')),
      updated_by      text not null default '',
      updated_at      timestamptz not null default now(),
      constraint asset_fisik_dipinjam_wajib_peminjam check (status <> 'dipinjam' or length(btrim(peminjam)) > 0)
    )
  `.execute(db);
  await sql`create index asset_fisik_status_idx on asset_fisik (status)`.execute(db);

  await sql`
    create table asset_fisik_log (
      id            bigint generated always as identity primary key,
      kode_asset    text not null,
      status_lama   text,
      status_baru   text not null,
      lokasi_lama   text,
      lokasi_baru   text not null default '',
      catatan       text not null default '',
      sumber        text not null default 'manual',
      ref           text not null default '',
      oleh          text not null default '',
      created_at    timestamptz not null default now()
    )
  `.execute(db);
  await sql`create index asset_fisik_log_kode_idx on asset_fisik_log (kode_asset, created_at desc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists asset_fisik_log`.execute(db);
  await sql`drop table if exists asset_fisik`.execute(db);
}
