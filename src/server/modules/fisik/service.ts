import "server-only";
import { type Transaction, sql } from "kysely";
import { db } from "@/server/db";
import type { DB } from "@/server/db/types";
import { FISIK_STATUS, type FisikStatus } from "@/lib/fisik";

// ══════════════════════════════════════════════════════════════════════════
// Data Fisik (ROADMAP 10a, ARCHITECTURE D-43). Kondisi fisik per kode aset DAT + riwayat.
// Tidak ada baris asset_fisik = "belum dicek". Perubahan status/lokasi selalu masuk asset_fisik_log.
// ══════════════════════════════════════════════════════════════════════════

export class FisikError extends Error {
  constructor(message: string, readonly status = 400, readonly extra?: Record<string, unknown>) {
    super(message);
  }
}

export interface FisikRow {
  kode_asset: string;
  deskripsi: string;
  jenis: string;
  merk: string;
  gudang: string;
  tanggal_dokumen: string;
  biaya_perolehan: number;
  jumlah_tercatat: number;
  status: FisikStatus | null;
  lokasi: string;
  peminjam: string;
  dipinjam_sejak: string | null;
  keterangan: string;
  updated_by: string;
  updated_at: string | null;
}

export const gudangOf = (toko: string | null) =>
  /CGA\s*([123])/i.exec(toko ?? "")?.[0].replace(/\s+/g, "").toUpperCase() ?? (toko ?? "").trim();

export async function listFisik(): Promise<{ rows: FisikRow[]; di_luar_dat: number }> {
  const rows = await sql<{
    kode_asset: string; deskripsi: string | null; jenis: string | null; merk: string | null; toko: string | null;
    tanggal_dokumen: string | null; biaya_perolehan: number | null; jumlah_tercatat: number | null;
    status: string | null; lokasi: string | null; peminjam: string | null; dipinjam_sejak: string | null;
    keterangan: string | null; updated_by: string | null; updated_at: Date | null;
  }>`
    select r.kode_asset, r.deskripsi, c.jenis, c.merk, r.toko, r.tanggal_dokumen, r.biaya_perolehan, r.jumlah_tercatat,
           f.status, f.lokasi, f.peminjam, f.dipinjam_sejak, f.keterangan, f.updated_by, f.updated_at
    from assets_raw r
    left join assets_clean c on c.raw_id = r.id
    left join asset_fisik f on f.kode_asset = r.kode_asset
    where coalesce(r.kode_asset, '') <> ''
    order by r.kode_asset`.execute(db);
  const luar = await sql<{ n: number }>`
    select count(*)::int as n from asset_fisik f where not exists (select 1 from assets_raw r where r.kode_asset = f.kode_asset)`.execute(db);
  return {
    rows: rows.rows.map((r) => ({
      kode_asset: r.kode_asset,
      deskripsi: r.deskripsi ?? "",
      jenis: r.jenis ?? "",
      merk: r.merk ?? "",
      gudang: gudangOf(r.toko),
      tanggal_dokumen: r.tanggal_dokumen ?? "",
      biaya_perolehan: Number(r.biaya_perolehan ?? 0),
      jumlah_tercatat: Number(r.jumlah_tercatat ?? 0),
      status: (r.status as FisikStatus | null) ?? null,
      lokasi: r.lokasi ?? "",
      peminjam: r.peminjam ?? "",
      dipinjam_sejak: r.dipinjam_sejak,
      keterangan: r.keterangan ?? "",
      updated_by: r.updated_by ?? "",
      updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
    })),
    di_luar_dat: luar.rows[0]?.n ?? 0,
  };
}

export interface FisikPatch {
  status?: FisikStatus;
  lokasi?: string;
  peminjam?: string;
  dipinjam_sejak?: string | null;
  keterangan?: string;
}

/**
 * Ubah data fisik beberapa kode sekaligus (satu transaksi). Kode harus ada di DAT.
 * Kode yang belum pernah dicek & tidak diberi status → dianggap "baik" (fisiknya ada, mis. hanya isi lokasi).
 * Status selain "dipinjam" → peminjam & tanggal pinjam dikosongkan.
 */
export async function updateFisik(
  kodes: string[], patch: FisikPatch, by: string, opts: { sumber?: "manual" | "so" | "sj"; ref?: string } = {},
): Promise<{ diubah: number }> {
  const list = [...new Set(kodes.map((k) => k.trim()).filter(Boolean))];
  if (list.length === 0) throw new FisikError("Tidak ada kode aset yang dipilih.");
  if (patch.status && !FISIK_STATUS.includes(patch.status)) throw new FisikError("Status fisik tidak dikenal.");
  return db.transaction().execute((trx) => updateFisikTrx(trx, list, patch, by, opts));
}

