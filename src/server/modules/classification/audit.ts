import "server-only";
import { db } from "@/server/db";
import { auditKlasifikasi, type HasilAudit } from "@/lib/auditKlasifikasi";
import { semuaAturan } from "./rules";

// Tahap 13a — Audit Classification: hanya MEMBACA keyword_rules + aset DAT, tidak mengubah apa pun.
export async function auditClassification(): Promise<HasilAudit & { dibuat_at: string }> {
  const [rules, aset] = await Promise.all([
    semuaAturan(),
    db.selectFrom("assets_clean as c").innerJoin("assets_raw as r", "r.id", "c.raw_id")
      .select(["r.kode_asset", "c.original_description", "r.deskripsi", "c.jenis", "c.merk"]).execute(),
  ]);
  const hasil = auditKlasifikasi(rules,
    aset.map((a) => ({ kode_asset: a.kode_asset ?? "", deskripsi: a.original_description ?? a.deskripsi ?? "", jenis: a.jenis ?? "Unknown", merk: a.merk ?? "Unknown" })));
  return { ...hasil, dibuat_at: new Date().toISOString() };
}
