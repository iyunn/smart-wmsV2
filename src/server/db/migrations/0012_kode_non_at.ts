import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0012 — Kode aset di barang NON-AT diabaikan (bug 18 Des, Catatan User: C06.052933 "double" dengan record Agustus
// yang kolom AT-nya tidak dicentang). Mulai versi ini semua aturan (cek kode ganda, tujuan alokasi, tag Allocated,
// Data Fisik dari SJ, rekonsiliasi) hanya menghitung item SJ yang ber-AT. Migrasi ini membereskan data TURUNAN
// yang terlanjur terbentuk dari item non-AT (is_aktiva false ATAU kosong/NULL — sama dengan tampilan Rekap yang sejak
// awal memperlakukan NULL sebagai non-AT) — data SJ-nya sendiri TIDAK diubah:
//   1. tag 'Allocated' untuk kode yang hanya dipakai item non-AT → dilepas;
//   2. Data Fisik bersumber SJ milik kode itu → dihitung ulang dari SJ ber-AT terakhir, atau dikembalikan ke status
//      sebelum SJ (riwayat non-SJ terakhir yang mengubah status), atau dihapus (= belum dicek) — sama dengan
//      aturan "kode dilepas" di src/server/modules/fisik/sj-sync.ts. Setiap perubahan dicatat di riwayat.
// ══════════════════════════════════════════════════════════════════════════

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function up(db: Kysely<any>): Promise<void> {
  const kodes = (await sql<{ kode_asset: string }>`
    select distinct btrim(i.kode_asset) as kode_asset from surat_jalan_items i
    where not coalesce(i.is_aktiva, false) and coalesce(btrim(i.kode_asset), '') <> ''`.execute(db)).rows.map((r) => r.kode_asset);
  if (kodes.length === 0) return;

  // 1. Tag Allocated: lepas bila tidak ada item ber-AT yang memakai kode itu.
  await sql`
    update assets_clean c set tag = null
    from assets_raw r
    where r.id = c.raw_id and c.tag = 'Allocated' and r.kode_asset = any(${kodes}::text[])
      and not exists (select 1 from surat_jalan_items i where btrim(i.kode_asset) = r.kode_asset and i.is_aktiva)`.execute(db);

  // 2. Data Fisik bersumber SJ.
  const rows = (await sql<{ kode_asset: string; status: string; lokasi: string }>`
    select kode_asset, status, lokasi from asset_fisik where sumber = 'sj' and kode_asset = any(${kodes}::text[])`.execute(db)).rows;
  for (const cur of rows) {
    const sj = (await sql<{ jenis: string | null; kondisi: string | null; no_sj: string | null }>`
      select s.jenis, i.kondisi, s.no_sj from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
      where btrim(i.kode_asset) = ${cur.kode_asset} and i.is_aktiva and s.status <> 'draft'
      order by s.tanggal desc, s.created_at desc limit 1`.execute(db)).rows[0];
    let baru: string | null;
    if (sj) {
      baru = sj.jenis === "masuk" ? (sj.kondisi ?? "baik") : "mutasi";
    } else {
      const asli = (await sql<{ status_baru: string }>`
        select status_baru from asset_fisik_log
        where kode_asset = ${cur.kode_asset} and sumber <> 'sj' and status_lama is distinct from status_baru
        order by created_at desc, id desc limit 1`.execute(db)).rows[0];
      baru = asli ? (asli.status_baru === "dipinjam" ? "baik" : asli.status_baru) : null;
    }
    if (baru === cur.status) continue;
    if (baru === null) {
      await sql`delete from asset_fisik where kode_asset = ${cur.kode_asset}`.execute(db);
    } else {
      await sql`
        update asset_fisik set status = ${baru}, sumber = ${sj ? "sj" : "manual"}, peminjam = '', dipinjam_sejak = null,
          updated_by = 'sistem', updated_at = now()
        where kode_asset = ${cur.kode_asset}`.execute(db);
    }
    await sql`
      insert into asset_fisik_log (kode_asset, status_lama, status_baru, lokasi_lama, lokasi_baru, catatan, sumber, ref, oleh)
      values (${cur.kode_asset}, ${cur.status}, ${baru ?? "belum"}, ${cur.lokasi}, ${cur.lokasi},
              'perbaikan: kode di barang non-AT diabaikan', 'sj', ${sj?.no_sj ?? ""}, 'sistem')`.execute(db);
  }
}

export async function down(): Promise<void> {
  // Perbaikan data turunan — tidak dikembalikan.
}
