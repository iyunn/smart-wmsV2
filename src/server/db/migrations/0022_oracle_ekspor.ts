import { type Kysely, sql } from "kysely";

// 0022 — tahap 12a: CSV TEMPLATE_ASSIGNMENT Oracle dari Meja Mutasi. Setiap file yang dibuat dicatat (isi CSV disimpan
// untuk diunduh ulang) beserta item-nya, supaya item yang sama tidak terekspor dua kali (setiap upload = pengajuan
// mutasi baru di Oracle) dan hasilnya bisa dicek terhadap DAT berikutnya.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists oracle_ekspor (
      id          uuid primary key default gen_random_uuid(),
      nama_file   text not null,
      isi         text not null,
      jumlah      integer not null,
      status      text not null default 'aktif' check (status in ('aktif', 'batal')),
      dibuat_oleh text not null default '',
      dibuat_at   timestamptz not null default now(),
      batal_oleh  text,
      batal_at    timestamptz
    )`.execute(db);
  await sql`create index if not exists oracle_ekspor_dibuat_idx on oracle_ekspor (dibuat_at desc)`.execute(db);
  await sql`
    create table if not exists oracle_ekspor_item (
      ekspor_id    uuid not null references oracle_ekspor(id) on delete cascade,
      item_id      uuid not null references surat_jalan_items(id) on delete cascade,
      kode_asset   text not null,
      new_toko     text not null,
      new_dept     text not null,
      new_sub_dept text not null,
      primary key (ekspor_id, item_id)
    )`.execute(db);
  await sql`create index if not exists oracle_ekspor_item_item_idx on oracle_ekspor_item (item_id)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists oracle_ekspor_item`.execute(db);
  await sql`drop table if exists oracle_ekspor`.execute(db);
}
