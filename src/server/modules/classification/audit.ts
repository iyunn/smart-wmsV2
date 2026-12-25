import "server-only";
import { db } from "@/server/db";
import { auditKlasifikasi, type HasilAudit } from "@/lib/auditKlasifikasi";
import { semuaAturan } from "./rules";

// Tahap 13a — Audit Classification: hanya MEMBACA keyword_rules + aset DAT, tidak mengubah apa pun.
export interface AlarmDAT { finished_at: string; jumlah: number; perubahan: HasilAudit["basi"]["perubahan"] }

export async function auditClassification(): Promise<HasilAudit & { dibuat_at: string; alarm_dat: AlarmDAT | null }> {
  const [rules, aset] = await Promise.all([
    semuaAturan(),
    db.selectFrom("assets_clean as c").innerJoin("assets_raw as r", "r.id", "c.raw_id")
      .select(["r.kode_asset", "c.original_description", "r.deskripsi", "c.jenis", "c.merk"]).execute(),
  ]);
  const hasil = auditKlasifikasi(rules,
    aset.map((a) => ({ kode_asset: a.kode_asset ?? "", deskripsi: a.original_description ?? a.deskripsi ?? "", jenis: a.jenis ?? "Unknown", merk: a.merk ?? "Unknown" })));
  // 13c: alarm upload DAT terakhir (aset berdeskripsi sama yang jenis/merk-nya berubah → karena aturan)
  const dat = await db.selectFrom("dat_uploads").select(["finished_at", "ringkasan"]).where("status", "=", "selesai")
    .orderBy("finished_at", "desc").limit(1).executeTakeFirst();
  const rk = dat?.ringkasan ? (typeof dat.ringkasan === "string" ? JSON.parse(dat.ringkasan) : dat.ringkasan) as { klasifikasi?: { jumlah: number; perubahan: AlarmDAT["perubahan"] } } : null;
  const alarm_dat = rk?.klasifikasi && dat?.finished_at
    ? { finished_at: new Date(dat.finished_at as unknown as string).toISOString(), jumlah: rk.klasifikasi.jumlah, perubahan: rk.klasifikasi.perubahan } : null;
  return { ...hasil, dibuat_at: new Date().toISOString(), alarm_dat };
}
