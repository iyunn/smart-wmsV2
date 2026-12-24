import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0016 — AT Lebih berlanjut ke Data Fisik (Catatan User 22 Des, tahap 10s).
//   so_at_lebih.gudang   gudang tempat barang ditemukan (SO "Semua gudang" memilih per baris).
//   fisik_at_lebih       1 baris per UNIT AT Lebih dari SO yang sudah selesai: ikut dihitung di Data Fisik (bertag
//                        AT Lebih) sampai ditindaklanjuti — "diakui" dengan kode aset CGA (Data Fisik kode itu
//                        diisi sesuai kondisinya) atau "dihapus". Baris tidak pernah dihapus fisik (jejak audit).
// Backfill: AT Lebih dari SO yang sudah selesai sebelum migrasi ini ikut disalin.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table so_at_lebih add column if not exists gudang text not null default ''`.execute(db);
  await sql`
    create table if not exists fisik_at_lebih (
      id              uuid primary key default gen_random_uuid(),
      so_at_lebih_id  uuid references so_at_lebih (id) on delete set null,
      so_nomor        text not null default '',
      so_tanggal      date,
      gudang          text not null default '',
      jenis           text not null,
      merk            text not null default '',
      serial_number   text not null default '',
      kode_label      text not null default '',
      kondisi         text not null default 'baik' check (kondisi in ('baik', 'rusak', 'service')),
      lokasi          text not null default '',
      keterangan      text not null default '',
      status          text not null default 'aktif' check (status in ('aktif', 'diakui', 'dihapus')),
      kode_asset      text,
      alasan          text not null default '' check (length(alasan) <= 500),
      created_by      text not null default '',
      created_at      timestamptz not null default now(),
      ditindak_by     text,
      ditindak_at     timestamptz,
      constraint fisik_at_lebih_kode check ((status = 'diakui') = (kode_asset is not null))
    )`.execute(db);
  await sql`create unique index if not exists fisik_at_lebih_kode_unik on fisik_at_lebih (kode_asset) where status = 'diakui'`.execute(db);
  await sql`create index if not exists fisik_at_lebih_status_idx on fisik_at_lebih (status, created_at desc)`.execute(db);
  await sql`
    insert into fisik_at_lebih (so_at_lebih_id, so_nomor, so_tanggal, gudang, jenis, merk, serial_number, kode_label, kondisi,
                                lokasi, keterangan, created_by, created_at)
    select a.id, s.nomor, s.tanggal, case when s.gudang in ('CGA1', 'CGA2', 'CGA3') then s.gudang else a.gudang end,
           a.jenis, a.merk, a.serial_number, a.kode_label, a.kondisi, a.lokasi, a.keterangan, a.created_by, coalesce(s.finished_at, a.created_at)
    from so_at_lebih a join so_sesi s on s.id = a.so_id
    cross join lateral generate_series(1, greatest(a.qty, 1))
    where s.status = 'selesai'
      and not exists (select 1 from fisik_at_lebih x where x.so_at_lebih_id = a.id)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists fisik_at_lebih`.execute(db);
  await sql`alter table so_at_lebih drop column if exists gudang`.execute(db);
}
