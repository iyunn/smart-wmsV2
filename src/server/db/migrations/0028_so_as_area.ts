import { type Kysely, sql } from "kysely";

// 0028 — tahap 14b: pembagian area (toko → AS → AM) per periode, dari file hasil meeting cabang yang diunggah Tim Aset.
//   so_as_area_unggah — satu baris per periode (siapa / kapan / nama file / ringkasan / peringatan). Unggah ulang periode
//                       yang sama MENGGANTI isinya.
//   so_as_area        — daftar toko periode itu (aktif / tutup / take over) beserta AS & AM-nya.
// Nomor HP AM di file tidak disimpan.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists so_as_area_unggah (
      periode      text primary key check (periode ~ '^\\d{4}-\\d{2}$'),
      nama_file    text not null default '',
      diunggah_oleh text not null default '',
      diunggah_at  timestamptz not null default now(),
      ringkasan    jsonb,
      peringatan   jsonb
    )`.execute(db);
  await sql`
    create table if not exists so_as_area (
      id          bigserial primary key,
      periode     text not null references so_as_area_unggah (periode) on delete cascade,
      baris       integer not null,
      kdtk        text not null,
      jenis_toko  text not null check (jenis_toko in ('F', 'T')),
      nama_toko   text not null default '',
      kelas       text not null default '',
      kecamatan   text not null default '',
      status      text not null check (status in ('aktif', 'tutup', 'take_over')),
      keterangan  text not null default '',
      as_ins      text not null default '',
      as_nik      text,
      as_nama     text not null default '',
      am_ins      text not null default '',
      am_nik      text,
      am_nama     text not null default '',
      unique (periode, kdtk)
    )`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists so_as_area`.execute(db);
  await sql`drop table if exists so_as_area_unggah`.execute(db);
}
