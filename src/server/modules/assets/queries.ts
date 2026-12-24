import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import type { FisikStatus } from "@/lib/fisik";

// Query aset (DAT) — Monitoring, freshness, master jenis/merk, Review.
// Semua tanpa pagination loop: tidak ada batas 1.000 baris di V2 (D-11).

/** Timestamp upload terakhir DAT & LPP (Sidebar). */
export async function getFreshness() {
  const [log, dat, lpp] = await Promise.all([
    // Waktu upload DAT = saat upload diselesaikan (riwayat dat_uploads, timestamptz) — Catatan User 21 Des.
    db.selectFrom("dat_uploads").select((eb) => eb.fn.max("finished_at").as("t")).where("status", "=", "selesai").executeTakeFirst(),
    db.selectFrom("assets_raw").select((eb) => eb.fn.max("uploaded_at").as("t")).executeTakeFirst(),
    db.selectFrom("lpp_raw").select((eb) => eb.fn.max("uploaded_at").as("t")).executeTakeFirst(),
  ]);
  if (log?.t != null) {
    return { datLastUpload: new Date(log.t as unknown as string).toISOString(), lppLastUpload: lpp?.t ?? null };
  }
  // Belum ada riwayat upload (data hasil impor V1) → pakai assets_raw.uploaded_at.
  // assets_raw.uploaded_at = timestamp TANPA zona berisi jam UTC (D-22). Tanpa akhiran "Z" browser
  // membacanya sebagai jam lokal → Sidebar "DAT terakhir" mundur 7 jam (9r). lpp_raw sudah timestamptz.
  const datT = dat?.t == null ? null : String(dat.t);
  return {
    datLastUpload: datT && !/[zZ]|[+-]\d\d:?\d\d$/.test(datT) ? datT + "Z" : datT,
    lppLastUpload: lpp?.t ?? null,
  };
}

/** Monitoring: 1 baris per aset (assets_clean ⨝ assets_raw) + catatan. Bentuk sama dengan V1. */
export interface TujuanAlokasi { kode: string; nama: string; no_sj: string; tanggal: string }

/**
 * Kode aset → toko tujuan dari transaksi SJ TERAKHIR-nya (tanggal terbaru, pengikat created_at),
 * hanya bila transaksi terakhir itu SJ KELUAR. Aturan SAMA dengan pemulihan tag 'Allocated' saat
 * upload DAT (src/server/modules/upload/dat.ts): SJ masuk terakhir = barang sudah kembali ke CGA → tidak ada.
 * Dihitung saat dibaca (tidak disimpan), jadi ikut berubah begitu kode di Rekap Alokasi diubah/dihapus.
 */
export async function latestTujuanByKode(): Promise<Map<string, TujuanAlokasi>> {
  const rows = await sql<{ kode_asset: string; jenis: string | null; kode: string | null; nama: string | null; no_sj: string | null; tanggal: string | null }>`
    select distinct on (i.kode_asset) i.kode_asset, s.jenis, t.kode, t.nama, s.no_sj, s.tanggal::text as tanggal
    from surat_jalan_items i
    join surat_jalan s on s.id = i.sj_id
    left join sj_tujuan t on t.id = s.tujuan_id
    where i.kode_asset is not null and i.kode_asset <> '' and i.is_aktiva  -- non-AT: kode diabaikan
    order by i.kode_asset, s.tanggal desc, s.created_at desc`.execute(db);
  const map = new Map<string, TujuanAlokasi>();
  for (const r of rows.rows) {
    if ((r.jenis ?? "keluar") !== "keluar" || !r.kode) continue;
    map.set(r.kode_asset, { kode: r.kode, nama: r.nama ?? "", no_sj: r.no_sj ?? "", tanggal: r.tanggal ?? "" });
  }
  return map;
}

/** Kode aset → nomor SO yang sedang berjalan & mencakup aset itu (hasilnya akan menimpa Data Fisik saat selesai). */
export async function soBerjalanByKode(): Promise<Map<string, string>> {
  const r = await sql<{ kode_asset: string; nomor: string }>`
    select distinct on (i.kode_asset) i.kode_asset, s.nomor
    from so_item i join so_sesi s on s.id = i.so_id
    where s.status = 'berjalan'
    order by i.kode_asset, s.created_at desc`.execute(db);
  return new Map(r.rows.map((x) => [x.kode_asset, x.nomor]));
}

