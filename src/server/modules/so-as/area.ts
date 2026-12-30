import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { AreaError, olahArea, ringkasArea } from "@/lib/soAsArea";
import { SoAsError } from "./index";

// SO Aktiva AS (tahap 14b): pembagian area toko → AS → AM per periode. Browser membaca file Excel (SheetJS) dan
// mengirim baris mentahnya; server mengolah ulang dengan logika yang sama (src/lib/soAsArea.ts) — satu sumber kebenaran.

const olah = (rows: unknown[][]) => {
  try { return olahArea(rows); }
  catch (e) { if (e instanceof AreaError) throw new SoAsError(e.message); throw e; }
};

/** Pratinjau sebelum disimpan: periode dari file, ringkasan, peringatan, dan apakah periode itu sudah ada. */
export async function pratinjauArea(rows: unknown[][]) {
  const h = olah(rows);
  const ada = h.periode
    ? await db.selectFrom("so_as_area_unggah").select(["periode", "diunggah_oleh", "diunggah_at", "nama_file"]).where("periode", "=", h.periode).executeTakeFirst()
    : undefined;
  return { periode: h.periode, periode_teks: h.periode_teks, jumlah_di_file: h.jumlah_di_file, ringkasan: ringkasArea(h), peringatan: h.peringatan, sudah_ada: ada ?? null };
}

export async function simpanArea(rows: unknown[][], periode: string, namaFile: string, oleh: string) {
  if (!/^\d{4}-\d{2}$/.test(periode)) throw new SoAsError("Periode wajib dipilih.");
  const h = olah(rows);
  const ringkasan = ringkasArea(h);
  await db.transaction().execute(async (trx) => {
    await trx.deleteFrom("so_as_area_unggah").where("periode", "=", periode).execute();   // isi lama ikut terhapus (cascade)
    await trx.insertInto("so_as_area_unggah").values({
      periode, nama_file: namaFile.slice(0, 200), diunggah_oleh: oleh,
      ringkasan: JSON.stringify({ ...ringkasan, jumlah_di_file: h.jumlah_di_file, periode_file: h.periode }), peringatan: JSON.stringify(h.peringatan),
    }).execute();
    for (let i = 0; i < h.toko.length; i += 1000) {
      await trx.insertInto("so_as_area").values(h.toko.slice(i, i + 1000).map((t) => ({ ...t, periode }))).execute();
    }
  });
  return { periode, ringkasan };
}

export async function hapusArea(periode: string) {
  const r = await db.deleteFrom("so_as_area_unggah").where("periode", "=", periode).executeTakeFirst();
  if (!Number(r.numDeletedRows)) throw new SoAsError("Periode tidak ditemukan.", 404);
}

export async function daftarArea() {
  return db.selectFrom("so_as_area_unggah").selectAll().orderBy("periode", "desc").execute();
}

export async function tokoArea(periode: string) {
  return db.selectFrom("so_as_area").selectAll().where("periode", "=", periode)
    .orderBy(sql`case status when 'aktif' then 0 when 'tutup' then 1 else 2 end`).orderBy("am_nama").orderBy("as_nama").orderBy("kdtk").execute();
}