/** Inti updateFisik di dalam transaksi yang sudah ada (dipakai juga "akui AT Lebih" — src/server/modules/fisik/at-lebih.ts). */
export async function updateFisikTrx(
  trx: Transaction<DB>, list: string[], patch: FisikPatch, by: string, opts: { sumber?: "manual" | "so" | "sj"; ref?: string; catatan?: string } = {},
): Promise<{ diubah: number }> {
  const sumber = opts.sumber ?? "manual";
  const ref = opts.ref ?? "";
  {
    const ada = new Set((await trx.selectFrom("assets_raw").select("kode_asset").where("kode_asset", "in", list).execute()).map((r) => r.kode_asset));
    const tidakAda = list.filter((k) => !ada.has(k));
    if (tidakAda.length) throw new FisikError(`Kode tidak ada di DAT: ${tidakAda.slice(0, 5).join(", ")}${tidakAda.length > 5 ? ` (+${tidakAda.length - 5})` : ""}.`);

    const lama = new Map((await trx.selectFrom("asset_fisik").selectAll().where("kode_asset", "in", list).forUpdate().execute()).map((r) => [r.kode_asset, r]));
    let diubah = 0;
    for (const kode of list) {
      const old = lama.get(kode);
      const status = patch.status ?? (old?.status as FisikStatus | undefined) ?? "baik";
      const lokasi = (patch.lokasi ?? old?.lokasi ?? "").trim();
      const dipinjam = status === "dipinjam";
      const peminjam = dipinjam ? (patch.peminjam ?? old?.peminjam ?? "").trim() : "";
      const sejak = dipinjam ? (patch.dipinjam_sejak !== undefined ? patch.dipinjam_sejak : old?.dipinjam_sejak ?? null) : null;
      const keterangan = (patch.keterangan ?? old?.keterangan ?? "").trim();
      if (dipinjam && !peminjam) throw new FisikError("Status Dipinjam wajib diisi peminjamnya (toko / departemen).");
      if (lokasi.length > 100 || peminjam.length > 150 || keterangan.length > 500) throw new FisikError("Isian terlalu panjang.");

      const berubah = !old || old.status !== status || old.lokasi !== lokasi || old.peminjam !== peminjam
        || (old.dipinjam_sejak ?? null) !== (sejak ?? null) || old.keterangan !== keterangan;
      if (!berubah) continue;

      // Status tidak berubah & berasal dari Surat Jalan (mis. hanya lokasi diisi) → sumber tetap "sj", supaya koreksi
      // kode di Rekap Alokasi tetap bisa mengembalikan statusnya (bedah SO × Rekap Alokasi 18 Des).
      const sumberBaru = old && old.sumber === "sj" && old.status === status ? "sj" : sumber;
      await trx.insertInto("asset_fisik")
        .values({ kode_asset: kode, status, lokasi, peminjam, dipinjam_sejak: sejak, keterangan, sumber: sumberBaru, updated_by: by, updated_at: new Date() })
        .onConflict((oc) => oc.column("kode_asset").doUpdateSet({ status, lokasi, peminjam, dipinjam_sejak: sejak, keterangan, sumber: sumberBaru, updated_by: by, updated_at: new Date() }))
        .execute();
      if (!old || old.status !== status || old.lokasi !== lokasi || (patch.keterangan !== undefined && old.keterangan !== keterangan)) {
        await trx.insertInto("asset_fisik_log").values({
          kode_asset: kode, status_lama: old?.status ?? null, status_baru: status,
          lokasi_lama: old ? old.lokasi : null, lokasi_baru: lokasi,
          catatan: [opts.catatan ?? "", dipinjam ? `dipinjam ${peminjam}` : "", patch.keterangan !== undefined ? keterangan : ""].filter(Boolean).join(" · "),
          sumber, ref, oleh: by,
        }).execute();
      }
      diubah++;
    }
    return { diubah };
  }
}

export async function riwayatFisik(kode: string) {
  const rows = await db.selectFrom("asset_fisik_log").selectAll().where("kode_asset", "=", kode.trim())
    .orderBy("created_at", "desc").orderBy("id", "desc").limit(100).execute();
  return rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
}

/** Data fisik satu kode (untuk membalas edit di Monitoring); null = belum dicek. */
export async function fisikSatu(kode: string) {
  const r = await db.selectFrom("asset_fisik").select(["status", "lokasi", "peminjam", "updated_at", "updated_by", "sumber"])
    .where("kode_asset", "=", kode.trim()).executeTakeFirst();
  if (!r) return null;
  return { ...r, status: r.status as FisikStatus, updated_at: new Date(r.updated_at).toISOString() };
}