export async function listMonitoringAssets() {
  const [rows, tujuan, soAktif] = await Promise.all([
    db
    .selectFrom("assets_clean as c")
    .innerJoin("assets_raw as r", "r.id", "c.raw_id")
    .leftJoin("asset_notes as n", "n.kode_asset", "r.kode_asset")
    .leftJoin("asset_fisik as f", "f.kode_asset", "r.kode_asset")
    .select([
      "c.id as clean_id", "c.jenis", "c.merk", "c.confidence", "c.tag",
      "r.kode_asset", "r.deskripsi", "r.toko", "r.kategori_oracle", "r.kuantitas",
      "r.biaya_perolehan", "r.jumlah_tercatat", "r.invoice_number", "r.tanggal_dokumen",
      "n.catatan",
      "f.status as fisik", "f.lokasi as fisik_lokasi", "f.peminjam as fisik_peminjam",
      "f.updated_at as fisik_updated_at", "f.updated_by as fisik_updated_by", "f.sumber as fisik_sumber",
    ])
    .orderBy("r.kode_asset")
    .execute(),
    latestTujuanByKode(),
    soBerjalanByKode(),
  ]);

  return rows.map((r) => ({
    clean_id:        r.clean_id,
    jenis:           r.jenis ?? "Unknown",
    merk:            r.merk ?? "Unknown",
    confidence:      r.confidence ?? "low",
    kode_asset:      r.kode_asset ?? "",
    deskripsi:       r.deskripsi ?? "",
    toko:            r.toko ?? "",
    kategori_oracle: r.kategori_oracle ?? "",
    kuantitas:       r.kuantitas ?? 1,
    biaya_perolehan: r.biaya_perolehan ?? 0,
    jumlah_tercatat: r.jumlah_tercatat ?? 0,
    tag:             r.tag ?? null,
    invoice_number:  r.invoice_number ?? "",
    tanggal_dokumen: r.tanggal_dokumen ?? "",
    catatan:         r.catatan ?? "",
    // Kode Tujuan: toko dari SJ keluar terakhir yang memakai kode aset ini (Rekap Alokasi)
    kode_tujuan:     tujuan.get(r.kode_asset ?? "")?.kode ?? "",
    nama_tujuan:     tujuan.get(r.kode_asset ?? "")?.nama ?? "",
    tujuan_no_sj:    tujuan.get(r.kode_asset ?? "")?.no_sj ?? "",
    tujuan_tanggal:  tujuan.get(r.kode_asset ?? "")?.tanggal ?? "",
    // Data Fisik (null = belum dicek). Last Update = kapan data fisik terakhir berubah (Monitoring / Data Fisik / SO / SJ).
    fisik:           (r.fisik as FisikStatus | null) ?? null,
    lokasi:          r.fisik_lokasi ?? "",
    peminjam:        r.fisik_peminjam ?? "",
    fisik_updated_at: r.fisik_updated_at ? new Date(r.fisik_updated_at).toISOString() : null,
    fisik_updated_by: r.fisik_updated_by ?? "",
    fisik_sumber:    r.fisik_sumber ?? "",
    so_berjalan:     soAktif.get(r.kode_asset ?? "") ?? "",
  }));
}

/** Simpan catatan aset; catatan kosong → baris dihapus. */
export async function saveAssetNote(kodeAsset: string, catatan: string) {
  const trimmed = catatan.trim();
  if (!trimmed) {
    await db.deleteFrom("asset_notes").where("kode_asset", "=", kodeAsset).execute();
    return "";
  }
  await db
    .insertInto("asset_notes")
    .values({ kode_asset: kodeAsset, catatan: trimmed, updated_at: new Date() })
    .onConflict((oc) => oc.column("kode_asset").doUpdateSet({ catatan: trimmed, updated_at: new Date() }))
    .execute();
  return trimmed;
}

/** Daftar unik jenis/merk dari hasil klasifikasi (dropdown SJ), tanpa 'Unknown'/kosong. */
export async function distinctCleanValues(column: "jenis" | "merk"): Promise<string[]> {
  const rows = await db
    .selectFrom("assets_clean")
    .select(sql<string>`${sql.ref(column)}`.as("v"))
    .distinct()
    .where(column, "<>", "Unknown")
    .where(column, "is not", null)
    .execute();
  return rows.map((r) => r.v).filter(Boolean).sort((a, b) => a.localeCompare(b));
}

const REVIEW_SORT = {
  original_description: "original_description",
  jenis: "jenis",
  merk: "merk",
  confidence_score: "confidence",
} as const;
export type ReviewSort = keyof typeof REVIEW_SORT;

/** Review: semua aset dengan jenis/merk Unknown + total aset (pengganti query Supabase di useReviewAssets). */
export async function listReviewAssets(sort: ReviewSort, dir: "asc" | "desc") {
  const column = REVIEW_SORT[sort];
  const [rows, total] = await Promise.all([
    db
      .selectFrom("assets_clean")
      .select(["id", "original_description", "normalized_description", "jenis", "merk", "kategori", "confidence", "status"])
      .where((eb) => eb.or([eb("jenis", "=", "Unknown"), eb("merk", "=", "Unknown")]))
      .orderBy(column, dir)
      .orderBy("id")
      .execute(),
    db.selectFrom("assets_clean").select((eb) => eb.fn.countAll<string>().as("n")).executeTakeFirstOrThrow(),
  ]);
  return { rows, total: Number(total.n) };
}
