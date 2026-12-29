import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { extractCGA } from "@/server/modules/assets/cga";
import { WT_MAKS_ITEM } from "@/lib/webTracking";
import { kelompokkanAntrian, normalisasiNomorWT, type ItemAntrian } from "@/lib/antrianWT";

// Antrian SJ Web Tracking (tahap 11b). Item SJ keluar (bukan draft / arsip) barang AT ber-kode yang belum dimutasi di
// Web Tracking → dikelompokkan jadi paket SJ WT (lib/antrianWT.ts). Mencatat nomor SJ WT = mutasi_wt_status true.

export class AntrianWTError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export async function antrianWT() {
  const [items, master, tujuan, riwayat] = await Promise.all([
    sql<ItemAntrian>`
      select i.id as item_id, s.no_sj, s.tanggal::text as tanggal, btrim(i.kode_asset) as kode_asset,
             coalesce(i.jenis, '') as jenis, coalesce(i.merk, '') as merk, coalesce(i.serial_number, '') as serial_number,
             coalesce(i.keterangan, '') as keterangan, coalesce(btrim(s.pembawa), '') as pembawa,
             coalesce(t.kode, '') as tujuan_kode, coalesce(t.nama, '') as tujuan_nama, i.wt_tujuan,
             coalesce((select l.toko from lpp_raw l where l.kode_asset = btrim(i.kode_asset) and l.saldo_akhir > 0 limit 1), '') as cga_lpp,
             coalesce((select r.toko from assets_raw r where r.kode_asset = btrim(i.kode_asset) limit 1), '') as cga_dat
      from surat_jalan_items i
      join surat_jalan s on s.id = i.sj_id
      left join sj_tujuan t on t.id = s.tujuan_id
      where coalesce(s.jenis, 'keluar') = 'keluar' and coalesce(s.status, '') <> 'draft' and coalesce(s.is_archived, false) = false
        and i.is_aktiva = true and coalesce(btrim(i.kode_asset), '') <> '' and coalesce(i.mutasi_wt_status, false) = false
      order by s.tanggal, s.no_sj, i.urutan`.execute(db),
    db.selectFrom("pembawa").select(["departemen", "nama", "nik"]).where("aktif", "=", true).execute(),
    db.selectFrom("sj_tujuan").select(["kode", "nama"]).execute(),
    riwayatWT(),
  ]);
  const rows = items.rows.map((r) => ({ ...r, cga_lpp: extractCGA(r.cga_lpp), cga_dat: extractCGA(r.cga_dat) }));
  const namaTujuan = new Map(tujuan.map((t) => [t.kode.trim().toUpperCase(), `${t.kode} - ${t.nama}`]));
  return { ...kelompokkanAntrian(rows, master, namaTujuan), riwayat, total_item: rows.length };
}

/** Teks pencarian (sama seperti normCari di src/lib/cariTeks.ts: huruf kecil, spasi dirapatkan). */
const normSql = (q: string) => q.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Riwayat nomor SJ WT. Tanpa `cari`: 60 terakhir. Dengan `cari` (catatan user 30 Des): SEMUA riwayat yang salah satu
 * itemnya mengandung teks itu — nomor WT, No SJ, tanggal, kode, jenis, merk, SN, keterangan, pembawa, tujuan, pencatat.
 */
