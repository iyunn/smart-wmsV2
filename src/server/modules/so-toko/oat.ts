import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { OatError, olahOat, ringkasPerToko, type JenisOat, type SumberOat } from "@/lib/soOat";
import { SoAsError } from "@/server/modules/so-as";

// Monitoring SO Toko (tahap 14c): unggah laporan MONITORING_OAT (data SO AS; SO IC menyusul) per periode × jenis toko.

const olah = (teks: string) => {
  try { return olahOat(teks); } catch (e) { if (e instanceof OatError) throw new SoAsError(e.message); throw e; }
};

function ringkas(h: ReturnType<typeof olahOat>) {
  const t = ringkasPerToko(h.aset, h.jenis!);
  return { aset: h.aset.length, toko: t.length, sudah: t.filter((x) => x.status === "sudah").length,
    sebagian: t.filter((x) => x.status === "sebagian").length, belum: t.filter((x) => x.status === "belum").length };
}

export async function pratinjauOat(teks: string, sumber: SumberOat) {
  const h = olah(teks);
  if (h.sumber && h.sumber !== sumber) throw new SoAsError(`File ini data SO ${h.sumber} (Nama SO ${h.nama_so}), bukan SO ${sumber}.`);
  const ada = h.periode ? await db.selectFrom("so_oat_unggah").select(["diunggah_oleh", "diunggah_at", "nama_file"])
    .where("periode", "=", h.periode).where("sumber", "=", sumber).where("jenis", "=", h.jenis!).executeTakeFirst() : undefined;
  return { nama_so: h.nama_so, periode: h.periode, jenis: h.jenis, cabang: h.cabang, ringkasan: ringkas(h), peringatan: h.peringatan, sudah_ada: ada ?? null };
}

export async function simpanOat(teks: string, sumber: SumberOat, periode: string, namaFile: string, oleh: string) {
  if (!/^\d{4}-\d{2}$/.test(periode)) throw new SoAsError("Periode wajib dipilih.");
  const h = olah(teks);
  if (h.sumber && h.sumber !== sumber) throw new SoAsError(`File ini data SO ${h.sumber}, bukan SO ${sumber}.`);
  const jenis = h.jenis as JenisOat;
  const r = ringkas(h);
  await db.transaction().execute(async (trx) => {
    await trx.deleteFrom("so_oat_unggah").where("periode", "=", periode).where("sumber", "=", sumber).where("jenis", "=", jenis).execute();
    await trx.insertInto("so_oat_unggah").values({ periode, sumber, jenis, nama_so: h.nama_so, nama_file: namaFile.slice(0, 200), diunggah_oleh: oleh,
      ringkasan: JSON.stringify({ ...r, periode_file: h.periode }), peringatan: JSON.stringify(h.peringatan) }).execute();
    for (let i = 0; i < h.aset.length; i += 2000) {
      await trx.insertInto("so_oat_aset").values(h.aset.slice(i, i + 2000).map((a) => ({ ...a, periode, sumber, jenis }))).execute();
    }
  });
  return { periode, jenis, ringkasan: r };
}

export async function hapusOat(periode: string, sumber: SumberOat, jenis: JenisOat) {
  const r = await db.deleteFrom("so_oat_unggah").where("periode", "=", periode).where("sumber", "=", sumber).where("jenis", "=", jenis).executeTakeFirst();
  if (!Number(r.numDeletedRows)) throw new SoAsError("Data tidak ditemukan.", 404);
}

export async function daftarOat(sumber: SumberOat) {
  return db.selectFrom("so_oat_unggah").selectAll().where("sumber", "=", sumber).orderBy("periode", "desc").orderBy("jenis").execute();
}

/** Ringkasan per toko satu periode (gabungan FRC + REG). */
export async function tokoOat(periode: string, sumber: SumberOat) {
  const r = await sql<{
    kdtk: string; nama_toko: string; jenis: JenisOat; aset: number; aset_oat: number; unit: number; tgl_awal: string | null; tgl_akhir: string | null;
    jam_mulai: string | null; jam_selesai: string | null; rusak: number; hilang: number; lebih: number; stiker_rusak: number; mobile: boolean;
  }>`
    select kdtk, max(nama_toko) as nama_toko, max(jenis) as jenis, count(*)::int as aset, count(tanggal_oat)::int as aset_oat,
           sum(total_unit)::int as unit, min(tanggal_oat)::text as tgl_awal, max(tanggal_oat)::text as tgl_akhir,
           min(nullif(jam_mulai, '')) as jam_mulai, max(nullif(jam_selesai, '')) as jam_selesai,
           sum(qty_rusak)::int as rusak, sum(qty_hilang)::int as hilang, sum(qty_lebih)::int as lebih,
           count(*) filter (where stiker_rusak > 0)::int as stiker_rusak, bool_or(flag_mobile = 'Y') as mobile
    from so_oat_aset where periode = ${periode} and sumber = ${sumber}
    group by kdtk order by kdtk`.execute(db);
  return r.rows.map((t) => ({ ...t, status: t.aset_oat === 0 ? "belum" : t.aset_oat < t.aset ? "sebagian" : "sudah" }));
}
