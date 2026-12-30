import { type Kysely, sql } from "kysely";

// 0031 — tahap 14c: data SO toko dari laporan Oracle MONITORING_OAT (Opname Aktiva Tetap), per aset per toko.
//   so_oat_unggah — satu baris per (periode, sumber AS/IC, jenis FRC/REG): file, siapa, kapan, ringkasan.
//                   Unggah ulang kombinasi yang sama MENGGANTI isinya.
//   so_oat_aset   — baris aset laporan itu (FK cascade).
// Sumber "IC" (SO oleh departemen IC) disiapkan untuk tahap berikutnya — bentuk datanya hampir sama.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists so_oat_unggah (
      periode       text not null check (periode ~ '^\\d{4}-\\d{2}$'),
      sumber        text not null check (sumber in ('AS', 'IC')),
      jenis         text not null check (jenis in ('FRC', 'REG')),
      nama_so       text not null default '',
      nama_file     text not null default '',
      diunggah_oleh text not null default '',
      diunggah_at   timestamptz not null default now(),
      ringkasan     jsonb,
      peringatan    jsonb,
      primary key (periode, sumber, jenis)
    )`.execute(db);
  await sql`
    create table if not exists so_oat_aset (
      id                 bigserial primary key,
      periode            text not null,
      sumber             text not null,
      jenis              text not null,
      kdtk               text not null,
      nama_toko          text not null default '',
      kode_at            text not null default '',
      deskripsi          text not null default '',
      total_unit         integer not null default 0,
      tanggal_oat        date,
      jam_mulai          text not null default '',
      jam_selesai        text not null default '',
      durasi             integer,
      qty_rusak          integer not null default 0,
      qty_hilang         integer not null default 0,
      qty_lebih          integer not null default 0,
      tanggal_verifikasi date,
      stiker_rusak       integer not null default 0,
      qty_rusak_ver      integer not null default 0,
      qty_hilang_ver     integer not null default 0,
      qty_lebih_ver      integer not null default 0,
      flag_mobile        text not null default '',
      status             text not null default '',
      foreign key (periode, sumber, jenis) references so_oat_unggah (periode, sumber, jenis) on delete cascade
    )`.execute(db);
  await sql`create index if not exists so_oat_aset_toko_idx on so_oat_aset (periode, sumber, kdtk)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists so_oat_aset`.execute(db);
  await sql`drop table if exists so_oat_unggah`.execute(db);
}
