import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { type AsRow, INISIAL_PATTERN, normalizeInisial } from "@/lib/bounty";
import { BountyError } from "./service";

// ══════════════════════════════════════════════════════════════════════════
// Master AS (ROADMAP 9p, ARCHITECTURE D-41). Daftar AS resmi untuk Bounty Hunter: catatan bounty
// hanya boleh memilih AS dari sini (tidak lagi otomatis membuat AS dari ketikan bebas).
// Semua user aktif boleh tambah / ubah / hapus / gabung (keputusan Fillian).
//   • Hapus hanya bila AS tidak punya catatan bounty sama sekali (termasuk yang sudah dihapus,
//     karena FK RESTRICT) → pakai "Gabung" untuk AS dobel / salah ketik.
//   • Gabung = pindahkan SEMUA catatan AS asal ke AS tujuan (riwayat tiap catatan mendapat event
//     "ubah"), lalu hapus AS asal. Satu transaksi; kedua AS dikunci FOR UPDATE.
// ══════════════════════════════════════════════════════════════════════════

export interface AsListRow {
  id: string;
  inisial: string;
  nama: string;
  created_by: string;
  created_at: string;
  catatan: number;       // catatan bounty yang belum dihapus
  utang_aktif: number;   // catatan yang belum lunas
  sisa: number;          // total barang belum kembali
}

const isUnique = (err: unknown) => (err as { code?: string }).code === "23505";

function cleanInisial(raw: string): string {
  const inisial = normalizeInisial(raw);
  if (!INISIAL_PATTERN.test(inisial)) {
    throw new BountyError("Inisial AS hanya huruf/angka (boleh spasi, titik, strip), maksimal 16 karakter.");
  }
  return inisial;
}
const cleanNama = (raw: string | undefined) => (raw ?? "").trim().replace(/\s+/g, " ");

export async function listAs(): Promise<AsListRow[]> {
  const rows = await db
    .selectFrom("bounty_as as a")
    .leftJoin("bounty_items as b", (j) => j.onRef("b.as_id", "=", "a.id").on("b.deleted_at", "is", null))
    .select([
      "a.id", "a.inisial", "a.nama", "a.created_by", "a.created_at",
      sql<number>`count(b.id)::int`.as("catatan"),
      sql<number>`count(b.id) filter (where b.qty > b.qty_selesai)::int`.as("utang_aktif"),
      sql<number>`coalesce(sum(b.qty - b.qty_selesai), 0)::int`.as("sisa"),
    ])
    .groupBy(["a.id", "a.inisial", "a.nama", "a.created_by", "a.created_at"])
    .orderBy("a.inisial")
    .execute();
  return rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
}

export async function createAs(input: { inisial: string; nama?: string }, by: string): Promise<string> {
  const inisial = cleanInisial(input.inisial);
  try {
    const row = await db
      .insertInto("bounty_as")
      .values({ inisial, nama: cleanNama(input.nama), created_by: by })
      .returning("id")
      .executeTakeFirstOrThrow();
    return row.id;
  } catch (err) {
    if (isUnique(err)) throw new BountyError(`AS ${inisial} sudah ada.`, 409);
    throw err;
  }
}

export async function updateAs(id: string, patch: { inisial?: string; nama?: string }): Promise<void> {
  const set: Record<string, string> = {};
  if (patch.inisial !== undefined) set.inisial = cleanInisial(patch.inisial);
  if (patch.nama !== undefined) set.nama = cleanNama(patch.nama);
  if (Object.keys(set).length === 0) throw new BountyError("Tidak ada perubahan.");
  try {
    const res = await db.updateTable("bounty_as").set(set).where("id", "=", id).executeTakeFirst();
    if (Number(res.numUpdatedRows) === 0) throw new BountyError("AS tidak ditemukan.", 404);
  } catch (err) {
    if (isUnique(err)) throw new BountyError(`Inisial ${set.inisial} sudah dipakai AS lain. Pakai "Gabung" bila keduanya orang yang sama.`, 409);
    throw err;
  }
}