export async function riwayatWT(limit = 60, cari = "") {
  const q = normSql(cari);
  const teks = sql`regexp_replace(lower(concat_ws(' ', i.wt_nomor, s.no_sj, s.tanggal::text, i.kode_asset, i.jenis, i.merk, i.serial_number,
    i.keterangan, s.pembawa, i.wt_tujuan, t.kode, t.nama, i.wt_by)), '\\s+', ' ', 'g')`;
  const r = await sql<{ nomor: string; wt_at: string; wt_by: string; jumlah: number; tujuan: string; kode: string[] }>`
    select i.wt_nomor as nomor, max(i.wt_at) as wt_at, max(i.wt_by) as wt_by, count(*)::int as jumlah,
           string_agg(distinct coalesce(nullif(i.wt_tujuan, ''), t.kode), ', ') as tujuan,
           array_agg(btrim(i.kode_asset) order by i.kode_asset) as kode
    from surat_jalan_items i join surat_jalan s on s.id = i.sj_id left join sj_tujuan t on t.id = s.tujuan_id
    where i.wt_nomor is not null
    group by i.wt_nomor
    ${q ? sql`having bool_or(strpos(${teks}, ${q}) > 0)` : sql``}
    order by max(i.wt_at) desc limit ${limit}`.execute(db);
  return r.rows.map((x) => ({ ...x, wt_at: new Date(x.wt_at).toISOString() }));
}

/** Tujuan WT untuk item SJ "TOKO TERLAMPIR" (kosong = kembalikan ke "perlu tujuan"). */
export async function setTujuanWT(itemIds: string[], kodeMasuk: string) {
  const kode = kodeMasuk.trim().toUpperCase();
  if (kode && !/^[A-Z0-9_]{2,12}$/.test(kode)) throw new AntrianWTError("Kode tujuan WT tidak valid (huruf/angka, 2–12 karakter).");
  const r = await db.updateTable("surat_jalan_items").set({ wt_tujuan: kode || null })
    .where("id", "in", itemIds).where("wt_nomor", "is", null).executeTakeFirst();
  return { diubah: Number(r.numUpdatedRows) };
}

/** Catat nomor SJ WT untuk item-item satu paket → wt_nomor + Mutasi WT tercentang. */
export async function catatNomorWT(itemIds: string[], nomorMasuk: string, by: string) {
  const nomor = normalisasiNomorWT(nomorMasuk);
  if (!nomor) throw new AntrianWTError("Format nomor SJ Web Tracking tidak dikenal. Contoh: SJ-000575/GA/G801/XII/2026");
  if (itemIds.length === 0) throw new AntrianWTError("Tidak ada item.");
  if (itemIds.length > WT_MAKS_ITEM) throw new AntrianWTError(`Satu SJ Web Tracking maksimal ${WT_MAKS_ITEM} item.`);
  return db.transaction().execute(async (trx) => {
    const rows = await trx.selectFrom("surat_jalan_items").select(["id", "kode_asset", "wt_nomor", "is_aktiva"])
      .where("id", "in", itemIds).forUpdate().execute();
    if (rows.length !== new Set(itemIds).size) throw new AntrianWTError("Sebagian item tidak ditemukan — muat ulang halaman.", 404);
    const sudah = rows.find((r) => r.wt_nomor && r.wt_nomor !== nomor);
    if (sudah) throw new AntrianWTError(`${sudah.kode_asset} sudah tercatat di ${sudah.wt_nomor}.`, 409);
    const lain = await trx.selectFrom("surat_jalan_items").select((eb) => eb.fn.countAll<number>().as("n"))
      .where("wt_nomor", "=", nomor).where("id", "not in", itemIds).executeTakeFirst();
    if (Number(lain?.n ?? 0) + rows.length > WT_MAKS_ITEM) {
      throw new AntrianWTError(`Nomor ${nomor} sudah dipakai ${lain?.n} item lain — total melebihi ${WT_MAKS_ITEM}. Cek nomornya.`, 409);
    }
    const now = new Date();
    await trx.updateTable("surat_jalan_items")
      .set({ wt_nomor: nomor, wt_at: now, wt_by: by, mutasi_wt_status: true, mutasi_wt_at: now })
      .where("id", "in", itemIds).execute();
    return { nomor, jumlah: rows.length };
  });
}

// 11f: "Batalkan nomor" dihapus — SJ WT yang sudah terbentuk hanya bisa dihapus Head Office (pengajuan + approval),
// jadi catatan nomor SJ WT di SmartWMS bersifat permanen (juga tidak bisa dilepas dari Rekap Alokasi).
