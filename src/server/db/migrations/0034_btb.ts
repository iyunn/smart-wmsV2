import { type Kysely, sql } from "kysely";

// 0034 — tahap 16a (31 Des): Rekap BTB (Bukti Terima Barang cetakan PPSP, bukan BTB Web Tracking). PIC BTB / Tim Aset
// mengunggah PDF → satu baris btb_dok per Nomor BTB + baris barang di btb_item. Alokasi (atas nama) dari Keterangan:
// kode toko yang ada di Master Tujuan → nama toko; selain itu teks atas nama (alokasi_dicek = false sampai dicek user).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists btb_dok (
      nomor_btb      text primary key,
      tanggal_btb    date,
      nomor_sp       text not null default '',
      no_sp          text not null default '',
      supplier       text not null default '',
      kode_supplier  text not null default '',
      nomor_sj       text not null default '',
      keterangan     text not null default '',
      grand_total    numeric(16, 2),
      dibuat_ppsp    text not null default '',
      kode_toko      text,
      alokasi        text not null default '',
      alokasi_dicek  boolean not null default false,
      lokasi_kirim   text not null default 'KANTOR',
      nama_file      text not null default '',
      diunggah_oleh  text not null,
      diunggah_at    timestamptz not null default now(),
      diubah_oleh    text,
      diubah_at      timestamptz
    )`.execute(db);
  await sql`
    create table if not exists btb_item (
      nomor_btb     text not null references btb_dok(nomor_btb) on delete cascade,
      no            integer not null,
      kode_barang   text not null default '',
      kode_type     text not null default '',
      nama          text not null default '',
      satuan        text not null default '',
      qty           numeric(14, 2) not null default 0,
      harga         numeric(16, 2) not null default 0,
      ppn           numeric(16, 2) not null default 0,
      total         numeric(16, 2) not null default 0,
      serial_number text not null default '',
      primary key (nomor_btb, no)
    )`.execute(db);
  await sql`create index if not exists btb_dok_tanggal_idx on btb_dok (tanggal_btb desc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists btb_item`.execute(db);
  await sql`drop table if exists btb_dok`.execute(db);
}