export async function deleteAs(id: string): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const as = await trx.selectFrom("bounty_as").select(["id", "inisial"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!as) throw new BountyError("AS tidak ditemukan.", 404);
    const used = await trx
      .selectFrom("bounty_items")
      .select([
        sql<number>`count(*) filter (where deleted_at is null)::int`.as("aktif"),
        sql<number>`count(*) filter (where deleted_at is not null)::int`.as("terhapus"),
      ])
      .where("as_id", "=", id)
      .executeTakeFirstOrThrow();
    if (used.aktif + used.terhapus > 0) {
      const rincian = [used.aktif && `${used.aktif} catatan`, used.terhapus && `${used.terhapus} catatan yang sudah dihapus (riwayat)`]
        .filter(Boolean).join(" dan ");
      throw new BountyError(`AS ${as.inisial} masih punya ${rincian}. Pakai "Gabung" untuk memindahkannya ke AS lain.`, 409);
    }
    await trx.deleteFrom("bounty_as").where("id", "=", id).execute();
  });
}

/** Gabung AS `fromId` ke `toId`. Mengembalikan jumlah catatan yang dipindahkan. */
export async function mergeAs(fromId: string, toId: string, by: string): Promise<number> {
  if (fromId === toId) throw new BountyError("Pilih AS tujuan yang berbeda.");
  return db.transaction().execute(async (trx) => {
    const both = await trx
      .selectFrom("bounty_as").select(["id", "inisial"])
      .where("id", "in", [fromId, toId])
      .orderBy("id")              // urutan kunci tetap → aman dari deadlock
      .forUpdate()
      .execute();
    const from = both.find((a) => a.id === fromId);
    const to = both.find((a) => a.id === toId);
    if (!from || !to) throw new BountyError("AS tidak ditemukan (mungkin sudah digabung / dihapus).", 404);

    const moved = await trx
      .updateTable("bounty_items")
      .set({ as_id: toId, updated_at: new Date() })
      .where("as_id", "=", fromId)
      .returning(["id", "deleted_at"])
      .execute();
    const alive = moved.filter((m) => m.deleted_at === null);
    if (alive.length > 0) {
      await trx
        .insertInto("bounty_events")
        .values(alive.map((m) => ({ item_id: m.id, aksi: "ubah", oleh: by, qty: null, catatan: `AS digabung: ${from.inisial} → ${to.inisial}` })))
        .execute();
    }
    await trx.deleteFrom("bounty_as").where("id", "=", fromId).execute();
    return moved.length;
  });
}

/** Tambah banyak: inisial baru dibuat; inisial yang sudah ada → nama diperbarui bila diisi & berbeda. */
export async function importAs(rows: AsRow[], by: string): Promise<{ baru: number; diperbarui: number; sama: number }> {
  const clean = rows.map((r) => ({ inisial: cleanInisial(r.inisial), nama: cleanNama(r.nama) }));
  return db.transaction().execute(async (trx) => {
    const existing = clean.length
      ? await trx.selectFrom("bounty_as").select(["inisial", "nama"]).where("inisial", "in", clean.map((r) => r.inisial)).execute()
      : [];
    const byIni = new Map(existing.map((e) => [e.inisial, e.nama]));
    let baru = 0, diperbarui = 0, sama = 0;
    for (const r of clean) {
      if (!byIni.has(r.inisial)) {
        await trx.insertInto("bounty_as").values({ inisial: r.inisial, nama: r.nama, created_by: by })
          .onConflict((oc) => oc.column("inisial").doNothing()).execute();
        byIni.set(r.inisial, r.nama);
        baru++;
      } else if (r.nama && r.nama !== byIni.get(r.inisial)) {
        await trx.updateTable("bounty_as").set({ nama: r.nama }).where("inisial", "=", r.inisial).execute();
        diperbarui++;
      } else {
        sama++;
      }
    }
    return { baru, diperbarui, sama };
  });
}
