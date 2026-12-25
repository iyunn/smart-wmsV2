import "server-only";
import { db } from "@/server/db";
import { auditKlasifikasi, type HasilAudit } from "@/lib/auditKlasifikasi";

// Tahap 13a — Audit Classification: hanya MEMBACA keyword_rules + aset DAT, tidak mengubah apa pun.
export async function auditClassification(): Promise<HasilAudit & { dibuat_at: string }> {
  const [rules, aset] = await Promise.all([
    db.selectFrom("keyword_rules").select(["id", "keyword", "rule_type", "value", "created_at"]).execute(),
    db.selectFrom("assets_clean as c").innerJoin("assets_raw as r", "r.id", "c.raw_id")
      .select(["r.kode_asset", "c.original_description", "r.deskripsi", "c.jenis", "c.merk"]).execute(),
  ]);
  const hasil = auditKlasifikasi(
    rules.map((r) => ({ id: r.id, keyword: r.keyword ?? "", rule_type: r.rule_type as "jenis" | "merk" | "no_merk", value: r.value ?? "",
      created_at: r.created_at ? new Date(r.created_at as unknown as string).toISOString() : "" })),
    aset.map((a) => ({ kode_asset: a.kode_asset ?? "", deskripsi: a.original_description ?? a.deskripsi ?? "", jenis: a.jenis ?? "Unknown", merk: a.merk ?? "Unknown" })),
  );
  return { ...hasil, dibuat_at: new Date().toISOString() };
}
