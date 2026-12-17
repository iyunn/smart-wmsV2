import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0007 — Upload DAT aman (ROADMAP 9r, ARCHITECTURE D-42; temuan scan #2).
//
// Dulu: hapus assets_raw dulu, lalu isi per batch → upload putus di tengah = data setengah,
// tag Allocated hilang; file salah langsung menghapus catatan Monitoring; dua orang bisa
// upload bersamaan. Sekarang batch masuk ke tabel SEMENTARA, user melihat ringkasan
// perubahan, lalu "Ganti DAT" menukar isi assets_raw/assets_clean dalam SATU transaksi.
//
//   dat_uploads      satu baris per percobaan upload (juga jadi riwayat: siapa, kapan, hasil).
//                    Hanya boleh SATU yang berstatus 'berjalan' (unique partial index).
//   dat_upload_rows  baris DAT + hasil klasifikasi, per upload. Dihapus setelah selesai/batal.
//                    PK (upload_id, kode_asset) → kode kembar di file ketahuan saat batch masuk.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table dat_uploads (
      id           uuid primary key default gen_random_uuid(),
      status       text not null default 'berjalan' check (status in ('berjalan', 'selesai', 'batal')),
      file_name    text not null default '' check (length(file_name) <= 255),
      total_rows   integer not null check (total_rows between 1 and 200000),
      created_by   text not null default '',
      created_at   timestamptz not null default now(),
      updated_at   timestamptz not null default now(),
      finished_at  timestamptz,
      finished_by  text,
      ringkasan    jsonb
    )
  `.execute(db);
  await sql`create unique index dat_uploads_satu_berjalan on dat_uploads ((true)) where status = 'berjalan'`.execute(db);
  await sql`create index dat_uploads_created_idx on dat_uploads (created_at desc)`.execute(db);

  await sql`
    create table dat_upload_rows (
      upload_id              uuid not null references dat_uploads (id) on delete cascade,
      batch_index            integer not null,
      kode_asset             text not null,
      deskripsi              text,
      toko                   text,
      kategori_oracle        text,
      status                 text,
      kuantitas              integer,
      biaya_perolehan        bigint,
      jumlah_tercatat        bigint,
      invoice_number         text,
      tanggal_dokumen        text,
      sub_coce               text not null,
      is_prodsus             boolean not null,
      original_description   text,
      normalized_description text,
      jenis                  text,
      merk                   text,
      kategori               text,
      confidence             text,
      primary key (upload_id, kode_asset)
    )
  `.execute(db);
  await sql`create index dat_upload_rows_batch_idx on dat_upload_rows (upload_id, batch_index)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists dat_upload_rows`.execute(db);
  await sql`drop table if exists dat_uploads`.execute(db);
}
