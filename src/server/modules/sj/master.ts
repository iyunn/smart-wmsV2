import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";

// Master Surat Jalan: tujuan, template item, pendingan alokasi.

// ── Tujuan ────────────────────────────────────────────────────────────────
export function listTujuan() {
  return db.selectFrom("sj_tujuan").selectAll().orderBy("kode").execute();
}

const tujuanValues = (b: { kode: string; nama: string; kota?: string | null; kecamatan?: string | null }) => ({
  kode: b.kode.trim().toUpperCase(),
  nama: b.nama.trim(),
  kota: b.kota?.trim() || null,
  kecamatan: b.kecamatan?.trim() || null,
});

export function createTujuan(b: { kode: string; nama: string; kota?: string | null; kecamatan?: string | null }) {
  return db.insertInto("sj_tujuan").values(tujuanValues(b)).returningAll().executeTakeFirstOrThrow();
}

export function updateTujuan(id: string, b: { kode: string; nama: string; kota?: string | null; kecamatan?: string | null }) {
  return db.updateTable("sj_tujuan").set(tujuanValues(b)).where("id", "=", id).returningAll().executeTakeFirst();
}

/** Apa saja yang merujuk ke tujuan ini — ditampilkan sebelum hapus (9q, temuan scan #3). */
export interface TujuanUsage {
  sj: number;               // surat_jalan (FK RESTRICT → menghalangi hapus)
  pendingan: number;        // baris pendingan_items (FK CASCADE → ikut terhapus)
  pendingan_qty: number;
  bounty: number;           // bounty_items aktif (FK SET NULL → tokonya dikosongkan)
}

export async function tujuanUsage(id: string, trx: Pick<typeof db, "selectFrom"> = db): Promise<TujuanUsage> {
  const [sj, pend, bounty] = await Promise.all([
    trx.selectFrom("surat_jalan").select(sql<number>`count(*)::int`.as("n")).where("tujuan_id", "=", id).executeTakeFirstOrThrow(),
    trx.selectFrom("pendingan_items")
      .select([sql<number>`count(*)::int`.as("n"), sql<number>`coalesce(sum(qty), 0)::int`.as("qty")])
      .where("tujuan_id", "=", id).executeTakeFirstOrThrow(),
    trx.selectFrom("bounty_items").select(sql<number>`count(*)::int`.as("n"))
      .where("tujuan_id", "=", id).where("deleted_at", "is", null).executeTakeFirstOrThrow(),
  ]);
  return { sj: sj.n, pendingan: pend.n, pendingan_qty: pend.qty, bounty: bounty.n };
}

export class TujuanDeleteError extends Error {
  constructor(message: string, readonly status: number, readonly usage?: TujuanUsage) {
    super(message);
  }
}

/**
 * Hapus tujuan. Dulu pendingan toko ini ikut terhapus diam-diam (FK CASCADE). Sekarang:
 *   - dipakai SJ → ditolak (409);
 *   - punya pendingan → hanya boleh bila `confirmPendingan` = jumlah baris pendingan saat ini
 *     (user sudah melihat angkanya di dialog; angka berubah → minta konfirmasi ulang).
 */
export async function deleteTujuan(id: string, confirmPendingan?: number): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const t = await trx.selectFrom("sj_tujuan").select(["id", "kode"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!t) throw new TujuanDeleteError("Tujuan tidak ditemukan.", 404);
    const usage = await tujuanUsage(id, trx);
    if (usage.sj > 0) {
      throw new TujuanDeleteError(`Tujuan ${t.kode} dipakai di ${usage.sj} Surat Jalan, tidak bisa dihapus.`, 409, usage);
    }
    if (usage.pendingan > 0 && confirmPendingan !== usage.pendingan) {
      throw new TujuanDeleteError(
        `Tujuan ${t.kode} masih punya ${usage.pendingan} item pendingan (${usage.pendingan_qty} unit) yang akan ikut terhapus. Konfirmasi dulu.`,
        409, usage);
    }
    await trx.deleteFrom("sj_tujuan").where("id", "=", id).execute();
  });
}

// ── Template item SJ ────────────────────────────────────────────────────
export function listTemplates() {
  return db.selectFrom("sj_item_templates").select(["id", "nama", "items", "created_at"]).orderBy("nama").execute();
}

export function createTemplate(nama: string, items: unknown[]) {
  return db
    .insertInto("sj_item_templates")
    .values({ nama, items: JSON.stringify(items) })
    .returning(["id", "nama", "items", "created_at"])
    .executeTakeFirstOrThrow();
}

export function deleteTemplate(id: string) {
  return db.deleteFrom("sj_item_templates").where("id", "=", id).execute();
}

// ── Pendingan alokasi ───────────────────────────────────────────────────
const PENDINGAN_COLS = [
  "p.id", "p.tujuan_id", "p.jenis", "p.merk", "p.qty", "p.keterangan", "p.urgensi", "p.arah", "p.created_at",
] as const;

export async function listPendingan(tujuanId?: string | null) {
  let q = db
    .selectFrom("pendingan_items as p")
    .innerJoin("sj_tujuan as t", "t.id", "p.tujuan_id")
    .select([
      ...PENDINGAN_COLS,
      sql<{ id: string; kode: string; nama: string; kota: string | null; kecamatan: string | null }>`
        json_build_object('id', t.id, 'kode', t.kode, 'nama', t.nama, 'kota', t.kota, 'kecamatan', t.kecamatan)`.as("tujuan"),
    ])
    .orderBy("p.created_at", "asc")
    .orderBy("p.id", "asc");
  if (tujuanId) q = q.where("p.tujuan_id", "=", tujuanId);
  return q.execute();
}

export interface PendinganInput {
  tujuan_id: string;
  jenis: string;
  merk: string;
  qty: number;
  keterangan: string;
  urgensi: string;
  arah: string;
}

export function insertPendingan(rows: PendinganInput[]) {
  return db.insertInto("pendingan_items").values(rows).returningAll().execute();
}

export function updatePendingan(id: string, patch: Partial<Omit<PendinganInput, "tujuan_id">>) {
  return db.updateTable("pendingan_items").set(patch).where("id", "=", id).returningAll().executeTakeFirst();
}

export function deletePendingan(ids: string[]) {
  return db.deleteFrom("pendingan_items").where("id", "in", ids).execute();
}
