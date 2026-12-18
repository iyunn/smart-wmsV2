import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0009 — Data Fisik otomatis dari Surat Jalan (ROADMAP 10b, ARCHITECTURE D-44).
//   1. surat_jalan_items.kondisi — kondisi barang saat DITERIMA lewat SJ masuk (baik / rusak / service).
//      NULL untuk SJ keluar dan data lama (dianggap baik).
//   2. Pengisian awal: kode aset yang transaksi SJ terakhirnya (bukan draft) KELUAR → fisik "mutasi".
//      Kode yang sudah punya data fisik tidak disentuh. SJ masuk lama tidak diisi (kondisinya tidak
//      diketahui) → tetap "belum dicek" sampai dicek / stock opname.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table surat_jalan_items
      add column kondisi text check (kondisi is null or kondisi in ('baik', 'rusak', 'service'))
  `.execute(db);

  await sql`
    with latest as (
      select distinct on (i.kode_asset) i.kode_asset, s.jenis, s.no_sj
      from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
      where coalesce(btrim(i.kode_asset), '') <> '' and s.status <> 'draft'
      order by i.kode_asset, s.tanggal desc, s.created_at desc
    ), baru as (
      insert into asset_fisik (kode_asset, status, sumber, updated_by)
      select btrim(kode_asset), 'mutasi', 'sj', 'sistem' from latest where coalesce(jenis, 'keluar') = 'keluar'
      on conflict (kode_asset) do nothing
      returning kode_asset
    )
    insert into asset_fisik_log (kode_asset, status_lama, status_baru, lokasi_baru, catatan, sumber, ref, oleh)
    select b.kode_asset, null, 'mutasi', '', 'pengisian awal dari SJ keluar (10b)', 'sj', l.no_sj, 'sistem'
    from baru b join latest l on btrim(l.kode_asset) = b.kode_asset
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from asset_fisik_log where catatan = 'pengisian awal dari SJ keluar (10b)'`.execute(db);
  await sql`delete from asset_fisik f where f.sumber = 'sj' and f.updated_by = 'sistem'`.execute(db);
  await sql`alter table surat_jalan_items drop column if exists kondisi`.execute(db);
}
